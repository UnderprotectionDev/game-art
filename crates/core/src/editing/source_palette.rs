//! A small palette of the artwork's own colors, and the vote that gives each
//! shrunken cell one of them. Every step uses integers or basic IEEE
//! arithmetic (no libm), so the same Source gives the same bytes everywhere.
use image::{ImageBuffer, Rgba};
use std::{collections::BTreeSet, sync::LazyLock};
use tokio_util::sync::CancellationToken;

type Rgba16Image = ImageBuffer<Rgba<u16>, Vec<u16>>;
type Rgb = [u16; 3];
pub(super) type Lab = [f32; 3];

/// Pixels this opaque show the artwork's color rather than a soft edge.
const OPAQUE: u16 = 200 * 257;
/// Largest summed channel difference to the left and upper neighbors inside a
/// flat area.
const FLAT_DIFFERENCE: u32 = 18 * 257;
const MIN_FLAT_PIXELS: u64 = 64;
const KMEANS_ROUNDS: usize = 12;
const COVERAGE_WEIGHT: f32 = 0.15;
const MIN_COVERAGE: f32 = 0.15;

pub(super) struct Cancelled;

fn check(token: &CancellationToken) -> Result<(), Cancelled> {
    if token.is_cancelled() {
        Err(Cancelled)
    } else {
        Ok(())
    }
}

fn rgb(pixel: &Rgba<u16>) -> Rgb {
    [pixel[0], pixel[1], pixel[2]]
}

/// sRGB decoding for 8-bit levels; `t^2.4 = t^2 * (t^(1/5))^2`.
static LINEAR: LazyLock<[f64; 256]> = LazyLock::new(|| {
    std::array::from_fn(|level| {
        let c = level as f64 / 255.0;
        if c <= 0.04045 {
            return c / 12.92;
        }
        let t = (c + 0.055) / 1.055;
        let mut root = 1.0_f64;
        for _ in 0..16 {
            let fourth = root * root * root * root;
            root -= (root * fourth - t) / (5.0 * fourth);
        }
        t * t * root * root
    })
});

fn cube_root(value: f64) -> f64 {
    if value <= 0.0 {
        return 0.0;
    }
    let mut root = f64::from_bits(value.to_bits() / 3 + 0x2A9F_7893_0000_0000);
    for _ in 0..4 {
        root = (2.0 * root + value / (root * root)) / 3.0;
    }
    root
}

/// OKLab at 8-bit channel precision, enough to rank palette colors.
pub(super) fn oklab(color: Rgb) -> Lab {
    let [r, g, b] = color.map(|channel| LINEAR[usize::from(channel >> 8)]);
    let l = cube_root(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b);
    let m = cube_root(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b);
    let s = cube_root(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b);
    [
        (0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s) as f32,
        (1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s) as f32,
        (0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s) as f32,
    ]
}

pub(super) fn distance_squared(a: Lab, b: Lab) -> f32 {
    let [x, y, z] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    x * x + y * y + z * z
}

/// Index of the nearest color; the first one wins a tie.
fn nearest(color: Lab, colors: &[Lab]) -> usize {
    let mut best = (0, f32::INFINITY);
    for (index, &candidate) in colors.iter().enumerate() {
        let distance = distance_squared(color, candidate);
        if distance < best.1 {
            best = (index, distance);
        }
    }
    best.0
}

#[derive(Clone, Copy)]
struct Bin {
    count: u64,
    sum: [u64; 3],
    /// The real Source color closest to this bin's mean, with its distance.
    sample: (u64, Rgb),
}

const EMPTY_BIN: Bin = Bin {
    count: 0,
    sum: [0; 3],
    sample: (u64::MAX, [u16::MAX; 3]),
};

fn bin_index(color: Rgb) -> usize {
    color
        .iter()
        .fold(0, |index, channel| index << 5 | usize::from(channel >> 11))
}

/// Visit the pixels accepted by `accept`, row by row.
fn visit(
    image: &Rgba16Image,
    accept: impl Fn(u32, u32, &Rgba<u16>) -> bool,
    token: &CancellationToken,
    mut each: impl FnMut(Rgb),
) -> Result<(), Cancelled> {
    for (y, row) in image.enumerate_rows() {
        check(token)?;
        for (x, _, pixel) in row {
            if accept(x, y, pixel) {
                each(rgb(pixel));
            }
        }
    }
    Ok(())
}

/// Two passes: bin means first, then the closest real color to each mean.
fn collect_bins(
    image: &Rgba16Image,
    accept: impl Fn(u32, u32, &Rgba<u16>) -> bool,
    token: &CancellationToken,
) -> Result<Vec<Bin>, Cancelled> {
    let mut bins = vec![EMPTY_BIN; 1 << 15];
    visit(image, &accept, token, |color| {
        let bin = &mut bins[bin_index(color)];
        bin.count += 1;
        for (sum, channel) in bin.sum.iter_mut().zip(color) {
            *sum += u64::from(channel);
        }
    })?;
    let means: Vec<[u64; 3]> = bins
        .iter()
        .map(|bin| bin.sum.map(|sum| sum / bin.count.max(1)))
        .collect();
    visit(image, &accept, token, |color| {
        let index = bin_index(color);
        let distance = color
            .iter()
            .zip(means[index])
            .map(|(&channel, mean)| u64::from(channel).abs_diff(mean).pow(2))
            .sum();
        let sample = &mut bins[index].sample;
        *sample = (*sample).min((distance, color));
    })?;
    bins.retain(|bin| bin.count > 0);
    Ok(bins)
}

