mod background;
pub use background::*;

mod background_candidate;
pub use background_candidate::*;

pub(crate) mod threshold_lineage;

pub(crate) mod hd_resize;
pub use hd_resize::*;

mod integer_scale;
pub use integer_scale::*;

mod remove_integer_scale;
pub use remove_integer_scale::*;

mod palette_remap;
pub use palette_remap::*;

mod pixel_grid;
mod source_outline;
mod source_palette;
pub use pixel_grid::*;

mod png_display;
pub use png_display::png_display_bytes;

use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, ProjectAssetsInput},
    projects::{OwnedProject, Projects},
    storage::project_files,
    styles::{Palette, palette_for_project, validate_palette},
};
use image::{DynamicImage, ImageDecoder};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashSet},
    io::Cursor,
    sync::Arc,
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyPaletteLockInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    // Null explicitly leaves colors unconstrained.
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette_id: Option<Uuid>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PaletteLockResult {
    pub candidate: Candidate,
    pub input_result_id: Uuid,
    pub palette: Option<Palette>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaletteLockError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved palette is unavailable")]
    PaletteUnavailable,
    #[error("The saved candidate is unavailable")]
    ArtifactUnavailable,
    #[error("Image and palette combination exceeds processing budget")]
    ProcessingLimit,
    #[error("Could not save the palette lock result")]
    WriteFailed,
}

/// The operation retains write ownership, not the native Projects mutex.
pub struct PaletteLockOperation {
    project: Arc<OwnedProject>,
    input: ApplyPaletteLockInput,
}

pub fn prepare_palette_lock(
    projects: &Projects,
    input: ApplyPaletteLockInput,
) -> Result<PaletteLockOperation, PaletteLockError> {
    let project = active_lease(projects, input.project_id)?;
    Ok(PaletteLockOperation { project, input })
}

fn active_lease(
    projects: &Projects,
    project_id: Uuid,
) -> Result<Arc<OwnedProject>, PaletteLockError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .ok_or(PaletteLockError::ProjectRequired)
}

fn ensure_open(cancellation: &CancellationToken) -> Result<(), PaletteLockError> {
    if cancellation.is_cancelled() {
        Err(PaletteLockError::ProjectRequired)
    } else {
        Ok(())
    }
}

pub fn apply_palette_lock(
    projects: &Projects,
    input: ApplyPaletteLockInput,
) -> Result<PaletteLockResult, PaletteLockError> {
    prepare_palette_lock(projects, input)?.run(ActionId::new())
}

impl PaletteLockOperation {
    pub fn run(self, action_id: ActionId) -> Result<PaletteLockResult, PaletteLockError> {
        let result = self.apply(action_id);
        let input = self.input;
        match &result {
            Ok(result) => {
                tracing::info!(project_id = %input.project_id, result_id = %result.candidate.result_id, input_result_id = %input.result_id, palette_id = ?input.palette_id, "Palette lock result saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %input.project_id, input_result_id = %input.result_id, palette_id = ?input.palette_id, ?error, "Palette lock failed")
            }
        }
        result
    }

    fn apply(&self, action_id: ActionId) -> Result<PaletteLockResult, PaletteLockError> {
        let cancellation = &self.project.cancellation;
        ensure_open(cancellation)?;
        let folder = &self.project.project.folder;
        let palette = self
            .input
            .palette_id
            .map(|id| {
                palette_for_project(&self.project.project, id)
                    .map_err(|_| PaletteLockError::PaletteUnavailable)?
                    .ok_or(PaletteLockError::PaletteUnavailable)
            })
            .transpose()?;
        let (source, original) = project_files::imported_bytes(folder, self.input.result_id)
            .map_err(|_| PaletteLockError::ArtifactUnavailable)?;
        let decoder = project_files::verified_candidate_decoder(&source, &original)
            .map_err(|_| PaletteLockError::ArtifactUnavailable)?;
        let bytes = if let Some(palette) = &palette {
            lock_png(decoder, palette, cancellation)?
        } else {
            ensure_open(cancellation)?;
            DynamicImage::from_decoder(decoder)
                .map_err(|_| PaletteLockError::ArtifactUnavailable)?;
            original
        };
        ensure_open(cancellation)?;
        let recipe = PaletteLockRecipe {
            input_result_id: source.result_id,
            palette,
        };
        let candidate = project_files::publish_local_result(
            &self.project,
            &source,
            &bytes,
            recipe.to_record(),
            action_id,
        )
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                PaletteLockError::ActionConflict
            } else if cancellation.is_cancelled() {
                PaletteLockError::ProjectRequired
            } else {
                PaletteLockError::WriteFailed
            }
        })?;
        Ok(PaletteLockResult {
            candidate,
            input_result_id: recipe.input_result_id,
            palette: recipe.palette,
        })
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PaletteLockRecipe {
    pub(crate) input_result_id: Uuid,
    // Explicit null records the unlocked operation. Missing is corruption.
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub(crate) palette: Option<Palette>,
}

