use crate::{
    editing::constrain_colors,
    generation::{ArtType, GenerationSettings, Grid, ResolvedReference, TargetSize},
    jobs::JobError,
    storage::project_files::{bounded_png_decoder, encode_preview},
    styles::Palette,
};
use image::{DynamicImage, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

mod head_core;

const POSE_SIZE: u32 = 64;
const FOREGROUND_ALPHA: u8 = 128;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Motion {
    Walk,
    Custom,
    Replacement(ReplacementTarget),
}

impl Motion {
    pub(crate) const SETTINGS: GenerationSettings = GenerationSettings {
        art_type: ArtType::PixelArt,
        target_size: Some(TargetSize {
            width: POSE_SIZE,
            height: POSE_SIZE,
        }),
        grid: Grid::None,
        transparent_background: true,
    };

    pub(crate) fn direction(self) -> &'static str {
        match self {
            Self::Walk => {
                "Animate a walk in place. Reading order: left foot forward contact, passing with left leg planted, right foot forward contact, passing with right leg planted."
            }
            Self::Custom => {
                "Animate the described motion in four successive phases in reading order. Keep any intended vertical or horizontal movement inside the cells."
            }
            Self::Replacement(_) => {
                "Generate only the requested pose as one complete character on a square transparent canvas, with the logical scale and origin of a 64 by 64 animation cell. Preserve the reference character's identity, facing direction, palette and proportions. Use hard-edged pixels and transparent space around the entire silhouette. No sheet, extra poses, shadows or labels."
            }
        }
    }
}