fn is_flat(image: &Rgba16Image, x: u32, y: u32, pixel: &Rgba<u16>) -> bool {
    let close = |neighbor: &Rgba<u16>| {
        neighbor[3] >= OPAQUE
            && (0..3)
                .map(|c| u32::from(pixel[c].abs_diff(neighbor[c])))
                .sum::<u32>()
                <= FLAT_DIFFERENCE
    };
    pixel[3] >= OPAQUE
        && x > 0
        && y > 0
        && close(image.get_pixel(x - 1, y))
        && close(image.get_pixel(x, y - 1))
}

/// Flat areas hold the artwork's own colors; soft edges only hold mixtures.
/// Without enough of them use every opaque pixel, then every visible one.
fn representative_bins(
    image: &Rgba16Image,
    limit: usize,
    token: &CancellationToken,
) -> Result<Vec<Bin>, Cancelled> {
    let total = |bins: &[Bin]| bins.iter().map(|bin| bin.count).sum::<u64>();
    let opaque = image.pixels().filter(|pixel| pixel[3] >= OPAQUE).count() as u64;
    let mut bins = collect_bins(image, |x, y, pixel| is_flat(image, x, y, pixel), token)?;
    if total(&bins) < MIN_FLAT_PIXELS.max(opaque / 20) {
        bins = collect_bins(image, |_, _, pixel| pixel[3] >= OPAQUE, token)?;
        if bins.is_empty() {
            bins = collect_bins(image, |_, _, pixel| pixel[3] > 0, token)?;
        }
    }
    // Stray specks must not take a palette slot from a color that is used.
    let minimum = (total(&bins) / 50_000).max(8);
    let used = bins.iter().filter(|bin| bin.count >= minimum).count();
    if used >= limit {
        bins.retain(|bin| bin.count >= minimum);
    }
    Ok(bins)
}

/// Weighted farthest-point seeding and k-means, then back to real colors.
fn cluster(bins: &[Bin], limit: usize) -> Vec<Rgb> {
    let points: Vec<(Lab, f32)> = bins
        .iter()
        .map(|bin| {
            let mean = bin.sum.map(|sum| (sum / bin.count) as u16);
            (oklab(mean), (bin.count as f64).sqrt() as f32)
        })
        .collect();
    let mut centers: Vec<Lab> = Vec::with_capacity(limit);
    let mut separation = vec![f32::INFINITY; points.len()];
    while centers.len() < limit.min(points.len()) {
        let mut best = (0, -1.0_f32);
        for (index, &(_, weight)) in points.iter().enumerate() {
            let score = if centers.is_empty() {
                weight
            } else {
                separation[index] * weight
            };
            if score > best.1 {
                best = (index, score);
            }
        }
        let center = points[best.0].0;
        centers.push(center);
        for (separation, &(point, _)) in separation.iter_mut().zip(&points) {
            *separation = separation.min(distance_squared(point, center));
        }
    }
    for _ in 0..KMEANS_ROUNDS {
        let mut sums = vec![([0.0_f64; 3], 0.0_f64); centers.len()];
        for &(point, weight) in &points {
            let (sum, total) = &mut sums[nearest(point, &centers)];
            for (sum, value) in sum.iter_mut().zip(point) {
                *sum += f64::from(value) * f64::from(weight);
            }
            *total += f64::from(weight);
        }
        for (center, (sum, total)) in centers.iter_mut().zip(sums) {
            if total > 0.0 {
                *center = sum.map(|sum| (sum / total) as f32);
            }
        }
    }
    let samples: Vec<Lab> = bins.iter().map(|bin| oklab(bin.sample.1)).collect();
    centers
        .into_iter()
        .map(|center| bins[nearest(center, &samples)].sample.1)
        .collect()
}

/// Every visible color, or `None` when there are more than `limit`.
fn few_colors(
    image: &Rgba16Image,
    limit: usize,
    token: &CancellationToken,
) -> Result<Option<BTreeSet<Rgb>>, Cancelled> {
    let mut colors = BTreeSet::new();
    let mut last = None;
    for row in image.rows() {
        check(token)?;
        for pixel in row {
            if pixel[3] > 0 && last != Some(rgb(pixel)) {
                last = Some(rgb(pixel));
                colors.insert(rgb(pixel));
                if colors.len() > limit {
                    return Ok(None);
                }
            }
        }
    }
    Ok(Some(colors))
}

const LABEL_CACHE_SIZE: usize = 1 << 16;

pub(super) struct SourcePalette {
    colors: Vec<Rgb>,
    labs: Vec<Lab>,
    limit: usize,
    /// The palette holds every visible Source color, so labels are exact.
    exact: bool,
    /// Bounded cache keyed by the original 16-bit RGB samples.
    labels: Vec<Option<(Rgb, u8)>>,
}

