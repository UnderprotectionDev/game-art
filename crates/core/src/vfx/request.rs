//! What an effect request sends. The preview, the provider and the Generation
//! Record all read it from here.
use super::{
    sheet::{PreparedSheet, SheetError, prepare_sheet},
    *,
};
use crate::{
    animations::decode,
    editing::encode_verified_png,
    generation::{GenerationSettings, Grid, TargetSize},
    projects::{OwnedProject, ProjectError},
    references::ResolvedPicture,
    storage::project_files::{self, png_hash},
};
use image::{DynamicImage, RgbaImage, imageops};
use std::collections::{BTreeMap, BTreeSet};

/// The keys of a Generation Record's settings.
pub(crate) const INTENT: &str = "vfx";
pub(crate) const JOINED_PARTS: &str = "spellParts";

pub(crate) const PICTURE_NAME: &str = "spell-parts.png";
const CELL: u32 = 96;
/// A cell with the clear space around it.
const SLOT: u32 = 140;
/// Magenta first, because the first of equally far colours is used.
const FALLBACK_BACKGROUNDS: [[u8; 3]; 6] = [
    [255, 0, 255],
    [0, 255, 0],
    [0, 0, 255],
    [255, 0, 0],
    [0, 255, 255],
    [255, 255, 0],
];

pub struct JoinedParts {
    pub png: Vec<u8>,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
}

/// One effect as every request of its job sends it.
pub struct VfxRequest {
    pub intent: VfxIntent,
    /// In the order of `intent.parts`.
    pub parts: Vec<ResolvedPicture>,
    /// The one attached picture. None for a text-only effect.
    pub image: Option<JoinedParts>,
    /// One entry for each paragraph.
    pub text: Vec<String>,
    pub fallback_background: String,
}

impl VfxRequest {
    pub(crate) fn new(
        intent: VfxIntent,
        parts: Vec<ResolvedPicture>,
        prompt: &str,
        size: u32,
    ) -> Result<Self, ProjectError> {
        let pictures = parts
            .iter()
            .map(|part| decode(&part.bytes))
            .collect::<Result<Vec<_>, _>>()
            .map_err(|_| ProjectError::RecordInvalid)?;
        let fallback_background = hex(farthest_background(&visible_colours(&pictures)));
        Ok(Self {
            image: join(&pictures)?,
            text: text(&intent, prompt, size, &fallback_background),
            fallback_background,
            intent,
            parts,
        })
    }
}

fn visible_colours(pictures: &[RgbaImage]) -> Vec<[u8; 3]> {
    let colours: BTreeSet<_> = pictures
        .iter()
        .flat_map(|picture| picture.pixels())
        .filter(|pixel| pixel[3] != 0)
        .map(|pixel| [pixel[0], pixel[1], pixel[2]])
        .collect();
    colours.into_iter().collect()
}

fn farthest_background(colours: &[[u8; 3]]) -> [u8; 3] {
    let nearest = |background: [u8; 3]| {
        colours
            .iter()
            .map(|colour| {
                (0..3)
                    .map(|at| u32::from(colour[at].abs_diff(background[at])).pow(2))
                    .sum::<u32>()
            })
            .min()
            .unwrap_or(u32::MAX)
    };
    let mut best = FALLBACK_BACKGROUNDS[0];
    for background in FALLBACK_BACKGROUNDS {
        if nearest(background) > nearest(best) {
            best = background;
        }
    }
    best
}

/// A small part grows only by whole steps, so its pixels stay square.
fn fitted(picture: &RgbaImage) -> RgbaImage {
    let (width, height) = picture.dimensions();
    let longest = width.max(height);
    let scaled = |side: u32| {
        if longest <= CELL {
            side * (CELL / longest)
        } else {
            (side * CELL / longest).max(1)
        }
    };
    imageops::resize(
        picture,
        scaled(width),
        scaled(height),
        imageops::FilterType::Nearest,
    )
}

fn join(pictures: &[RgbaImage]) -> Result<Option<JoinedParts>, ProjectError> {
    if pictures.is_empty() {
        return Ok(None);
    }
    let mut joined = RgbaImage::new(SLOT * pictures.len() as u32, CELL);
    for (slot, picture) in (0..).zip(pictures) {
        let part = fitted(picture);
        let x = slot * SLOT + (SLOT - part.width()) / 2;
        let y = (CELL - part.height()) / 2;
        imageops::replace(&mut joined, &part, x.into(), y.into());
    }
    let (width, height) = joined.dimensions();
    let png = encode_verified_png(&DynamicImage::ImageRgba8(joined))
        .map_err(|_| ProjectError::RecordInvalid)?;
    Ok(Some(JoinedParts {
        sha256: png_hash(&png),
        png,
        width,
        height,
    }))
}

