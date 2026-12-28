//! The options ticket 27.03 rejected, and the numbers that compare them. The
//! product uses none of this.

use gameartcraft_core::tilesets::{
    EAST, GUIDE_BACKGROUND, Ground, JoinDirection, NORTH, PlatformSet, SOUTH, TileNumber, TileSet,
    WEST,
};
use image::{Rgba, RgbaImage, imageops};
use std::collections::HashSet;

/// Sum of the RGB steps between two pixels. A step in the outline counts as the
/// largest colour step.
pub fn step(a: &Rgba<u8>, b: &Rgba<u8>) -> u64 {
    match (a[3] >= 128, b[3] >= 128) {
        (false, false) => 0,
        (true, true) => (0..3).map(|c| u64::from(a[c].abs_diff(b[c]))).sum(),
        _ => 765,
    }
}

pub fn colours<'a>(images: impl Iterator<Item = &'a RgbaImage>) -> HashSet<[u8; 3]> {
    let visible = images
        .flat_map(|image| image.pixels())
        .filter(|pixel| pixel[3] > 0);
    visible
        .map(|pixel| [pixel[0], pixel[1], pixel[2]])
        .collect()
}

fn ratio(across: (u64, u64), inside: (u64, u64)) -> f64 {
    let mean = |(sum, count): (u64, u64)| sum as f64 / count.max(1) as f64;
    (mean(across) / mean(inside).max(0.01) * 100.0).round() / 100.0
}

fn add(total: &mut (u64, u64), value: u64) {
    total.0 += value;
    total.1 += 1;
}

fn add_art(total: &mut (u64, u64), a: &Rgba<u8>, b: &Rgba<u8>) {
    if a[3] >= 128 && b[3] >= 128 {
        add(total, step(a, b));
    }
}

/// How much the art changes over a join, against the same distance inside the
/// tiles. 1 means a join looks like any other place. The touching lines are
/// skipped, so a repeated line does not flatter the result. Steps between art and
/// air are left out: the outline is not a seam.
pub fn join_contrast(set: &TileSet) -> f64 {
    let (size, mut across, mut inside) = (set.tile_size(), (0, 0), (0, 0));
    for join in PlatformSet::Hills.joins() {
        let (first, second) = (set.get(join.first).unwrap(), set.get(join.second).unwrap());
        for along in 0..size {
            let (a, b) = match join.direction {
                JoinDirection::SideBySide => ((size - 2, along), (1, along)),
                JoinDirection::Stacked => ((along, size - 2), (along, 1)),
            };
            add_art(
                &mut across,
                first.get_pixel(a.0, a.1),
                second.get_pixel(b.0, b.1),
            );
        }
    }
    for (_, tile) in set.iter() {
        for y in 1..size - 1 {
            for x in 1..size - 1 {
                add_art(
                    &mut inside,
                    tile.get_pixel(x - 1, y),
                    tile.get_pixel(x + 1, y),
                );
                add_art(
                    &mut inside,
                    tile.get_pixel(x, y - 1),
                    tile.get_pixel(x, y + 1),
                );
            }
        }
    }
    ratio(across, inside)
}

/// The same for a texture and its next copy. `repeated` is true when the last
/// line of the tile is also its first.
pub fn texture_contrast(tile: &RgbaImage, repeated: bool) -> f64 {
    let (width, height) = tile.dimensions();
    let skip = u32::from(repeated);
    let (mut across, mut inside) = ((0, 0), (0, 0));
    for y in 0..height {
        add(
            &mut across,
            step(tile.get_pixel(width - 1, y), tile.get_pixel(skip, y)),
        );
        for x in 1..width {
            add(
                &mut inside,
                step(tile.get_pixel(x - 1, y), tile.get_pixel(x, y)),
            );
        }
    }
    for x in 0..width {
        add(
            &mut across,
            step(tile.get_pixel(x, height - 1), tile.get_pixel(x, skip)),
        );
        for y in 1..height {
            add(
                &mut inside,
                step(tile.get_pixel(x, y - 1), tile.get_pixel(x, y)),
            );
        }
    }
    ratio(across, inside)
}

fn mix(a: &Rgba<u8>, b: &Rgba<u8>, share: f64) -> Rgba<u8> {
    let alpha = |pixel: &Rgba<u8>, share: f64| f64::from(pixel[3]) / 255.0 * share;
    let (near, far) = (alpha(a, share), alpha(b, 1.0 - share));
    let whole = near + far;
    if whole < 0.5 {
        return Rgba([0; 4]);
    }
    let channel = |c| ((f64::from(a[c]) * near + f64::from(b[c]) * far) / whole).round() as u8;
    Rgba([channel(0), channel(1), channel(2), 255])
}