impl SourcePalette {
    /// `None` when nothing is visible.
    pub(super) fn from_image(
        image: &Rgba16Image,
        limit: u8,
        token: &CancellationToken,
    ) -> Result<Option<Self>, Cancelled> {
        let limit = usize::from(limit);
        let few = few_colors(image, limit, token)?;
        let exact = few.is_some();
        // A set gives equal scores a defined order: the smaller RGB wins.
        let colors = match few {
            Some(colors) => colors,
            None => cluster(&representative_bins(image, limit, token)?, limit)
                .into_iter()
                .collect(),
        };
        if colors.is_empty() {
            return Ok(None);
        }
        let colors: Vec<Rgb> = colors.into_iter().collect();
        Ok(Some(Self {
            labs: colors.iter().copied().map(oklab).collect(),
            colors,
            limit,
            exact,
            labels: if exact {
                Vec::new()
            } else {
                vec![None; LABEL_CACHE_SIZE]
            },
        }))
    }

    pub(super) fn len(&self) -> usize {
        self.colors.len()
    }

    pub(super) fn contains(&self, color: Rgb) -> bool {
        self.colors.binary_search(&color).is_ok()
    }

    /// Called before labeling any pixels. If the palette is full, keep the
    /// new contour color in place of the most similar representative.
    pub(super) fn reserve(&mut self, color: Rgb) {
        if self.colors.len() == self.limit {
            let index = nearest(oklab(color), &self.labs);
            self.colors[index] = color;
        } else {
            self.colors.push(color);
        }
        self.colors.sort_unstable();
        self.labs = self.colors.iter().copied().map(oklab).collect();
    }

    pub(super) fn label(&mut self, pixel: &Rgba<u16>) -> usize {
        let color = rgb(pixel);
        if self.exact {
            return self.colors.binary_search(&color).unwrap_or(0);
        }
        let key = (u64::from(color[0]) << 32) | (u64::from(color[1]) << 16) | u64::from(color[2]);
        let index = (key.wrapping_mul(0x9e37_79b9_7f4a_7c15) >> 48) as usize;
        if let Some((cached, label)) = self.labels[index]
            && cached == color
        {
            return usize::from(label);
        }
        let label = nearest(oklab(color), &self.labs);
        self.labels[index] = Some((color, label as u8));
        label
    }

    /// Prefer the color covering most of the cell, as long as it stays close
    /// to the sharpened area color. `coverage` is alpha-weighted per color.
    pub(super) fn vote(&self, sharpened: Rgb, coverage: &[f64]) -> Rgb {
        let total: f64 = coverage.iter().sum();
        let largest = coverage.iter().copied().fold(0.0, f64::max);
        let target = oklab(sharpened);
        let mut best = (0, f32::NEG_INFINITY);
        for (index, &covered) in coverage.iter().enumerate() {
            let share = (covered / total) as f32;
            if share < MIN_COVERAGE && covered < largest {
                continue;
            }
            let score = COVERAGE_WEIGHT * share - distance_squared(target, self.labs[index]).sqrt();
            if score > best.1 {
                best = (index, score);
            }
        }
        self.colors[best.0]
    }

    pub(super) fn nearest_matching(
        &self,
        color: Rgb,
        accepts: impl Fn(Rgb) -> bool,
    ) -> Option<Rgb> {
        let target = oklab(color);
        self.colors
            .iter()
            .copied()
            .zip(&self.labs)
            .filter(|&(color, _)| accepts(color))
            .min_by(|&(_, a), &(_, b)| {
                distance_squared(target, *a).total_cmp(&distance_squared(target, *b))
            })
            .map(|(color, _)| color)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distinct_colors_in_the_same_bin_get_their_own_nearest_labels() {
        let colors = vec![[32768; 3], [33791; 3]];
        let mut palette = SourcePalette {
            labs: colors.iter().copied().map(oklab).collect(),
            colors,
            limit: 2,
            exact: false,
            labels: vec![None; LABEL_CACHE_SIZE],
        };
        assert_eq!(palette.label(&Rgba([32768, 32768, 32768, 65535])), 0);
        assert_eq!(palette.label(&Rgba([33791, 33791, 33791, 65535])), 1);
        assert_eq!(palette.label(&Rgba([32768, 32768, 32768, 65535])), 0);
    }

    #[test]
    fn oklab_matches_the_published_reference_colors() {
        for (color, expected) in [
            ([255, 255, 255], [1.0, 0.0, 0.0]),
            ([255, 0, 0], [0.627_955, 0.224_863, 0.125_846]),
            ([0, 255, 0], [0.866_44, -0.233_888, 0.179_498]),
            ([0, 0, 255], [0.452_014, -0.032_457, -0.311_528]),
            ([0, 0, 0], [0.0, 0.0, 0.0]),
        ] {
            let actual = oklab(color.map(|channel: u16| channel * 257));
            for (actual, expected) in actual.into_iter().zip(expected) {
                assert!((actual - expected).abs() < 1e-3, "{color:?}: {actual}");
            }
        }
    }
}
