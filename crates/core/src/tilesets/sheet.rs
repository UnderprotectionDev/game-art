//! From one generated sheet to a tile set whose touching edges are equal.
//!
//! Every ground edge of every tile belongs to one of a few half-edge classes,
//! because only the corner next to it decides what it shows. One real piece of
//! the sheet is chosen per class. Each tile then takes its outermost pixels from
//! that piece and keeps its own art behind the least visible cut.

use super::{
    TilesetError,
    guide::GUIDE_MARGIN,
    model::{
        EAST, Ground, NORTH, NORTH_EAST, NORTH_WEST, PlatformSet, Quadrant, SOUTH, SOUTH_EAST,
        SOUTH_WEST, TileNumber, WEST,
    },
    pixels::{
        CLEAR, Ends, Side, VISIBLE_ALPHA, check, cover_left, difference, face_back, face_left,
        resample, transpose,
    },
    set::TileSet,
};
use crate::generation::ArtType;
use image::{Rgba, RgbaImage, imageops};
use tokio_util::sync::CancellationToken;

/// A cell counts as drawn when each quarter shows at least half of the ground the
/// guide asked for. Less than that is a hole, more is a tile in the wrong shape,
/// which the join check reports.
const DRAWN_PERCENT: u32 = 50;
/// A join may move the outline by at most a tenth of the tile, the clear margin
/// the guide leaves.
const LARGEST_OUTLINE_STEP: u32 = GUIDE_MARGIN;
/// Dearer than any cut, so another drawing of the same tile wins.
const REFUSED: u64 = u64::MAX / 8;
/// Largest channel distance from the background colour that is still background.
const BACKGROUND_TOLERANCE: u8 = 72;
const CLOSE_ART_TOLERANCE: u8 = 32;
/// Art pixels next to the background that a generated edge mixes with it.
const TINTED_RIM: u32 = 4;
/// Farther in, up to this depth, only pixels that still lean towards the
/// background colour count as tinted.
const DEEPEST_TINT: u32 = 12;
/// How far the background's strong channels must stand above its weak ones.
const TINT_LEAN: u8 = 30;
/// Largest difference between the sheet's shape and the ground's shape.
const SHAPE_TOLERANCE_PERCENT: f64 = 5.0;

/// A generated sheet at tile scale, with the background removed.
#[derive(Clone, Debug)]
pub struct TileSheet {
    image: RgbaImage,
    ground: Ground,
    tile_size: u32,
    art_type: ArtType,
}

impl TileSheet {
    /// Read `source`, painted over the guide for `ground`.
    pub fn read(
        source: &RgbaImage,
        ground: Ground,
        tile_size: u32,
        art_type: ArtType,
        cancellation: &CancellationToken,
    ) -> Result<Self, TilesetError> {
        super::check_tile_size(tile_size)?;
        let (columns, rows) = (ground.columns(), ground.rows());
        let (width, height) = (f64::from(source.width()), f64::from(source.height()));
        if source.width() < columns * 4 || source.height() < rows * 4 {
            return Err(TilesetError::SheetTooSmall);
        }
        let shape = width * f64::from(rows) / (height * f64::from(columns));
        if (shape - 1.0).abs() * 100.0 > SHAPE_TOLERANCE_PERCENT {
            return Err(TilesetError::SheetShape);
        }
        let art = remove_background(source, ground, cancellation)?;
        let image = resample(
            &art,
            [0.0, 0.0, width, height],
            (columns * tile_size, rows * tile_size),
            art_type,
            cancellation,
        )?;
        Ok(Self {
            image,
            ground,
            tile_size,
            art_type,
        })
    }

    /// The tiles exactly as drawn, without any join work.
    pub fn cut_out(&self) -> TileSet {
        let mut set = TileSet::empty(self.tile_size, self.art_type);
        for (column, row, tile) in self.drawn_cells() {
            if set.get(tile).is_none() {
                set.put(tile, self.cell(column, row));
            }
        }
        set
    }

