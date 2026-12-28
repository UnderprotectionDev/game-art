//! A platform tile set: what is missing, which joins match, and the tiles that
//! can be put together from the ones already there.

use super::{
    TilesetError,
    guide::GUIDE_MARGIN,
    model::{
        EAST, Join, JoinDirection, NORTH, PlatformSet, Quadrant, QuadrantKind, SOUTH, TileNumber,
        WEST,
    },
    pixels::{
        CLEAR, Ends, Side, VISIBLE_ALPHA, check, cover_left, face_back, face_left, transpose,
    },
    sheet::join_band,
};
use crate::generation::ArtType;
use image::{Rgba, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tokio_util::sync::CancellationToken;

/// How many extra pictures the flat top and the solid tile each get.
pub const EXTRA_TILES_EACH: u8 = 3;

#[derive(Clone, Debug, PartialEq)]
pub struct TileSet {
    tile_size: u32,
    art_type: ArtType,
    tiles: BTreeMap<TileNumber, RgbaImage>,
}

/// What a set shows without a person looking at it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetCheck {
    /// Tiles the set needs and does not have. They block approval.
    pub missing: Vec<TileNumber>,
    /// Tiles with a visible pixel on the outermost line of an open side.
    pub blocked_sides: Vec<TileNumber>,
    /// `None` until every tile is there.
    pub joins: Option<JoinCheck>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JoinCheck {
    pub total: u32,
    pub breaks: Vec<JoinBreak>,
}

impl JoinCheck {
    pub fn matching(&self) -> u32 {
        self.total - self.breaks.len() as u32
    }
}

/// Two tiles whose touching pixel lines differ or share a hole.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JoinBreak {
    pub join: Join,
    /// Pixels that differ or are not drawn, out of one tile side.
    pub pixels: u32,
    /// Atlas cells involved when extra variants break this join, one-based.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cells: Vec<[u8; 2]>,
}

/// A tile put together from others, and where each quarter came from.
#[derive(Clone, Debug, PartialEq)]
pub struct ComposedTile {
    pub image: RgbaImage,
    pub sources: [(Quadrant, TileNumber); 4],
}

/// Another picture for a tile, with the same edges and a different middle.
#[derive(Clone, Debug, PartialEq)]
pub struct ExtraTile {
    pub of: TileNumber,
    /// 1 to [`EXTRA_TILES_EACH`].
    pub variant: u8,
    pub image: RgbaImage,
}

impl TileSet {
    pub fn new(tile_size: u32, art_type: ArtType) -> Result<Self, TilesetError> {
        super::check_tile_size(tile_size)?;
        Ok(Self::empty(tile_size, art_type))
    }

    pub(super) fn empty(tile_size: u32, art_type: ArtType) -> Self {
        Self {
            tile_size,
            art_type,
            tiles: BTreeMap::new(),
        }
    }

    pub(super) fn put(&mut self, tile: TileNumber, image: RgbaImage) {
        self.tiles.insert(tile, image);
    }

    /// Add or replace one tile.
    pub fn insert(&mut self, tile: TileNumber, image: RgbaImage) -> Result<(), TilesetError> {
        if image.dimensions() != (self.tile_size, self.tile_size) {
            return Err(TilesetError::TileSize);
        }
        self.put(tile, image);
        Ok(())
    }

    pub fn remove(&mut self, tile: TileNumber) -> Option<RgbaImage> {
        self.tiles.remove(&tile)
    }

    pub fn tile_size(&self) -> u32 {
        self.tile_size
    }

    pub fn get(&self, tile: TileNumber) -> Option<&RgbaImage> {
        self.tiles.get(&tile)
    }

    pub fn iter(&self) -> impl Iterator<Item = (TileNumber, &RgbaImage)> {
        self.tiles.iter().map(|(&tile, image)| (tile, image))
    }

    pub fn missing(&self, wanted: PlatformSet) -> Vec<TileNumber> {
        let missing = wanted.tiles().filter(|tile| !self.tiles.contains_key(tile));
        missing.collect()
    }

    pub fn check(&self, wanted: PlatformSet) -> SetCheck {
        let missing = self.missing(wanted);
        let blocked = |&(&tile, image): &(&TileNumber, &RgbaImage)| {
            wanted.contains(tile) && !open_sides_are_clear(tile, image)
        };
        SetCheck {
            blocked_sides: self
                .tiles
                .iter()
                .filter(blocked)
                .map(|(&tile, _)| tile)
                .collect(),
            joins: missing.is_empty().then(|| self.check_joins(wanted)),
            missing,
        }
    }

