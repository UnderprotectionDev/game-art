//! One picture that holds a whole tileset, and what its pixels say.

use super::{
    Extras, FilledTile, GUIDE_GROUND, JoinBreak, JoinCheck, PlatformSet, SetCheck, TextureRepeat,
    TileNumber, TileSet, TileSheet, TilesetError, TilesetStep,
    layout::{RecordedStep, TilesetLayout},
    measure_edges,
    pixels::check as check_open,
    sheet::shows_its_ground,
};
use crate::generation::ArtType;
use image::{RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tokio_util::sync::CancellationToken;

/// Cells in one row of a platform atlas.
pub const ATLAS_COLUMNS: u32 = 12;

/// A platform set as separate pictures.
pub(super) struct PlatformTiles {
    pub(super) wanted: PlatformSet,
    set: TileSet,
    /// Extra flat tops, then extra solid tiles.
    extras: [Vec<RgbaImage>; 2],
    filled: Vec<FilledTile>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MissingTile {
    pub tile: TileNumber,
    /// The tiles it can be put together from; `None` when only a new request
    /// can draw it.
    pub sources: Option<[TileNumber; 4]>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlatformCheck {
    pub missing: Vec<MissingTile>,
    pub blocked_sides: Vec<u8>,
    /// `None` until every tile is there.
    pub joins: Option<JoinCheck>,
}

impl PlatformCheck {
    /// A tile with a hole breaks each join with its neighbours; count it once.
    pub(super) fn fault_tiles(&self) -> usize {
        let mut tiles: std::collections::BTreeSet<_> = self.blocked_sides.iter().copied().collect();
        let mut pairs: Vec<_> = self
            .joins
            .iter()
            .flat_map(|joins| &joins.breaks)
            .flat_map(|fault| {
                if fault.cells.is_empty() {
                    vec![[fault.join.first.get(), fault.join.second.get()]]
                } else {
                    fault.cells.clone()
                }
            })
            .collect();
        while !pairs.is_empty() {
            let mut counts = BTreeMap::new();
            for &[first, second] in &pairs {
                *counts.entry(first).or_insert(0) += 1;
                if second != first {
                    *counts.entry(second).or_insert(0) += 1;
                }
            }
            let Some((&tile, _)) = counts.iter().rev().max_by_key(|(_, count)| *count) else {
                break;
            };
            tiles.insert(tile);
            pairs.retain(|pair| !pair.contains(&tile));
        }
        tiles.len()
    }
}

fn cover_atlas(edge: u32, tile: impl Fn(TileNumber) -> Option<RgbaImage>) -> RgbaImage {
    let mut cover = RgbaImage::new(ATLAS_COLUMNS * edge, 2 * edge);
    for number in PlatformSet::Hills.tiles() {
        if let Some(image) = tile(number) {
            let index = u32::from(number.get()) - 1;
            let square = imageops::resize(&image, edge, edge, imageops::FilterType::Nearest);
            imageops::replace(
                &mut cover,
                &square,
                i64::from(index % ATLAS_COLUMNS * edge),
                i64::from(index / ATLAS_COLUMNS * edge),
            );
        }
    }
    cover
}

pub(super) fn cover_from_atlas(atlas: &RgbaImage, size: u32, edge: u32) -> RgbaImage {
    cover_atlas(edge, |number| {
        let index = u32::from(number.get()) - 1;
        Some(
            imageops::crop_imm(
                atlas,
                index % ATLAS_COLUMNS * size,
                index / ATLAS_COLUMNS * size,
                size,
                size,
            )
            .to_image(),
        )
    })
}

impl PlatformTiles {
    pub(super) fn cover_atlas(&self, edge: u32) -> RgbaImage {
        cover_atlas(edge, |number| self.set.get(number).cloned())
    }

    /// Cut and join the answer to a guided request. The thin pieces of an
    /// any-shape set never come from the guide; they are put together here.
    pub(super) fn from_sheet(
        sheet: &RgbaImage,
        wanted: PlatformSet,
        tile_size: u32,
        art_type: ArtType,
        cancellation: &CancellationToken,
    ) -> Result<Self, TilesetError> {
        let set = TileSheet::read(sheet, GUIDE_GROUND, tile_size, art_type, cancellation)?
            .joined(cancellation)?;
        let mut tiles = Self {
            wanted,
            set,
            extras: Default::default(),
            filled: Vec::new(),
        };
        let thin: Vec<_> = wanted
            .tiles()
            .filter(|&tile| !PlatformSet::Hills.contains(tile))
            .collect();
        tiles.compose(&thin, cancellation, |error| {
            matches!(error, TilesetError::NoDonor(_))
        })?;
        Ok(tiles)
    }

    pub(super) fn is_empty(&self) -> bool {
        self.set.iter().next().is_none()
    }

    /// Read the cells back. The pixels decide what is there: an edited atlas can
    /// have lost a tile that its record still names. A tile counts as there by
    /// the rule a generated sheet is read with.
    pub(super) fn from_atlas(
        atlas: &RgbaImage,
        tile_size: u32,
        wanted: PlatformSet,
        extras: Extras,
        filled: &[FilledTile],
        art_type: ArtType,
    ) -> Result<Self, TilesetError> {
        let cell = |index: u32| {
            let (column, row) = (index % ATLAS_COLUMNS, index / ATLAS_COLUMNS);
            let (x, y) = (column * tile_size, row * tile_size);
            imageops::crop_imm(atlas, x, y, tile_size, tile_size).to_image()
        };
        let mut set = TileSet::new(tile_size, art_type)?;
        let mut index = 0;
        for tile in wanted.tiles() {
            let picture = cell(index);
            if shows_its_ground(&picture) {
                set.insert(tile, picture)?;
            }
            index += 1;
        }
        let extras = [extras.flat_top, extras.solid].map(|count| {
            let first = index;
            index += u32::from(count);
            (first..index).map(cell).collect()
        });
        let filled = filled
            .iter()
            .copied()
            .filter(|filled| set.get(filled.tile).is_some())
            .collect();
        Ok(Self {
            wanted,
            set,
            extras,
            filled,
        })
    }

    pub(super) fn filled(&self) -> &[FilledTile] {
        &self.filled
    }

    pub(super) fn layout(&self) -> TilesetLayout {
        let [flat_top, solid] = self.extras.each_ref().map(|pictures| pictures.len() as u8);
        TilesetLayout::Platform {
            tile_size: self.set.tile_size(),
            set: self.wanted,
            extras: Extras { flat_top, solid },
            filled: self.filled.clone(),
        }
    }

    pub(super) fn atlas(&self) -> RgbaImage {
        let (width, height) = self.layout().dimensions();
        let mut atlas = RgbaImage::new(width, height);
        let size = self.set.tile_size();
        let tiles = self.wanted.tiles().map(|tile| self.set.get(tile));
        let extras = self.extras.iter().flatten().map(Some);
        for (index, picture) in (0..).zip(tiles.chain(extras)) {
            if let Some(picture) = picture {
                let (column, row) = (index % ATLAS_COLUMNS, index / ATLAS_COLUMNS);
                let (x, y) = (i64::from(column * size), i64::from(row * size));
                imageops::replace(&mut atlas, picture, x, y);
            }
        }
        atlas
    }

    /// Put `tiles` together from the tiles that are there now, so that one
    /// composed tile never becomes the source of another.
    fn compose(
        &mut self,
        tiles: &[TileNumber],
        cancellation: &CancellationToken,
        skip: impl Fn(&TilesetError) -> bool,
    ) -> Result<(), TilesetError> {
        let mut composed = Vec::new();
        for &tile in tiles {
            check_open(cancellation)?;
            match self.set.compose(tile) {
                Ok(picture) => composed.push((tile, picture)),
                Err(error) if skip(&error) => {}
                Err(error) => return Err(error),
            }
        }
        for (tile, picture) in composed {
            self.filled.push(FilledTile {
                tile,
                sources: picture.sources.map(|(_, source)| source),
            });
            self.set.insert(tile, picture.image)?;
        }
        self.filled.sort_by_key(|filled| filled.tile);
        Ok(())
    }

    /// `None` when the step does not fit this set.
    pub(super) fn apply(
        &mut self,
        step: &TilesetStep,
        cancellation: &CancellationToken,
    ) -> Result<Option<RecordedStep>, TilesetError> {
        let missing = self.set.missing(self.wanted);
        let (recorded, done) = match step {
            TilesetStep::Fill { tiles } => {
                let mut wanted = tiles.clone();
                wanted.sort_unstable();
                wanted.dedup();
                if wanted.is_empty()
                    || wanted.len() != tiles.len()
                    || !wanted.iter().all(|tile| missing.contains(tile))
                {
                    return Ok(None);
                }
                let recorded = RecordedStep::Fill {
                    tiles: tiles.clone(),
                };
                (recorded, self.compose(&wanted, cancellation, |_| false))
            }
            TilesetStep::ExtraTiles {} => {
                if self.extras.iter().any(|pictures| !pictures.is_empty()) {
                    return Ok(None);
                }
                let done = self.set.extra_tiles(cancellation).map(|extra| {
                    for extra in extra {
                        let kind = usize::from(extra.of == TileNumber::SOLID);
                        self.extras[kind].push(extra.image);
                    }
                });
                (RecordedStep::ExtraTiles {}, done)
            }
            TilesetStep::ThinPieces {} => {
                if self.wanted == PlatformSet::AnyShape {
                    return Ok(None);
                }
                self.wanted = PlatformSet::AnyShape;
                let thin = self.set.missing(self.wanted);
                let thin: Vec<_> = thin
                    .into_iter()
                    .filter(|tile| !missing.contains(tile))
                    .collect();
                (
                    RecordedStep::ThinPieces {},
                    self.compose(&thin, cancellation, |_| false),
                )
            }
            _ => return Ok(None),
        };
        match done {
            Ok(()) => Ok(Some(recorded)),
            Err(TilesetError::NoDonor(_)) => Ok(None),
            Err(error) => Err(error),
        }
    }

    pub(super) fn check(
        &self,
        cancellation: &CancellationToken,
    ) -> Result<PlatformCheck, TilesetError> {
        let SetCheck {
            missing,
            blocked_sides,
            joins,
        } = self.set.check(self.wanted);
        let mut blocked_sides: Vec<_> = blocked_sides.into_iter().map(TileNumber::get).collect();
        let mut joins = joins.map(|joins| {
            let breaks: BTreeMap<_, _> = joins
                .breaks
                .into_iter()
                .map(|found| (found.join, found))
                .collect();
            (joins.total, breaks)
        });
        // An extra picture stands in for its tile anywhere, so it must pass
        // the same checks in that tile's place.
        let mut cell = self.wanted.tiles().count() as u8;
        for (tile, pictures) in [TileNumber::FLAT_TOP, TileNumber::SOLID]
            .into_iter()
            .zip(&self.extras)
        {
            for picture in pictures {
                check_open(cancellation)?;
                cell += 1;
                let mut set = self.set.clone();
                set.insert(tile, picture.clone())?;
                let found = set.check(self.wanted);
                if found.blocked_sides.contains(&tile) {
                    blocked_sides.push(cell);
                }
                if let (Some((_, breaks)), Some(found)) = (&mut joins, found.joins) {
                    for fault in found.breaks {
                        let join = fault.join;
                        if join.first != tile && join.second != tile {
                            continue;
                        }
                        let pair = [join.first, join.second];
                        let cells =
                            pair.map(|number| if number == tile { cell } else { number.get() });
                        let existing = breaks.entry(join).or_insert_with(|| JoinBreak {
                            join,
                            pixels: 0,
                            cells: Vec::new(),
                        });
                        if existing.cells.is_empty() && existing.pixels > 0 {
                            existing.cells.push(pair.map(TileNumber::get));
                        }
                        existing.cells.push(cells);
                        existing.pixels = existing.pixels.max(fault.pixels);
                    }
                }
            }
        }
        blocked_sides.sort_unstable();
        blocked_sides.dedup();
        let missing = missing
            .into_iter()
            .map(|tile| {
                check_open(cancellation)?;
                let composed = self.set.compose(tile).ok();
                Ok(MissingTile {
                    tile,
                    sources: composed.map(|tile| tile.sources.map(|(_, source)| source)),
                })
            })
            .collect::<Result<_, TilesetError>>()?;
        Ok(PlatformCheck {
            missing,
            blocked_sides,
            joins: joins.map(|(total, breaks)| JoinCheck {
                total,
                breaks: breaks.into_values().collect(),
            }),
        })
    }
}

/// Pixels that jump where two copies meet: left to right, and top to bottom
/// for a texture that repeats that way.
pub(super) fn seams(tile: &RgbaImage, repeats: TextureRepeat) -> (u32, Option<u32>) {
    let jumps = measure_edges(tile);
    (
        jumps.left_to_right,
        (repeats == TextureRepeat::EverySide).then_some(jumps.top_to_bottom),
    )
}