    /// The tiles with equal touching edges. A tile that is not drawn anywhere on
    /// the sheet stays missing.
    pub fn joined(&self, cancellation: &CancellationToken) -> Result<TileSet, TilesetError> {
        let band = join_band(self.tile_size);
        let vertex = self.fill_vertex(band);
        let upright = Seams::new(&Plane::new(self, false), band, vertex.as_ref());
        check(cancellation)?;
        let level = Seams::new(
            &Plane::new(self, true),
            band,
            vertex.as_ref().map(transpose).as_ref(),
        );
        let cells = self.drawn_cells();
        let mut set = TileSet::empty(self.tile_size, self.art_type);
        for tile in PlatformSet::Hills.tiles() {
            let mut best: Option<(u64, RgbaImage)> = None;
            for &(column, row, _) in cells.iter().filter(|cell| cell.2 == tile) {
                check(cancellation)?;
                let mut image = self.cell(column, row);
                let mut cost = 0;
                // Left and right come last: they decide the corners that four
                // tiles share.
                for (side, seams) in [
                    (Side::Top, &level),
                    (Side::Bottom, &level),
                    (Side::Left, &upright),
                    (Side::Right, &upright),
                ] {
                    cost += seams.join(&mut image, tile, side, self);
                }
                if best.as_ref().is_none_or(|(lowest, _)| cost < *lowest) {
                    best = Some((cost, image));
                }
            }
            if let Some((_, image)) = best {
                set.put(tile, image);
            }
        }
        Ok(set)
    }

    fn cell(&self, column: u32, row: u32) -> RgbaImage {
        let size = self.tile_size;
        imageops::crop_imm(&self.image, column * size, row * size, size, size).to_image()
    }

    fn is_drawn(&self, column: u32, row: u32) -> bool {
        if !self.ground.is_ground(column as i32, row as i32) {
            return false;
        }
        shows_its_ground(&self.cell(column, row))
    }

    fn drawn_cells(&self) -> Vec<(u32, u32, TileNumber)> {
        let cells = self.ground.cells();
        cells
            .filter(|&(column, row, _)| self.is_drawn(column, row))
            .collect()
    }

    /// The surroundings of a point where four solid tiles meet.
    fn fill_vertex(&self, band: u32) -> Option<RgbaImage> {
        let size = self.tile_size;
        self.drawn_cells().into_iter().find_map(|(column, row, _)| {
            let around = [(0, 0), (1, 0), (0, 1), (1, 1)];
            around
                .iter()
                .all(|&(x, y)| self.is_drawn(column + x, row + y))
                .then(|| {
                    let (x, y) = ((column + 1) * size - band, (row + 1) * size - band);
                    imageops::crop_imm(&self.image, x, y, 2 * band, 2 * band).to_image()
                })
        })
    }
}

/// Whether a picture shows enough of its ground to count as a tile, on a sheet
/// as in a saved atlas. Every quarter has ground, whatever its neighbours are.
pub(super) fn shows_its_ground(tile: &RgbaImage) -> bool {
    let size = tile.width();
    // One pixel more than the guide's own margin, for an uneven outline.
    let margin = size / GUIDE_MARGIN + 1;
    Quadrant::ALL.into_iter().all(|quadrant| {
        let (mut wanted, mut shown) = (0, 0);
        for along in margin..size / 2 {
            for across in margin..size / 2 {
                let x = if quadrant.is_right() {
                    size - 1 - across
                } else {
                    across
                };
                let y = if quadrant.is_bottom() {
                    size - 1 - along
                } else {
                    along
                };
                wanted += 1;
                shown += u32::from(tile.get_pixel(x, y)[3] >= VISIBLE_ALPHA);
            }
        }
        shown * 100 >= wanted * DRAWN_PERCENT
    })
}

