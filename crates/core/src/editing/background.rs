//! Local background preparation and reproducible alpha preview (14.03).
//! Callers own immutable PNG persistence; these operations never mutate their input.
use crate::storage::project_files::{MAX_PNG_DIMENSION, MAX_PNG_OUTPUT_BYTES};
use image::{DynamicImage, ImageBuffer, Rgba};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use tokio_util::sync::CancellationToken;

type Rgba16Image = ImageBuffer<Rgba<u16>, Vec<u16>>;

// Bounds the RGBA16 working image, component labels and u32 pixel queue of
// flood fill and component analysis. No unbounded recursion.
const MAX_PIXELS: u64 = 4096 * 4096;

/// Version persisted by callers with local background and cutoff settings.
pub const BACKGROUND_ALGORITHM_VERSION: &str = "3";
/// Version persisted when the cutout also clears enclosed background areas.
pub const ENCLOSED_BACKGROUND_ALGORITHM_VERSION: &str = "4";

/// Color distances the automatic start tries, in order.
const SUGGESTED_TOLERANCES: [u8; 10] = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48];
/// Colors this close to the background look the same as it.
const INVISIBLE_DISTANCE: u16 = 2 * 257;
/// JPEG noise surrounds the art in blocks this wide, mixed with pixels this
/// close to the background.
const NOISE_REACH: u32 = 8;
const NOISE_DISTANCE: u16 = 4 * 257;
/// Side of a solid patch that is art, not noise.
const ART_PATCH: u16 = 5;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum BackgroundMethod {
    Auto,
    NativeAlpha,
    ChromaKey {
        color: [u8; 3],
        tolerance: u8,
        #[serde(
            rename = "removePieces",
            default,
            skip_serializing_if = "std::ops::Not::not"
        )]
        remove_pieces: bool,
        /// Also clear background-colored areas the art closes off.
        #[serde(
            rename = "removeEnclosed",
            default,
            skip_serializing_if = "std::ops::Not::not"
        )]
        remove_enclosed: bool,
    },
}

