//! The frames of an effect sheet: its background removed and every level of
//! alpha kept.
use crate::storage::project_files::bounded_png_decoder;
use image::{DynamicImage, Rgba, RgbaImage, imageops};
use std::collections::{BTreeMap, HashMap};
use tokio_util::sync::CancellationToken;

/// A background this close to the asked one, per channel, is the asked one.
const SAME_BACKGROUND: u8 = 32;
/// Most of the border must stay this close to one colour, per channel.
const FLAT_BORDER: u8 = 8;
/// RGB distance within which a pixel is a mix of the background and an own
/// colour.
const MIX_ERROR: f64 = 12.0;
/// RGB distance that rounding alone can add to a mix.
const SAME_MIX: f64 = 1.0;
/// Replaces [`MIX_ERROR`] between drawn colours over a background that was not
/// asked for. It may lie near the effect, where a colour and a mix look alike.
const NEAR_MIX_ERROR: f64 = 4.0;
/// RGB distance from the background at which an unknown colour is solid.
const SOLID_DISTANCE: f64 = 140.0;
/// A pixel this close to solid is solid, unless it is exactly a mix of a sent
/// colour.
const SOLID_ALPHA: f64 = 0.95;
/// A transparent picture can hold a haze this faint far from the effect. It
/// cannot be seen, so it is kept but does not say where the effect is.
pub(super) const HAZE_ALPHA: u8 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SheetError {
    Unreadable,
    Cancelled,
    /// An opaque picture without one flat colour around the effect.
    BackgroundUnclear,
    EmptyFrame,
    /// The effect is much taller than a cell.
    CutArt,
}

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
    /// A flat RGB colour still stored in clear border pixels.
    pub embedded_hint: Option<[u8; 3]>,
}

fn check_open(cancellation: &CancellationToken) -> Result<(), SheetError> {
    if cancellation.is_cancelled() {
        return Err(SheetError::Cancelled);
    }
    Ok(())
}

/// `own_colours` are those of the sent parts. They tell a soft glow from a
/// solid colour in an opaque picture. `asked` is the background it was to have,
/// far from every colour of the effect.
pub(crate) fn prepare_sheet(
    png: &[u8],
    frames: u8,
    plays: crate::animations::ClipPlays,
    size: u32,
    own_colours: &[[u8; 3]],
    asked: [u8; 3],
    cancellation: &CancellationToken,
) -> Result<PreparedSheet, SheetError> {
    check_open(cancellation)?;
    let source = bounded_png_decoder(png)
        .ok()
        .and_then(|decoder| DynamicImage::from_decoder(decoder).ok())
        .ok_or(SheetError::Unreadable)?
        .into_rgba8();
    check_open(cancellation)?;
    let mut art = source.clone();
    // A stray transparent pixel does not turn a keyed sheet into an alpha
    // sheet. Require the requested matte around the border in this case.
    let mut non_opaque = source.pixels().filter(|p| p[3] != 255);
    let opaque = non_opaque.next().is_none();
    let keyed = opaque
        || (non_opaque.next().is_none()
            && border_pixels(&source)
                .filter(|p| p[3] == 255)
                .all(|p| stray(rgb(p), asked) <= SAME_BACKGROUND));
    let background = if keyed {
        let key = Background::of(&source, asked).ok_or(SheetError::BackgroundUnclear)?;
        key.remove(&mut art, own_colours, cancellation)?;
        Some(key.colour)
    } else {
        for pixel in art.pixels_mut().filter(|pixel| pixel[3] == 0) {
            *pixel = Rgba([0; 4]);
        }
        None
    };
    let embedded_hint = background
        .is_none()
        .then(|| transparent_border(&source))
        .flatten();
    check_open(cancellation)?;
    let cells = Cells::around(&art, frames.into())?;
    let frames = cells.cut(&art, size, cancellation)?;
    if frames.iter().enumerate().any(|(index, frame)| {
        !(plays == crate::animations::ClipPlays::Once && index + 1 == frames.len())
            && frame.pixels().all(|pixel| pixel[3] == 0)
    }) {
        return Err(SheetError::EmptyFrame);
    }
    Ok(PreparedSheet {
        size,
        frames,
        source_cells: cells.cut(&source, size, cancellation)?,
        source_size: source.dimensions(),
        background,
        embedded_hint,
    })
}

