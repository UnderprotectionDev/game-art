//! Local, deterministic preparation of one generated view.

use super::ViewError;
use crate::{
    animations::{
        FOREGROUND_ALPHA, bounds, colors_from_reference, decode, has_separate_silhouettes, shift,
    },
    editing::constrain_colors,
    generation::{ResolvedReference, TargetSize},
    jobs::JobError,
    storage::project_files::encode_editor_image,
    styles::Palette,
};
use image::{DynamicImage, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tokio_util::sync::CancellationToken;

/// Measured on the prepared picture.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewChecks {
    pub size: TargetSize,
    pub colors: usize,
    pub recolored_pixels: usize,
    pub baseline_row: u32,
    pub baseline_shift: i64,
}

/// What a character gives to its views.
pub(super) struct Look {
    pub(super) size: TargetSize,
    pub(super) baseline_row: u32,
    /// The character's own colors.
    pub(super) colors: Palette,
}

fn lowest_row(image: &RgbaImage) -> Option<u32> {
    image
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] >= FOREGROUND_ALPHA)
        .map(|(_, y, _)| y)
        .max()
}

pub(super) fn look(reference: &ResolvedReference) -> Result<Look, ViewError> {
    let image = decode(&reference.bytes).map_err(|_| ViewError::ArtifactUnavailable)?;
    let colors = colors_from_reference(reference).map_err(|error| match error {
        JobError::ClipPaletteRequired => ViewError::CharacterUnsupported,
        _ => ViewError::ArtifactUnavailable,
    })?;
    Ok(Look {
        size: TargetSize {
            width: image.width(),
            height: image.height(),
        },
        baseline_row: lowest_row(&image).ok_or(ViewError::CharacterUnsupported)?,
        colors,
    })
}

/// The answer at the character's size, in the shared colors, with its feet on
/// the character's baseline.
pub(super) fn prepare(
    answer: &[u8],
    look: &Look,
    palette: Option<&Palette>,
    cancellation: &CancellationToken,
) -> Result<(Vec<u8>, ViewChecks), ViewError> {
    let image = decode(answer).map_err(|_| ViewError::ArtifactUnavailable)?;
    // Check the native boundary before resizing, which can erase a thin
    // clipped edge.
    if image.width() != image.height() || !matches!(bounds(&image), Ok(Some(_))) {
        return Err(ViewError::ViewFrameInvalid);
    }
    let TargetSize { width, height } = look.size;
    let pixels = imageops::resize(&image, width, height, imageops::FilterType::Nearest);
    let Ok(Some((_, ground))) = bounds(&pixels) else {
        return Err(ViewError::ViewFrameInvalid);
    };
    if has_separate_silhouettes(&pixels) {
        return Err(ViewError::ViewFrameInvalid);
    }
    let baseline_shift = i64::from(look.baseline_row) - i64::from(ground);
    // The character itself may stand on the last row.
    let pixels = shift(pixels, 0, baseline_shift, 0).ok_or(ViewError::ViewFrameInvalid)?;
    let prepared = constrain_colors(
        DynamicImage::ImageRgba8(pixels.clone()),
        palette.unwrap_or(&look.colors),
        cancellation,
    )
    .map_err(|_| ViewError::ArtifactUnavailable)?
    .into_rgba8();
    let visible = || prepared.pixels().filter(|pixel| pixel[3] > 0);
    let checks = ViewChecks {
        size: look.size,
        colors: visible()
            .map(|pixel| [pixel[0], pixel[1], pixel[2]])
            .collect::<HashSet<_>>()
            .len(),
        recolored_pixels: pixels
            .pixels()
            .zip(prepared.pixels())
            .filter(|(before, after)| before != after)
            .count(),
        baseline_row: lowest_row(&prepared).ok_or(ViewError::ViewFrameInvalid)?,
        baseline_shift,
    };
    let png = encode_editor_image(DynamicImage::ImageRgba8(prepared))
        .map_err(|_| ViewError::ArtifactUnavailable)?;
    Ok((png, checks))
}