pub(crate) const SHEET_DIRECTION: &str = "Make one square 2 by 2 sprite sheet with four equal logical 64 by 64 cells. Place one complete pose in each cell, with generous transparent space on all sides. Use a real transparent background, square hard-edged pixels, no labels, grid lines, shadows or overlap. Keep the attached character's identity, facing direction, palette, proportions and scale. Use the same cell origin, stable horizontal root and consistent ground line near the bottom. Keep every part of the character within each cell. Design the last pose to flow into the first.";

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPreviewInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replacement: Option<ReplacementResult>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReplacementTarget {
    pub clip_job_id: Uuid,
    pub clip_result_id: Uuid,
    pub pose: usize,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReplacementResult {
    pub job_id: Uuid,
    pub result_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ReplacementChoice {
    Generated,
    FullHeadCore,
    ScaledHeadCore,
    PartialHeadCore,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ClipReviewAction {
    SetKeyframe {
        pose: usize,
        selected: bool,
    },
    ApplyReplacement {
        result: ReplacementResult,
        previous_result_id: Uuid,
        choice: ReplacementChoice,
        identity_approved: bool,
        pose_approved: bool,
    },
    RejectReplacement {
        result: ReplacementResult,
    },
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipReviewEditInput {
    pub clip: ClipPreviewInput,
    pub action: ClipReviewAction,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ApprovedReplacement {
    pub result: ReplacementResult,
    pub choice: ReplacementChoice,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipReviewState {
    pub keyframes: [bool; 4],
    #[serde(default)]
    pub replacements: [Option<ApprovedReplacement>; 4],
    #[serde(default)]
    pub rejected: [Option<ReplacementResult>; 4],
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipPose {
    pub png: Vec<u8>,
    pub ground_row: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipPreview {
    pub poses: [ClipPose; 4],
    pub playback_cells: [usize; 8],
    pub keyframes: [bool; 4],
    pub applied_results: [Option<ReplacementResult>; 4],
    pub rejected_results: [Option<ReplacementResult>; 4],
    pub replacement: Option<ReplacementPreview>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplacementPreview {
    pub pose: usize,
    pub generated: ClipPose,
    pub head_core: Option<HeadCorePreview>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadCorePreview {
    pub full: Option<ClipPose>,
    pub scaled: Option<ClipPose>,
    pub partial: Option<ClipPose>,
}

impl ReplacementPreview {
    pub(crate) fn choose(self, choice: ReplacementChoice) -> Result<ClipPose, JobError> {
        if choice == ReplacementChoice::Generated {
            return Ok(self.generated);
        }
        let core = self.head_core.ok_or(JobError::InvalidRequest)?;
        match choice {
            ReplacementChoice::FullHeadCore => core.full,
            ReplacementChoice::ScaledHeadCore => core.scaled,
            ReplacementChoice::PartialHeadCore => core.partial,
            ReplacementChoice::Generated => None,
        }
        .ok_or(JobError::InvalidRequest)
    }
}

pub(crate) fn extract_clip(
    sheet: &[u8],
    reference: &ResolvedReference,
    palette: Option<&Palette>,
    motion: Motion,
    cancellation: &CancellationToken,
) -> Result<ClipPreview, JobError> {
    let sheet = decode(sheet)?;
    let side = sheet.width();
    if side != sheet.height() || side < POSE_SIZE * 2 || side % 2 != 0 {
        return Err(JobError::ClipSheetInvalid);
    }
    let cell = side / 2;
    let mut poses = Vec::with_capacity(4);
    for (col, row) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
        let view = imageops::crop_imm(&sheet, col * cell, row * cell, cell, cell);
        // Check the native boundary before resizing, which can erase a thin
        // clipped edge. The accepted strategy uses alpha >= 128 as foreground.
        let cell_image = view.to_image();
        checked_ground(&cell_image)?;
        let pose = imageops::resize(
            &cell_image,
            POSE_SIZE,
            POSE_SIZE,
            imageops::FilterType::Nearest,
        );
        let ground = checked_ground(&pose)?;
        poses.push((pose, ground));
    }

    let reference_palette;
    let palette = match palette {
        Some(palette) => palette,
        None => {
            reference_palette = colors_from_reference(reference)?;
            &reference_palette
        }
    };
    let baseline = poses.iter().map(|(_, ground)| *ground).max().unwrap_or(0);
    let poses = poses
        .into_iter()
        .map(|(mut pose, mut ground_row)| {
            if motion == Motion::Walk && ground_row < baseline {
                let mut aligned = RgbaImage::new(POSE_SIZE, POSE_SIZE);
                imageops::replace(&mut aligned, &pose, 0, i64::from(baseline - ground_row));
                pose = aligned;
                ground_row = baseline;
            }
            prepare_pose(pose, ground_row, palette, cancellation)
        })
        .collect::<Result<Vec<_>, JobError>>()?;
    Ok(ClipPreview {
        poses: poses.try_into().map_err(|_| JobError::ClipSheetInvalid)?,
        playback_cells: [0, 0, 1, 1, 2, 2, 3, 3],
        keyframes: [false; 4],
        applied_results: [None; 4],
        rejected_results: [None; 4],
        replacement: None,
    })
}

pub(crate) fn replacement_preview(
    source: &[u8],
    reference: &ResolvedReference,
    palette: Option<&Palette>,
    pose: usize,
    walk_baseline: Option<u32>,
    cancellation: &CancellationToken,
) -> Result<ReplacementPreview, JobError> {
    let image = decode(source)?;
    if image.width() != image.height() {
        return Err(JobError::ClipFrameInvalid);
    }
    checked_ground(&image).map_err(|_| JobError::ClipFrameInvalid)?;
    let mut pixels = imageops::resize(&image, POSE_SIZE, POSE_SIZE, imageops::FilterType::Nearest);
    let mut ground = checked_ground(&pixels).map_err(|_| JobError::ClipFrameInvalid)?;
    if let Some(baseline) = walk_baseline {
        let delta = i64::from(baseline) - i64::from(ground);
        if pixels
            .enumerate_pixels()
            .any(|(_, y, pixel)| pixel[3] >= FOREGROUND_ALPHA && i64::from(y) + delta <= 0)
        {
            return Err(JobError::ClipFrameInvalid);
        }
        if delta != 0 {
            let mut aligned = RgbaImage::new(POSE_SIZE, POSE_SIZE);
            imageops::replace(&mut aligned, &pixels, 0, delta);
            pixels = aligned;
            ground = baseline;
        }
    }
    let reference_palette;
    let palette = match palette {
        Some(palette) => palette,
        None => {
            reference_palette = colors_from_reference(reference)?;
            &reference_palette
        }
    };
    let pixels = constrain_colors(DynamicImage::ImageRgba8(pixels), palette, cancellation)
        .map_err(|_| JobError::ArtifactUnavailable)?
        .into_rgba8();
    let head_core = if walk_baseline.is_some() {
        head_core::preview(&pixels, reference, palette, ground, cancellation)?
    } else {
        None
    };
    Ok(ReplacementPreview {
        pose,
        generated: encode_pose(DynamicImage::ImageRgba8(pixels), ground)?,
        head_core,
    })
}

fn prepare_pose(
    pixels: RgbaImage,
    ground_row: u32,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<ClipPose, JobError> {
    let image = constrain_colors(DynamicImage::ImageRgba8(pixels), palette, cancellation)
        .map_err(|_| JobError::ArtifactUnavailable)?;
    encode_pose(image, ground_row)
}

fn encode_pose(image: DynamicImage, ground_row: u32) -> Result<ClipPose, JobError> {
    Ok(ClipPose {
        png: encode_preview(image).map_err(|_| JobError::ArtifactUnavailable)?,
        ground_row,
    })
}
fn decode(bytes: &[u8]) -> Result<RgbaImage, JobError> {
    let decoder = bounded_png_decoder(bytes).map_err(|_| JobError::ArtifactUnavailable)?;
    DynamicImage::from_decoder(decoder)
        .map(|image| image.into_rgba8())
        .map_err(|_| JobError::ArtifactUnavailable)
}

fn checked_ground(image: &RgbaImage) -> Result<u32, JobError> {
    let mut ground = None;
    for (x, y, pixel) in image.enumerate_pixels() {
        if pixel[3] < FOREGROUND_ALPHA {
            continue;
        }
        if x == 0 || y == 0 || x + 1 == image.width() || y + 1 == image.height() {
            return Err(JobError::ClipSheetInvalid);
        }
        ground = Some(y);
    }
    ground.ok_or(JobError::ClipSheetInvalid)
}

pub(crate) fn colors_from_reference(reference: &ResolvedReference) -> Result<Palette, JobError> {
    let image = decode(&reference.bytes)?;
    let mut colors = BTreeSet::new();
    for pixel in image.pixels().filter(|pixel| pixel[3] >= FOREGROUND_ALPHA) {
        colors.insert([pixel[0], pixel[1], pixel[2]]);
        if colors.len() > 256 {
            return Err(JobError::ClipPaletteRequired);
        }
    }
    if colors.is_empty() {
        return Err(JobError::ClipPaletteRequired);
    }
    Ok(Palette {
        id: reference.identity.revision_id,
        name: "Approved Revision".into(),
        colors: colors
            .into_iter()
            .map(|[r, g, b]| format!("#{r:02X}{g:02X}{b:02X}"))
            .collect(),
    })
}
