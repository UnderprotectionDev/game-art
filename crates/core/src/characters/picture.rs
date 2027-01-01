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
use std::collections::{HashMap, HashSet};
use tokio_util::sync::CancellationToken;

/// Measured on the prepared picture.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewChecks {
    pub size: TargetSize,
    pub colors: usize,
    pub recolored_pixels: usize,
    pub ground_row: u32,
    pub ground_shift: i64,
}

/// What a character gives to its views.
pub(super) struct Look {
    pub(super) size: TargetSize,
    pub(super) art_height: u32,
    pub(super) ground_row: u32,
    /// The character's own colors.
    pub(super) colors: Palette,
}

pub(super) fn vertical_extent(image: &RgbaImage) -> Option<(u32, u32)> {
    let mut rows = image
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] >= FOREGROUND_ALPHA)
        .map(|(_, y, _)| y);
    let top = rows.next()?;
    Some((top, rows.max().unwrap_or(top)))
}

pub(super) fn look(reference: &ResolvedReference) -> Result<Look, ViewError> {
    let image = decode(&reference.bytes).map_err(|_| ViewError::ArtifactUnavailable)?;
    let colors = colors_from_reference(reference).map_err(|error| match error {
        JobError::ClipPaletteRequired => ViewError::CharacterUnsupported,
        _ => ViewError::ArtifactUnavailable,
    })?;
    let (top, ground_row) = vertical_extent(&image).ok_or(ViewError::CharacterUnsupported)?;
    Ok(Look {
        art_height: ground_row - top + 1,
        size: TargetSize {
            width: image.width(),
            height: image.height(),
        },
        ground_row,
        colors,
    })
}

/// Codex draws on a finer grid than it is asked for, and one sample per pixel
/// can miss a whole line of an emblem. Each pixel takes the shared color that
/// fills most of its cell, on the grid position where the cells mix least.
fn fit(
    image: &RgbaImage,
    size: TargetSize,
    palette: &Palette,
    cancellation: &CancellationToken,
) -> Result<RgbaImage, ViewError> {
    // Cells this small hold no detail to weigh.
    if image.width() < size.width * 2 {
        return Ok(imageops::resize(
            image,
            size.width,
            size.height,
            imageops::FilterType::Nearest,
        ));
    }
    let shared = constrain_colors(
        DynamicImage::ImageRgba8(image.clone()),
        palette,
        cancellation,
    )
    .map_err(|_| ViewError::ArtifactUnavailable)?
    .into_rgba8();
    // Zero stands for a transparent pixel.
    let mut indexes = HashMap::new();
    let classes: Vec<usize> = shared
        .pixels()
        .map(|pixel| {
            if pixel[3] < FOREGROUND_ALPHA {
                return 0;
            }
            let next = indexes.len() + 1;
            *indexes
                .entry([pixel[0], pixel[1], pixel[2]])
                .or_insert(next)
        })
        .collect();
    let mut votes = vec![0_u32; indexes.len() + 1];
    let mut best: Option<(u64, RgbaImage)> = None;
    // Quarters of a cell. The unmoved grid comes first and wins a tie.
    for (row, column) in [0, 1, -1, -2]
        .into_iter()
        .flat_map(|row| [0, 1, -1, -2].map(|column| (row, column)))
    {
        let (mixed, fitted) = sample(
            image,
            &classes,
            size,
            (column, row),
            &mut votes,
            cancellation,
        )?;
        // A moved grid must not push the figure to the border.
        if best
            .as_ref()
            .is_none_or(|(least, _)| mixed < *least && matches!(bounds(&fitted), Ok(Some(_))))
        {
            best = Some((mixed, fitted));
        }
    }
    best.map(|(_, fitted)| fitted)
        .ok_or(ViewError::ViewFrameInvalid)
}

