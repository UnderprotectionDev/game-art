//! The frames of an effect sheet: its background removed and every level of
//! alpha kept.
use crate::storage::project_files::bounded_png_decoder;
use image::{DynamicImage, Rgba, RgbaImage, imageops};
use std::collections::HashMap;

/// Most of the border must stay this close to one colour, per channel.
const FLAT_BORDER: u8 = 8;
/// RGB distance within which a pixel is a mix of the background and an own
/// colour.
const MIX_ERROR: f64 = 12.0;
/// RGB distance from the background at which an unknown colour is solid.
const SOLID_DISTANCE: f64 = 140.0;
/// A pixel this close to solid is solid.
const SOLID_ALPHA: f64 = 0.95;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SheetError {
    Unreadable,
    /// An opaque picture without one flat colour around the effect.
    BackgroundUnclear,
    EmptyFrame,
    /// The effect is taller than a cell.
    CutArt,
}

#[allow(dead_code, reason = "The edge colour and scale edits read all of it")]
pub(crate) struct PreparedSheet {
    /// Side of one frame.
    pub size: u32,
    /// Background removed, alpha kept.
    pub frames: Vec<RgbaImage>,
    /// The same cells of the untouched image.
    pub source_cells: Vec<RgbaImage>,
    pub source_size: (u32, u32),
    /// The removed background colour.
    pub background: Option<[u8; 3]>,
}

/// `own_colours` are those of the sent parts. They tell a soft glow from a
/// solid colour in an opaque picture.
pub(crate) fn prepare_sheet(
    png: &[u8],
    frames: u8,
    size: u32,
    own_colours: &[[u8; 3]],
) -> Result<PreparedSheet, SheetError> {
    let source = bounded_png_decoder(png)
        .ok()
        .and_then(|decoder| DynamicImage::from_decoder(decoder).ok())
        .ok_or(SheetError::Unreadable)?
        .into_rgba8();
    let mut art = source.clone();
    let background = if source.pixels().all(|pixel| pixel[3] == 255) {
        let key = Background::of(&source).ok_or(SheetError::BackgroundUnclear)?;
        key.remove(&mut art, own_colours);
        Some(key.colour)
    } else {
        for pixel in art.pixels_mut().filter(|pixel| pixel[3] == 0) {
            *pixel = Rgba([0; 4]);
        }
        None
    };
    let cells = Cells::around(&art, frames.into())?;
    let frames = cells.cut(&art, size);
    if frames
        .iter()
        .any(|frame| frame.pixels().all(|pixel| pixel[3] == 0))
    {
        return Err(SheetError::EmptyFrame);
    }
    Ok(PreparedSheet {
        size,
        frames,
        source_cells: cells.cut(&source, size),
        source_size: source.dimensions(),
        background,
    })
}

/// Square cells side by side, in the rows that hold the effect.
struct Cells {
    count: u32,
    side: u32,
    /// Above the picture when it is lower than a cell.
    top: i64,
}

impl Cells {
    fn around(art: &RgbaImage, count: u32) -> Result<Self, SheetError> {
        let (width, height) = art.dimensions();
        let side = width / count;
        let mut rows = art
            .enumerate_rows()
            .filter(|(_, row)| row.clone().any(|(_, _, pixel)| pixel[3] != 0))
            .map(|(y, _)| y);
        let first = rows.next().ok_or(SheetError::EmptyFrame)?;
        let last = rows.last().unwrap_or(first);
        if last - first >= side {
            return Err(SheetError::CutArt);
        }
        let room = i64::from(height) - i64::from(side);
        let top = if room < 0 {
            room / 2
        } else {
            (i64::from(first + last + 1) / 2 - i64::from(side / 2)).clamp(0, room)
        };
        Ok(Self { count, side, top })
    }

    fn cut(&self, image: &RgbaImage, size: u32) -> Vec<RgbaImage> {
        (0..self.count)
            .map(|index| {
                let left = i64::from(index) * i64::from(image.width()) / i64::from(self.count);
                let mut cell = RgbaImage::new(self.side, self.side);
                imageops::replace(&mut cell, image, -left, -self.top);
                imageops::resize(&cell, size, size, imageops::FilterType::Nearest)
            })
            .collect()
    }
}

struct Background {
    colour: [u8; 3],
    /// How far its own pixels stray from it, per channel.
    noise: u8,
}

impl Background {
    /// The effect may touch a tenth of the border.
    fn of(image: &RgbaImage) -> Option<Self> {
        let (width, height) = image.dimensions();
        let border: Vec<_> = (0..width)
            .flat_map(|x| [(x, 0), (x, height - 1)])
            .chain((0..height).flat_map(|y| [(0, y), (width - 1, y)]))
            .map(|(x, y)| rgb(image.get_pixel(x, y)))
            .collect();
        let mut counts: HashMap<[u8; 3], usize> = HashMap::new();
        for colour in &border {
            *counts.entry(*colour).or_default() += 1;
        }
        let (colour, _) = counts
            .into_iter()
            .max_by_key(|(colour, count)| (*count, *colour))?;
        let mut strays: Vec<_> = border.iter().map(|pixel| stray(*pixel, colour)).collect();
        strays.sort_unstable();
        let noise = strays[(strays.len() - 1) * 9 / 10];
        (noise <= FLAT_BORDER).then(|| Self {
            colour,
            // The border shows only some of the noise.
            noise: noise * 2,
        })
    }

