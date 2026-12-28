//! Protect a thin, dark silhouette contour from the area color vote.
use super::source_palette::{Cancelled, SourcePalette, distance_squared, oklab};
use image::{ImageBuffer, Rgba};
use tokio_util::sync::CancellationToken;

type Rgba16Image = ImageBuffer<Rgba<u16>, Vec<u16>>;
type Rgb = [u16; 3];

const DARK: u32 = 56 * 257;
const HIGHLIGHT: u32 = 112 * 257;
const MIN_CONTRAST: u64 = 24 * 257;
/// Largest OKLab distance at which a neighbor still shows the same color.
const SAME_COLOR: f32 = 0.16;

fn luma([r, g, b]: Rgb) -> u32 {
    (54 * u32::from(r) + 183 * u32::from(g) + 19 * u32::from(b)) / 256
}

fn rgb(pixel: Rgba<u16>) -> Rgb {
    [pixel[0], pixel[1], pixel[2]]
}

#[derive(Clone, Copy, Default)]
struct Contour {
    count: u64,
    dark: u64,
    ink: [u64; 3],
}

impl Contour {
    fn add(&mut self, other: Self) {
        self.count += other.count;
        self.dark += other.dark;
        for (sum, channel) in self.ink.iter_mut().zip(other.ink) {
            *sum += channel;
        }
    }

    fn dark_color(self) -> Option<Rgb> {
        (self.dark > 0 && self.dark * 5 >= self.count * 4)
            .then(|| self.ink.map(|channel| (channel / self.dark) as u16))
    }
}

fn neighbors(x: u32, y: u32) -> [(u32, u32); 4] {
    [
        (x.wrapping_sub(1), y),
        (x + 1, y),
        (x, y.wrapping_sub(1)),
        (x, y + 1),
    ]
}

fn is_interior(source: &Rgba16Image, x: u32, y: u32, cutoff: u16) -> bool {
    neighbors(x, y).into_iter().all(|(nx, ny)| {
        source
            .get_pixel_checked(nx, ny)
            .is_some_and(|pixel| pixel[3] >= cutoff)
    })
}

/// Whether the color of this edge pixel stays visible beside it once the pixel
/// becomes outline. A boot or a barrel one cell wide has no such neighbor.
fn color_survives(before: &Rgba16Image, x: u32, y: u32, cutoff: u16) -> bool {
    let color = oklab(rgb(*before.get_pixel(x, y)));
    let opaque = |x: u32, y: u32| {
        before
            .get_pixel_checked(x, y)
            .filter(|pixel| pixel[3] >= cutoff)
    };
    (0..9).filter(|&index| index != 4).any(|index| {
        let (nx, ny) = (
            (x + index % 3).wrapping_sub(1),
            (y + index / 3).wrapping_sub(1),
        );
        opaque(nx, ny).is_some_and(|&pixel| {
            distance_squared(oklab(rgb(pixel)), color) <= SAME_COLOR * SAME_COLOR
        }) && neighbors(nx, ny)
            .into_iter()
            .all(|(x, y)| opaque(x, y).is_some())
    })
}

pub(super) struct SourceOutline {
    cells: Vec<Contour>,
}

