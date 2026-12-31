//! What is read from an effect's pixels, and the pictures that show it.
use super::{VfxMeasure, edge::Edge};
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
        measure.touches_edge |= x == 0 || y == 0 || x + 1 == width || y + 1 == height;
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

/// Only the pixels that still hold the background's colour.
pub(super) fn rim(picture: &RgbaImage, edge: &Edge) -> RgbaImage {
    each(
        picture,
        |pixel| {
            if is_rim(edge, pixel) { pixel.0 } else { [0; 4] }
        },
    )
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