/// Cells side by side, in the rows that hold the effect. Together they hold
/// every column once, so in an uneven sheet some are a pixel wider. An effect a
/// little taller than its cell keeps every row, with clear space at its sides.
struct Cells {
    count: u32,
    /// Their height.
    side: u32,
    /// Above the picture when it is lower than a cell.
    top: i64,
}

impl Cells {
    fn around(art: &RgbaImage, count: u32) -> Result<Self, SheetError> {
        let (width, height) = art.dimensions();
        let drawn = width / count;
        let mut rows = art
            .enumerate_rows()
            .filter(|(_, row)| row.clone().any(|(_, _, pixel)| pixel[3] > HAZE_ALPHA))
            .map(|(y, _)| y);
        let first = rows.next().ok_or(SheetError::EmptyFrame)?;
        let last = rows.last().unwrap_or(first);
        let side = drawn.max(last - first + 1);
        // More than a quarter taller is another layout, such as two rows.
        if side - drawn > drawn / 4 {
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

    fn cut(
        &self,
        image: &RgbaImage,
        size: u32,
        cancellation: &CancellationToken,
    ) -> Result<Vec<RgbaImage>, SheetError> {
        (0..self.count)
            .map(|index| {
                check_open(cancellation)?;
                let start = |cell: u32| cell * image.width() / self.count;
                let left = start(index);
                let width = start(index + 1) - left;
                let drawn = imageops::crop_imm(image, left, 0, width, image.height()).to_image();
                let mut cell = RgbaImage::new(width.max(self.side), self.side);
                let x = (cell.width() - width) / 2;
                imageops::replace(&mut cell, &drawn, x.into(), -self.top);
                Ok(imageops::resize(
                    &cell,
                    size,
                    size,
                    imageops::FilterType::Nearest,
                ))
            })
            .collect()
    }
}

fn border_pixels(image: &RgbaImage) -> impl Iterator<Item = &Rgba<u8>> {
    let (width, height) = image.dimensions();
    (0..width)
        .flat_map(move |x| [(x, 0), (x, height - 1)])
        .chain((0..height).flat_map(move |y| [(0, y), (width - 1, y)]))
        .map(|(x, y)| image.get_pixel(x, y))
}

fn transparent_border(image: &RgbaImage) -> Option<[u8; 3]> {
    let mut border = border_pixels(image);
    let first = border.next()?;
    if first[3] != 0 || rgb(first) == [0; 3] {
        return None;
    }
    let (agree, total) = border.fold((1, 1), |(agree, total), pixel| {
        (agree + usize::from(pixel == first), total + 1)
    });
    (agree * 10 >= total * 9).then(|| rgb(first))
}

struct Background {
    colour: [u8; 3],
    /// How far its own pixels stray from it, per channel.
    noise: u8,
    /// How far a mix of a drawn colour may miss a pixel.
    drawn_error: f64,
}

impl Background {
    /// The effect may touch a tenth of the border.
    fn of(image: &RgbaImage, asked: [u8; 3]) -> Option<Self> {
        let border: Vec<_> = border_pixels(image).map(rgb).collect();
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
            drawn_error: if stray(colour, asked) <= SAME_BACKGROUND {
                MIX_ERROR
            } else {
                NEAR_MIX_ERROR
            },
        })
    }