    fn check_joins(&self, wanted: PlatformSet) -> JoinCheck {
        let joins = wanted.joins();
        let breaks = joins.iter().filter_map(|&join| {
            let (first, second) = (self.get(join.first)?, self.get(join.second)?);
            let last = self.tile_size - 1;
            let line = (0..self.tile_size).map(|along| {
                let (a, b) = match join.direction {
                    JoinDirection::SideBySide => ((last, along), (0, along)),
                    JoinDirection::Stacked => ((along, last), (along, 0)),
                };
                let (a, b) = (first.get_pixel(a.0, a.1), second.get_pixel(b.0, b.1));
                matched(*a, *b)
            });
            let pixels = broken_pixels(
                &line.collect::<Vec<_>>(),
                open_ends(join, [first, second], self.tile_size),
            );
            (pixels > 0).then_some(JoinBreak {
                join,
                pixels,
                cells: Vec::new(),
            })
        });
        JoinCheck {
            total: joins.len() as u32,
            breaks: breaks.collect(),
        }
    }

    /// Put `tile` together from tiles 1 to 23 of this set, without a request.
    /// Fails when no other tile shows one of its quarters.
    pub fn compose(&self, tile: TileNumber) -> Result<ComposedTile, TilesetError> {
        use Quadrant::{BottomLeft, BottomRight, TopLeft, TopRight};
        let donor = |quadrants: &[Quadrant]| {
            self.tiles
                .keys()
                .copied()
                .filter(|&donor| donor != tile && PlatformSet::Hills.contains(donor))
                .filter(|&donor| quadrants.iter().all(|q| q.kind(donor) == q.kind(tile)))
                // A donor without an inner corner has less that must be cut away.
                .min_by_key(|&donor| {
                    let corners = Quadrant::ALL.map(|q| q.kind(donor) == QuadrantKind::InnerCorner);
                    (corners.contains(&true), donor)
                })
        };
        let picture = |donor: TileNumber| self.get(donor).ok_or(TilesetError::NoDonor(tile));
        let halves = |a: [Quadrant; 2], b: [Quadrant; 2]| Some((donor(&a)?, donor(&b)?));
        let (mut image, sources) = if let Some((top, bottom)) =
            halves([TopLeft, TopRight], [BottomLeft, BottomRight])
        {
            let image = self.stack(picture(top)?, picture(bottom)?);
            (image, [top, top, bottom, bottom])
        } else if let Some((left, right)) = halves([TopLeft, BottomLeft], [TopRight, BottomRight]) {
            let image = self.place_beside(picture(left)?, picture(right)?);
            (image, [left, right, left, right])
        } else {
            let mut sources = [tile; 4];
            for (source, quadrant) in sources.iter_mut().zip(Quadrant::ALL) {
                *source = donor(&[quadrant]).ok_or(TilesetError::NoDonor(tile))?;
            }
            let [a, b, c, d] = sources;
            let top = self.place_beside(picture(a)?, picture(b)?);
            let bottom = self.place_beside(picture(c)?, picture(d)?);
            (self.stack(&top, &bottom), sources)
        };
        // The cut through the middle must not touch the outermost lines, which
        // other tiles repeat.
        let (size, half) = (self.tile_size, self.tile_size / 2);
        for along in 0..size {
            for (x, y) in [(along, 0), (along, size - 1), (0, along), (size - 1, along)] {
                let quarter = usize::from(x >= half) + 2 * usize::from(y >= half);
                image.put_pixel(x, y, *picture(sources[quarter])?.get_pixel(x, y));
            }
        }
        let mut quarters = Quadrant::ALL.into_iter().zip(sources);
        Ok(ComposedTile {
            image,
            sources: std::array::from_fn(|_| quarters.next().expect("Four quarters")),
        })
    }

    /// Three more pictures each for the flat top and the solid tile. The art is
    /// moved around inside the tile, and the edges stay the original pixels.
    pub fn extra_tiles(
        &self,
        cancellation: &CancellationToken,
    ) -> Result<Vec<ExtraTile>, TilesetError> {
        let mut extra = Vec::new();
        for tile in [TileNumber::FLAT_TOP, TileNumber::SOLID] {
            let original = self.get(tile).ok_or(TilesetError::NoDonor(tile))?;
            for variant in 1..=EXTRA_TILES_EACH {
                check(cancellation)?;
                extra.push(ExtraTile {
                    of: tile,
                    variant,
                    image: self.move_middle(tile, original, variant),
                });
            }
        }
        Ok(extra)
    }

    fn move_middle(&self, tile: TileNumber, original: &RgbaImage, variant: u8) -> RgbaImage {
        // The first and last lines are equal, so the art repeats one line early.
        let period = self.tile_size - 1;
        let steps = u32::from(EXTRA_TILES_EACH) + 1;
        let across = period * u32::from(variant) / steps;
        let down = if tile.has(NORTH | SOUTH) {
            period * (u32::from(variant) * 2 % (steps + 1)) / (steps + 1)
        } else {
            0
        };
        let mut image = RgbaImage::from_fn(self.tile_size, self.tile_size, |x, y| {
            let y = if down == 0 { y } else { (y + down) % period };
            *original.get_pixel((x + across) % period, y)
        });
        let band = join_band(self.tile_size);
        for (side, neighbour) in [
            (Side::Top, NORTH),
            (Side::Bottom, SOUTH),
            (Side::Left, WEST),
            (Side::Right, EAST),
        ] {
            if tile.has(neighbour) {
                let edge = face_left(original, side);
                let edge = imageops::crop_imm(&edge, 0, 0, band, self.tile_size).to_image();
                let mut turned = face_left(&image, side);
                cover_left(&mut turned, &edge, Ends::default(), self.art_type);
                image = face_back(&turned, side);
            }
        }
        image
    }