/// How far join work may reach into a tile.
pub(super) fn join_band(tile_size: u32) -> u32 {
    (tile_size / 6).max(3)
}

/// The sheet, or the sheet mirrored on its diagonal, so stacked joins can be
/// treated as side-by-side joins.
struct Plane<'a> {
    sheet: &'a TileSheet,
    image: std::borrow::Cow<'a, RgbaImage>,
    mirrored: bool,
}

impl<'a> Plane<'a> {
    fn new(sheet: &'a TileSheet, mirrored: bool) -> Self {
        let image = if mirrored {
            std::borrow::Cow::Owned(transpose(&sheet.image))
        } else {
            std::borrow::Cow::Borrowed(&sheet.image)
        };
        Self {
            sheet,
            image,
            mirrored,
        }
    }

    fn is_ground(&self, x: i32, y: i32) -> bool {
        if self.mirrored {
            self.sheet.ground.is_ground(y, x)
        } else {
            self.sheet.ground.is_ground(x, y)
        }
    }

    /// Drawn pairs of side-by-side cells: the seam's cell on the left, and
    /// whether the seam is open at its first and last end.
    fn seams(&self) -> Vec<(u32, u32, [bool; 2])> {
        let cells = self.sheet.drawn_cells();
        let cells = cells
            .iter()
            .map(|&(column, row, _)| {
                if self.mirrored {
                    (row, column)
                } else {
                    (column, row)
                }
            })
            .collect::<Vec<_>>();
        cells
            .iter()
            .filter(|&&(column, row)| cells.contains(&(column + 1, row)))
            .map(|&(column, row)| {
                let (x, y) = (column as i32, row as i32);
                let open = |y| !(self.is_ground(x, y) && self.is_ground(x + 1, y));
                (column, row, [open(y - 1), open(y + 1)])
            })
            .collect()
    }

    fn around_seam(&self, column: u32, row: u32, band: u32) -> RgbaImage {
        let size = self.sheet.tile_size;
        let left = (column + 1) * size - band;
        imageops::crop_imm(&*self.image, left, row * size, 2 * band, size).to_image()
    }
}

/// The pictures every side-by-side join shows, `2 * band` wide around the seam.
struct Seams {
    band: u32,
    fill: Option<RgbaImage>,
    /// First half and last half of a seam whose end is open.
    open: [Option<RgbaImage>; 2],
}

impl Seams {
    fn new(plane: &Plane<'_>, band: u32, vertex: Option<&RgbaImage>) -> Self {
        let art_type = plane.sheet.art_type;
        let size = plane.sheet.tile_size;
        let half = size / 2;
        let halves = [(0, half), (half, size - half)];
        let seams = plane.seams();
        let candidates = |wanted: &dyn Fn([bool; 2]) -> bool| {
            seams
                .iter()
                .filter(|seam| wanted(seam.2))
                .map(|&(column, row, _)| plane.around_seam(column, row, band))
                .collect::<Vec<_>>()
        };
        let mut fill =
            most_typical(candidates(&|open| open == [false, false]), 0, size).or_else(|| {
                let first = most_typical(candidates(&|open| !open[0]), 0, half)?;
                let mut last = most_typical(candidates(&|open| !open[1]), half, size - half)?;
                let top = imageops::crop_imm(&first, 0, 0, 2 * band, half).to_image();
                cover_side(&mut last, &top, Side::Top, Ends::default(), art_type);
                Some(last)
            });
        if let (Some(fill), Some(vertex)) = (&mut fill, vertex) {
            // Both ends show the same shared corner, so four solid tiles agree.
            let below = imageops::crop_imm(vertex, 0, band - 1, 2 * band, band).to_image();
            let above = imageops::crop_imm(vertex, 0, 0, 2 * band, band).to_image();
            cover_side(fill, &below, Side::Top, Ends::default(), art_type);
            cover_side(fill, &above, Side::Bottom, Ends::default(), art_type);
        }
        let open = [0, 1].map(|end| {
            let (start, length) = halves[end];
            let art = most_typical(candidates(&|open| open[end]), start, length)?;
            let mut art = imageops::crop_imm(&art, 0, start, 2 * band, length).to_image();
            // The shared line ends on the corner of the open cell. Side-by-side
            // and stacked joins both show that pixel, so it is clear in both.
            art.put_pixel(band - 1, [0, length - 1][end], CLEAR);
            // Fades into the fill before the middle of the edge, so either half
            // fits any other half.
            let Some(fill) = &fill else { return Some(art) };
            let mut half_seam = imageops::crop_imm(fill, 0, start, 2 * band, length).to_image();
            let side = [Side::Top, Side::Bottom][end];
            cover_side(&mut half_seam, &art, side, Ends::default(), art_type);
            Some(half_seam)
        });
        Self { band, fill, open }
    }