impl PaletteLockRecipe {
    const OPERATION: &str = "paletteLock";
    const VERSION: &str = PALETTE_LOCK_VERSION;

    pub(crate) fn is_operation(record: &project_files::LocalGeneration) -> bool {
        record.operation == Self::OPERATION
    }

    pub(crate) fn from_record(record: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(record)
            || record.algorithm_version != Self::VERSION
            || record.selection_id.is_some()
            || record.selection_sha256.is_some()
            || record.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(record.parameters)).ok()?;
        if recipe.input_result_id.is_nil()
            || recipe.palette.as_ref().is_some_and(|palette| {
                palette.id.is_nil() || validate_palette(&palette.name, &palette.colors).is_err()
            })
        {
            return None;
        }
        Some(recipe)
    }

    fn to_record(&self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            selection_id: None,
            selection_sha256: None,
            operation: Self::OPERATION.into(),
            parameters: BTreeMap::from([
                (
                    "inputResultId".into(),
                    serde_json::json!(self.input_result_id),
                ),
                ("palette".into(), serde_json::json!(self.palette)),
            ]),
            local_seed: None,
            algorithm_version: Self::VERSION.into(),
        }
    }
}

pub(crate) const PALETTE_LOCK_VERSION: &str = "1";

/// Shared preparation for imported and generated Sources. This is the single
/// owner of the processing budget, exact RGB mapping and lossless RGBA encoding.
pub(crate) fn lock_png(
    decoder: impl ImageDecoder,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<Vec<u8>, PaletteLockError> {
    lock_png_with_changes(decoder, palette, cancellation).map(|(png, _)| png)
}

fn lock_png_with_changes(
    decoder: impl ImageDecoder,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<(Vec<u8>, bool), PaletteLockError> {
    let rgba_bytes =
        if decoder.color_type().bytes_per_pixel() > decoder.color_type().channel_count() {
            8
        } else {
            4
        };
    let (width, height) = decoder.dimensions();
    let pixels = u64::from(width) * u64::from(height);
    check_palette_budget(pixels, rgba_bytes, palette)?;
    ensure_open(cancellation)?;
    let image =
        DynamicImage::from_decoder(decoder).map_err(|_| PaletteLockError::ArtifactUnavailable)?;
    let (constrained, changed) = constrain_colors_with_changes(image, palette, cancellation)?;
    ensure_open(cancellation)?;
    Ok((encode_verified_png(&constrained)?, changed))
}

fn check_palette_budget(
    pixels: u64,
    rgba_bytes: u64,
    palette: &Palette,
) -> Result<(), PaletteLockError> {
    const MAX_COLOR_COMPARISONS: u64 = 256 * 1024 * 1024;
    if pixels.saturating_mul(palette.colors.len() as u64) > MAX_COLOR_COMPARISONS
        || pixels * rgba_bytes > project_files::MAX_PNG_OUTPUT_BYTES
    {
        return Err(PaletteLockError::ProcessingLimit);
    }
    Ok(())
}

pub(crate) fn encode_verified_png(image: &DynamicImage) -> Result<Vec<u8>, PaletteLockError> {
    let mut output = Cursor::new(Vec::new());
    image
        .write_to(&mut output, image::ImageFormat::Png)
        .map_err(|_| PaletteLockError::WriteFailed)?;
    let bytes = output.into_inner();
    if bytes.len() as u64 > project_files::MAX_PNG_BYTES {
        return Err(PaletteLockError::WriteFailed);
    }
    let decoded = DynamicImage::from_decoder(
        project_files::bounded_png_decoder(&bytes).map_err(|_| PaletteLockError::WriteFailed)?,
    )
    .map_err(|_| PaletteLockError::WriteFailed)?;
    if (decoded.width(), decoded.height()) != (image.width(), image.height())
        || decoded.color() != image.color()
        || decoded.as_bytes() != image.as_bytes()
    {
        return Err(PaletteLockError::WriteFailed);
    }
    Ok(bytes)
}

pub struct PaletteLockList {
    project: Arc<OwnedProject>,
}

pub fn prepare_palette_lock_list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<PaletteLockList, PaletteLockError> {
    let project = active_lease(projects, input.project_id).inspect_err(
        |error| tracing::warn!(project_id = %input.project_id, ?error, "Palette lock list failed"),
    )?;
    Ok(PaletteLockList { project })
}

pub fn list_palette_lock_results(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<PaletteLockResult>, PaletteLockError> {
    prepare_palette_lock_list(projects, input)?.run()
}

impl PaletteLockList {
    pub fn run(self) -> Result<Vec<PaletteLockResult>, PaletteLockError> {
        let project = &self.project.project;
        let cancellation = &self.project.cancellation;
        let result = (|| {
            ensure_open(cancellation)?;
            let results = project_files::list_palette_lock_results(&project.folder);
            ensure_open(cancellation)?;
            results.map_err(|_| PaletteLockError::ArtifactUnavailable)
        })();
        result.inspect_err(
            |error| tracing::warn!(project_id = %project.id, ?error, "Palette lock list failed"),
        )
    }
}

pub struct PaletteLockPreview {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_palette_lock_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<PaletteLockPreview, PaletteLockError> {
    Ok(PaletteLockPreview {
        project: active_lease(projects, input.project_id)?,
        input,
    })
}

pub fn palette_lock_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, PaletteLockError> {
    prepare_palette_lock_preview(projects, input)?.run()
}

impl PaletteLockPreview {
    pub fn run(self) -> Result<Vec<u8>, PaletteLockError> {
        let result = (|| {
            let cancellation = &self.project.cancellation;
            ensure_open(cancellation)?;
            let (result, image) = project_files::read_palette_lock_result(
                &self.project.project.folder,
                self.input.result_id,
            )
            .map_err(|_| PaletteLockError::ArtifactUnavailable)?;
            if let Some(palette) = &result.palette {
                verify_membership(&image, palette, cancellation)?;
            }
            ensure_open(cancellation)?;
            project_files::encode_editor_image(image)
                .map_err(|_| PaletteLockError::ArtifactUnavailable)
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Palette lock preview failed"))
    }
}

fn rgb_colors(palette: &Palette) -> Option<Vec<[u8; 3]>> {
    palette
        .colors
        .iter()
        .map(|color| {
            let rgb = u32::from_str_radix(color.get(1..)?, 16).ok()?;
            Some([(rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8])
        })
        .collect()
}

pub(crate) fn verify_membership(
    image: &DynamicImage,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<(), PaletteLockError> {
    let colors = rgb_colors(palette).ok_or(PaletteLockError::ArtifactUnavailable)?;
    match image {
        DynamicImage::ImageRgba8(image) => {
            check_pixels(image.pixels().map(|p| &p.0), colors, cancellation)
        }
        DynamicImage::ImageRgba16(image) => check_pixels(
            image.pixels().map(|p| &p.0),
            colors
                .into_iter()
                .map(|rgb| rgb.map(|v| u16::from(v) * 257)),
            cancellation,
        ),
        _ => Err(PaletteLockError::ArtifactUnavailable),
    }
}

fn check_pixels<'a, T: Copy + Eq + std::hash::Hash + Default + 'a>(
    pixels: impl Iterator<Item = &'a [T; 4]>,
    colors: impl IntoIterator<Item = [T; 3]>,
    cancellation: &CancellationToken,
) -> Result<(), PaletteLockError> {
    let colors: HashSet<_> = colors.into_iter().collect();
    for (index, pixel) in pixels.enumerate() {
        if index % 1024 == 0 {
            ensure_open(cancellation)?;
        }
        if pixel[3] != T::default() && !colors.contains(&[pixel[0], pixel[1], pixel[2]]) {
            return Err(PaletteLockError::ArtifactUnavailable);
        }
    }
    Ok(())
}

// Version 1: nearest squared RGB distance, ties resolved by saved palette order.
// Alpha is never quantized; hidden RGB of fully transparent pixels is untouched.
pub(crate) fn constrain_colors(
    image: DynamicImage,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<DynamicImage, PaletteLockError> {
    constrain_colors_with_changes(image, palette, cancellation).map(|(image, _)| image)
}

fn constrain_colors_with_changes(
    image: DynamicImage,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<(DynamicImage, bool), PaletteLockError> {
    let colors = rgb_colors(palette).ok_or(PaletteLockError::WriteFailed)?;
    let sixteen_bit = image.color().bytes_per_pixel() > image.color().channel_count();
    if sixteen_bit {
        let colors = colors
            .into_iter()
            .map(|rgb| rgb.map(|v| u16::from(v) * 257))
            .collect::<Vec<_>>();
        let mut rgba = image.into_rgba16();
        let changed = map_pixels(rgba.pixels_mut().map(|p| &mut p.0), &colors, cancellation)?;
        Ok((DynamicImage::ImageRgba16(rgba), changed))
    } else {
        let mut rgba = image.into_rgba8();
        let changed = map_pixels(rgba.pixels_mut().map(|p| &mut p.0), &colors, cancellation)?;
        Ok((DynamicImage::ImageRgba8(rgba), changed))
    }
}

fn map_pixels<'a, T: Copy + Into<i64> + Eq + Default + 'a>(
    pixels: impl Iterator<Item = &'a mut [T; 4]>,
    colors: &[[T; 3]],
    cancellation: &CancellationToken,
) -> Result<bool, PaletteLockError> {
    // Check cancellation after at most this many candidate comparisons.
    let chunk = (16_384 / colors.len().max(1)).max(1);
    // Repeated sprite colors share a nearest match for this palette. Collisions
    // replace one entry, and only a full RGB match can reuse it (including u16).
    let mut matches = [None; 256];
    let mut changed = false;
    for (index, pixel) in pixels.enumerate() {
        if index % chunk == 0 {
            ensure_open(cancellation)?;
        }
        if pixel[3] != T::default() {
            let source = [pixel[0], pixel[1], pixel[2]];
            let [r, g, b] = source.map(Into::<i64>::into);
            let slot = &mut matches[((r * 3 + g * 5 + b * 7) & 255) as usize];
            let rgb = match *slot {
                Some((key, value)) if key == source => value,
                _ => {
                    let value = nearest(source, colors).ok_or(PaletteLockError::WriteFailed)?;
                    *slot = Some((source, value));
                    value
                }
            };
            changed |= pixel[..3] != rgb;
            pixel[..3].copy_from_slice(&rgb);
        }
    }
    Ok(changed)
}

fn nearest<T: Copy + Into<i64>>(rgb: [T; 3], colors: &[[T; 3]]) -> Option<[T; 3]> {
    colors.iter().copied().min_by_key(|color| {
        rgb.iter()
            .zip(color)
            .map(|(&a, &b)| {
                let delta = a.into() - b.into();
                delta * delta
            })
            .sum::<i64>()
    })
}

mod color_match;
pub use color_match::ColorFamily;
pub(crate) use color_match::{ColorMatch, count_colors, match_colors};

mod color_variant;
pub use color_variant::*;
pub(crate) use color_variant::{deserialize_seed, parse_seed, recolor};

mod manual_cleanup;
pub use manual_cleanup::*;
