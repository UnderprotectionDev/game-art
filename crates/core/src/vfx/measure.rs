//! What is read from an effect's pixels, and the pictures that show it.
use super::{VfxBox, VfxMeasure, edge::Edge, sheet::HAZE_ALPHA};
use crate::animations::FOREGROUND_ALPHA;
use image::{Rgba, RgbaImage};

/// What every frame shows. What an edit did to it is added by the edit.
pub(super) fn measure(picture: &RgbaImage, edge: Option<&Edge>) -> VfxMeasure {
    let (width, height) = picture.dimensions();
    let mut measure = VfxMeasure::default();
    for (x, y, pixel) in picture.enumerate_pixels() {
        let alpha = pixel[3];
        if alpha == 0 {
            continue;
        }
        measure.visible += 1;
        measure.soft += u32::from(alpha != u8::MAX);
        measure.cutoff_erases += u32::from(alpha < FOREGROUND_ALPHA);
        measure.rim += u32::from(edge.is_some_and(|edge| is_rim(edge, pixel)));
        measure.touches_edge |=
            alpha > HAZE_ALPHA && (x == 0 || y == 0 || x + 1 == width || y + 1 == height);
    }
    measure
}

fn is_rim(edge: &Edge, pixel: &Rgba<u8>) -> bool {
    pixel[3] != 0 && edge.is_rim([pixel[0], pixel[1], pixel[2]])
}

fn each(picture: &RgbaImage, show: impl Fn(&Rgba<u8>) -> [u8; 4]) -> RgbaImage {
    let mut shown = picture.clone();
    for pixel in shown.pixels_mut() {
        *pixel = Rgba(show(pixel));
    }
    shown
}

/// The light one frame adds or takes from another, and the light it holds.
fn light(a: &RgbaImage, b: &RgbaImage) -> (u64, u64) {
    let (mut changed, mut held) = (0, 0);
    for (a, b) in a.pixels().zip(b.pixels()) {
        let lit = |pixel: &Rgba<u8>, channel: usize| {
            u64::from(pixel[3])
                * if channel == 3 {
                    255
                } else {
                    pixel[channel].into()
                }
        };
        for channel in 0..4 {
            changed += lit(a, channel).abs_diff(lit(b, channel));
            held += lit(b, channel);
        }
    }
    (changed, held)
}

/// Whether the loop point changes the picture clearly more than any step
/// inside the effect does. A glow has no body to follow, so this compares
/// colour and strength instead of position.
pub(super) fn loop_jump(frames: &[RgbaImage]) -> Option<bool> {
    let [first, .., last] = frames else {
        return None;
    };
    let (at_loop, held) = light(last, first);
    let inside = frames
        .windows(2)
        .map(|pair| light(&pair[0], &pair[1]).0)
        .max()?;
    Some(at_loop * 2 > inside * 3 && at_loop * 10 > held)
}

/// Only the pixels that still hold the background's colour.
pub(super) fn rim(picture: &RgbaImage, edge: &Edge) -> RgbaImage {
    each(
        picture,
        |pixel| {
            if is_rim(edge, pixel) { pixel.0 } else { [0; 4] }
        },
    )
}

/// How many rows from its top show where the rim is.
const RIM_BOX_ROWS: u32 = 6;

/// Around the top rows of a rim picture. None without a rim.
pub(super) fn rim_box(rim: &RgbaImage) -> Option<VfxBox> {
    let mut held = rim
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] != 0)
        .map(|(x, y, _)| (x, y));
    let (first, top) = held.next()?;
    let height = RIM_BOX_ROWS.min(rim.height() - top);
    let (left, right) = held
        .take_while(|(_, y)| *y < top + height)
        .fold((first, first), |(left, right), (x, _)| {
            (left.min(x), right.max(x))
        });
    Some(VfxBox {
        x: left,
        y: top,
        width: right - left + 1,
        height,
    })
}

pub(super) fn alpha(picture: &RgbaImage) -> RgbaImage {
    each(picture, |pixel| [pixel[3], pixel[3], pixel[3], u8::MAX])
}

/// Every pixel fully solid or fully clear.
pub(super) fn cutoff(picture: &RgbaImage) -> RgbaImage {
    each(picture, |pixel| {
        if pixel[3] < FOREGROUND_ALPHA {
            [0; 4]
        } else {
            [pixel[0], pixel[1], pixel[2], u8::MAX]
        }
    })
}
