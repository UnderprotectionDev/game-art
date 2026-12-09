use crate::{
    assets::{Candidate, ImportedSourceInput, ProjectAssetsInput},
    projects::{Project, Projects},
    storage::project_files,
    styles::{ListPalettesInput, Palette, list_palettes},
};
use image::DynamicImage;
use serde::{Deserialize, Serialize};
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
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved palette is unavailable")]
    PaletteUnavailable,
    #[error("The saved candidate is unavailable")]
    ArtifactUnavailable,
    #[error("Could not save the palette lock result")]
    WriteFailed,
}

fn active(projects: &Projects, project_id: Uuid) -> Result<&Project, PaletteLockError> {
    projects
        .current()
        .filter(|project| project.id == project_id)
        .ok_or(PaletteLockError::ProjectRequired)
}

pub fn apply_palette_lock(
    projects: &Projects,
    input: ApplyPaletteLockInput,
) -> Result<PaletteLockResult, PaletteLockError> {
    let result = (|| {
        let project = active(projects, input.project_id)?;
        let palette = input
            .palette_id
            .map(|id| {
                list_palettes(
                    projects,
                    ListPalettesInput {
                        project_id: input.project_id,
                    },
                )
                .map_err(|_| PaletteLockError::PaletteUnavailable)?
                .into_iter()
                .find(|palette| palette.id == id)
                .ok_or(PaletteLockError::PaletteUnavailable)
            })
            .transpose()?;
        project_files::apply_palette_lock(&project.folder, input.result_id, palette)
    })();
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

pub fn list_palette_lock_results(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<PaletteLockResult>, PaletteLockError> {
    active(projects, input.project_id)
        .and_then(|project| project_files::list_palette_lock_results(&project.folder).map_err(|_| PaletteLockError::ArtifactUnavailable))
        .inspect_err(|error| tracing::warn!(project_id = %input.project_id, ?error, "Palette lock list failed"))
}

pub fn palette_lock_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, PaletteLockError> {
    active(projects, input.project_id)
        .and_then(|project| project_files::palette_lock_preview(&project.folder, input.result_id).map_err(|_| PaletteLockError::ArtifactUnavailable))
        .inspect_err(|error| tracing::warn!(project_id = %input.project_id, result_id = %input.result_id, ?error, "Palette lock preview failed"))
}

// Version 1: nearest squared RGB distance, ties resolved by saved palette order.
// Alpha is never quantized; hidden RGB of fully transparent pixels is untouched.
pub(crate) fn constrain_colors(image: DynamicImage, palette: &Palette) -> Option<DynamicImage> {
    let colors = palette
        .colors
        .iter()
        .map(|color| {
            let rgb = u32::from_str_radix(color.get(1..)?, 16).ok()?;
            Some([(rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8])
        })
        .collect::<Option<Vec<_>>>()?;
    let sixteen_bit = image.color().bytes_per_pixel() > image.color().channel_count();
    if sixteen_bit {
        let colors = colors
            .iter()
            .map(|rgb| rgb.map(|v| u16::from(v) * 257))
            .collect::<Vec<_>>();
        let mut rgba = image.into_rgba16();
        for pixel in rgba.pixels_mut().filter(|pixel| pixel.0[3] != 0) {
            let rgb = nearest([pixel.0[0], pixel.0[1], pixel.0[2]], &colors)?;
            pixel.0[..3].copy_from_slice(&rgb);
        }
        Some(DynamicImage::ImageRgba16(rgba))
    } else {
        let mut rgba = image.into_rgba8();
        for pixel in rgba.pixels_mut().filter(|pixel| pixel.0[3] != 0) {
            let rgb = nearest([pixel.0[0], pixel.0[1], pixel.0[2]], &colors)?;
            pixel.0[..3].copy_from_slice(&rgb);
        }
        Some(DynamicImage::ImageRgba8(rgba))
    }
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
