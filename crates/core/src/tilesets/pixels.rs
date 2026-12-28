//! Pixel helpers shared by platform tiles and textures: least visible cuts and
//! resampling that never mixes the background into the art.

use super::TilesetError;
use crate::generation::ArtType;
use image::{Rgba, RgbaImage, imageops};
use tokio_util::sync::CancellationToken;

pub(super) const CLEAR: Rgba<u8> = Rgba([0, 0, 0, 0]);
pub(super) const VISIBLE_ALPHA: u8 = 128;

/// A silhouette step is worse than any colour step.
const SILHOUETTE_COST: u32 = 3 * 255;

pub(super) fn check(cancellation: &CancellationToken) -> Result<(), TilesetError> {
    if cancellation.is_cancelled() {
        Err(TilesetError::Cancelled)
    } else {
        Ok(())
    }
}

/// How visible it is when `a` stands where `b` was expected.
pub(super) fn difference(a: Rgba<u8>, b: Rgba<u8>) -> u32 {
    match (a[3] >= VISIBLE_ALPHA, b[3] >= VISIBLE_ALPHA) {
        (false, false) => 0,
        (true, true) => (0..3)
            .map(|channel| u32::from(a[channel].abs_diff(b[channel])))
            .sum(),
        _ => SILHOUETTE_COST,
    }
}

pub(super) fn transpose(image: &RgbaImage) -> RgbaImage {
    RgbaImage::from_fn(image.height(), image.width(), |x, y| *image.get_pixel(y, x))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Side {
    Left,
    Right,
    Top,
    Bottom,
}

/// Turn `image` so that `side` is on the left. Rows keep their reading order.
pub(super) fn face_left(image: &RgbaImage, side: Side) -> RgbaImage {
    match side {
        Side::Left => image.clone(),
        Side::Right => imageops::flip_horizontal(image),
        Side::Top => transpose(image),
        Side::Bottom => imageops::flip_horizontal(&transpose(image)),
    }
}

/// Undo [`face_left`].
pub(super) fn face_back(image: &RgbaImage, side: Side) -> RgbaImage {
    match side {
        Side::Left | Side::Right | Side::Top => face_left(image, side),
        Side::Bottom => transpose(&imageops::flip_horizontal(image)),
    }
}

/// How deep a cover reaches at the first and last row. `None` lets the cut
/// choose. Two pictures that share a row must be cut at the same depth there.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Ends {
    pub first: Option<u32>,
    pub last: Option<u32>,
}

/// How well two pictures met.
pub(super) struct Cut {
    pub cost: u64,
    /// Longest run of rows where only one of them is visible at the cut. This is
    /// the height of the step in the outline.
    pub outline_step: u32,
}

/// Lay `cover` over the left columns of `base` along the least visible cut. The first column is always `cover`, the column after
/// it always `base`. Pixel art keeps whole pixels from one side; HD fades over a
/// few pixels, since a wider fade shows both pictures at once.
pub(super) fn cover_left(
    base: &mut RgbaImage,
    cover: &RgbaImage,
    ends: Ends,
    art_type: ArtType,
) -> Cut {
    let (width, height) = cover.dimensions();
    if width == 0 || height == 0 {
        return Cut {
            cost: 0,
            outline_step: 0,
        };
    }
    let (depths, cost) = cut(base, cover, ends);
    let (mut outline_step, mut run) = (0, 0);
    for (y, &depth) in (0..height).zip(&depths) {
        let visible = |image: &RgbaImage| image.get_pixel(depth - 1, y)[3] >= VISIBLE_ALPHA;
        run = if visible(base) == visible(cover) {
            0
        } else {
            run + 1
        };
        outline_step = outline_step.max(run);
    }
    let fade = match art_type {
        ArtType::PixelArt => 0,
        ArtType::Hd => (width / 4).clamp(1, 4),
    };
    for (y, &depth) in (0..height).zip(&depths) {
        // A fixed end lies on a line that other tiles repeat, so the fade stays
        // inside the cover there.
        let fixed = (y == 0 && ends.first.is_some()) || (y + 1 == height && ends.last.is_some());
        let fade = if fixed { fade.min(depth - 1) } else { fade };
        for x in 0..width {
            let from_edge = i64::from(depth) - i64::from(x);
            let pixel = if x == 0 || from_edge > i64::from(fade) {
                *cover.get_pixel(x, y)
            } else if from_edge <= -i64::from(fade) {
                continue;
            } else {
                let share = (from_edge + i64::from(fade)) as u32;
                mix(
                    *cover.get_pixel(x, y),
                    *base.get_pixel(x, y),
                    share,
                    (2 * fade).max(1),
                )
            };
            base.put_pixel(x, y, pixel);
        }
    }
    Cut { cost, outline_step }
}