    /// Give `tile` the shared pixels on `side`, and return how visible the cut
    /// is. A side without ground, or without a drawn example, stays as it is.
    fn join(&self, image: &mut RgbaImage, tile: TileNumber, side: Side, sheet: &TileSheet) -> u64 {
        let (neighbour, corners) = match side {
            Side::Left => (WEST, [NORTH_WEST, SOUTH_WEST]),
            Side::Right => (EAST, [NORTH_EAST, SOUTH_EAST]),
            Side::Top => (NORTH, [NORTH_WEST, NORTH_EAST]),
            Side::Bottom => (SOUTH, [SOUTH_WEST, SOUTH_EAST]),
        };
        if !tile.has(neighbour) {
            return 0;
        }
        let open = corners.map(|corner| !tile.has(corner));
        let Some(seam) = self.picture(open) else {
            return 0;
        };
        // The seam's shared line is the last one before the seam. Both tiles
        // show it, so touching edges are equal and what follows is real art.
        let start = match side {
            Side::Left | Side::Top => self.band - 1,
            Side::Right | Side::Bottom => 0,
        };
        let height = seam.height();
        let cover = imageops::crop_imm(&seam, start, 0, self.band, height).to_image();
        let cover = match side {
            Side::Left | Side::Top => cover,
            Side::Right | Side::Bottom => imageops::flip_horizontal(&cover),
        };
        // An open end is clear there. A solid end is cut at one fixed depth, so
        // that the tile above or below shows the same pixels.
        let depth = |open| Some(if open { 1 } else { self.band / 2 });
        let ends = Ends {
            first: depth(open[0]),
            last: depth(open[1]),
        };
        let mut turned = face_left(image, side);
        let cut = cover_left(&mut turned, &cover, ends, sheet.art_type);
        if cut.outline_step > sheet.tile_size / LARGEST_OUTLINE_STEP {
            // Equal pixels would only move the break into the tile. The side
            // keeps its own art and its joins are reported as broken.
            return REFUSED;
        }
        *image = face_back(&turned, side);
        cut.cost
    }

    fn picture(&self, open: [bool; 2]) -> Option<RgbaImage> {
        let fill = self.fill.as_ref()?;
        let mut picture = fill.clone();
        if open[0] {
            imageops::replace(&mut picture, self.open[0].as_ref()?, 0, 0);
        }
        if open[1] {
            let last = self.open[1].as_ref()?;
            let start = picture.height() - last.height();
            imageops::replace(&mut picture, last, 0, i64::from(start));
        }
        Some(picture)
    }
}

/// `cover` is as wide or high as `base` along `side`.
fn cover_side(base: &mut RgbaImage, cover: &RgbaImage, side: Side, ends: Ends, art: ArtType) {
    let mut turned = face_left(base, side);
    cover_left(&mut turned, &face_left(cover, side), ends, art);
    *base = face_back(&turned, side);
}