/// Rejected: fade each raw tile into the shared edge pixels, with no weight left
/// in the middle.
pub fn fade_joins(raw: &TileSet, shared: &TileSet) -> TileSet {
    let size = raw.tile_size();
    let band = size / 6;
    let mut faded = raw.clone();
    for (tile, image) in raw.iter() {
        let edges = shared.get(tile).unwrap();
        let mut result = image.clone();
        for side in [NORTH, SOUTH, WEST, EAST] {
            if !tile.has(side) {
                continue;
            }
            for along in 0..size {
                for depth in 0..band {
                    let at = |depth: u32| match side {
                        NORTH => (along, depth),
                        SOUTH => (along, size - 1 - depth),
                        WEST => (depth, along),
                        _ => (size - 1 - depth, along),
                    };
                    let ((x, y), (edge_x, edge_y)) = (at(depth), at(0));
                    let share = 1.0 - f64::from(depth) / f64::from(band);
                    let pixel = mix(
                        edges.get_pixel(edge_x, edge_y),
                        result.get_pixel(x, y),
                        share,
                    );
                    result.put_pixel(x, y, pixel);
                }
            }
        }
        faded.insert(tile, result).unwrap();
    }
    faded
}

/// Rejected: draw all 23 tiles from the quarters of 13 of them.
pub fn recompose(joined: &TileSet) -> TileSet {
    const DONORS: [u8; 13] = [1, 2, 3, 8, 9, 10, 11, 12, 14, 15, 16, 18, 19];
    let mut few = joined.clone();
    for tile in PlatformSet::Hills.tiles() {
        if !DONORS.contains(&tile.get()) {
            few.remove(tile);
        }
    }
    let donors = few.clone();
    for tile in donors.missing(PlatformSet::Hills) {
        few.insert(tile, donors.compose(tile).unwrap().image)
            .unwrap();
    }
    few
}

pub fn draw_ground(ground: Ground, set: &TileSet, back: Rgba<u8>) -> RgbaImage {
    let size = set.tile_size();
    let mut map = RgbaImage::from_pixel(ground.columns() * size, ground.rows() * size, back);
    for (column, row, tile) in ground.cells() {
        if let Some(image) = set.get(tile) {
            let (x, y) = (i64::from(column * size), i64::from(row * size));
            imageops::overlay(&mut map, image, x, y);
        }
    }
    map
}

/// Mark in red the joins on the drawn ground that do not match.
pub fn mark_breaks(map: &mut RgbaImage, ground: Ground, set: &TileSet) -> u32 {
    let size = set.tile_size();
    let breaks = set.check(PlatformSet::Hills).joins.unwrap().breaks;
    let mut marked = 0;
    for (column, row, first) in ground.cells() {
        for (direction, x, y) in [
            (JoinDirection::SideBySide, column + 1, row),
            (JoinDirection::Stacked, column, row + 1),
        ] {
            let second: Option<TileNumber> = ground.tile(x, y);
            let is_broken = breaks.iter().any(|found| {
                let join = found.join;
                (join.direction, join.first, Some(join.second)) == (direction, first, second)
            });
            if !is_broken {
                continue;
            }
            marked += 1;
            for along in size / 4..size * 3 / 4 {
                let (x, y) = match direction {
                    JoinDirection::SideBySide => (x * size, y * size + along),
                    JoinDirection::Stacked => (x * size + along, y * size),
                };
                map.put_pixel(x, y, Rgba([255, 40, 60, 255]));
            }
        }
    }
    marked
}

/// Separate pieces of art on the flat background, as width and height.
pub fn pieces(sheet: &RgbaImage) -> Vec<[u32; 2]> {
    let (width, height) = sheet.dimensions();
    let is_air = |x, y| {
        let pixel = sheet.get_pixel(x, y);
        (0..3).all(|c| pixel[c].abs_diff(GUIDE_BACKGROUND[c]) <= 72)
    };
    let mut seen = vec![false; (width * height) as usize];
    let mut found = Vec::new();
    for start in (0..height).flat_map(|y| (0..width).map(move |x| (x, y))) {
        let (mut open, mut area) = (vec![start], 0);
        let mut bounds = [start.0, start.1, start.0, start.1];
        while let Some((x, y)) = open.pop() {
            if x >= width || y >= height || is_air(x, y) {
                continue;
            }
            if std::mem::replace(&mut seen[(y * width + x) as usize], true) {
                continue;
            }
            area += 1;
            bounds = [
                bounds[0].min(x),
                bounds[1].min(y),
                bounds[2].max(x),
                bounds[3].max(y),
            ];
            let (left, up) = (x.wrapping_sub(1), y.wrapping_sub(1));
            open.extend([(left, y), (x + 1, y), (x, up), (x, y + 1)]);
        }
        if area > 1000 {
            found.push([bounds[2] - bounds[0] + 1, bounds[3] - bounds[1] + 1]);
        }
    }
    found
}