/// A texture moved by `across` and `down` inside its tile. The `sides` keep the
/// original pixels, joined to the moved art within `band`.
pub(super) fn move_middle(
    original: &RgbaImage,
    (across, down): (u32, u32),
    sides: &[Side],
    band: u32,
    art_type: ArtType,
) -> RgbaImage {
    let size = original.width();
    // The first and last lines are equal, so the art repeats one line early.
    let period = size - 1;
    let mut image = RgbaImage::from_fn(size, size, |x, y| {
        let y = if down == 0 { y } else { (y + down) % period };
        *original.get_pixel((x + across) % period, y)
    });
    for &side in sides {
        let edge = face_left(original, side);
        let edge = imageops::crop_imm(&edge, 0, 0, band, size).to_image();
        let mut turned = face_left(&image, side);
        cover_left(&mut turned, &edge, Ends::default(), art_type);
        image = face_back(&turned, side);
    }
    image
}

/// `share` parts of `a` in `whole`, weighted by alpha.
fn mix(a: Rgba<u8>, b: Rgba<u8>, share: u32, whole: u32) -> Rgba<u8> {
    let share = share.min(whole);
    let (near, far) = (u32::from(a[3]) * share, u32::from(b[3]) * (whole - share));
    let alpha = near + far;
    if alpha == 0 {
        return CLEAR;
    }
    let mut pixel = [0; 4];
    for channel in 0..3 {
        let sum = u32::from(a[channel]) * near + u32::from(b[channel]) * far;
        pixel[channel] = ((sum + alpha / 2) / alpha) as u8;
    }
    pixel[3] = ((alpha + whole / 2) / whole) as u8;
    if pixel[3] == 0 { CLEAR } else { Rgba(pixel) }
}

/// Least cost path from the first row to the last. A depth of `d` shows `d`
/// cover pixels, and depths of neighbouring rows differ by at most one.
fn cut(base: &RgbaImage, cover: &RgbaImage, ends: Ends) -> (Vec<u32>, u64) {
    const BLOCKED: u64 = u64::MAX / 4;
    let (width, height) = cover.dimensions();
    let options = width as usize;
    let allowed = |end: Option<u32>, index: usize| {
        end.is_none_or(|depth| depth.clamp(1, width) as usize == index + 1)
    };
    let step = |index: usize, y: u32| {
        // Both sides of the cut would be neighbours that never met.
        let before = difference(
            *cover.get_pixel(index as u32, y),
            *base.get_pixel(index as u32, y),
        );
        let after = (index + 1 < options).then(|| {
            difference(
                *cover.get_pixel(index as u32 + 1, y),
                *base.get_pixel(index as u32 + 1, y),
            )
        });
        u64::from(before + after.unwrap_or(before))
    };
    let mut costs = (0..options)
        .map(|index| {
            if allowed(ends.first, index) {
                step(index, 0)
            } else {
                BLOCKED
            }
        })
        .collect::<Vec<_>>();
    let mut came_from = Vec::with_capacity(height as usize);
    for y in 1..height {
        let mut next = Vec::with_capacity(options);
        let mut from = Vec::with_capacity(options);
        for index in 0..options {
            let reachable = index.saturating_sub(1)..=(index + 1).min(options - 1);
            let best = reachable
                .min_by_key(|&previous| (costs[previous], previous.abs_diff(index)))
                .unwrap_or(index);
            next.push((costs[best] + step(index, y)).min(BLOCKED));
            from.push(best);
        }
        costs = next;
        came_from.push(from);
    }
    let end = (0..options)
        .filter(|&index| allowed(ends.last, index))
        .min_by_key(|&index| costs[index])
        .unwrap_or(0);
    let mut depths = vec![end as u32 + 1];
    let mut index = end;
    for from in came_from.iter().rev() {
        index = from[index];
        depths.push(index as u32 + 1);
    }
    depths.reverse();
    (depths, costs[end])
}