/// One picture and how many source pixels differ from it.
fn sample(
    image: &RgbaImage,
    classes: &[usize],
    size: TargetSize,
    (column, row): (i64, i64),
    votes: &mut [u32],
    cancellation: &CancellationToken,
) -> Result<(u64, RgbaImage), ViewError> {
    let (width, height) = image.dimensions();
    let cell = |index: u32, quarters: i64, length: u32, count: u32| {
        let line = |index: u32| {
            let line =
                (i64::from(index) * 4 + quarters) * i64::from(length) / (i64::from(count) * 4);
            line.clamp(0, i64::from(length)) as u32
        };
        line(index)..line(index + 1)
    };
    let mut fitted = RgbaImage::new(size.width, size.height);
    let mut mixed = 0;
    for y in 0..size.height {
        if cancellation.is_cancelled() {
            return Err(ViewError::ArtifactUnavailable);
        }
        let rows = cell(y, row, height, size.height);
        for x in 0..size.width {
            let columns = cell(x, column, width, size.width);
            let class = |x: u32, y: u32| classes[y as usize * width as usize + x as usize];
            votes.fill(0);
            for y in rows.clone() {
                for x in columns.clone() {
                    votes[class(x, y)] += 1;
                }
            }
            let total: u32 = votes.iter().sum();
            let (winner, count) = if votes[0] * 2 > total {
                (0, votes[0])
            } else {
                (1..votes.len())
                    .map(|index| (index, votes[index]))
                    .rev()
                    .max_by_key(|(_, count)| *count)
                    .unwrap_or((0, 0))
            };
            mixed += u64::from(total - count);
            if winner == 0 {
                continue;
            }
            // A drawn pixel of the winning color, so the review still counts
            // what the palette changed.
            let middle = (
                (columns.start + columns.end) / 2,
                (rows.start + rows.end) / 2,
            );
            let drawn = rows
                .clone()
                .flat_map(|y| columns.clone().map(move |x| (x, y)))
                .filter(|&(x, y)| class(x, y) == winner)
                .min_by_key(|&(x, y)| {
                    (
                        u8::MAX - image.get_pixel(x, y)[3],
                        x.abs_diff(middle.0) + y.abs_diff(middle.1),
                    )
                });
            if let Some((from_x, from_y)) = drawn {
                fitted.put_pixel(x, y, *image.get_pixel(from_x, from_y));
            }
        }
    }
    Ok((mixed, fitted))
}

/// The answer at the character's size, in the shared colors, with its feet on
/// the character's ground row.
pub(super) fn prepare(
    answer: &[u8],
    look: &Look,
    palette: Option<&Palette>,
    cancellation: &CancellationToken,
) -> Result<(Vec<u8>, ViewChecks, u32), ViewError> {
    let image = decode(answer).map_err(|_| ViewError::ArtifactUnavailable)?;
    // Check the native boundary before resizing, which can erase a thin
    // clipped edge.
    if image.width() != image.height() || !matches!(bounds(&image), Ok(Some(_))) {
        return Err(ViewError::ViewFrameInvalid);
    }
    let colors = palette.unwrap_or(&look.colors);
    let pixels = fit(&image, look.size, colors, cancellation)?;
    // The drawing was whole. At a small size a narrow margin can round away.
    let (_, ground) = vertical_extent(&pixels).ok_or(ViewError::ViewFrameInvalid)?;
    if has_separate_silhouettes(&pixels) {
        return Err(ViewError::ViewFrameInvalid);
    }
    let ground_shift = i64::from(look.ground_row) - i64::from(ground);
    // The character itself may stand on the last row.
    let pixels = shift(pixels, 0, ground_shift, 0).ok_or(ViewError::ViewFrameInvalid)?;
    let prepared = constrain_colors(
        DynamicImage::ImageRgba8(pixels.clone()),
        colors,
        cancellation,
    )
    .map_err(|_| ViewError::ArtifactUnavailable)?
    .into_rgba8();
    let visible = || prepared.pixels().filter(|pixel| pixel[3] > 0);
    let (top, ground_row) = vertical_extent(&prepared).ok_or(ViewError::ViewFrameInvalid)?;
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
        ground_row,
        ground_shift,
    };
    let png = encode_editor_image(DynamicImage::ImageRgba8(prepared))
        .map_err(|_| ViewError::ArtifactUnavailable)?;
    Ok((png, checks, ground_row - top + 1))
}