impl BackgroundMethod {
    pub(super) fn removes_enclosed(self) -> bool {
        matches!(
            self,
            Self::ChromaKey {
                remove_enclosed: true,
                ..
            }
        )
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AlphaProfile {
    SingleObject,
    PreserveGradients,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AlphaInspection {
    pub has_transparency: bool,
    pub has_partial_alpha: bool,
    pub has_visible_pixels: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BackgroundError {
    #[error("Background separation needs manual review")]
    AmbiguousBackground,
    #[error("The source has no native transparency")]
    NoNativeAlpha,
    #[error("Binary alpha and single-object separation are not suitable for this profile")]
    UnsupportedProfile,
    #[error("Image exceeds the background processing budget")]
    ProcessingLimit,
    #[error("Background processing was cancelled")]
    Cancelled,
}

/// Inspect decoded alpha values, not PNG color type. In particular a fully
/// opaque RGBA image must follow the opaque-background path.
pub fn inspect_background(image: &DynamicImage) -> AlphaInspection {
    let mut result = AlphaInspection::default();
    let mut observe = |alpha: u16| {
        result.has_transparency |= alpha < u16::MAX;
        result.has_partial_alpha |= alpha > 0 && alpha < u16::MAX;
        result.has_visible_pixels |= alpha > 0;
    };
    match image {
        DynamicImage::ImageRgba8(image) => {
            image.pixels().for_each(|p| observe(u16::from(p[3]) * 257))
        }
        DynamicImage::ImageRgba16(image) => image.pixels().for_each(|p| observe(p[3])),
        DynamicImage::ImageLumaA8(image) => {
            image.pixels().for_each(|p| observe(u16::from(p[1]) * 257))
        }
        DynamicImage::ImageLumaA16(image) => image.pixels().for_each(|p| observe(p[1])),
        // Other PNG color types have no alpha. Float images are not PNG inputs.
        _ => result.has_visible_pixels = image.width() > 0 && image.height() > 0,
    }
    result
}

fn check(token: &CancellationToken) -> Result<(), BackgroundError> {
    if token.is_cancelled() {
        Err(BackgroundError::Cancelled)
    } else {
        Ok(())
    }
}

fn pixels(image: &DynamicImage) -> u64 {
    u64::from(image.width()) * u64::from(image.height())
}

/// Whether separation, component analysis and cutoffs refuse this image.
/// Preserving gradual native alpha has no such limit.
pub(super) fn exceeds_processing_limit(image: &DynamicImage) -> bool {
    pixels(image) > MAX_PIXELS
}

fn validate(image: &DynamicImage, token: &CancellationToken) -> Result<(), BackgroundError> {
    check(token)?;
    if pixels(image) == 0
        || exceeds_processing_limit(image)
        || image.width() > MAX_PNG_DIMENSION
        || image.height() > MAX_PNG_DIMENSION
    {
        return Err(BackgroundError::ProcessingLimit);
    }
    Ok(())
}

fn is_sixteen_bit(image: &DynamicImage) -> bool {
    image.color().bytes_per_pixel() > image.color().channel_count()
}

fn rgba_copy(image: &DynamicImage) -> DynamicImage {
    let sixteen = is_sixteen_bit(image);
    let rgba_bytes = pixels(image) * if sixteen { 8 } else { 4 };
    if rgba_bytes > MAX_PNG_OUTPUT_BYTES {
        // A large accepted gray PNG would no longer be readable as RGBA.
        image.clone()
    } else if sixteen {
        DynamicImage::ImageRgba16(image.to_rgba16())
    } else {
        DynamicImage::ImageRgba8(image.to_rgba8())
    }
}

fn rgba_output(image: Rgba16Image, input: &DynamicImage) -> DynamicImage {
    let image = DynamicImage::ImageRgba16(image);
    if is_sixteen_bit(input) {
        image
    } else {
        DynamicImage::ImageRgba8(image.into_rgba8())
    }
}

/// Returns the preserved pre-threshold image. Native alpha is not thresholded
/// or quantized here. Opaque input uses only border-connected matching pixels.
pub fn prepare_background(
    input: &DynamicImage,
    method: BackgroundMethod,
    profile: AlphaProfile,
    token: &CancellationToken,
) -> Result<DynamicImage, BackgroundError> {
    let separation = separate_background(input, method, profile, false, token)?;
    if separation.pieces.is_some() {
        return Err(BackgroundError::AmbiguousBackground);
    }
    Ok(separation.image)
}

pub(super) struct SeparatePieces {
    pub count: u32,
    pub mask: DynamicImage,
}

pub(super) struct Separation {
    pub image: DynamicImage,
    pub pieces: Option<SeparatePieces>,
    /// Background-colored areas closed off by the art, removed or not.
    pub enclosed: u32,
    pub enclosed_marks: Vec<[u32; 2]>,
}

pub(super) fn separate_background(
    input: &DynamicImage,
    method: BackgroundMethod,
    profile: AlphaProfile,
    mark_enclosed: bool,
    token: &CancellationToken,
) -> Result<Separation, BackgroundError> {
    check(token)?;
    let inspection = inspect_background(input);
    if matches!(method, BackgroundMethod::NativeAlpha)
        || (method == BackgroundMethod::Auto && inspection.has_transparency)
    {
        if !inspection.has_transparency {
            return Err(BackgroundError::NoNativeAlpha);
        }
        if profile == AlphaProfile::SingleObject {
            validate(input, token)?;
        }
        return Ok(Separation {
            image: rgba_copy(input),
            pieces: None,
            enclosed: 0,
            enclosed_marks: Vec::new(),
        });
    }
    if profile == AlphaProfile::PreserveGradients {
        return Err(BackgroundError::UnsupportedProfile);
    }
    if inspection.has_partial_alpha {
        return Err(BackgroundError::AmbiguousBackground);
    }
    validate(input, token)?;
    let mut image = input.to_rgba16();
    let (color, tolerance, remove_pieces) = match method {
        BackgroundMethod::Auto => {
            let [r, g, b, _] = image.get_pixel(0, 0).0;
            ([r, g, b], 0, false)
        }
        BackgroundMethod::ChromaKey {
            color,
            tolerance,
            remove_pieces,
            ..
        } => (
            color.map(|value| u16::from(value) * 257),
            u16::from(tolerance) * 257,
            remove_pieces,
        ),
        BackgroundMethod::NativeAlpha => unreachable!(),
    };
    // A partial border match cannot distinguish a connected gradient from foreground.
    if !border_matches(&image, color, tolerance) {
        return Err(BackgroundError::AmbiguousBackground);
    }
    let flat_border = border(image.width(), image.height()).all(|(x, y)| {
        let pixel = image.get_pixel(x, y);
        pixel[3] == 0 || pixel.0[..3] == color
    });
    remove_border(&mut image, color, tolerance, token)?;
    let mut marked = (mark_enclosed && !method.removes_enclosed())
        .then(|| vec![false; image.width() as usize * image.height() as usize]);
    let enclosed = enclosed_background(
        &mut image,
        color,
        tolerance,
        Areas::All,
        method.removes_enclosed(),
        marked.as_deref_mut(),
        token,
    )?;
    if flat_border {
        refine_composited_edges(&mut image, color, token)?;
    }
    let pieces = separate_keyed_pieces(&mut image, remove_pieces, token)?;
    check(token)?;
    Ok(Separation {
        image: rgba_output(image, input),
        pieces,
        enclosed,
        enclosed_marks: marked.as_deref().map_or_else(Vec::new, runs),
    })
}

fn border_matches(image: &Rgba16Image, color: [u16; 3], tolerance: u16) -> bool {
    border(image.width(), image.height()).all(|(x, y)| {
        let pixel = image.get_pixel(x, y);
        pixel[3] == 0 || matches_color(pixel, color, tolerance)
    })
}

fn color_distance(pixel: &Rgba<u16>, color: [u16; 3]) -> u16 {
    pixel[0]
        .abs_diff(color[0])
        .max(pixel[1].abs_diff(color[1]))
        .max(pixel[2].abs_diff(color[2]))
}

fn matches_color(pixel: &Rgba<u16>, color: [u16; 3], tolerance: u16) -> bool {
    color_distance(pixel, color) <= tolerance
}

pub(super) fn edge_distance(image: &DynamicImage, color: [u8; 3]) -> u8 {
    let color = color.map(|channel| u16::from(channel) * 257);
    let rgba = image.to_rgba16();
    border(rgba.width(), rgba.height())
        .map(|(x, y)| rgba.get_pixel(x, y))
        .filter(|pixel| pixel[3] != 0)
        .map(|pixel| color_distance(pixel, color))
        .max()
        .unwrap_or(0)
        .div_ceil(257) as u8
}

/// How many pixels a soft edge or speck may span at this image size. Zero for
/// native-size sprites, where every pixel can be intentional.
fn soft_edge_depth(width: u32, height: u32) -> u32 {
    width.min(height) / NATIVE_EDGE
}

/// The smallest listed color distance that separates one object, or the one
/// that leaves the fewest pieces. None keeps exact matching. A distance that
/// may eat art ends the search.
pub(super) fn suggest_tolerance(
    input: &DynamicImage,
    color: [u8; 3],
    token: &CancellationToken,
) -> Result<Option<u8>, BackgroundError> {
    if inspect_background(input).has_partial_alpha || validate(input, token).is_err() {
        check(token)?;
        return Ok(None);
    }
    let color = color.map(|value| u16::from(value) * 257);
    let original = input.to_rgba16();
    let mut fewest: Option<(u32, u8)> = None;
    for suggestion in SUGGESTED_TOLERANCES {
        let tolerance = u16::from(suggestion) * 257;
        if !border_matches(&original, color, tolerance) {
            continue;
        }
        let mut image = original.clone();
        match remove_border(&mut image, color, tolerance, token) {
            Err(BackgroundError::AmbiguousBackground) => break,
            other => other?,
        }
        if suggestion != 0 && eats_art(&original, &image, color) {
            break;
        }
        let pieces = match separate_keyed_pieces(&mut image, false, token) {
            Err(BackgroundError::AmbiguousBackground) => break,
            other => other?.map_or(0, |pieces| pieces.count),
        };
        if fewest.is_none_or(|(count, _)| pieces < count) {
            fewest = Some((pieces, suggestion));
        }
        if pieces == 0 {
            break;
        }
    }
    Ok(fewest
        .map(|(_, suggestion)| suggestion)
        .filter(|suggestion| *suggestion != 0))
}

/// Whether a cutout cleared a solid patch away from any background pixel.
/// Soft edges and JPEG noise always have background pixels nearby. In a
/// native-size sprite every pixel is art.
fn eats_art(original: &Rgba16Image, cleared: &Rgba16Image, color: [u16; 3]) -> bool {
    let (w, h) = original.dimensions();
    let edge = soft_edge_depth(w, h);
    let (reach, distance, patch) = if edge == 0 {
        (0, INVISIBLE_DISTANCE, 1)
    } else {
        (edge.max(NOISE_REACH), NOISE_DISTANCE, ART_PATCH)
    };
    let mut near: Vec<bool> = original
        .pixels()
        .zip(cleared.pixels())
        .map(|(pixel, after)| {
            after[3] == 0 && (pixel[3] == 0 || matches_color(pixel, color, distance))
        })
        .collect();
    spread(&mut near, (w, h), reach);
    // The largest cleared square that ends at each pixel of the row above.
    let mut squares = vec![0_u16; w as usize];
    for (y, row) in near.chunks_exact(w as usize).enumerate() {
        let (mut left, mut corner) = (0, 0);
        for (x, near) in row.iter().enumerate() {
            let above = squares[x];
            left = if *near || cleared.get_pixel(x as u32, y as u32)[3] != 0 {
                0
            } else {
                1 + left.min(above).min(corner)
            };
            if left >= patch {
                return true;
            }
            squares[x] = left;
            corner = above;
        }
    }
    false
}

/// Background color that a cutout left visible.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundLeftover {
    pub color: [u8; 3],
    /// Areas inside the art in the background color.
    pub areas: u32,
    /// The art still has an outline of background pixels.
    pub rim: bool,
    /// The pixels of the outline, or of the areas when there is none, as runs
    /// of the first row-major index and a length.
    pub marks: Vec<[u32; 2]>,
}

/// Smaller spots in the background color are usually highlights.
const LEFTOVER_AREA: usize = 4;
/// How deep a leftover outline can be in a native-size sprite. Larger images
/// use the reach of JPEG noise.
const SPRITE_RIM: u32 = 2;
/// Images with a shorter side below this are native-size sprites.
const NATIVE_EDGE: u32 = 200;
/// Grid mixes a leftover edge a little, so it is no longer an exact match.
const LEFTOVER_DISTANCE: u8 = 16;
/// Colors further than this from the background are clearly art.
const ART_DISTANCE: u8 = 3 * LEFTOVER_DISTANCE;

/// The pixels of a leftover outline, and how much of the edge they are.
struct Outline {
    marked: Vec<bool>,
    keyed: u64,
    edge: u64,
}

impl Outline {
    fn is_rim(&self) -> bool {
        self.keyed * 5 >= self.edge && self.keyed > 0
    }
}

/// Whether a cutout left an outline of its background color around the art.
fn leaves_rim(
    image: &DynamicImage,
    method: BackgroundMethod,
    token: &CancellationToken,
) -> Result<bool, BackgroundError> {
    let BackgroundMethod::ChromaKey { color, .. } = method else {
        return Ok(false);
    };
    let key = color.map(|value| u16::from(value) * 257);
    Ok(leftover_outline(&image.to_rgba16(), key, LEFTOVER_DISTANCE, token)?.is_rim())
}

/// What an earlier cutout with these settings left behind in this image.
/// `cutout` reads the image that cutout saved, when it can still be read.
pub(super) fn background_leftover(
    image: &DynamicImage,
    method: BackgroundMethod,
    cutout: impl FnOnce() -> Option<DynamicImage>,
    token: &CancellationToken,
) -> Result<Option<BackgroundLeftover>, BackgroundError> {
    let BackgroundMethod::ChromaKey {
        color, tolerance, ..
    } = method
    else {
        return Ok(None);
    };
    if !inspect_background(image).has_transparency || validate(image, token).is_err() {
        check(token)?;
        return Ok(None);
    }
    let key = color.map(|value| u16::from(value) * 257);
    let pixels = image.to_rgba16();
    let (w, h) = pixels.dimensions();
    let native = w.min(h) < NATIVE_EDGE;
    let mut outline = leftover_outline(&pixels, key, LEFTOVER_DISTANCE, token)?;
    let mut rim = outline.is_rim();
    let cutout = native.then(cutout).flatten();
    if !rim
        && let Some(cutout) = &cutout
        && leaves_rim(cutout, method, token)?
    {
        // Grid keeps only some pixels of that outline and mixes the rest.
        outline = leftover_outline(&pixels, key, ART_DISTANCE, token)?;
        rim = outline.keyed > 0;
    }
    // Before Grid mixes any color, the cutout's own distance decides what is
    // background inside the art, as its preview did.
    let mixed = native && cutout.is_none_or(|cutout| (cutout.width(), cutout.height()) != (w, h));
    let distance = if mixed { LEFTOVER_DISTANCE } else { tolerance };
    let mut cleared = pixels.clone();
    let areas = enclosed_background(
        &mut cleared,
        key,
        u16::from(distance) * 257,
        Areas::Closed(LEFTOVER_AREA),
        true,
        None,
        token,
    )?;
    let marked = if rim {
        outline.marked
    } else {
        pixels
            .pixels()
            .zip(cleared.pixels())
            .map(|(before, after)| before[3] != after[3])
            .collect()
    };
    Ok((rim || areas > 0).then(|| BackgroundLeftover {
        color,
        areas,
        rim,
        marks: runs(&marked),
    }))
}

/// Find edge pixels within `distance` of the background color. A leftover
/// outline is thin and has clearly other colors right behind it. Pale art goes
/// on in its own color, a little further from the background than its soft edge.
fn leftover_outline(
    pixels: &Rgba16Image,
    key: [u16; 3],
    distance: u8,
    token: &CancellationToken,
) -> Result<Outline, BackgroundError> {
    let distance = u16::from(distance) * 257;
    let (w, h) = pixels.dimensions();
    let visible = |x: u32, y: u32| pixels.get_pixel(x, y)[3] != 0;
    let reach = soft_edge_depth(w, h).max(if w.min(h) < NATIVE_EDGE {
        SPRITE_RIM
    } else {
        NOISE_REACH
    });
    let covers_art = |x: u32, y: u32, (dx, dy): (i64, i64)| {
        (1..=i64::from(reach)).any(|step| {
            // Noise can leave holes in the outline, so a clear pixel is no end.
            let (x, y) = (i64::from(x) + dx * step, i64::from(y) + dy * step);
            (0..i64::from(w)).contains(&x)
                && (0..i64::from(h)).contains(&y)
                && visible(x as u32, y as u32)
                && !matches_color(
                    pixels.get_pixel(x as u32, y as u32),
                    key,
                    u16::from(ART_DISTANCE) * 257,
                )
        })
    };
    let mut marked = vec![false; (w * h) as usize];
    let (mut edge, mut keyed) = (0_u64, 0_u64);
    for y in 0..h {
        check(token)?;
        for x in 0..w {
            if !visible(x, y) {
                continue;
            }
            // The directions that lead from a cleared neighbor into the art.
            let inward = [
                (x > 0 && !visible(x - 1, y)).then_some((1, 0)),
                (x + 1 < w && !visible(x + 1, y)).then_some((-1, 0)),
                (y > 0 && !visible(x, y - 1)).then_some((0, 1)),
                (y + 1 < h && !visible(x, y + 1)).then_some((0, -1)),
            ];
            if inward.iter().all(Option::is_none) {
                continue;
            }
            edge += 1;
            if !matches_color(pixels.get_pixel(x, y), key, distance) {
                continue;
            }
            let mut leftover = false;
            for (dx, dy) in inward.into_iter().flatten() {
                if !covers_art(x, y, (dx, dy)) {
                    continue;
                }
                leftover = true;
                // The outline ends at the first pixel in another color.
                let (mut x, mut y) = (i64::from(x), i64::from(y));
                for _ in 0..=reach {
                    if !(0..i64::from(w)).contains(&x) || !(0..i64::from(h)).contains(&y) {
                        break;
                    }
                    let (column, row) = (x as u32, y as u32);
                    if visible(column, row) {
                        if !matches_color(pixels.get_pixel(column, row), key, distance) {
                            break;
                        }
                        marked[(row * w + column) as usize] = true;
                    }
                    (x, y) = (x + dx, y + dy);
                }
            }
            keyed += u64::from(leftover);
        }
    }
    // At a corner the outline goes on both ways, so no art lies behind it.
    let corners: Vec<u32> = (0..w * h)
        .filter(|&at| {
            let pixel = pixels.get_pixel(at % w, at / w);
            pixel[3] != 0
                && !marked[at as usize]
                && matches_color(pixel, key, distance)
                && is_open(pixels, at)
                && ((at % w > 0 && marked[at as usize - 1])
                    || (at % w + 1 < w && marked[at as usize + 1]))
        })
        .collect();
    for at in corners {
        marked[at as usize] = true;
    }
    Ok(Outline {
        marked,
        keyed,
        edge,
    })
}

/// The marked positions as runs of a first index and a length.
fn runs(marked: &[bool]) -> Vec<[u32; 2]> {
    let mut start = 0;
    marked
        .chunk_by(|a, b| a == b)
        .filter_map(|run| {
            let first = start;
            start += run.len() as u32;
            run[0].then_some([first, run.len() as u32])
        })
        .collect()
}

/// Mark every pixel within `reach` of a marked one.
fn spread(marked: &mut [bool], (w, h): (u32, u32), reach: u32) {
    let mut along = |start: u32, step: u32, length: u32| {
        let at = |i: u32| (start + i * step) as usize;
        let line: Vec<bool> = (0..length).map(|i| marked[at(i)]).collect();
        let mut until = 0;
        for i in 0..length {
            if line[i as usize] {
                until = i + reach + 1;
            }
            marked[at(i)] |= i < until;
        }
        let mut from = length;
        for i in (0..length).rev() {
            if line[i as usize] {
                from = i.saturating_sub(reach);
            }
            marked[at(i)] |= i >= from;
        }
    };
    for y in 0..h {
        along(y * w, 1, w);
    }
    for x in 0..w {
        along(x, w, h);
    }
}

/// Which background-colored areas count as enclosed.
#[derive(Clone, Copy)]
enum Areas {
    /// The border flood ran just before, so it reached every open one.
    All,
    /// At least this large and without a side open to the outside. A pale
    /// highlight on the silhouette belongs to the art.
    Closed(usize),
}

/// Whether a pixel lies on the image edge or next to a transparent one.
fn is_open(image: &Rgba16Image, index: u32) -> bool {
    let (w, h) = image.dimensions();
    let (x, y) = (index % w, index / w);
    let clear = |x: u32, y: u32| image.get_pixel(x, y)[3] == 0;
    x == 0
        || y == 0
        || x + 1 == w
        || y + 1 == h
        || clear(x - 1, y)
        || clear(x + 1, y)
        || clear(x, y - 1)
        || clear(x, y + 1)
}

/// Count the four-connected background-colored areas the border flood could
/// not reach, and clear them on request. Specks inside a soft edge are not
/// areas; a native-size sprite counts every pixel.
fn enclosed_background(
    image: &mut Rgba16Image,
    color: [u16; 3],
    tolerance: u16,
    areas: Areas,
    remove: bool,
    mut marked: Option<&mut [bool]>,
    token: &CancellationToken,
) -> Result<u32, BackgroundError> {
    let (w, h) = image.dimensions();
    let (closed, smallest) = match areas {
        Areas::All => (false, 1),
        Areas::Closed(smallest) => (true, smallest),
    };
    let smallest = smallest.max(soft_edge_depth(w, h).pow(2) as usize);
    let mut seen = vec![false; (w * h) as usize];
    let mut count = 0;
    let mut area = Vec::new();
    for index in 0..w * h {
        if index % 1024 == 0 {
            check(token)?;
        }
        area.clear();
        let mut visit = |area: &mut Vec<u32>, x, y| {
            let index = y * w + x;
            let pixel = image.get_pixel(x, y);
            if !seen[index as usize] && pixel[3] != 0 && matches_color(pixel, color, tolerance) {
                seen[index as usize] = true;
                area.push(index);
            }
        };
        visit(&mut area, index % w, index / w);
        let mut next = 0;
        while let Some(&current) = area.get(next) {
            if next % 1024 == 0 {
                check(token)?;
            }
            next += 1;
            let (x, y) = (current % w, current / w);
            if x > 0 {
                visit(&mut area, x - 1, y);
            }
            if x + 1 < w {
                visit(&mut area, x + 1, y);
            }
            if y > 0 {
                visit(&mut area, x, y - 1);
            }
            if y + 1 < h {
                visit(&mut area, x, y + 1);
            }
        }
        if area.len() < smallest || (closed && area.iter().any(|&at| is_open(image, at))) {
            continue;
        }
        count += 1;
        if let Some(marked) = marked.as_deref_mut() {
            for &pixel in &area {
                marked[pixel as usize] = true;
            }
        }
        if remove {
            for &pixel in &area {
                image.get_pixel_mut(pixel % w, pixel / w)[3] = 0;
            }
        }
    }
    Ok(count)
}

pub(super) fn border(w: u32, h: u32) -> impl Iterator<Item = (u32, u32)> {
    (0..w)
        .map(|x| (x, 0))
        .chain((1..h - 1).flat_map(move |y| [(0, y), (w - 1, y)]))
        .chain((0..w).map(move |x| (x, h - 1)))
}

fn remove_border(
    image: &mut Rgba16Image,
    color: [u16; 3],
    tolerance: u16,
    token: &CancellationToken,
) -> Result<(), BackgroundError> {
    let (w, h) = image.dimensions();
    let mut queue = VecDeque::new();
    let mut seen = vec![false; (w * h) as usize];
    let mut matched = false;
    let mut visit = |image: &mut Rgba16Image, queue: &mut VecDeque<u32>, x, y| {
        let index = y * w + x;
        let p = image.get_pixel_mut(x, y);
        if !seen[index as usize]
            && (p[3] == 0 || (0..3).all(|i| p[i].abs_diff(color[i]) <= tolerance))
        {
            seen[index as usize] = true;
            matched |= p[3] != 0;
            p[3] = 0;
            queue.push_back(index);
        }
    };
    for (x, y) in border(w, h) {
        visit(image, &mut queue, x, y);
    }
    let mut processed = 0;
    while let Some(index) = queue.pop_front() {
        if processed % 1024 == 0 {
            check(token)?;
        }
        processed += 1;
        let (x, y) = (index % w, index / w);
        if x > 0 {
            visit(image, &mut queue, x - 1, y);
        }
        if x + 1 < w {
            visit(image, &mut queue, x + 1, y);
        }
        if y > 0 {
            visit(image, &mut queue, x, y - 1);
        }
        if y + 1 < h {
            visit(image, &mut queue, x, y + 1);
        }
    }
    if !matched || processed == w * h {
        return Err(BackgroundError::AmbiguousBackground);
    }
    Ok(())
}

/// Estimate straight color and coverage only when a short ray into the
/// foreground supports the same matte-to-foreground color mixture.
fn refine_composited_edges(
    image: &mut Rgba16Image,
    matte: [u16; 3],
    token: &CancellationToken,
) -> Result<(), BackgroundError> {
    let (width, height) = image.dimensions();
    let mut edits = Vec::new();
    for y in 0..height {
        check(token)?;
        for x in 0..width {
            if let Some(pixel) = estimate_edge_pixel(image, x, y, matte) {
                edits.push((x, y, pixel));
            }
        }
    }
    for (x, y, pixel) in edits {
        image.put_pixel(x, y, pixel);
    }
    Ok(())
}

fn estimate_edge_pixel(image: &Rgba16Image, x: u32, y: u32, matte: [u16; 3]) -> Option<Rgba<u16>> {
    let center = image.get_pixel(x, y);
    if center[3] == 0 || x == 0 || y == 0 || x + 1 == image.width() || y + 1 == image.height() {
        return None;
    }
    if [
        image.get_pixel(x - 1, y),
        image.get_pixel(x + 1, y),
        image.get_pixel(x, y - 1),
        image.get_pixel(x, y + 1),
    ]
    .iter()
    .all(|pixel| pixel[3] != 0)
    {
        return None;
    }
    let mut estimate = None;
    for dy in -1..=1 {
        for dx in -1..=1 {
            let toward = |steps| {
                image.get_pixel_checked(
                    x.checked_add_signed(dx * steps)?,
                    y.checked_add_signed(dy * steps)?,
                )
            };
            if let (Some(near), Some(far)) = (toward(1), toward(2))
                && far[3] != 0
                && near[3] != 0
                && let Some(alpha) = matte_coverage(center, far, matte)
                && (0.08..=0.75).contains(&alpha)
                && matte_coverage(near, far, matte).is_some_and(|inner| inner >= alpha + 0.04)
            {
                let candidate = Rgba([
                    far[0],
                    far[1],
                    far[2],
                    (alpha * f64::from(u16::MAX)).round() as u16,
                ]);
                if estimate.is_some_and(|previous| previous != candidate) {
                    return None;
                }
                estimate = Some(candidate);
            }
        }
    }
    estimate
}

fn matte_coverage(pixel: &Rgba<u16>, foreground: &Rgba<u16>, matte: [u16; 3]) -> Option<f64> {
    let delta = matte.map(f64::from);
    let direction = std::array::from_fn::<_, 3, _>(|i| f64::from(foreground[i]) - delta[i]);
    let norm = direction.iter().map(|value| value * value).sum::<f64>();
    if norm < f64::from(32 * 257).powi(2) {
        return None;
    }
    let alpha = (0..3)
        .map(|i| (f64::from(pixel[i]) - delta[i]) * direction[i])
        .sum::<f64>()
        / norm;
    ((0.0..=1.0).contains(&alpha)
        && (0..3).all(|i| (f64::from(pixel[i]) - delta[i] - alpha * direction[i]).abs() <= 257.0))
    .then_some(alpha)
}

/// Recompute from the preserved pre-threshold image, never from a previous
/// preview. None keeps gradual alpha. Some is an inclusive 8-bit cutoff that
/// binarizes only a single-object image; zero-alpha pixels stay transparent.
pub fn apply_alpha_threshold(
    preserved: &DynamicImage,
    threshold: Option<u8>,
    profile: AlphaProfile,
    token: &CancellationToken,
) -> Result<DynamicImage, BackgroundError> {
    if profile == AlphaProfile::PreserveGradients {
        check(token)?;
        return if threshold.is_some() {
            Err(BackgroundError::UnsupportedProfile)
        } else {
            Ok(rgba_copy(preserved))
        };
    }
    validate(preserved, token)?;
    let mut result = preserved.to_rgba16();
    if let Some(threshold) = threshold {
        let cutoff = u16::from(threshold) * 257;
        for (i, pixel) in result.pixels_mut().enumerate() {
            if i % 1024 == 0 {
                check(token)?;
            }
            pixel[3] = if pixel[3] != 0 && pixel[3] >= cutoff {
                u16::MAX
            } else {
                0
            };
        }
    } else {
        single_object(&mut result, token)?;
    }
    check(token)?;
    Ok(rgba_output(result, preserved))
}

// A pixel label identifies its eight-connected component. Faint noise is
// relabeled in place so the final pass only needs the winning label.
fn separate_keyed_pieces(
    image: &mut Rgba16Image,
    remove: bool,
    token: &CancellationToken,
) -> Result<Option<SeparatePieces>, BackgroundError> {
    let (w, h) = image.dimensions();
    let mut labels = vec![0; (w * h) as usize];
    let mut frontier = VecDeque::new();
    let mut main = 0;
    let mut main_area = 0;
    let mut count = 0;
    for index in 0..w * h {
        if index % 1024 == 0 {
            check(token)?;
        }
        if labels[index as usize] != 0 || image.get_pixel(index % w, index / w)[3] == 0 {
            continue;
        }
        let label = index + 1;
        labels[index as usize] = label;
        frontier.push_back(index);
        let (mut area, mut peak, mut tiny) = (0, 0, [0; 4]);
        while let Some(current) = frontier.pop_front() {
            if area % 1024 == 0 {
                check(token)?;
            }
            let (x, y) = (current % w, current / w);
            peak = peak.max(image.get_pixel(x, y)[3]);
            if area < tiny.len() {
                tiny[area] = current;
            }
            area += 1;
            for ny in y.saturating_sub(1)..=(y + 1).min(h - 1) {
                for nx in x.saturating_sub(1)..=(x + 1).min(w - 1) {
                    let adjacent = ny * w + nx;
                    if labels[adjacent as usize] == 0 && image.get_pixel(nx, ny)[3] != 0 {
                        labels[adjacent as usize] = label;
                        frontier.push_back(adjacent);
                    }
                }
            }
        }
        if peak <= 32 * 257 && area <= tiny.len() {
            for pixel in &tiny[..area] {
                labels[*pixel as usize] = u32::MAX;
            }
            continue;
        }
        count += 1;
        if peak >= 128 * 257 && area > main_area {
            main = label;
            main_area = area;
        }
    }
    if main == 0 {
        return Err(BackgroundError::AmbiguousBackground);
    }
    if count == 1 {
        return Ok(None);
    }
    let mut mask = (!remove).then(|| image::GrayAlphaImage::new(w, h));
    for (index, label) in labels.into_iter().enumerate() {
        if index % 1024 == 0 {
            check(token)?;
        }
        if label != 0 && label != main && label != u32::MAX {
            let (x, y) = (index as u32 % w, index as u32 / w);
            if let Some(mask) = &mut mask {
                mask.put_pixel(x, y, image::LumaA([255, 255]));
            } else {
                image.get_pixel_mut(x, y)[3] = 0;
            }
        }
    }
    Ok(mask.map(|mask| SeparatePieces {
        count: count - 1,
        mask: DynamicImage::ImageLumaA8(mask),
    }))
}

// Eight-connected positive alpha preserves one-pixel diagonal features. The
// only discardable component is independent, extremely faint and tiny;
// anything larger/stronger is potentially intentional. Require a visible
// core and refuse all other components rather than selecting the largest.
fn single_object(
    image: &mut Rgba16Image,
    token: &CancellationToken,
) -> Result<(), BackgroundError> {
    let (w, h) = image.dimensions();
    let mut seen = vec![false; (w * h) as usize];
    let mut core = false;
    let mut frontier = VecDeque::new();
    let mut processed = 0;
    for index in 0..w * h {
        if index % 1024 == 0 {
            check(token)?;
        }
        if seen[index as usize] || image.get_pixel(index % w, index / w)[3] == 0 {
            continue;
        }
        seen[index as usize] = true;
        frontier.push_back(index);
        let mut area = 0;
        let mut peak = 0;
        let mut tiny = [0; 4];
        while let Some(current) = frontier.pop_front() {
            if processed % 1024 == 0 {
                check(token)?;
            }
            processed += 1;
            let (x, y) = (current % w, current / w);
            peak = peak.max(image.get_pixel(x, y)[3]);
            if area < tiny.len() {
                tiny[area] = current;
            }
            area += 1;
            for ny in y.saturating_sub(1)..=(y + 1).min(h - 1) {
                for nx in x.saturating_sub(1)..=(x + 1).min(w - 1) {
                    let adjacent = ny * w + nx;
                    if !seen[adjacent as usize] && image.get_pixel(nx, ny)[3] != 0 {
                        seen[adjacent as usize] = true;
                        frontier.push_back(adjacent);
                    }
                }
            }
        }
        if peak >= 128 * 257 && !core {
            core = true;
        } else if peak <= 32 * 257 && area <= tiny.len() {
            for p in &tiny[..area] {
                image.get_pixel_mut(p % w, p / w)[3] = 0;
            }
        } else {
            return Err(BackgroundError::AmbiguousBackground);
        }
    }
    if !core {
        return Err(BackgroundError::AmbiguousBackground);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edge_distance_keeps_sixteen_bit_differences_and_ignores_clear_pixels() {
        let mut image = Rgba16Image::from_pixel(2, 2, Rgba([0, 32896, 32896, 0]));
        image.put_pixel(0, 0, Rgba([32897, 32896, 32896, u16::MAX]));
        let image = DynamicImage::ImageRgba16(image);
        assert_eq!(edge_distance(&image, [128; 3]), 1);
    }
}