    /// `left` up to the middle and `right` after it, cut where it shows least.
    fn place_beside(&self, left: &RgbaImage, right: &RgbaImage) -> RgbaImage {
        let (size, half) = (self.tile_size, self.tile_size / 2);
        let reach = (size / 8).max(2);
        let start = half - reach;
        let band = |image| imageops::crop_imm(image, start, 0, 2 * reach, size).to_image();
        let mut middle = band(right);
        let ends = Ends {
            first: Some(reach),
            last: Some(reach),
        };
        cover_left(&mut middle, &band(left), ends, self.art_type);
        let mut image = right.clone();
        let whole = imageops::crop_imm(left, 0, 0, start, size).to_image();
        imageops::replace(&mut image, &whole, 0, 0);
        imageops::replace(&mut image, &middle, i64::from(start), 0);
        image
    }

    fn stack(&self, top: &RgbaImage, bottom: &RgbaImage) -> RgbaImage {
        transpose(&self.place_beside(&transpose(top), &transpose(bottom)))
    }
}

/// Two pixels that touch.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Touch {
    Drawn,
    /// Nothing is drawn on either side: a hole, unless the ground is open here.
    Clear,
    Different,
}

pub(super) fn matched(a: Rgba<u8>, b: Rgba<u8>) -> Touch {
    let clear = |pixel: Rgba<u8>| pixel[3] < VISIBLE_ALPHA;
    if a != b && (a[3], b[3]) != (CLEAR[3], CLEAR[3]) {
        Touch::Different
    } else if clear(a) {
        Touch::Clear
    } else {
        Touch::Drawn
    }
}

/// How many pixels may be clear from the first and the last end of the line two
/// tiles share. A ground end allows none. At an open end the outline follows
/// the art, which can start anywhere, so the open sides of the two tiles say
/// how deep it lies. The join work moves an outline by a tenth of the tile at
/// most; one pixel more is for an uneven outline.
fn open_ends(join: Join, tiles: [&RgbaImage; 2], size: u32) -> [usize; 2] {
    let sides = match join.direction {
        JoinDirection::SideBySide => [NORTH, SOUTH],
        JoinDirection::Stacked => [WEST, EAST],
    };
    let numbers = [join.first, join.second];
    let mut ends = join.open_ends().into_iter().zip(sides).map(|(open, side)| {
        let outline = numbers.into_iter().zip(tiles);
        let outline = outline
            .filter(|(tile, _)| !tile.has(side))
            .map(|(_, image)| deepest_outline(image, side))
            .max();
        match outline {
            Some(outline) if open => (outline + size / GUIDE_MARGIN + 1) as usize,
            _ => 0,
        }
    });
    std::array::from_fn(|_| ends.next().expect("Two ends"))
}

/// Clear pixels before the ground starts, at the deepest place in the middle
/// half of an open side. The rest of the side belongs to the joins.
fn deepest_outline(image: &RgbaImage, side: u8) -> u32 {
    let size = image.width();
    let depth = |along: u32| {
        let clear = |&deep: &u32| {
            let (x, y) = match side {
                NORTH => (along, deep),
                SOUTH => (along, size - 1 - deep),
                WEST => (deep, along),
                _ => (size - 1 - deep, along),
            };
            image.get_pixel(x, y)[3] < VISIBLE_ALPHA
        };
        (0..size / 2).take_while(clear).count() as u32
    };
    (size / 4..size - size / 4).map(depth).max().unwrap_or(0)
}

/// Pixels of the shared line that differ or show a hole. Clear pixels belong
/// there only in one run from an open end, up to the number allowed for it.
fn broken_pixels(line: &[Touch], open_ends: [usize; 2]) -> u32 {
    let clear = |touch: &&Touch| **touch == Touch::Clear;
    let runs = [
        line.iter().take_while(clear).count(),
        line.iter().rev().take_while(clear).count(),
    ];
    let allowed: usize = runs.into_iter().zip(open_ends).map(|(a, b)| a.min(b)).sum();
    let broken = line.iter().filter(|&&touch| touch != Touch::Drawn).count();
    broken.saturating_sub(allowed) as u32
}

fn open_sides_are_clear(tile: TileNumber, image: &RgbaImage) -> bool {
    let last = image.width() - 1;
    let line_is_clear = |side: u8| {
        (0..=last).all(|along| {
            let (x, y) = match side {
                NORTH => (along, 0),
                SOUTH => (along, last),
                WEST => (0, along),
                _ => (last, along),
            };
            image.get_pixel(x, y)[3] == 0
        })
    };
    [NORTH, EAST, SOUTH, WEST]
        .into_iter()
        .all(|side| tile.has(side) || line_is_clear(side))
}
