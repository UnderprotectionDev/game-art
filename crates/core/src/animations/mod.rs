use crate::{
    characters::{ViewIntent, valid_view_size},
    editing::constrain_colors,
    generation::{ArtType, GenerationSettings, Grid, ResolvedReference, TargetSize},
    jobs::JobError,
    storage::project_files::{bounded_png_decoder, encode_preview},
    styles::Palette,
};
use image::{DynamicImage, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::{borrow::Cow, collections::BTreeSet};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use clip_editor::ClipDirection;

pub mod clip_editor;
mod head_core;
mod motion_names;

pub(crate) use motion_names::{clip_display_name, clip_own_name};

const MAX_FRAMES: usize = 128;
pub(crate) const FOREGROUND_ALPHA: u8 = 128;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Motion {
    Walk,
    Custom,
    Clip(ClipOptions),
    Replacement(ReplacementTarget),
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ClipPreset {
    Walk,
    Custom,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ClipPlays {
    #[default]
    Loop,
    Once,
}

/// One frame of an approved clip Revision.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StepFrame {
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    /// Its place among the frames that play, from 1.
    pub frame: u8,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ReskinSend {
    Both,
    Character,
    Motion,
}

impl ReskinSend {
    pub(crate) fn character(self) -> bool {
        self != Self::Motion
    }

    pub(crate) fn motion(self) -> bool {
        self != Self::Character
    }

    pub(crate) fn count(self) -> usize {
        if self == Self::Both { 2 } else { 1 }
    }

    pub(crate) fn direction(self) -> &'static str {
        match self {
            Self::Both => {
                "Image 1 gives the target character's identity, proportions, colors and style. Image 2 gives only a representative pose of the source motion. Do not copy the second character or the first character's pose."
            }
            Self::Character => {
                "Image 1 gives the target character's identity, proportions, colors and style. Follow the written motion description instead of copying its pose."
            }
            Self::Motion => {
                "Image 1 gives only a representative pose of the source motion. Do not copy its character, clothes, accessories, colors or style. Use the written description of the target character and motion."
            }
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReskinSelection {
    pub frame: StepFrame,
    pub send: ReskinSend,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipOptions {
    pub preset: ClipPreset,
    pub name: String,
    pub frames: u8,
    pub plays: ClipPlays,
    /// One direction of a character. The clips of one action share `name`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view: Option<ViewIntent>,
    /// A frame of the same action in another direction. It gives the step only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<StepFrame>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reskin: Option<ReskinSelection>,
}

impl ClipOptions {
    pub(crate) fn valid(&self) -> bool {
        !self.name.trim().is_empty()
            && self.name.encode_utf16().count() <= 80
            && matches!(self.frames, 4 | 6 | 8)
            && self.view.as_ref().is_none_or(ViewIntent::valid)
            && self
                .step
                .as_ref()
                .is_none_or(|step| step.frame > 0 && self.view.is_some())
            && self.reskin.as_ref().is_none_or(|reskin| {
                self.preset == ClipPreset::Custom
                    && self.view.is_none()
                    && self.step.is_none()
                    && (1..=MAX_FRAMES).contains(&usize::from(reskin.frame.frame))
            })
    }
}

impl Motion {
    /// The side of one pose in a clip with these settings. A clip is made at
    /// the size of its character, in the sizes a direction view has.
    pub(crate) fn cell(settings: Option<GenerationSettings>) -> Option<u32> {
        let settings = settings?;
        (settings.art_type == ArtType::PixelArt
            && settings.grid == Grid::None
            && settings.transparent_background)
            .then(|| Self::cell_of(settings.target_size))?
    }

    pub(crate) fn cell_of(size: Option<TargetSize>) -> Option<u32> {
        size.filter(|size| valid_view_size(*size))
            .map(|size| size.width)
    }

    pub(crate) fn direction(&self, cell: u32) -> Cow<'static, str> {
        Cow::Borrowed(match self {
            Self::Walk
            | Self::Clip(ClipOptions {
                preset: ClipPreset::Walk,
                ..
            }) => {
                "Animate a walk in place. Reading order: left foot forward contact, passing with left leg planted, right foot forward contact, passing with right leg planted."
            }
            Self::Custom | Self::Clip(_) => {
                "Animate the described motion in four successive phases in reading order. Keep any intended vertical or horizontal movement inside the cells."
            }
            Self::Replacement(_) => {
                return Cow::Owned(format!(
                    "Generate only the requested pose as one complete character on a square transparent canvas, with the logical scale and origin of a {cell} by {cell} animation cell. Preserve the reference character's identity, facing direction, palette and proportions. Use hard-edged pixels and transparent space around the entire silhouette. No sheet, extra poses, shadows or labels."
                ));
            }
        })
    }

    pub(crate) fn clip_options(&self) -> Option<&ClipOptions> {
        match self {
            Self::Clip(options) => Some(options),
            _ => None,
        }
    }

    pub(crate) fn step(&self) -> Option<&StepFrame> {
        self.clip_options()?.step.as_ref()
    }

    pub(crate) fn reskin(&self) -> Option<&ReskinSelection> {
        self.clip_options()?.reskin.as_ref()
    }

    pub(crate) fn reference_frame(&self) -> Option<&StepFrame> {
        self.step()
            .or_else(|| self.reskin().map(|reskin| &reskin.frame))
    }

    pub(crate) fn clip_direction(&self) -> Option<ClipDirection> {
        let options = self.clip_options()?;
        Some(ClipDirection {
            action: options.name.trim().to_owned(),
            view: options.view.clone()?,
        })
    }
}

pub(crate) fn sheet_direction(cell: u32) -> String {
    format!(
        "Make one square 2 by 2 sprite sheet with four equal logical {cell} by {cell} cells. {SHEET_CELLS}"
    )
}
const SHEET_CELLS: &str = "Place one complete pose in each cell, with generous transparent space on all sides. Use a real transparent background, square hard-edged pixels, no labels, grid lines, shadows or overlap.";
pub(crate) const SHEET_PLACEMENT: &str = " Use the same cell origin, stable horizontal root and consistent ground line near the bottom. Keep every part of the character within each cell.";

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPreviewInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replacement: Option<ReplacementResult>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavedClip {
    pub job_id: Uuid,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_revision_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub frames: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plays: Option<ClipPlays>,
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
    SetProblem {
        pose: usize,
        marked: bool,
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

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ApprovedReplacement {
    pub result: ReplacementResult,
    pub choice: ReplacementChoice,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipReviewState {
    pub keyframes: [bool; 4],
    /// Poses the user wants fixed. Absent from reviews saved before marks.
    #[serde(default, skip_serializing_if = "no_problems")]
    pub problems: [bool; 4],
    #[serde(default)]
    pub replacements: [Option<ApprovedReplacement>; 4],
    #[serde(default)]
    pub rejected: [Option<ReplacementResult>; 4],
}

impl ClipReviewState {
    /// A clip nobody has reviewed yet keeps the keyframes its motion starts with.
    pub(crate) fn new(clip: &ClipPreview) -> Self {
        Self {
            keyframes: clip.keyframes,
            ..Self::default()
        }
    }
}

fn no_problems(problems: &[bool; 4]) -> bool {
    !problems.contains(&true)
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum ClipRendering {
    BaselineOnly,
    FixedRoot,
    /// A fixed root, and every pixel of a pose is either solid or empty like
    /// the still pictures. The generated edge would otherwise show as a halo.
    SolidPixels,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipPose {
    #[serde(skip)]
    pub png: Vec<u8>,
    pub ground_row: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipPreview {
    pub poses: [Option<ClipPose>; 4],
    /// The side of every pose.
    pub size: u32,
    #[serde(skip)]
    pub sheet: Vec<u8>,
    pub reference_revision_id: Uuid,
    pub palette_id: Option<Uuid>,
    pub playback_cells: Vec<usize>,
    pub plays: ClipPlays,
    pub keyframes: [bool; 4],
    pub problems: [bool; 4],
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
    size: u32,
    reference: &ResolvedReference,
    palette: Option<&Palette>,
    motion: Motion,
    rendering: ClipRendering,
    cancellation: &CancellationToken,
) -> Result<(ClipPreview, Option<Placement>), JobError> {
    let sheet = decode(sheet)?;
    let side = sheet.width();
    if side != sheet.height() || side < size * 2 || side % 2 != 0 {
        return Err(JobError::ClipSheetInvalid);
    }
    let cell = side / 2;
    let mut poses = Vec::with_capacity(4);
    for (col, row) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
        let view = imageops::crop_imm(&sheet, col * cell, row * cell, cell, cell);
        // Check the native boundary before resizing, which can erase a thin
        // clipped edge.
        let cell_image = view.to_image();
        if bounds(&cell_image)?.is_none() {
            if rendering == ClipRendering::BaselineOnly {
                return Err(JobError::ClipSheetInvalid);
            }
            poses.push(None);
            continue;
        }
        let pose = imageops::resize(&cell_image, size, size, imageops::FilterType::Nearest);
        let placement = check_pose(&pose, rendering).ok_or(JobError::ClipSheetInvalid)?;
        poses.push(Some((pose, placement)));
    }
    if poses.iter().flatten().count() < 3 {
        return Err(JobError::ClipSheetInvalid);
    }

    let options = motion.clip_options();
    let (playback_cells, plays) = match options {
        Some(options) if !options.valid() => return Err(JobError::InvalidRequest),
        Some(options) => (
            match options.frames {
                4 => vec![0, 1, 2, 3],
                6 => vec![0, 0, 1, 2, 2, 3],
                _ => vec![0, 0, 1, 1, 2, 2, 3, 3],
            },
            options.plays,
        ),
        None => (vec![0, 0, 1, 1, 2, 2, 3, 3], ClipPlays::Loop),
    };
    let walk =
        motion == Motion::Walk || options.is_some_and(|options| options.preset == ClipPreset::Walk);
    let alignment = walk.then(|| {
        let mut valid = poses.iter().flatten().map(|(_, placement)| *placement);
        let first = valid.next().expect("validated sheet has poses");
        Placement {
            root_column: first.root_column,
            ground_row: valid.fold(first.ground_row, |ground, next| ground.max(next.ground_row)),
        }
    });

    // The two contact poses carry a walk; other motions have no known keyframes.
    let keyframes = [0, 1, 2, 3].map(|pose| walk && pose % 2 == 0 && poses[pose].is_some());

    let palette_id = palette.map(|palette| palette.id);
    let reference_palette;
    let palette = match palette {
        Some(palette) => palette,
        None => {
            reference_palette = colors_from_reference(reference)?;
            &reference_palette
        }
    };
    let poses = poses
        .into_iter()
        .map(|pose| {
            pose.map(|(pixels, placement)| {
                let target = alignment.unwrap_or(placement);
                let pixels =
                    align_pose(pixels, placement, target).ok_or(JobError::ClipSheetInvalid)?;
                let pixels = solidify(pixels, rendering);
                prepare_pose(pixels, target.ground_row, palette, cancellation)
            })
            .transpose()
        })
        .collect::<Result<Vec<_>, JobError>>()?;
    Ok((
        ClipPreview {
            poses: poses.try_into().map_err(|_| JobError::ClipSheetInvalid)?,
            size,
            sheet: encode_preview(DynamicImage::ImageRgba8(sheet))
                .map_err(|_| JobError::ArtifactUnavailable)?,
            reference_revision_id: reference.identity.revision_id,
            palette_id,
            playback_cells,
            plays,
            keyframes,
            problems: [false; 4],
            applied_results: [None; 4],
            rejected_results: [None; 4],
            replacement: None,
        },
        alignment,
    ))
}

/// The pose of a clip that a new picture replaces, its side in pixels and the
/// height of the clip's tallest pose.
#[derive(Clone, Copy)]
pub(crate) struct ReplacedCell {
    pub pose: usize,
    pub size: u32,
    pub tallest: u32,
}

/// The height of the tallest pose of a clip.
pub(crate) fn tallest_pose(poses: &[Option<ClipPose>]) -> Result<u32, JobError> {
    poses.iter().flatten().try_fold(0, |tallest, pose| {
        Ok(tallest.max(height(&decode(&pose.png)?)?.unwrap_or(0)))
    })
}

fn height(image: &RgbaImage) -> Result<Option<u32>, JobError> {
    Ok(bounds(image)?.map(|(top, ground)| ground - top + 1))
}

/// A single pose is drawn to fill its own canvas, larger than a pose that shares
/// a sheet. Bring it down to the clip's scale, or alignment pushes it outside.
fn fit_height(image: &RgbaImage, size: u32, tallest: u32) -> Result<RgbaImage, JobError> {
    let filter = imageops::FilterType::Nearest;
    let pixels = imageops::resize(image, size, size, filter);
    let drawn = height(&pixels)
        .map_err(|_| JobError::ClipFrameInvalid)?
        .ok_or(JobError::ClipFrameInvalid)?;
    if tallest == 0 || drawn <= tallest {
        return Ok(pixels);
    }
    let side = (size * tallest / drawn).max(1);
    let inset = i64::from((size - side) / 2);
    let mut fitted = RgbaImage::new(size, size);
    imageops::replace(
        &mut fitted,
        &imageops::resize(image, side, side, filter),
        inset,
        inset,
    );
    Ok(fitted)
}

pub(crate) fn replacement_preview(
    source: &[u8],
    reference: &ResolvedReference,
    palette: Option<&Palette>,
    ReplacedCell {
        pose,
        size,
        tallest,
    }: ReplacedCell,
    alignment: Option<Placement>,
    rendering: ClipRendering,
    cancellation: &CancellationToken,
) -> Result<ReplacementPreview, JobError> {
    let image = decode(source)?;
    if image.width() != image.height() || !bounds(&image).is_ok_and(|bounds| bounds.is_some()) {
        return Err(JobError::ClipFrameInvalid);
    }
    let pixels = fit_height(&image, size, tallest)?;
    let placement = check_pose(&pixels, rendering).ok_or(JobError::ClipFrameInvalid)?;
    let target = alignment.unwrap_or(placement);
    let pixels = align_pose(pixels, placement, target).ok_or(JobError::ClipFrameInvalid)?;
    let pixels = solidify(pixels, rendering);
    let ground = target.ground_row;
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
    let head_core = if alignment.is_some() {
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

fn solidify(mut pixels: RgbaImage, rendering: ClipRendering) -> RgbaImage {
    if rendering == ClipRendering::SolidPixels {
        for pixel in pixels.pixels_mut() {
            if pixel[3] >= FOREGROUND_ALPHA {
                pixel[3] = u8::MAX;
            } else {
                *pixel = image::Rgba([0; 4]);
            }
        }
    }
    pixels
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
pub(crate) fn decode(bytes: &[u8]) -> Result<RgbaImage, JobError> {
    let decoder = bounded_png_decoder(bytes).map_err(|_| JobError::ArtifactUnavailable)?;
    DynamicImage::from_decoder(decoder)
        .map(|image| image.into_rgba8())
        .map_err(|_| JobError::ArtifactUnavailable)
}

/// The first and last visible row. Visible pixels must keep off the edges.
pub(crate) fn bounds(image: &RgbaImage) -> Result<Option<(u32, u32)>, JobError> {
    let mut rows = None;
    for (x, y, pixel) in image.enumerate_pixels() {
        if pixel[3] < FOREGROUND_ALPHA {
            continue;
        }
        if x == 0 || y == 0 || x + 1 == image.width() || y + 1 == image.height() {
            return Err(JobError::ClipSheetInvalid);
        }
        rows = Some((rows.map_or(y, |(top, _)| top), y));
    }
    Ok(rows)
}

#[derive(Clone, Copy)]
pub(crate) struct Placement {
    root_column: u32,
    ground_row: u32,
}

fn check_pose(image: &RgbaImage, rendering: ClipRendering) -> Option<Placement> {
    let (top, ground_row) = bounds(image).ok()??;
    if rendering == ClipRendering::BaselineOnly {
        return Some(Placement {
            root_column: 0,
            ground_row,
        });
    }
    if has_separate_silhouettes(image) {
        return None;
    }
    // Use the middle of the torso band so a leading foot does not drag the
    // horizontal root with it.
    let height = ground_row - top;
    let middle = (top + height * 3 / 8)..=(top + height * 5 / 8);
    let mut columns = image.enumerate_pixels().filter_map(|(x, y, pixel)| {
        (middle.contains(&y) && pixel[3] >= FOREGROUND_ALPHA).then_some(x)
    });
    let first = columns.next()?;
    let (left, right) = columns.fold((first, first), |(left, right), x| {
        (left.min(x), right.max(x))
    });
    Some(Placement {
        root_column: u32::midpoint(left, right),
        ground_row,
    })
}

/// Two figures of a similar size that do not touch.
pub(crate) fn has_separate_silhouettes(image: &RgbaImage) -> bool {
    let (side, height) = (image.width() as usize, image.height() as usize);
    let mut visible: Vec<_> = image
        .pixels()
        .map(|pixel| pixel[3] >= FOREGROUND_ALPHA)
        .collect();
    let mut largest = 0;
    let mut second = 0;
    let mut connected = Vec::new();
    for start in 0..visible.len() {
        if !std::mem::take(&mut visible[start]) {
            continue;
        }
        connected.push(start);
        let mut size = 0;
        while let Some(index) = connected.pop() {
            size += 1;
            let (x, y) = (index % side, index / side);
            for row in y.saturating_sub(1)..=(y + 1).min(height - 1) {
                for col in x.saturating_sub(1)..=(x + 1).min(side - 1) {
                    let neighbor = row * side + col;
                    if std::mem::take(&mut visible[neighbor]) {
                        connected.push(neighbor);
                    }
                }
            }
        }
        if size > largest {
            second = largest;
            largest = size;
        } else {
            second = second.max(size);
        }
    }
    // Ignore detached detail. Two substantial disconnected silhouettes are
    // ambiguous even when both fit within the cell.
    second >= 24 && second * 3 >= largest
}

fn align_pose(pixels: RgbaImage, from: Placement, to: Placement) -> Option<RgbaImage> {
    let dx = i64::from(to.root_column) - i64::from(from.root_column);
    let dy = i64::from(to.ground_row) - i64::from(from.ground_row);
    shift(pixels, dx, dy, 1)
}

/// `None` when a visible pixel would leave the canvas or its empty margin.
pub(crate) fn shift(pixels: RgbaImage, dx: i64, dy: i64, margin: u32) -> Option<RgbaImage> {
    if dx == 0 && dy == 0 {
        return Some(pixels);
    }
    let (width, height) = pixels.dimensions();
    let interior = |edge: u32| i64::from(margin)..i64::from(edge - margin);
    let (columns, rows) = (interior(width), interior(height));
    if pixels.enumerate_pixels().any(|(x, y, pixel)| {
        pixel[3] >= FOREGROUND_ALPHA
            && (!columns.contains(&(i64::from(x) + dx)) || !rows.contains(&(i64::from(y) + dy)))
    }) {
        return None;
    }
    let mut aligned = RgbaImage::new(width, height);
    imageops::replace(&mut aligned, &pixels, dx, dy);
    Some(aligned)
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