/// The candidate that differs least from all others in the given rows.
fn most_typical(candidates: Vec<RgbaImage>, start: u32, length: u32) -> Option<RgbaImage> {
    let distance = |a: &RgbaImage, b: &RgbaImage| {
        (start..start + length)
            .flat_map(|y| (0..a.width()).map(move |x| (x, y)))
            .map(|(x, y)| u64::from(difference(*a.get_pixel(x, y), *b.get_pixel(x, y))))
            .sum::<u64>()
    };
    let totals = candidates
        .iter()
        .map(|a| candidates.iter().map(|b| distance(a, b)).sum::<u64>())
        .collect::<Vec<_>>();
    let best = (0..totals.len()).min_by_key(|&index| totals[index])?;
    candidates.into_iter().nth(best)
}

/// Clear everything connected to the cells that should be empty. A sheet that
/// came with real transparency there is used as it is.
fn remove_background(
    source: &RgbaImage,
    ground: Ground,
    cancellation: &CancellationToken,
) -> Result<RgbaImage, TilesetError> {
    let (width, height) = source.dimensions();
    let cell = (width / ground.columns(), height / ground.rows());
    let mut seeds = Vec::new();
    for row in 0..ground.rows() {
        for column in 0..ground.columns() {
            if !ground.is_ground(column as i32, row as i32) {
                for y in cell.1 * 3 / 8..=cell.1 * 5 / 8 {
                    for x in cell.0 * 3 / 8..=cell.0 * 5 / 8 {
                        seeds.push((
                            column * width / ground.columns() + x,
                            row * height / ground.rows() + y,
                        ));
                    }
                }
            }
        }
    }
    let clear = seeds
        .iter()
        .filter(|&&(x, y)| source.get_pixel(x, y)[3] < VISIBLE_ALPHA);
    if clear.count() * 2 > seeds.len() {
        return Ok(source.clone());
    }
    let key: [u8; 3] = std::array::from_fn(|channel| {
        let mut values = seeds
            .iter()
            .map(|&(x, y)| source.get_pixel(x, y)[channel])
            .collect::<Vec<_>>();
        values.sort_unstable();
        values.get(values.len() / 2).copied().unwrap_or_default()
    });
    // A thin fringe is normal. A solid patch as wide as the entire rim
    // can instead be pink crystal against the magenta guide. Protect that
    // palette without changing the cut of ordinary sheets.
    let close_art = |x, y| {
        let p = source.get_pixel(x, y);
        (0..3).any(|c| key[c] < 85 && p[c].abs_diff(key[c]) > CLOSE_ART_TOLERANCE)
            && (0..3).all(|c| p[c].abs_diff(key[c]) <= BACKGROUND_TOLERANCE)
    };
    let protect = pixels_of(
        width.saturating_sub(TINTED_RIM - 1),
        height.saturating_sub(TINTED_RIM - 1),
    )
    .any(|(x, y)| {
        close_art(x, y)
            && (0..TINTED_RIM).all(|dy| (0..TINTED_RIM).all(|dx| close_art(x + dx, y + dy)))
    });
    check(cancellation)?;
    let tolerance = if protect {
        CLOSE_ART_TOLERANCE
    } else {
        BACKGROUND_TOLERANCE
    };
    let is_background = |x, y| {
        let pixel: &Rgba<u8> = source.get_pixel(x, y);
        (0..3).all(|channel| pixel[channel].abs_diff(key[channel]) <= tolerance)
    };
    let leans_to_background = |x, y| {
        let pixel: &Rgba<u8> = source.get_pixel(x, y);
        let strong = (0..3).filter(|&c| key[c] > 170).map(|c| pixel[c]).min();
        let weak = (0..3).filter(|&c| key[c] < 85).map(|c| pixel[c]).max();
        // A substantial weak channel can belong to pink or purple ground,
        // even when both strong channels are close to the magenta key.
        matches!((strong, weak), (Some(strong), Some(weak))
            if (!protect || (0..3).filter(|&c| key[c] < 85).all(|c| pixel[c].abs_diff(key[c]) <= tolerance))
                && strong.saturating_sub(weak) > TINT_LEAN)
    };
    // The frame around the ground belongs to the background too.
    seeds.extend(crate::editing::border(width, height));
    let mut air = vec![false; width as usize * height as usize];
    let at = |x: u32, y: u32| y as usize * width as usize + x as usize;
    let mut open = Vec::new();
    for (x, y) in seeds {
        if !air[at(x, y)] && is_background(x, y) {
            air[at(x, y)] = true;
            open.push((x, y));
        }
    }
    let neighbours = |x: u32, y: u32| {
        [
            (x.wrapping_sub(1), y),
            (x + 1, y),
            (x, y.wrapping_sub(1)),
            (x, y + 1),
        ]
        .into_iter()
        .filter(move |&(x, y)| x < width && y < height)
    };
    let mut visited = 0_u32;
    while let Some((x, y)) = open.pop() {
        visited = visited.wrapping_add(1);
        if visited.is_multiple_of(65_536) {
            check(cancellation)?;
        }
        for (x, y) in neighbours(x, y) {
            if !air[at(x, y)] && is_background(x, y) {
                air[at(x, y)] = true;
                open.push((x, y));
            }
        }
    }
    // The art pixels next to the air still carry its colour. They take the colour
    // of the nearest art behind them.
    let mut tinted = vec![false; air.len()];
    let mut rim = pixels_of(width, height)
        .filter(|&(x, y)| !air[at(x, y)] && neighbours(x, y).any(|(x, y)| air[at(x, y)]))
        .collect::<Vec<_>>();
    for depth in 1..=DEEPEST_TINT {
        for &(x, y) in &rim {
            tinted[at(x, y)] = true;
        }
        rim = rim
            .iter()
            .flat_map(|&(x, y)| neighbours(x, y))
            .filter(|&(x, y)| !air[at(x, y)] && !tinted[at(x, y)])
            .filter(|&(x, y)| depth < TINTED_RIM || leans_to_background(x, y))
            .collect();
        rim.sort_unstable();
        rim.dedup();
    }
    check(cancellation)?;
    let mut art = source.clone();
    let mut behind = pixels_of(width, height)
        .filter(|&(x, y)| !air[at(x, y)] && !tinted[at(x, y)])
        .filter(|&(x, y)| neighbours(x, y).any(|(x, y)| tinted[at(x, y)]))
        .collect::<Vec<_>>();
    while !behind.is_empty() {
        let mut next = Vec::new();
        for (x, y) in behind {
            let pixel = *art.get_pixel(x, y);
            for (x, y) in neighbours(x, y) {
                if std::mem::take(&mut tinted[at(x, y)]) {
                    art.put_pixel(x, y, pixel);
                    next.push((x, y));
                }
            }
        }
        behind = next;
    }
    for (x, y) in pixels_of(width, height).filter(|&(x, y)| air[at(x, y)]) {
        art.put_pixel(x, y, CLEAR);
    }
    Ok(art)
}

#[test]
fn pink_crystal_keeps_its_surface_against_magenta_air() {
    let ground = super::model::GUIDE_GROUND;
    let pink = Rgba([235, 70, 235, 255]);
    let art = RgbaImage::from_fn(224, 224, |x, y| {
        if !ground.is_ground((x / 32) as i32, (y / 32) as i32) {
            Rgba([255, 0, 255, 255])
        } else if (64..74).contains(&y) {
            pink
        } else {
            Rgba([110, 45, 140, 255])
        }
    });
    let clean = remove_background(&art, ground, &CancellationToken::new()).unwrap();
    assert_eq!(*clean.get_pixel(80, 62), CLEAR);
    assert_eq!(*clean.get_pixel(80, 66), pink);
}

fn pixels_of(width: u32, height: u32) -> impl Iterator<Item = (u32, u32)> {
    (0..height).flat_map(move |y| (0..width).map(move |x| (x, y)))
}
