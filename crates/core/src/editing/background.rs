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
pub const BACKGROUND_ALGORITHM_VERSION: &str = "2";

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
    },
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
    let (image, pieces) = separate_background(input, method, profile, token)?;
    if pieces.is_some() {
        return Err(BackgroundError::AmbiguousBackground);
    }
    Ok(image)
}

pub(super) struct SeparatePieces {
    pub count: u32,
    pub mask: DynamicImage,
}

pub(super) fn separate_background(
    input: &DynamicImage,
    method: BackgroundMethod,
    profile: AlphaProfile,
    token: &CancellationToken,
) -> Result<(DynamicImage, Option<SeparatePieces>), BackgroundError> {
    check(token)?;
    let inspection = inspect_background(input);
    if matches!(method, BackgroundMethod::NativeAlpha)
        || (method == BackgroundMethod::Auto && inspection.has_transparency)
    {
        if !inspection.has_transparency {
            return Err(BackgroundError::NoNativeAlpha);
        }
        if profile == AlphaProfile::PreserveGradients {
            return Ok((rgba_copy(input), None));
        }
        validate(input, token)?;
        let mut image = input.to_rgba16();
        single_object(&mut image, false, token)?;
        check(token)?;
        return Ok((rgba_output(image, input), None));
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
        } => (
            color.map(|value| u16::from(value) * 257),
            u16::from(tolerance) * 257,
            remove_pieces,
        ),
        BackgroundMethod::NativeAlpha => unreachable!(),
    };
    // A partial border match cannot distinguish a connected gradient from foreground.
    if border(image.width(), image.height()).any(|(x, y)| {
        let pixel = image.get_pixel(x, y);
        pixel[3] != 0 && (0..3).any(|i| pixel[i].abs_diff(color[i]) > tolerance)
    }) {
        return Err(BackgroundError::AmbiguousBackground);
    }
    let flat_border = border(image.width(), image.height()).all(|(x, y)| {
        let pixel = image.get_pixel(x, y);
        pixel[3] == 0 || pixel.0[..3] == color
    });
    remove_border(&mut image, color, tolerance, token)?;
    if flat_border {
        refine_composited_edges(&mut image, color, token)?;
    }
    let pieces = separate_keyed_pieces(&mut image, remove_pieces, token)?;
    check(token)?;
    Ok((rgba_output(image, input), pieces))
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
    single_object(&mut result, true, token)?;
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
    clean: bool,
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
            if clean {
                for p in &tiny[..area] {
                    image.get_pixel_mut(p % w, p / w)[3] = 0;
                }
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
