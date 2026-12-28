//! The platform tile model: which tiles exist, how they are numbered, and
//! which of them can touch.

use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

pub const NORTH: u8 = 1;
pub const EAST: u8 = 2;
pub const SOUTH: u8 = 4;
pub const WEST: u8 = 8;
pub const NORTH_EAST: u8 = 16;
pub const SOUTH_EAST: u8 = 32;
pub const SOUTH_WEST: u8 = 64;
pub const NORTH_WEST: u8 = 128;

/// Ground neighbours of tiles 1 to 47, in number order. The first 23 follow the
/// sample ground row by row; the rest exist only on ground one tile thick.
const MASKS: [u8; 47] = [
    38, 76, 110, 23, 139, 46, 95, 155, 191, 255, 223, 137, 77, 55, 205, 19, 175, 127, 239, 78, 27,
    141, 39, 0, 4, 2, 8, 1, 6, 12, 10, 5, 3, 9, 14, 7, 13, 11, 15, 47, 79, 31, 143, 111, 63, 207,
    159,
];

/// The sample ground of the review screens.
pub const SAMPLE_GROUND: Ground = Ground(&[
    "...##.######",
    "...#########",
    "####.##.###.",
    "###########.",
    "...#####..##",
    "..........##",
]);

/// The smallest square ground that holds all 23 tiles. A square provider image
/// gives each of its cells more pixels than the sample ground would.
pub const GUIDE_GROUND: Ground = Ground(&[
    "##...##", "##.####", ".#####.", ".##.###", "####.##", "######.", "###.##.",
]);

/// Tile number, 1 to 47.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "u8", into = "u8")]
pub struct TileNumber(u8);

impl TileNumber {
    pub const FLAT_TOP: Self = Self(3);
    pub const SOLID: Self = Self(10);

    pub fn new(number: u8) -> Option<Self> {
        (1..=47).contains(&number).then_some(Self(number))
    }

    pub const fn get(self) -> u8 {
        self.0
    }

    /// Side bits plus the corner bits whose two sides are both ground.
    pub const fn mask(self) -> u8 {
        MASKS[self.0 as usize - 1]
    }

    pub fn from_mask(mask: u8) -> Option<Self> {
        let index = MASKS.iter().position(|&known| known == mask)?;
        Self::new(index as u8 + 1)
    }

    pub const fn has(self, neighbours: u8) -> bool {
        self.mask() & neighbours == neighbours
    }
}

impl TryFrom<u8> for TileNumber {
    type Error = &'static str;

    fn try_from(number: u8) -> Result<Self, Self::Error> {
        Self::new(number).ok_or("A tile number is between 1 and 47")
    }
}