pub(super) fn prepare_outline(
    source: &Rgba16Image,
    palette: &mut SourcePalette,
    (width, height): (u32, u32),
    scale: f64,
    (ox, oy): (f64, f64),
    cutoff: u16,
    token: &CancellationToken,
) -> Result<Option<SourceOutline>, Cancelled> {
    let cell_index = |x: u32, y: u32| (y * width + x) as usize;
    let mut cells = vec![Contour::default(); (width * height) as usize];
    let mut contour = Contour::default();
    let (mut interior_luma, mut interior_count) = (0_u64, 0_u64);
    let mut has_contour_color = false;

    for (y, row) in source.enumerate_rows() {
        if token.is_cancelled() {
            return Err(Cancelled);
        }
        let dst_y = ((f64::from(y) + 0.5) * scale + oy).floor() as i32;
        for (x, _, &pixel) in row {
            if pixel[3] < cutoff {
                continue;
            }
            let color = rgb(pixel);
            let brightness = luma(color);
            if is_interior(source, x, y, cutoff) {
                interior_count += 1;
                interior_luma += u64::from(brightness);
                continue;
            }
            let dark = brightness <= DARK;
            has_contour_color |= dark && palette.contains(color);
            let sample = Contour {
                count: 1,
                dark: u64::from(dark),
                ink: if dark { color.map(u64::from) } else { [0; 3] },
            };
            contour.add(sample);
            let dst_x = ((f64::from(x) + 0.5) * scale + ox).floor() as i32;
            let (dst_x, dst_y) = (dst_x as u32, dst_y as u32);
            if dst_x < width && dst_y < height {
                cells[cell_index(dst_x, dst_y)].add(sample);
            }
        }
    }
    let Some(ink) = contour.dark_color() else {
        return Ok(None);
    };
    if interior_count == 0 || interior_luma < (u64::from(luma(ink)) + MIN_CONTRAST) * interior_count
    {
        return Ok(None);
    }
    if !has_contour_color && let Some(color) = closest_contour_color(source, ink, cutoff, token)? {
        palette.reserve(color);
    }
    Ok(Some(SourceOutline { cells }))
}

/// Match the mean with an actual contour pixel. Equal distances use RGB order.
fn closest_contour_color(
    source: &Rgba16Image,
    ink: Rgb,
    cutoff: u16,
    token: &CancellationToken,
) -> Result<Option<Rgb>, Cancelled> {
    let mut best: Option<(u64, Rgb)> = None;
    for (y, row) in source.enumerate_rows() {
        if token.is_cancelled() {
            return Err(Cancelled);
        }
        for (x, _, &pixel) in row {
            let color = rgb(pixel);
            if pixel[3] >= cutoff && luma(color) <= DARK && !is_interior(source, x, y, cutoff) {
                let distance = color
                    .into_iter()
                    .zip(ink)
                    .map(|(a, b)| u64::from(a.abs_diff(b)).pow(2))
                    .sum();
                let candidate = (distance, color);
                best = Some(best.map_or(candidate, |current| current.min(candidate)));
            }
        }
    }
    Ok(best.map(|(_, color)| color))
}

pub(super) fn protect_outline(
    outline: SourceOutline,
    output: &mut Rgba16Image,
    palette: &SourcePalette,
    cutoff: u16,
) {
    let (width, height) = output.dimensions();
    let cell_index = |x: u32, y: u32| (y * width + x) as usize;
    let before = output.clone();
    for y in 0..height {
        for x in 0..width {
            let pixel = *before.get_pixel(x, y);
            let brightness = luma(rgb(pixel));
            if pixel[3] < cutoff || brightness <= DARK {
                continue;
            }
            let mut evidence = outline.cells[cell_index(x, y)];
            let adjacent = neighbors(x, y);
            let outside = adjacent.map(|(nx, ny)| {
                before
                    .get_pixel_checked(nx, ny)
                    .is_none_or(|p| p[3] < cutoff)
            });
            if !outside.iter().any(|&outside| outside)
                || brightness >= HIGHLIGHT && (outside[0] && outside[1] || outside[2] && outside[3])
            {
                // A strand one pixel across cannot hold both its bright fill
                // and an outline. Keep the fill chosen by the regular vote.
                continue;
            }
            if !color_survives(&before, x, y, cutoff) {
                continue;
            }
            for ((nx, ny), outside) in adjacent.into_iter().zip(outside) {
                if outside && nx < width && ny < height {
                    // Coverage may move a thin contour into the discarded
                    // side of a neighboring cell.
                    evidence.add(outline.cells[cell_index(nx, ny)]);
                }
            }
            if let Some(color) = evidence.dark_color()
                && let Some([r, g, b]) =
                    palette.nearest_matching(color, |color| luma(color) <= DARK)
            {
                output.put_pixel(x, y, Rgba([r, g, b, pixel[3]]));
            }
        }
    }
}