    fn remove(
        &self,
        image: &mut RgbaImage,
        own_colours: &[[u8; 3]],
        cancellation: &CancellationToken,
    ) -> Result<(), SheetError> {
        let mut counts: HashMap<[u8; 3], usize> = HashMap::new();
        for pixel in image.pixels().filter(|p| p[3] == 255) {
            *counts.entry(rgb(pixel)).or_default() += 1;
        }
        check_open(cancellation)?;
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
        check_open(cancellation)?;
        let known = distinct(own_colours.iter().map(|colour| (*colour, 1)));
        let clean: HashMap<_, _> = counts
            .into_keys()
            .map(|colour| (colour, self.unmix(colour, &known, &drawn, solid)))
            .collect();
        check_open(cancellation)?;
        for pixel in image.pixels_mut() {
            if pixel[3] == 255 {
                *pixel = clean[&rgb(pixel)];
            } else if pixel[3] == 0 {
                *pixel = Rgba([0; 4]);
            }
        }
        check_open(cancellation)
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
            Some(mix) if mix.error <= SAME_MIX && alpha_of(mix.share) < u8::MAX => {
                let [red, green, blue] = mix.own;
                return Rgba([red, green, blue, alpha_of(mix.share).max(1)]);
            }
            Some(mix) if mix.error <= MIX_ERROR => mix.share,
            _ => match self.thinnest_mix(offset, drawn) {
                Some(share) => share,
                None if length(offset) >= solid => 1.0,
                // A poor match is evidence of another foreground colour.
                // Extrapolating it from an unrelated highlight changes its hue.
                None => self
                    .nearest_mix(offset, drawn)
                    .filter(|mix| mix.error <= MIX_ERROR)
                    .map_or(1.0, |mix| mix.share),
            },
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

    /// The nearest mix. Of equally near ones the most solid counts.
    fn nearest_mix(&self, offset: [f64; 3], own: &[[u8; 3]]) -> Option<Mix> {
        let mixes = || self.mixes(offset, own);
        let least = mixes().map(|mix| mix.error).min_by(f64::total_cmp)?;
        mixes()
            .filter(|mix| mix.error <= least + 1.0)
            .max_by(|a, b| a.share.total_cmp(&b.share))
    }

    /// The share when a drawn colour further from the background explains the
    /// pixel. A glow holds every step between the two.
    fn thinnest_mix(&self, offset: [f64; 3], drawn: &[[u8; 3]]) -> Option<f64> {
        self.mixes(offset, drawn)
            .filter(|mix| mix.error <= self.drawn_error)
            .map(|mix| mix.share)
            .min_by(f64::total_cmp)
    }

    fn mixes(&self, offset: [f64; 3], own: &[[u8; 3]]) -> impl Iterator<Item = Mix> {
        own.iter().filter_map(move |own| {
            let away = self.toward(*own);
            let far = length(away);
            (far > 0.0).then(|| {
                let along = (0..3).map(|at| away[at] * offset[at]).sum::<f64>();
                let share = (along / far.powi(2)).clamp(0.0, 1.0);
                let error = length(std::array::from_fn(|at| offset[at] - share * away[at]));
                Mix {
                    own: *own,
                    share,
                    error,
                }
            })
        })
    }
}

/// A pixel read as an own colour over the background.
struct Mix {
    own: [u8; 3],
    share: f64,
    /// RGB distance the mix misses the pixel by.
    error: f64,
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "A share is between 0 and 1"
)]
fn alpha_of(share: f64) -> u8 {
    (share * 255.0).round() as u8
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
    // In colour order, so of two equal mixes the same one always counts.
    let mut steps: BTreeMap<[u8; 3], ([u8; 3], usize)> = BTreeMap::new();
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
    use crate::animations::ClipPlays;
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
        prepare_sheet(
            &png(image),
            4,
            ClipPlays::Loop,
            64,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .err()
    }

    #[test]
    fn a_purple_band_is_not_a_translucent_mix_of_white_and_magenta() {
        let purple = Rgba([190, 70, 255, 255]);
        let art = RgbaImage::from_fn(128, 32, |x, y| match (x % 32, y) {
            (12..20, 12..20) => Rgba([255, 235, 255, 255]),
            (8..24, 8..24) => purple,
            _ => Rgba([255, 0, 255, 255]),
        });
        let sheet = prepare_sheet(
            &png(&art),
            4,
            ClipPlays::Loop,
            32,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        assert_eq!(*sheet.frames[0].get_pixel(10, 10), purple);
    }

    #[test]
    fn an_isolated_clear_corner_does_not_keep_a_flat_requested_backdrop() {
        let mut art = row(32, 32, Rgba([255, 0, 255, 255]), 8, 24);
        art.put_pixel(0, 0, Rgba([0; 4]));
        let sheet = prepare_sheet(
            &png(&art),
            4,
            ClipPlays::Loop,
            32,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        assert_eq!(sheet.background, Some(KEY));
        assert_eq!(sheet.frames[0].get_pixel(1, 1)[3], 0);
        assert_eq!(*sheet.frames[0].get_pixel(12, 12), BLUE);
    }

    #[test]
    fn a_cancelled_project_stops_before_decoding_the_sheet() {
        let token = CancellationToken::new();
        token.cancel();
        assert_eq!(
            prepare_sheet(b"not a picture", 4, ClipPlays::Loop, 64, &[], KEY, &token).err(),
            Some(SheetError::Cancelled)
        );
    }

    #[test]
    fn the_untouched_cells_match_the_cut_frames() {
        let key = Rgba([KEY[0], KEY[1], KEY[2], 255]);
        let sheet = row(64, 200, key, 120, 140);
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            64,
            &[[40, 90, 255]],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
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
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            64,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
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
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            64,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        for frame in &prepared.frames {
            let rows: Vec<_> = (0..64).filter(|y| frame.get_pixel(10, *y)[3] > 0).collect();
            assert_eq!(rows, (16..48).collect::<Vec<_>>());
        }
    }

    /// Codex drew a glow of 283 rows in cells of 271, in a haze of alpha 1.
    #[test]
    fn a_glow_a_little_taller_than_its_cell_keeps_every_row() {
        let sheet = row(64, 200, Rgba([0, 127, 127, 3]), 60, 132);
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            72,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        for (frame, source) in prepared.frames.iter().zip(&prepared.source_cells) {
            for (x, y, pixel) in frame.enumerate_pixels() {
                let drawn = (12..28).contains(&x);
                let haze = if (4..68).contains(&x) { 3 } else { 0 };
                assert_eq!(pixel[3], if drawn { 255 } else { haze }, "{x} {y}");
                assert_eq!(*source.get_pixel(x, y) == BLUE, drawn);
            }
        }
    }

    #[test]
    fn a_last_frame_faded_to_almost_nothing_is_kept() {
        let mut sheet = row(64, 64, Rgba([0; 4]), 20, 40);
        for (_, _, pixel) in sheet.enumerate_pixels_mut().filter(|(x, _, _)| *x >= 192) {
            pixel[3] = pixel[3].min(3);
        }
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            64,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        assert_eq!(prepared.frames[3].get_pixel(10, 30)[3], 3);
    }

    #[test]
    fn a_noisy_flat_background_leaves_nothing_behind() {
        let mut sheet = row(64, 64, Rgba([0, 177, 64, 255]), 20, 40);
        for (x, y, pixel) in sheet.enumerate_pixels_mut() {
            if *pixel != BLUE {
                pixel[1] -= ((x * 7 + y * 3) % 4) as u8;
            }
        }
        let prepared = prepare_sheet(
            &png(&sheet),
            4,
            ClipPlays::Loop,
            64,
            &[],
            KEY,
            &CancellationToken::new(),
        )
        .unwrap();
        for frame in &prepared.frames {
            let left = frame.pixels().filter(|pixel| pixel[3] > 0);
            assert_eq!(left.count(), 16 * 20);
        }
    }

    #[test]
    fn a_sheet_that_cannot_be_cut_is_refused() {
        let clear = Rgba([0; 4]);
        assert_eq!(
            prepare_sheet(
                b"not a picture",
                4,
                ClipPlays::Loop,
                64,
                &[],
                KEY,
                &CancellationToken::new()
            )
            .err(),
            Some(SheetError::Unreadable)
        );
        assert_eq!(
            error(&RgbaImage::new(256, 64)),
            Some(SheetError::EmptyFrame)
        );
        assert_eq!(
            error(&row(64, 200, clear, 10, 91)),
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
