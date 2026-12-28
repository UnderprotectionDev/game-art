//! Two textures joined into 32 tiles: the 16 ways they meet at the corners of a
//! tile, each in two centre forms. A pixel on the edge of a tile follows from
//! the two corners of that edge only, so tiles that share an edge share its line.

use super::{
    TilesetError, check_tile_size, measure_edges,
    pixels::{Ends, Side, check, cover_left, face_back, face_left, move_middle},
    sheet::join_band,
};
use crate::generation::ArtType;
use image::{Rgba, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tokio_util::sync::CancellationToken;

pub const TERRAIN_COLUMNS: u32 = 8;
pub const TERRAIN_ROWS: u32 = 4;
const TILES: u8 = 32;
const SECOND_FORM: u8 = 16;

const TOP_LEFT: u8 = 8;
const TOP_RIGHT: u8 = 4;
const BOTTOM_LEFT: u8 = 2;
const BOTTOM_RIGHT: u8 = 1;
const EVERY_CORNER: u8 = 15;

/// The outline of a 64 px tile, as parts of the tile: a light rim of about 3 px
/// on the upper texture and a dark line of about 1.5 px on the lower one.
const RIM: f64 = 3.0 / 64.0;
const LINE: f64 = 1.5 / 64.0;

/// Tile number, 1 to 32. One less than it holds the corners that the upper
/// texture covers, plus 16 for the second centre form.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "u8", into = "u8")]
pub struct TerrainTile(u8);

impl TerrainTile {
    pub fn new(number: u8) -> Option<Self> {
        (1..=TILES).contains(&number).then_some(Self(number))
    }

    pub const fn get(self) -> u8 {
        self.0
    }

    pub fn all() -> impl Iterator<Item = Self> + Clone {
        (1..=TILES).map(Self)
    }

    /// The corners the upper texture covers: 1 bottom right, 2 bottom left,
    /// 4 top right and 8 top left.
    pub(crate) const fn corners(self) -> u8 {
        (self.0 - 1) % SECOND_FORM
    }

    /// 1 for a corner the upper texture covers: top left, top right, bottom left
    /// and bottom right.
    fn covered(self) -> [f64; 4] {
        [TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT]
            .map(|corner| f64::from(u8::from(self.corners() & corner != 0)))
    }

    const fn is_second_form(self) -> bool {
        self.0 > SECOND_FORM
    }

    /// The corners at both ends of a side. Two sides can touch when they agree.
    fn edge(self, side: TerrainSide) -> [bool; 2] {
        let ends = match side {
            TerrainSide::Top => [TOP_LEFT, TOP_RIGHT],
            TerrainSide::Right => [TOP_RIGHT, BOTTOM_RIGHT],
            TerrainSide::Bottom => [BOTTOM_LEFT, BOTTOM_RIGHT],
            TerrainSide::Left => [TOP_LEFT, BOTTOM_LEFT],
        };
        ends.map(|corner| self.corners() & corner != 0)
    }
}

impl TryFrom<u8> for TerrainTile {
    type Error = &'static str;

    fn try_from(number: u8) -> Result<Self, Self::Error> {
        Self::new(number).ok_or("A terrain tile number is between 1 and 32")
    }
}

impl From<TerrainTile> for u8 {
    fn from(tile: TerrainTile) -> Self {
        tile.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TerrainSide {
    Top,
    Right,
    Bottom,
    Left,
}

impl TerrainSide {
    const ALL: [Self; 4] = [Self::Top, Self::Right, Self::Bottom, Self::Left];

    const fn turned(self) -> Side {
        match self {
            Self::Top => Side::Top,
            Self::Right => Side::Right,
            Self::Bottom => Side::Bottom,
            Self::Left => Side::Left,
        }
    }

    const fn is_upright(self) -> bool {
        matches!(self, Self::Left | Self::Right)
    }
}

/// How much of a pixel the upper texture has, from the corners it covers. A
/// pixel on an edge follows from the two corners of that edge. `bend` moves the
/// middle only. `x` and `y` run from 0 to `size - 1`.
pub fn corner_share(tile: TerrainTile, x: u32, y: u32, size: u32, bend: f64) -> f64 {
    let (u, v) = part_of(x, y, size);
    let [top_left, top_right, bottom_left, bottom_right] = tile.covered();
    let top = top_left * (1.0 - u) + top_right * u;
    let bottom = bottom_left * (1.0 - u) + bottom_right * u;
    let middle = 16.0 * u * (1.0 - u) * v * (1.0 - v);
    let bend = if matches!(tile.corners(), 0 | EVERY_CORNER) {
        0.0
    } else {
        middle * bend
    };
    (top * (1.0 - v) + bottom * v + bend).clamp(0.0, 1.0)
}

fn part_of(x: u32, y: u32, size: u32) -> (f64, f64) {
    let last = f64::from(size - 1);
    (f64::from(x) / last, f64::from(y) / last)
}

/// How deep a pixel lies in the upper texture: 0 on the border, below 0 in the
/// lower one.
fn depth(tile: TerrainTile, x: u32, y: u32, size: u32) -> f64 {
    let (u, v) = part_of(x, y, size);
    let [top_left, top_right, bottom_left, bottom_right] = tile.covered();
    let (bend, turn, teeth) = if tile.is_second_form() {
        (-0.05, 0.75, 3.0)
    } else {
        (0.05, 0.25, 4.0)
    };
    // Teeth along the border, not across it: those would tear bits off. Both
    // parts are zero on every edge of the tile. Triangle waves, because `sin`
    // may differ between machines.
    let wave = |along: f64, count: f64| {
        let turn = along * count + turn;
        4.0 * (turn - (turn + 0.5).floor()).abs() - 1.0
    };
    let uneven = |along: f64| 0.05 * wave(along, 2.0) + 0.04 * wave(along, teeth);
    let lying = (bottom_left - top_left) * (1.0 - u) + (bottom_right - top_right) * u;
    let upright = (top_right - top_left) * (1.0 - v) + (bottom_right - bottom_left) * v;
    let edge = 4.0 * lying.abs() * v * (1.0 - v) * uneven(u)
        + 4.0 * upright.abs() * u * (1.0 - u) * uneven(v);
    corner_share(tile, x, y, size, bend) + edge - 0.5
}

fn brightness(pixel: Rgba<u8>) -> u32 {
    299 * u32::from(pixel[0]) + 587 * u32::from(pixel[1]) + 114 * u32::from(pixel[2])
}

/// The colour brighter than `share` thousandths of the texture. The very ends
/// are left out: they are single pixels like a flower or a pebble.
fn typical_colour(texture: &RgbaImage, share: usize) -> Rgba<u8> {
    let mut pixels: Vec<_> = texture.pixels().copied().collect();
    pixels.sort_unstable_by_key(|pixel| (brightness(*pixel), pixel.0));
    pixels[(pixels.len() - 1) * share / 1000]
}

fn blend(from: Rgba<u8>, to: Rgba<u8>, share: f64) -> Rgba<u8> {
    let share = share.clamp(0.0, 1.0);
    let channel = |index: usize| {
        let (from, to) = (f64::from(from[index]), f64::from(to[index]));
        (from + (to - from) * share).round() as u8
    };
    Rgba([channel(0), channel(1), channel(2), 255])
}

/// Why a picture cannot be one of the two textures.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum TextureFault {
    Size,
    /// It has a hole, or its opposite edges differ.
    Seams,
}

pub(super) fn check_texture(texture: &RgbaImage) -> Result<(), TextureFault> {
    if texture.width() != texture.height() || check_tile_size(texture.width()).is_err() {
        return Err(TextureFault::Size);
    }
    let edges = measure_edges(texture);
    if edges.left_to_right > 0
        || edges.top_to_bottom > 0
        || texture.pixels().any(|pixel| pixel[3] != u8::MAX)
    {
        return Err(TextureFault::Seams);
    }
    Ok(())
}

/// Two textures of one size that passed [`check_texture`], ready to be joined.
pub(super) struct TerrainArt {
    upper: RgbaImage,
    lower: RgbaImage,
    art_type: ArtType,
    rim: Rgba<u8>,
    line: Rgba<u8>,
}

impl TerrainArt {
    pub(super) fn new(upper: RgbaImage, lower: RgbaImage, art_type: ArtType) -> Self {
        Self {
            rim: typical_colour(&upper, 995),
            line: typical_colour(&lower, 2),
            upper,
            lower,
            art_type,
        }
    }

    pub(super) fn size(&self) -> u32 {
        self.upper.width()
    }

    fn pixel(&self, tile: TerrainTile, x: u32, y: u32) -> Rgba<u8> {
        let depth = depth(tile, x, y, self.size());
        let (above, below) = (*self.upper.get_pixel(x, y), *self.lower.get_pixel(x, y));
        // On a small tile both keep at least about one pixel.
        let step = 1.0 / f64::from(self.size() - 1);
        let (rim, line) = (RIM.max(step), LINE.max(step));
        match self.art_type {
            ArtType::PixelArt if depth >= rim => above,
            ArtType::PixelArt if depth >= 0.0 => self.rim,
            ArtType::PixelArt if depth >= -line => self.line,
            ArtType::PixelArt => below,
            ArtType::Hd => {
                let past = |border: f64| (depth - border) / step + 0.5;
                let pixel = blend(below, self.line, past(-line));
                let pixel = blend(pixel, self.rim, past(0.0));
                blend(pixel, above, past(rim))
            }
        }
    }

    pub(super) fn draw(&self, tile: TerrainTile) -> RgbaImage {
        let whole = match (tile.corners(), tile.is_second_form()) {
            (0, true) => &self.lower,
            (EVERY_CORNER, true) => &self.upper,
            _ => {
                return RgbaImage::from_fn(self.size(), self.size(), |x, y| self.pixel(tile, x, y));
            }
        };
        let half = (self.size() - 1) / 2;
        move_middle(
            whole,
            (half, half),
            &TerrainSide::ALL.map(TerrainSide::turned),
            join_band(self.size()),
            self.art_type,
        )
    }

    pub(super) fn draw_tiles(
        &self,
        tiles: impl IntoIterator<Item = TerrainTile>,
        cancellation: &CancellationToken,
    ) -> Result<Vec<RgbaImage>, TilesetError> {
        tiles
            .into_iter()
            .map(|tile| {
                check(cancellation)?;
                Ok(self.draw(tile))
            })
            .collect()
    }

    /// The line every tile with these corners has on that side.
    fn drawn_edge(&self, upright: bool, ends: [bool; 2]) -> Vec<Rgba<u8>> {
        let (side, [first, last]) = if upright {
            (TerrainSide::Left, [TOP_LEFT, BOTTOM_LEFT])
        } else {
            (TerrainSide::Top, [TOP_LEFT, TOP_RIGHT])
        };
        let corners = u8::from(ends[0]) * first + u8::from(ends[1]) * last;
        let tile = TerrainTile(corners + 1);
        (0..self.size())
            .map(|along| {
                let (x, y) = place(side, along, self.size());
                self.pixel(tile, x, y)
            })
            .collect()
    }
}

fn place(side: TerrainSide, along: u32, size: u32) -> (u32, u32) {
    match side {
        TerrainSide::Top => (along, 0),
        TerrainSide::Right => (size - 1, along),
        TerrainSide::Bottom => (along, size - 1),
        TerrainSide::Left => (0, along),
    }
}

/// `tiles` next to each other, at most eight in a row.
pub(super) fn arrange(tiles: &[RgbaImage], size: u32) -> RgbaImage {
    let count = tiles.len() as u32;
    let columns = count.min(TERRAIN_COLUMNS);
    let mut sheet = RgbaImage::new(columns * size, count.div_ceil(TERRAIN_COLUMNS) * size);
    for (index, tile) in (0..).zip(tiles) {
        let (x, y) = (index % TERRAIN_COLUMNS, index / TERRAIN_COLUMNS);
        imageops::replace(&mut sheet, tile, (x * size).into(), (y * size).into());
    }
    sheet
}

/// The 32 tiles of an atlas in number order.
pub(super) fn take_apart(atlas: &RgbaImage, size: u32) -> Vec<RgbaImage> {
    (0..u32::from(TILES))
        .map(|index| {
            let (x, y) = (index % TERRAIN_COLUMNS, index / TERRAIN_COLUMNS);
            imageops::crop_imm(atlas, x * size, y * size, size, size).to_image()
        })
        .collect()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainBreak {
    /// On the left or on top.
    pub first: TerrainTile,
    pub second: TerrainTile,
    /// Pixels of the shared line where one of the two is wrong or not opaque.
    pub pixels: u32,
}

/// One side of one tile that is not the line its neighbours share.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainFault {
    pub tile: TerrainTile,
    pub side: TerrainSide,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainJoins {
    pub total: u32,
    pub breaks: Vec<TerrainBreak>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainJoinCheck {
    pub side_by_side: TerrainJoins,
    pub stacked: TerrainJoins,
}

impl TerrainJoinCheck {
    pub(super) fn has_breaks(&self) -> bool {
        !self.side_by_side.breaks.is_empty() || !self.stacked.breaks.is_empty()
    }
}

/// The line to repair each kind of edge to, found from the tiles themselves so an
/// edit of the whole atlas moves it along.
pub(super) struct SharedEdges(BTreeMap<(bool, [bool; 2]), Vec<Rgba<u8>>>);

impl SharedEdges {
    /// Every pixel of a shared line is what most of its 16 tile sides show.
    /// When as many sides show something else, what the textures draw wins.
    pub(super) fn find(tiles: &[RgbaImage], art: &TerrainArt) -> Self {
        let size = art.size();
        let mut edges = BTreeMap::new();
        for upright in [true, false] {
            for ends in [[false, false], [false, true], [true, false], [true, true]] {
                let drawn = art.drawn_edge(upright, ends);
                let shown = (0..size).zip(drawn).map(|(along, drawn)| {
                    let mut votes = BTreeMap::new();
                    for (tile, image) in TerrainTile::all().zip(tiles) {
                        for side in TerrainSide::ALL {
                            if side.is_upright() == upright && tile.edge(side) == ends {
                                let (x, y) = place(side, along, size);
                                let pixel = *image.get_pixel(x, y);
                                if pixel[3] == u8::MAX {
                                    *votes.entry(pixel.0).or_insert(0) += 1;
                                }
                            }
                        }
                    }
                    votes
                        .into_iter()
                        .max_by_key(|&(pixel, count)| (count, pixel == drawn.0))
                        .map_or(drawn, |(pixel, _)| Rgba(pixel))
                });
                edges.insert((upright, ends), shown.collect());
            }
        }
        Self(edges)
    }

    fn line(&self, tile: TerrainTile, side: TerrainSide) -> &[Rgba<u8>] {
        &self.0[&(side.is_upright(), tile.edge(side))]
    }

    fn wrong(&self, tile: TerrainTile, image: &RgbaImage, side: TerrainSide) -> Vec<bool> {
        (0..image.width())
            .zip(self.line(tile, side))
            .map(|(along, expected)| {
                let (x, y) = place(side, along, image.width());
                image.get_pixel(x, y) != expected
            })
            .collect()
    }

    pub(super) fn check(tiles: &[RgbaImage]) -> TerrainJoinCheck {
        let joins = |first_side, second_side| {
            let tiles = || TerrainTile::all().zip(tiles);
            let mut joins = TerrainJoins {
                total: 0,
                breaks: Vec::new(),
            };
            for (first, first_image) in tiles() {
                for (second, second_image) in tiles() {
                    if first.edge(first_side) != second.edge(second_side) {
                        continue;
                    }
                    joins.total += 1;
                    let size = first_image.width();
                    let pixels = (0..size)
                        .filter(|&along| {
                            let (x, y) = place(first_side, along, size);
                            let first_pixel = first_image.get_pixel(x, y);
                            let (x, y) = place(second_side, along, size);
                            let second_pixel = second_image.get_pixel(x, y);
                            first_pixel != second_pixel || first_pixel[3] != u8::MAX
                        })
                        .count() as u32;
                    if pixels > 0 {
                        joins.breaks.push(TerrainBreak {
                            first,
                            second,
                            pixels,
                        });
                    }
                }
            }
            joins
        };
        TerrainJoinCheck {
            side_by_side: joins(TerrainSide::Right, TerrainSide::Left),
            stacked: joins(TerrainSide::Bottom, TerrainSide::Top),
        }
    }

    /// The sides behind the breaks of [`Self::check`], by tile number.
    pub(super) fn faults(&self, tiles: &[RgbaImage]) -> Vec<TerrainFault> {
        TerrainTile::all()
            .zip(tiles)
            .flat_map(|(tile, image)| {
                TerrainSide::ALL
                    .into_iter()
                    .filter(move |&side| self.wrong(tile, image, side).contains(&true))
                    .map(move |side| TerrainFault { tile, side })
            })
            .collect()
    }

    /// Tiles with at least one side that is not the shared line.
    pub(super) fn fault_tiles(&self, tiles: &[RgbaImage]) -> usize {
        let mut tiles: Vec<_> = self.faults(tiles).iter().map(|fault| fault.tile).collect();
        tiles.dedup();
        tiles.len()
    }

    /// `image` with the shared line on `side`, joined to its own art where the
    /// cut shows least. `None` when that side already matches.
    pub(super) fn match_side(
        &self,
        tile: TerrainTile,
        image: &RgbaImage,
        side: TerrainSide,
        art: &TerrainArt,
    ) -> Option<RgbaImage> {
        if !self.wrong(tile, image, side).contains(&true) {
            return None;
        }
        let size = art.size();
        let band = (size / 4).max(4);
        let drawn = face_left(&art.draw(tile), side.turned());
        let mut cover = imageops::crop_imm(&drawn, 0, 0, band, size).to_image();
        for (y, pixel) in (0..).zip(self.line(tile, side)) {
            cover.put_pixel(0, y, *pixel);
        }
        let mut turned = face_left(image, side.turned());
        // The first and last rows belong to the two next sides too. Only the
        // corner changes there, unless they already look like the cover.
        let end = |y: u32| {
            let same = (1..band).all(|x| turned.get_pixel(x, y) == cover.get_pixel(x, y));
            (!same).then_some(1)
        };
        let ends = Ends {
            first: end(0),
            last: end(size - 1),
        };
        cover_left(&mut turned, &cover, ends, art.art_type);
        for (x, y, pixel) in cover.enumerate_pixels() {
            if turned.get_pixel(x, y)[3] != u8::MAX {
                turned.put_pixel(x, y, *pixel);
            }
        }
        Some(face_back(&turned, side.turned()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identical_opaque_edges_match_even_when_other_edges_differ() {
        let mut tiles = vec![RgbaImage::from_pixel(16, 16, Rgba([8, 8, 8, 255])); 32];
        let different = Rgba([16, 16, 16, 255]);
        tiles[0].put_pixel(15, 8, different);
        tiles[16].put_pixel(0, 8, different);

        let check = SharedEdges::check(&tiles);
        let broken = |first, second| {
            check
                .side_by_side
                .breaks
                .iter()
                .any(|join| join.first.get() == first && join.second.get() == second)
        };
        assert!(!broken(1, 17));
        assert!(broken(1, 1));
        assert!(broken(17, 17));
    }
}
