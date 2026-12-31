//! A fainter or smaller copy of a frame.
use super::VfxBox;
use crate::animations::FOREGROUND_ALPHA;
use image::{Rgba, RgbaImage};

/// Shorter runs are dots, not lines.
const LINE_LENGTH: u32 = 3;

pub(super) fn faded(picture: &mut RgbaImage, opacity: u8) {
    for pixel in picture.pixels_mut() {
        let alpha = (u16::from(pixel[3]) * u16::from(opacity) + 50) / 100;
        pixel[3] = u8::try_from(alpha).unwrap_or(u8::MAX);
        if pixel[3] == 0 {
            *pixel = Rgba([0; 4]);
        }
    }
}

/// Where a smaller copy of `size` pixels starts, and the pixel each of its own
/// pixels shows.
fn sampled(size: u32, scale: u8) -> (u32, Vec<u32>) {
    let smaller = ((size * u32::from(scale) + 50) / 100).max(1);
    let shown = (0..smaller)
        .map(|at| (2 * at + 1) * size / (2 * smaller))
        .collect();
    ((size - smaller) / 2, shown)
}

/// Shrinks the drawing around the centre of a picture that keeps its size.
pub(super) fn smaller(picture: &RgbaImage, scale: u8) -> RgbaImage {
    let (width, height) = picture.dimensions();
    let ((left, columns), (top, rows)) = (sampled(width, scale), sampled(height, scale));
    let mut copy = RgbaImage::new(width, height);
    for (y, from_y) in (top..).zip(&rows) {
        for (x, from_x) in (left..).zip(&columns) {
            copy.put_pixel(x, y, *picture.get_pixel(*from_x, *from_y));
        }
    }
    copy
}

/// Whether a pixel is seen against the one beside it. The brighter side of a
/// soft gradient hides it.
fn stands_out(pixel: Rgba<u8>, beside: Option<&Rgba<u8>>) -> bool {
    let Some(beside) = beside else { return true };
    u16::from(beside[3]) * 4 <= u16::from(pixel[3]) * 3
        || (0..3).any(|channel| pixel[channel].abs_diff(beside[channel]) > 48)
}

/// The one-pixel lines a smaller copy breaks.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct BrokenLines {
    pub count: u32,
    /// Around the longest of them, where the break shows best.
    pub longest: Option<VfxBox>,
}

impl BrokenLines {
    fn add(&mut self, line: VfxBox) {
        let length = |line: VfxBox| line.width.max(line.height);
        self.count += 1;
        if self
            .longest
            .is_none_or(|longest| length(line) > length(longest))
        {
            self.longest = Some(line);
        }
    }
}

/// The one-pixel lines that lie on a row or column the smaller copy skips.
pub(super) fn broken_lines(picture: &RgbaImage, scale: u8) -> BrokenLines {
    let (width, height) = picture.dimensions();
    let skipped = |across: u32| {
        let (_, shown) = sampled(across, scale);
        move |at: &u32| shown.binary_search(at).is_err()
    };
    let mut broken = BrokenLines::default();
    let mut look = |across: u32, along: u32, at: &dyn Fn(u32, u32) -> (u32, u32)| {
        let pixel = |line: u32, step: u32| {
            let (x, y) = at(line, step);
            picture.get_pixel_checked(x, y)
        };
        for line in (0..across).filter(skipped(across)) {
            let mut run = 0;
            for step in 0..=along {
                let thin = pixel(line, step).is_some_and(|own| {
                    own[3] >= FOREGROUND_ALPHA
                        && stands_out(*own, line.checked_sub(1).and_then(|side| pixel(side, step)))
                        && stands_out(*own, pixel(line + 1, step))
                });
                if thin {
                    run += 1;
                    continue;
                }
                if run >= LINE_LENGTH {
                    let ((x, y), (width, height)) = (at(line, step - run), at(1, run));
                    broken.add(VfxBox {
                        x,
                        y,
                        width,
                        height,
                    });
                }
                run = 0;
            }
        }
    };
    look(height, width, &|line, step| (step, line));
    look(width, height, &|line, step| (line, step));
    broken
}