/// The words of a request, in the order they are sent.
fn text(intent: &VfxIntent, prompt: &str, size: u32, background: &str) -> Vec<String> {
    let places: &[&str] = match intent.parts.len() {
        1 => &["The picture"],
        2 => &["Left", "Right"],
        _ => &["Left", "Middle", "Right"],
    };
    let mut text: Vec<_> = places
        .iter()
        .zip(&intent.parts)
        .map(|(place, part)| format!("{place}: {}", part.role.direction()))
        .collect();
    if !prompt.trim().is_empty() {
        text.push(prompt.to_owned());
    }
    let plays = match intent.plays {
        ClipPlays::Loop => "looping",
        ClipPlays::Once => "playing once",
    };
    text.push(format!(
        "{} frames in one row, {plays}. Transparent background, or flat {background} if that is not possible.",
        intent.frames
    ));
    text.push(format!(
        "Pixel art {} for {size} x {size} pixel frames. Use equal square cells side by side. Center each frame in its cell. Leave the outer 10% of each cell empty on all four sides, even at peak brightness. Fade the glow completely before this margin so adjacent frames never touch. No text, grid lines or characters.",
        intent.effect.subject()
    ));
    text.push("Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.".into());
    text
}

/// An effect the AI drew, ready to edit. Its picture on the disk never changes.
pub(crate) struct GeneratedEffect {
    pub intent: VfxIntent,
    /// What the user asked for.
    pub title: String,
    /// In the order of `intent.parts`.
    pub parts: Vec<(VfxPart, RgbaImage)>,
    pub source_result_id: Uuid,
    pub sheet: PreparedSheet,
    pub fallback_background: [u8; 3],
}

/// None when the result is not an effect.
pub(crate) fn generated_effect(
    project: &OwnedProject,
    job_id: Uuid,
    result_id: Uuid,
) -> Result<Option<GeneratedEffect>, VfxError> {
    let unavailable = |_| VfxError::EffectUnavailable;
    let Some(artifact) =
        project_files::vfx_artifact(project, job_id, result_id).map_err(unavailable)?
    else {
        return Ok(None);
    };
    let source =
        project_files::read_verified_candidate_png(&project.project.folder, &artifact.candidate)
            .map_err(unavailable)?;
    let cancellation = &project.cancellation;
    let open = || ensure_open(cancellation);
    open()?;
    let parts = resolve_parts(project, &artifact.intent.parts)?;
    let pictures = parts
        .iter()
        .map(|part| {
            open()?;
            decode(&part.bytes).map_err(|_| VfxError::PartUnavailable)
        })
        .collect::<Result<Vec<_>, _>>()?;
    open()?;
    let own_colours = visible_colours(&pictures);
    open()?;
    let fallback_background = farthest_background(&own_colours);
    let sheet = prepare_sheet(
        &source,
        artifact.intent.frames,
        artifact.intent.plays,
        artifact.size,
        &own_colours,
        fallback_background,
        cancellation,
    )
    .map_err(|error| {
        tracing::warn!(project_id = %project.project.id, %job_id, %result_id, ?error, "Effect sheet invalid");
        match error {
            SheetError::Cancelled => VfxError::ProjectRequired,
            SheetError::Unreadable => VfxError::EffectUnavailable,
            SheetError::BackgroundUnclear | SheetError::EmptyFrame | SheetError::CutArt => {
                VfxError::SheetInvalid
            }
        }
    })?;
    Ok(Some(GeneratedEffect {
        title: artifact.title,
        parts: artifact
            .intent
            .parts
            .iter()
            .copied()
            .zip(pictures)
            .collect(),
        intent: artifact.intent,
        source_result_id: result_id,
        sheet,
        fallback_background,
    }))
}

fn resolve_parts(
    project: &OwnedProject,
    parts: &[VfxPart],
) -> Result<Vec<ResolvedPicture>, VfxError> {
    parts
        .iter()
        .map(|part| {
            project_files::resolve_picture(&project.project, part.result_id, &project.cancellation)
                .map_err(|_| {
                    if project.cancellation.is_cancelled() {
                        VfxError::ProjectRequired
                    } else {
                        VfxError::PartUnavailable
                    }
                })
        })
        .collect()
}

impl ProjectVfx {
    pub fn send_preview(
        &self,
        input: VfxSendPreviewInput,
    ) -> Result<Pictured<VfxSendPreview>, VfxError> {
        self.run("send_preview", None, || {
            let settings = GenerationSettings {
                target_size: Some(TargetSize {
                    width: input.target_size,
                    height: input.target_size,
                }),
                grid: Grid::None,
                ..GenerationSettings::default()
            };
            if !input.vfx.admits(Some(settings)) {
                return Err(VfxError::PartUnavailable);
            }
            let parts = resolve_parts(&self.0, &input.vfx.parts)?;
            let request = VfxRequest::new(input.vfx, parts, &input.prompt, input.target_size)
                .map_err(|_| VfxError::PartUnavailable)?;
            let mut pictures = BTreeMap::new();
            let image = request.image.map(|image| {
                pictures.insert(image.sha256.clone(), image.png);
                VfxSentImage {
                    name: PICTURE_NAME,
                    width: image.width,
                    height: image.height,
                    picture: image.sha256,
                }
            });
            Ok(Pictured {
                answer: VfxSendPreview {
                    image,
                    text: request.text,
                    fallback_background: request.fallback_background,
                },
                pictures,
            })
        })
    }

    pub(crate) fn generated(
        &self,
        job_id: Uuid,
        result_id: Uuid,
    ) -> Result<GeneratedEffect, VfxError> {
        generated_effect(&self.0, job_id, result_id)?.ok_or(VfxError::EffectUnavailable)
    }
}