/// Percent of the picture where art and air stand where the guide wants them.
pub fn follows_guide(sheet: &RgbaImage, guide: &RgbaImage) -> f64 {
    let is_air = |pixel: &Rgba<u8>| (0..3).all(|c| pixel[c].abs_diff(GUIDE_BACKGROUND[c]) <= 72);
    let (width, height) = sheet.dimensions();
    let same = sheet.enumerate_pixels().filter(|(x, y, pixel)| {
        let wanted = guide.get_pixel(x * guide.width() / width, y * guide.height() / height);
        is_air(pixel) == is_air(wanted)
    });
    (same.count() as f64 / f64::from(width * height) * 1000.0).round() / 10.0
}

/// Largest difference in mean brightness between two quarters of a texture.
pub fn light_drift(source: &RgbaImage) -> f64 {
    let (half_width, half_height) = (source.width() / 2, source.height() / 2);
    let means = [(0, 0), (1, 0), (0, 1), (1, 1)].map(|(x, y)| {
        let quarter = imageops::crop_imm(
            source,
            x * half_width,
            y * half_height,
            half_width,
            half_height,
        );
        let sum = quarter
            .to_image()
            .pixels()
            .map(|p| u64::from(p[0]) + u64::from(p[1]) + u64::from(p[2]))
            .sum::<u64>();
        sum as f64 / f64::from(3 * half_width * half_height)
    });
    let range = means.iter().copied().fold(f64::MIN, f64::max)
        - means.iter().copied().fold(f64::MAX, f64::min);
    (range * 10.0).round() / 10.0
}

/// Rejected: fade the art beyond the tile into its first quarter. `shared` keeps
/// the last line equal to the first; otherwise the first line is the one that
/// really follows it.
pub fn fade_texture(art: &RgbaImage, size: u32, shared: bool) -> RgbaImage {
    let period = size - u32::from(shared);
    let band = size / 4;
    let fade = |along: u32| 1.0 - f64::from(along) / f64::from(band);
    let sideways = RgbaImage::from_fn(size, period + band, |x, y| {
        let own = art.get_pixel(x, y);
        if x < band {
            mix(art.get_pixel(period + x, y), own, fade(x))
        } else {
            *own
        }
    });
    RgbaImage::from_fn(size, size, |x, y| {
        let own = sideways.get_pixel(x, y);
        if y < band {
            mix(sideways.get_pixel(x, period + y), own, fade(y))
        } else {
            *own
        }
    })
}

/// How a grass and dirt transition tile is drawn from its four corners.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Transition {
    /// One of the two textures per pixel, from an uneven border.
    CornerCut,
    AlphaFade,
    Quarters,
}

/// Tile `corners` (bits: top left, top right, bottom left, bottom right; set is
/// `upper`) in one of two centre forms.
pub fn transition_tile(
    kind: Transition,
    upper: &RgbaImage,
    lower: &RgbaImage,
    corners: u8,
    centre: u8,
) -> RgbaImage {
    let size = upper.width();
    let last = f64::from(size - 1);
    let corner = |bit: u8| f64::from(corners >> bit & 1);
    RgbaImage::from_fn(size, size, |x, y| {
        let (u, v) = (f64::from(x) / last, f64::from(y) / last);
        let (above, below) = (upper.get_pixel(x, y), lower.get_pixel(x, y));
        if kind == Transition::Quarters {
            let bit = u8::from(x >= size / 2) + 2 * u8::from(y >= size / 2);
            return if corner(bit) > 0.5 { *above } else { *below };
        }
        let top = corner(0) * (1.0 - u) + corner(1) * u;
        let bottom = corner(2) * (1.0 - u) + corner(3) * u;
        // Zero on every edge, so the centre form never changes a touching line.
        let middle = 16.0 * u * (1.0 - u) * v * (1.0 - v);
        let bend = if matches!(corners, 0 | 15) {
            0.0
        } else {
            middle * [0.22, -0.22][usize::from(centre)]
        };
        let share = (top * (1.0 - v) + bottom * v + bend).clamp(0.0, 1.0);
        if kind == Transition::AlphaFade {
            return mix(above, below, share);
        }
        // The unevenness repeats with the tile: its first and last lines agree.
        // Triangle waves, because `sin` may differ between machines.
        let wave = |a: f64, b: f64, phase: f64| {
            let turn = a * u + b * v + phase;
            4.0 * (turn - (turn + 0.5).floor()).abs() - 1.0
        };
        let uneven =
            0.09 * wave(2.0, 1.0, 0.1) + 0.07 * wave(-1.0, 3.0, 0.3) + 0.05 * wave(5.0, -4.0, 0.2);
        let uneven = uneven * (4.0 * share * (1.0 - share));
        if share + uneven >= 0.5 {
            *above
        } else {
            *below
        }
    })
}