/// Resample `area` of `source` (x, y, width, height) to `width` by `height`.
/// Pixel art takes one real source colour per pixel. HD averages, weighted by
/// alpha.
pub(super) fn resample(
    source: &RgbaImage,
    [left, top, area_width, area_height]: [f64; 4],
    (width, height): (u32, u32),
    art_type: ArtType,
    cancellation: &CancellationToken,
) -> Result<RgbaImage, TilesetError> {
    let mut image = RgbaImage::new(width, height);
    let step = (
        area_width / f64::from(width),
        area_height / f64::from(height),
    );
    // The middle of the block, where generated pixel art has settled colours.
    let inset = match art_type {
        ArtType::PixelArt => 0.2,
        ArtType::Hd => 0.0,
    };
    let span = |start: f64, step: f64, index: u32, limit: u32| {
        let first = (start + step * (f64::from(index) + inset)).floor().max(0.0) as u32;
        let last = (start + step * (f64::from(index) + 1.0 - inset)).ceil() as u32;
        let first = first.min(limit - 1);
        first..last.clamp(first + 1, limit)
    };
    for y in 0..height {
        check(cancellation)?;
        let rows = span(top, step.1, y, source.height());
        for x in 0..width {
            let columns = span(left, step.0, x, source.width());
            let block = || {
                rows.clone()
                    .flat_map(|y| columns.clone().map(move |x| (x, y)))
                    .map(|(x, y)| *source.get_pixel(x, y))
            };
            image.put_pixel(x, y, average(block, art_type));
        }
    }
    Ok(image)
}

/// Width in source pixels of one drawn pixel of generated pixel art: the most
/// common distance between two colour edges. Generated art has no exact grid, so
/// this is a scale, not a phase. `None` when there are too few edges to tell.
pub(super) fn drawn_pixel(source: &RgbaImage) -> Option<f64> {
    const LONGEST: usize = 40;
    const EDGE: u32 = 24;
    let mut runs = [0_u32; LONGEST];
    for image in [source, &transpose(source)] {
        for y in (0..image.height()).step_by(3) {
            let step = |x: u32| difference(*image.get_pixel(x - 1, y), *image.get_pixel(x, y));
            let mut last = None;
            for x in 2..image.width().saturating_sub(1) {
                let here = step(x);
                let is_edge = here > EDGE && here >= step(x - 1) && here > step(x + 1);
                if is_edge
                    && let Some(run) = last.replace(x).map(|last| (x - last) as usize)
                    && (3..LONGEST).contains(&run)
                {
                    runs[run] += 1;
                }
            }
        }
    }
    if runs.iter().sum::<u32>() < 200 {
        return None;
    }
    let mode = (4..LONGEST - 1).max_by_key(|&run| (runs[run], LONGEST - run))?;
    let near = mode - 1..=mode + 1;
    let count = near.clone().map(|run| runs[run]).sum::<u32>();
    let length = near.map(|run| run as u32 * runs[run]).sum::<u32>();
    Some(f64::from(length) / f64::from(count.max(1)))
}

fn average<I: Iterator<Item = Rgba<u8>>>(block: impl Fn() -> I, art_type: ArtType) -> Rgba<u8> {
    let (mut sums, mut alpha, mut count) = ([0_u64; 3], 0_u64, 0_u64);
    for pixel in block() {
        for channel in 0..3 {
            sums[channel] += u64::from(pixel[channel]) * u64::from(pixel[3]);
        }
        alpha += u64::from(pixel[3]);
        count += 1;
    }
    if alpha == 0 || count == 0 {
        return CLEAR;
    }
    let mean = sums.map(|sum| ((sum + alpha / 2) / alpha) as u8);
    let mean_alpha = ((alpha + count / 2) / count) as u8;
    let mean = Rgba([mean[0], mean[1], mean[2], 255]);
    match art_type {
        ArtType::Hd if mean_alpha == 0 => CLEAR,
        ArtType::Hd => Rgba([mean[0], mean[1], mean[2], mean_alpha]),
        ArtType::PixelArt if mean_alpha < VISIBLE_ALPHA => CLEAR,
        ArtType::PixelArt => block()
            .filter(|pixel| pixel[3] >= VISIBLE_ALPHA)
            .min_by_key(|&pixel| difference(pixel, mean))
            .map_or(mean, |pixel| Rgba([pixel[0], pixel[1], pixel[2], 255])),
    }
}