    fn remove(&self, image: &mut RgbaImage, own_colours: &[[u8; 3]]) {
        let mut counts: HashMap<[u8; 3], usize> = HashMap::new();
        for pixel in image.pixels() {
            *counts.entry(rgb(pixel)).or_default() += 1;
        }
        let farthest = counts
            .keys()
            .map(|colour| length(self.toward(*colour)))
            .fold(0.0, f64::max);
        let solid = SOLID_DISTANCE.min(farthest * 2.0 / 3.0);
        let drawn = distinct(
            counts
                .iter()
                .filter(|(colour, _)| length(self.toward(**colour)) >= solid)
                .map(|(colour, count)| (*colour, *count)),
        );
        let known = distinct(own_colours.iter().map(|colour| (*colour, 1)));
        let clean: HashMap<_, _> = counts
            .into_keys()
            .map(|colour| (colour, self.unmix(colour, &known, &drawn, solid)))
            .collect();
        for pixel in image.pixels_mut() {
            *pixel = clean[&rgb(pixel)];
        }
    }

    fn toward(&self, colour: [u8; 3]) -> [f64; 3] {
        std::array::from_fn(|at| f64::from(colour[at]) - f64::from(self.colour[at]))
    }

    /// The colour and alpha that give `seen` over this background again.
    fn unmix(&self, seen: [u8; 3], known: &[[u8; 3]], drawn: &[[u8; 3]], solid: f64) -> Rgba<u8> {
        if stray(seen, self.colour) <= self.noise {
            return Rgba([0; 4]);
        }
        let offset = self.toward(seen);
        let share = match self.nearest_mix(offset, known) {
            Some((share, error)) if error <= MIX_ERROR => share,
            _ if length(offset) >= solid => 1.0,
            _ => self.nearest_mix(offset, drawn).map_or(1.0, |mix| mix.0),
        };
        if share >= SOLID_ALPHA {
            return Rgba([seen[0], seen[1], seen[2], 255]);
        }
        // Below this alpha no colour could give `seen`.
        let least = (0..3)
            .map(|at| {
                let key = f64::from(self.colour[at]);
                let room = if offset[at] > 0.0 { 255.0 - key } else { key };
                if offset[at] == 0.0 {
                    0.0
                } else {
                    offset[at].abs() / room
                }
            })
            .fold(0.0, f64::max);
        #[allow(
            clippy::cast_possible_truncation,
            clippy::cast_sign_loss,
            reason = "Clamped to a byte"
        )]
        let byte = |value: f64| value.clamp(0.0, 255.0) as u8;
        let alpha = byte(
            (share * 255.0)
                .round()
                .max((least * 255.0 - 1e-9).ceil())
                .max(1.0),
        );
        let [red, green, blue] = std::array::from_fn(|at| {
            byte((f64::from(self.colour[at]) + offset[at] * 255.0 / f64::from(alpha)).round())
        });
        Rgba([red, green, blue, alpha])
    }

    /// How much of the nearest own colour a pixel holds, and the RGB distance
    /// that mix misses it by. Of equally near ones the most solid counts.
    fn nearest_mix(&self, offset: [f64; 3], own: &[[u8; 3]]) -> Option<(f64, f64)> {
        let mixes: Vec<_> = own
            .iter()
            .map(|colour| self.toward(*colour))
            .filter(|own| length(*own) > 0.0)
            .map(|own| {
                let share = ((0..3).map(|at| own[at] * offset[at]).sum::<f64>()
                    / length(own).powi(2))
                .clamp(0.0, 1.0);
                let error = length(std::array::from_fn(|at| offset[at] - share * own[at]));
                (share, error)
            })
            .collect();
        let least = mixes.iter().map(|mix| mix.1).min_by(f64::total_cmp)?;
        mixes
            .into_iter()
            .filter(|mix| mix.1 <= least + 1.0)
            .max_by(|a, b| a.0.total_cmp(&b.0))
    }
}

fn rgb(pixel: &Rgba<u8>) -> [u8; 3] {
    [pixel[0], pixel[1], pixel[2]]
}

fn stray(colour: [u8; 3], from: [u8; 3]) -> u8 {
    (0..3)
        .map(|at| colour[at].abs_diff(from[at]))
        .max()
        .unwrap_or_default()
}

fn length(offset: [f64; 3]) -> f64 {
    offset.iter().map(|value| value * value).sum::<f64>().sqrt()
}