impl From<TileNumber> for u8 {
    fn from(tile: TileNumber) -> Self {
        tile.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PlatformSet {
    /// Ground at least two tiles thick: tiles 1 to 23.
    Hills,
    /// Any ground, thin pieces included: tiles 1 to 47.
    AnyShape,
}

impl PlatformSet {
    pub fn tiles(self) -> impl DoubleEndedIterator<Item = TileNumber> + Clone {
        let count = match self {
            Self::Hills => 23,
            Self::AnyShape => 47,
        };
        (1..=count).map(TileNumber)
    }

    pub fn contains(self, tile: TileNumber) -> bool {
        self == Self::AnyShape || tile.0 <= 23
    }

    /// Every pair of tiles that can touch on ground this set can draw. Hills
    /// has 72 side by side and 72 stacked pairs.
    pub fn joins(self) -> Vec<Join> {
        let mut joins = BTreeSet::new();
        // Four by three cells around a side-by-side pair, and the transpose.
        for direction in [JoinDirection::SideBySide, JoinDirection::Stacked] {
            let (width, height, second) = match direction {
                JoinDirection::SideBySide => (4, 3, (2, 1)),
                JoinDirection::Stacked => (3, 4, (1, 2)),
            };
            let on = |bits: u32, x: i32, y: i32| {
                x >= 0 && y >= 0 && x < width && y < height && bits >> (y * width + x) & 1 == 1
            };
            for bits in 0..1_u32 << 12 {
                if !on(bits, 1, 1) || !on(bits, second.0, second.1) {
                    continue;
                }
                let tile = |x, y| tile_at(|x, y| on(bits, x, y), x, y);
                let (Some(first), Some(second)) = (tile(1, 1), tile(second.0, second.1)) else {
                    continue;
                };
                if self.contains(first) && self.contains(second) {
                    joins.insert(Join {
                        direction,
                        first,
                        second,
                    });
                }
            }
        }
        joins.into_iter().collect()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum JoinDirection {
    SideBySide,
    Stacked,
}

/// Two tiles that touch. `first` is on the left or on top.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Join {
    pub direction: JoinDirection,
    pub first: TileNumber,
    pub second: TileNumber,
}

impl Join {
    /// Whether the ground is open next to the first (top or left) and the last
    /// end of the line the two tiles share. It is closed only where all four
    /// cells around that end are ground.
    pub fn open_ends(self) -> [bool; 2] {
        let corners = match self.direction {
            JoinDirection::SideBySide => [NORTH_EAST, SOUTH_EAST],
            JoinDirection::Stacked => [SOUTH_WEST, SOUTH_EAST],
        };
        corners.map(|corner| !self.first.has(corner))
    }
}

/// Rows of `#` for ground and `.` for empty. Outside is empty.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Ground(&'static [&'static str]);

impl Ground {
    pub const fn new(rows: &'static [&'static str]) -> Self {
        Self(rows)
    }

    pub fn columns(self) -> u32 {
        self.0.first().map_or(0, |row| row.len() as u32)
    }

    pub fn rows(self) -> u32 {
        self.0.len() as u32
    }

    pub fn is_ground(self, x: i32, y: i32) -> bool {
        let row = usize::try_from(y).ok().and_then(|y| self.0.get(y));
        let cell = row.zip(usize::try_from(x).ok());
        cell.and_then(|(row, x)| row.as_bytes().get(x)) == Some(&b'#')
    }

    pub fn tile(self, column: u32, row: u32) -> Option<TileNumber> {
        tile_at(|x, y| self.is_ground(x, y), column as i32, row as i32)
    }

    /// Ground cells row by row.
    pub fn cells(self) -> impl Iterator<Item = (u32, u32, TileNumber)> {
        (0..self.rows())
            .flat_map(move |row| (0..self.columns()).map(move |column| (column, row)))
            .filter_map(move |(column, row)| Some((column, row, self.tile(column, row)?)))
    }
}

/// The tile a ground cell needs, read from its eight neighbours.
pub fn tile_at(is_ground: impl Fn(i32, i32) -> bool, x: i32, y: i32) -> Option<TileNumber> {
    if !is_ground(x, y) {
        return None;
    }
    let mut mask = 0;
    for (bit, dx, dy) in [(NORTH, 0, -1), (EAST, 1, 0), (SOUTH, 0, 1), (WEST, -1, 0)] {
        if is_ground(x + dx, y + dy) {
            mask |= bit;
        }
    }
    for quadrant in Quadrant::ALL {
        let (dx, dy) = quadrant.outward();
        let sides = quadrant.vertical_side() | quadrant.horizontal_side();
        if mask & sides == sides && is_ground(x + dx, y + dy) {
            mask |= quadrant.corner();
        }
    }
    TileNumber::from_mask(mask)
}

/// One quarter of a tile.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Quadrant {
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

impl Quadrant {
    pub const ALL: [Self; 4] = [
        Self::TopLeft,
        Self::TopRight,
        Self::BottomLeft,
        Self::BottomRight,
    ];

    pub const fn is_right(self) -> bool {
        matches!(self, Self::TopRight | Self::BottomRight)
    }

    pub const fn is_bottom(self) -> bool {
        matches!(self, Self::BottomLeft | Self::BottomRight)
    }

    const fn outward(self) -> (i32, i32) {
        (
            if self.is_right() { 1 } else { -1 },
            if self.is_bottom() { 1 } else { -1 },
        )
    }

    /// The neighbour above or below.
    const fn vertical_side(self) -> u8 {
        if self.is_bottom() { SOUTH } else { NORTH }
    }

    /// The neighbour to the left or right.
    const fn horizontal_side(self) -> u8 {
        if self.is_right() { EAST } else { WEST }
    }

    const fn corner(self) -> u8 {
        match self {
            Self::TopLeft => NORTH_WEST,
            Self::TopRight => NORTH_EAST,
            Self::BottomLeft => SOUTH_WEST,
            Self::BottomRight => SOUTH_EAST,
        }
    }

    pub fn kind(self, tile: TileNumber) -> QuadrantKind {
        match (
            tile.has(self.vertical_side()),
            tile.has(self.horizontal_side()),
        ) {
            (false, false) => QuadrantKind::OuterCorner,
            (false, true) => QuadrantKind::Level,
            (true, false) => QuadrantKind::Wall,
            (true, true) if tile.has(self.corner()) => QuadrantKind::Fill,
            (true, true) => QuadrantKind::InnerCorner,
        }
    }
}

/// What a quarter shows. Its two sides and the corner between them decide it,
/// so two tiles with the same kind in the same quarter can share those pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum QuadrantKind {
    /// Open above or below, and open at the side.
    OuterCorner,
    /// Open above or below only: a surface or an underside.
    Level,
    /// Open at the side only.
    Wall,
    /// Both sides ground, the diagonal open.
    InnerCorner,
    Fill,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sample_ground_numbers_the_first_23_tiles_in_reading_order() {
        let mut seen = Vec::new();
        for (_, _, tile) in SAMPLE_GROUND.cells() {
            if !seen.contains(&tile) {
                seen.push(tile);
            }
        }
        assert_eq!(seen, PlatformSet::Hills.tiles().collect::<Vec<_>>());
    }

    #[test]
    fn the_guide_ground_holds_exactly_the_23_tiles() {
        let tiles: BTreeSet<_> = GUIDE_GROUND.cells().map(|(_, _, tile)| tile).collect();
        assert_eq!(tiles, PlatformSet::Hills.tiles().collect());
        assert_eq!((GUIDE_GROUND.columns(), GUIDE_GROUND.rows()), (7, 7));
    }

    #[test]
    fn hills_have_72_joins_in_each_direction() {
        let joins = PlatformSet::Hills.joins();
        let side = |join: &&Join| join.direction == JoinDirection::SideBySide;
        assert_eq!(joins.iter().filter(side).count(), 72);
        assert_eq!(joins.len(), 144);
    }

    /// The renderer draws its grounds with a copy of these numbers and rules.
    /// Both sides read the same file, so neither can change alone.
    #[test]
    fn the_tile_model_is_the_one_the_renderer_draws_with() {
        #[derive(Deserialize)]
        struct Drawn {
            ground: Vec<String>,
            tiles: Vec<Vec<Option<TileNumber>>>,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Pairs {
            side_by_side: Vec<[TileNumber; 2]>,
            stacked: Vec<[TileNumber; 2]>,
        }
        #[derive(Deserialize)]
        struct Model {
            masks: Vec<u8>,
            grounds: std::collections::BTreeMap<String, Drawn>,
            joins: std::collections::BTreeMap<String, Pairs>,
        }
        let model: Model = serde_json::from_str(include_str!(
            "../../../../packages/contracts/tests/fixtures/tile-model.json"
        ))
        .unwrap();
        assert_eq!(model.masks, MASKS);
        assert_eq!(model.grounds.len(), 4);
        for (name, Drawn { ground, tiles }) in model.grounds {
            let on = |x: i32, y: i32| {
                let row = usize::try_from(y).ok().and_then(|y| ground.get(y));
                let cell = row.zip(usize::try_from(x).ok());
                cell.and_then(|(row, x)| row.as_bytes().get(x)) == Some(&b'#')
            };
            for (y, row) in (0..).zip(&tiles) {
                for (x, &tile) in (0..).zip(row) {
                    assert_eq!(tile_at(on, x, y), tile, "{name} {x} {y}");
                }
            }
        }
        for (name, set) in [("23", PlatformSet::Hills), ("47", PlatformSet::AnyShape)] {
            let of = |wanted| {
                let joins = set.joins().into_iter();
                let joins = joins.filter(move |join| join.direction == wanted);
                joins
                    .map(|join| [join.first, join.second])
                    .collect::<Vec<_>>()
            };
            assert_eq!(
                model.joins[name].side_by_side,
                of(JoinDirection::SideBySide)
            );
            assert_eq!(model.joins[name].stacked, of(JoinDirection::Stacked));
        }
    }
}