/// The most common colour of every small step in RGB, so a painted picture
/// does not leave thousands to compare with.
fn distinct(colours: impl Iterator<Item = ([u8; 3], usize)>) -> Vec<[u8; 3]> {
    let mut steps: HashMap<[u8; 3], ([u8; 3], usize)> = HashMap::new();
    for (colour, count) in colours {
        let kept = steps
            .entry(colour.map(|channel| channel >> 4))
            .or_insert((colour, count));
        if (count, colour) > (kept.1, kept.0) {
            *kept = (colour, count);
        }
    }
    steps.into_values().map(|(colour, _)| colour).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::editing::encode_verified_png;

    const BLUE: Rgba<u8> = Rgba([40, 90, 255, 255]);
    const KEY: [u8; 3] = [255, 0, 255];

    fn png(image: &RgbaImage) -> Vec<u8> {
        encode_verified_png(&DynamicImage::ImageRgba8(image.clone())).unwrap()
    }

    /// Four cells of `side`, each with a block from `top` to `bottom`.
    fn row(side: u32, height: u32, back: Rgba<u8>, top: u32, bottom: u32) -> RgbaImage {
        RgbaImage::from_fn(side * 4, height, |x, y| {
            if (8..24).contains(&(x % side)) && (top..bottom).contains(&y) {
                BLUE
            } else {
                back
            }
        })
    }

    fn error(image: &RgbaImage) -> Option<SheetError> {
        prepare_sheet(&png(image), 4, 64, &[]).err()
    }

    #[test]
    fn the_untouched_cells_match_the_cut_frames() {
        let key = Rgba([KEY[0], KEY[1], KEY[2], 255]);
        let sheet = row(64, 200, key, 120, 140);
        let prepared = prepare_sheet(&png(&sheet), 4, 64, &[[40, 90, 255]]).unwrap();
        assert_eq!(prepared.background, Some(KEY));
        assert_eq!(prepared.source_size, (256, 200));
        assert_eq!((prepared.frames.len(), prepared.source_cells.len()), (4, 4));
        for (frame, source) in prepared.frames.iter().zip(&prepared.source_cells) {
            assert!(frame.pixels().any(|pixel| *pixel == BLUE));
            for (clean, seen) in frame.pixels().zip(source.pixels()) {
                assert_eq!(*seen, if clean[3] == 0 { key } else { BLUE });
            }
        }
    }

    #[test]
    fn a_transparent_picture_has_no_removed_background() {
        let sheet = row(64, 64, Rgba([9, 9, 9, 0]), 20, 40);
        let prepared = prepare_sheet(&png(&sheet), 4, 64, &[]).unwrap();
        assert_eq!(prepared.background, None);
        assert_eq!(*prepared.frames[0].get_pixel(0, 0), Rgba([0; 4]));
        assert_eq!(
            *prepared.source_cells[0].get_pixel(0, 0),
            Rgba([9, 9, 9, 0])
        );
    }

    #[test]
    fn a_picture_lower_than_its_cells_is_padded() {
        let sheet = row(64, 32, Rgba([0; 4]), 0, 32);
        let prepared = prepare_sheet(&png(&sheet), 4, 64, &[]).unwrap();
        for frame in &prepared.frames {
            let rows: Vec<_> = (0..64).filter(|y| frame.get_pixel(10, *y)[3] > 0).collect();
            assert_eq!(rows, (16..48).collect::<Vec<_>>());
        }
    }

    #[test]
    fn a_noisy_flat_background_leaves_nothing_behind() {
        let mut sheet = row(64, 64, Rgba([0, 177, 64, 255]), 20, 40);
        for (x, y, pixel) in sheet.enumerate_pixels_mut() {
            if *pixel != BLUE {
                pixel[1] -= ((x * 7 + y * 3) % 4) as u8;
            }
        }
        let prepared = prepare_sheet(&png(&sheet), 4, 64, &[]).unwrap();
        for frame in &prepared.frames {
            let left = frame.pixels().filter(|pixel| pixel[3] > 0);
            assert_eq!(left.count(), 16 * 20);
        }
    }

    #[test]
    fn a_sheet_that_cannot_be_cut_is_refused() {
        let clear = Rgba([0; 4]);
        assert_eq!(
            prepare_sheet(b"not a picture", 4, 64, &[]).err(),
            Some(SheetError::Unreadable)
        );
        assert_eq!(
            error(&RgbaImage::new(256, 64)),
            Some(SheetError::EmptyFrame)
        );
        assert_eq!(
            error(&row(64, 200, clear, 10, 90)),
            Some(SheetError::CutArt)
        );
        let mut missing = row(64, 64, clear, 20, 40);
        for (_, _, pixel) in missing.enumerate_pixels_mut().filter(|(x, _, _)| *x >= 192) {
            *pixel = clear;
        }
        assert_eq!(error(&missing), Some(SheetError::EmptyFrame));
        let painted = RgbaImage::from_fn(256, 64, |x, y| Rgba([x as u8, (y * 4) as u8, 90, 255]));
        assert_eq!(error(&painted), Some(SheetError::BackgroundUnclear));
    }
}
