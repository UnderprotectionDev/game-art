//! The `TileSet` text resource a tileset is delivered as. The user owns the
//! file: the reader asks only whether our tiles are still there with our rules,
//! and a growing set adds its tiles to the text that is there.
use super::{GodotAtlasPlace, GodotTerrain, GodotTilesetContent, GodotTilesetRules};
use crate::{
    exports::godot_files::tres::{self, Section, Value},
    tilesets::{ATLAS_COLUMNS, PlatformSet, TERRAIN_COLUMNS, TerrainTile, TileNumber},
};
use std::{collections::HashMap, fmt::Write};

/// Cells before the first extra picture. The thin pieces own the ones a set of
/// 23 tiles leaves clear.
const EXTRAS_START: u32 = 47;
/// What Godot takes when the file names no size.
const DEFAULT_TILE_SIZE: i32 = 16;
const MATCH_CORNERS_AND_SIDES: f64 = 0.0;
const MATCH_CORNERS: f64 = 1.0;
const NEXT_ALTERNATIVE: &str = "next_alternative_id";
const PEERING_BIT: &str = "terrains_peering_bit/";
const PROBABILITY: &str = "probability";
/// Leaves a stand-in to the brush only where the set has no tile of its own.
const STAND_IN_PROBABILITY: f64 = 0.0001;

const TOP: u8 = 1;
const RIGHT: u8 = 2;
const BOTTOM: u8 = 4;
const LEFT: u8 = 8;
/// The bits of a platform tile's mask by Godot's names, in Godot's order.
const PLATFORM_BITS: [(u8, &str); 8] = [
    (RIGHT, "right_side"),
    (32, "bottom_right_corner"),
    (BOTTOM, "bottom_side"),
    (64, "bottom_left_corner"),
    (LEFT, "left_side"),
    (128, "top_left_corner"),
    (TOP, "top_side"),
    (16, "top_right_corner"),
];
/// Terrain indexes of the two textures.
const LOWER: u8 = 0;
const UPPER: u8 = 1;
/// The corners the upper texture covers, in Godot's order.
const TERRAIN_BITS: [(u8, &str); 4] = [
    (1, "bottom_right_corner"),
    (2, "bottom_left_corner"),
    (8, "top_left_corner"),
    (4, "top_right_corner"),
];

/// What the terrain brush may take one picture for. A tile has an alternative
/// for each.
#[derive(Debug, PartialEq, Eq)]
struct Use {
    /// The terrain of the cell itself.
    terrain: u8,
    /// The terrain each neighbour has to have.
    bits: Vec<(&'static str, u8)>,
    stands_in: bool,
}

/// Where both textures meet, the brush needs the tile for a cell painted with
/// either one.
fn terrain_uses(tile: TerrainTile) -> Vec<Use> {
    let bits: Vec<_> = TERRAIN_BITS
        .iter()
        .map(|&(corner, name)| (name, u8::from(tile.corners() & corner != 0)))
        .collect();
    [LOWER, UPPER]
        .into_iter()
        .filter(|terrain| bits.iter().any(|(_, bit)| bit == terrain))
        .map(|terrain| Use {
            terrain,
            bits: bits.clone(),
            stands_in: false,
        })
        .collect()
}

fn platform_use(tile: TileNumber) -> Use {
    Use {
        terrain: 0,
        bits: PLATFORM_BITS
            .iter()
            .filter(|(bit, _)| tile.has(*bit))
            .map(|&(_, name)| (name, 0))
            .collect(),
        stands_in: false,
    }
}

/// The brush settles a stroke cell by cell, so ground of any shape starts out
/// thin. Without a tile for that it keeps a wrong one for good.
fn platform_uses(tile: TileNumber) -> Vec<Use> {
    let thin = PlatformSet::AnyShape
        .tiles()
        .filter(|thin| !PlatformSet::Hills.contains(*thin) && stand_in(*thin) == tile);
    std::iter::once(platform_use(tile))
        .chain(thin.map(|thin| Use {
            stands_in: true,
            ..platform_use(thin)
        }))
        .collect()
}

/// The tile of the smaller set that looks most like a thin one. Its top and
/// its left side stay as they are.
fn stand_in(thin: TileNumber) -> TileNumber {
    const SIDES: u8 = TOP | RIGHT | BOTTOM | LEFT;
    let mut mask = thin.mask();
    for (side, opposite) in [(TOP, BOTTOM), (LEFT, RIGHT)] {
        if mask & (side | opposite) == 0 {
            mask |= opposite;
        }
    }
    // The ground it gains there is whole.
    for (corner, sides) in [
        (16, TOP | RIGHT),
        (32, BOTTOM | RIGHT),
        (64, BOTTOM | LEFT),
        (128, TOP | LEFT),
    ] {
        if mask & sides == sides && !thin.has(sides) {
            mask |= corner;
        }
    }
    PlatformSet::Hills
        .tiles()
        .filter(|tile| tile.mask() & SIDES == mask & SIDES)
        .min_by_key(|tile| (tile.mask() ^ mask).count_ones())
        .expect("hills have a tile for every two neighbouring sides")
}

/// Where each picture of a platform set is delivered, as cells from 0.
pub(super) fn platform_cells(rules: &GodotTilesetRules) -> Vec<(u32, TileNumber)> {
    let GodotTilesetRules::Sides { set, extras, .. } = rules else {
        return Vec::new();
    };
    let extra = |tile, count: u8| std::iter::repeat_n(tile, usize::from(count));
    let extras =
        extra(TileNumber::FLAT_TOP, extras.flat_top).chain(extra(TileNumber::SOLID, extras.solid));
    set.tiles()
        .map(|tile| (u32::from(tile.get()) - 1, tile))
        .chain((EXTRAS_START..).zip(extras))
        .collect()
}

impl GodotTilesetRules {
    fn tiles(&self) -> Vec<(GodotAtlasPlace, Vec<Use>)> {
        let (columns, tiles): (_, Vec<_>) = match self {
            Self::Corners { .. } => (
                TERRAIN_COLUMNS,
                (0..).zip(TerrainTile::all().map(terrain_uses)).collect(),
            ),
            Self::Sides { .. } => (
                ATLAS_COLUMNS,
                platform_cells(self)
                    .into_iter()
                    .map(|(index, tile)| {
                        let extra = index >= EXTRAS_START;
                        let uses = if extra {
                            vec![platform_use(tile)]
                        } else {
                            platform_uses(tile)
                        };
                        (index, uses)
                    })
                    .collect(),
            ),
        };
        tiles
            .into_iter()
            .map(|(index, uses)| {
                let place = GodotAtlasPlace {
                    x: index % columns,
                    y: index / columns,
                };
                (place, uses)
            })
            .collect()
    }

    pub(super) fn places(&self) -> Vec<GodotAtlasPlace> {
        self.tiles().into_iter().map(|(place, _)| place).collect()
    }

    fn mode(&self) -> f64 {
        match self {
            Self::Corners { .. } => MATCH_CORNERS,
            Self::Sides { .. } => MATCH_CORNERS_AND_SIDES,
        }
    }

    fn terrains(&self) -> Vec<&GodotTerrain> {
        match self {
            Self::Corners { upper, lower } => vec![lower, upper],
            Self::Sides { ground, .. } => vec![ground],
        }
    }
}

/// The part of a `TileSet` that is ours.
pub(super) struct OurTiles<'a> {
    /// The `res://` path of the picture.
    pub(super) picture: &'a str,
    pub(super) content: &'a GodotTilesetContent,
}

/// A `TileSet` in which nothing of ours was changed.
pub(super) struct FoundTiles {
    /// Our tiles it doesn't have.
    missing: Vec<GodotAtlasPlace>,
    /// Something in it isn't ours.
    pub(super) extended: bool,
    /// Where the text of the atlas source ends.
    source_end: usize,
}

impl FoundTiles {
    pub(super) fn complete(&self) -> bool {
        self.missing.is_empty()
    }
}

impl OurTiles<'_> {
    pub(super) fn write(&self, uid: Option<&str>) -> String {
        let uid = uid.map_or_else(String::new, |uid| format!(" uid=\"{uid}\""));
        let size = self.content.tile_size;
        let rules = &self.content.rules;
        let mut text = format!(
            "[gd_resource type=\"TileSet\" format=3{uid}]\n\n\
             [ext_resource type=\"Texture2D\" path=\"{}\" id=\"1\"]\n\n\
             [sub_resource type=\"TileSetAtlasSource\" id=\"tiles\"]\n\
             texture = ExtResource(\"1\")\n\
             texture_region_size = Vector2i({size}, {size}){}\n\n\
             [resource]\ntile_size = Vector2i({size}, {size})\n\
             terrain_set_0/mode = {}\n",
            self.picture,
            self.tile_lines(|_| true),
            rules.mode()
        );
        for (index, GodotTerrain { name, color }) in rules.terrains().into_iter().enumerate() {
            let name = name.replace('\\', "\\\\").replace('"', "\\\"");
            let [red, green, blue] = channels(color).map(|channel| f32::from(channel) / 255.0);
            // Writing to a String cannot fail.
            let _ = write!(
                text,
                "terrain_set_0/terrain_{index}/name = \"{name}\"\n\
                 terrain_set_0/terrain_{index}/color = Color({red}, {green}, {blue}, 1)\n"
            );
        }
        text.push_str("sources/0 = SubResource(\"tiles\")\n");
        text
    }

    /// Each line starts with its line break.
    fn tile_lines(&self, wanted: impl Fn(&GodotAtlasPlace) -> bool) -> String {
        let mut text = String::new();
        let tiles = self.content.rules.tiles();
        for (GodotAtlasPlace { x, y }, uses) in tiles.into_iter().filter(|(place, _)| wanted(place))
        {
            if uses.len() > 1 {
                let _ = write!(text, "\n{x}:{y}/{NEXT_ALTERNATIVE} = {}", uses.len());
            }
            for (id, wanted) in uses.iter().enumerate() {
                let terrain = wanted.terrain;
                let _ = write!(
                    text,
                    "\n{x}:{y}/{id} = {id}\n{x}:{y}/{id}/terrain_set = 0\n\
                     {x}:{y}/{id}/terrain = {terrain}"
                );
                if wanted.stands_in {
                    let _ = write!(
                        text,
                        "\n{x}:{y}/{id}/{PROBABILITY} = {STAND_IN_PROBABILITY}"
                    );
                }
                for (bit, terrain) in &wanted.bits {
                    let _ = write!(text, "\n{x}:{y}/{id}/{PEERING_BIT}{bit} = {terrain}");
                }
            }
        }
        text
    }

    /// The text on the disk with the tiles it lacks, or as it is when it has
    /// them all.
    pub(super) fn complete(&self, bytes: &[u8]) -> Option<Vec<u8>> {
        let found = self.read(bytes, &[])?;
        if found.complete() {
            return Some(bytes.to_vec());
        }
        let lines = self.tile_lines(|place| found.missing.contains(place));
        let mut grown = bytes[..found.source_end].to_vec();
        grown.extend(lines.as_bytes());
        grown.extend(&bytes[found.source_end..]);
        self.read(&grown, &[])
            .is_some_and(|found| found.complete())
            .then_some(grown)
    }

    /// None when it can't be read, or when one of our tiles or rules is not as
    /// we wrote it. `delivered` holds the terrains of every delivery to this
    /// path, because a `TileSet` keeps the names and colours it started with.
    pub(super) fn read(
        &self,
        bytes: &[u8],
        delivered: &[&GodotTilesetContent],
    ) -> Option<FoundTiles> {
        let sections = tres::parse(std::str::from_utf8(bytes).ok()?)?;
        let [header, parts @ .., resource] = sections.as_slice() else {
            return None;
        };
        if header.kind != "gd_resource"
            || header.attribute("type")?.text()? != "TileSet"
            || resource.kind != "resource"
        {
            return None;
        }
        let part = |kind: &str, of_type: &str, id: &str| {
            parts.iter().find(|part| {
                let is = |name, value| part.attribute(name).and_then(Value::text) == Some(value);
                part.kind == kind && is("id", id) && is("type", of_type)
            })
        };
        let mut extended = parts.len() != 2;

        let whole = |value: Option<&Value>| match value {
            Some(value) => value.numbers::<2>("Vector2i"),
            None => Some([DEFAULT_TILE_SIZE; 2]),
        };
        let size = i32::try_from(self.content.tile_size).ok()?;
        let terrains = self.content.rules.terrains();
        let mut has_terrain = vec![false; terrains.len()];
        let mut shown = terrains.iter().map(|_| (None, None)).collect::<Vec<_>>();
        for (key, value) in &resource.properties {
            match key.as_str() {
                "tile_size" | "terrain_set_0/mode" | "sources/0" => {}
                // Another shape gives the sides and corners another meaning.
                "tile_shape" => {
                    if value.number()? != 0.0 {
                        return None;
                    }
                }
                _ => match terrain_key(key).filter(|(index, _)| *index < terrains.len()) {
                    Some((index, "name")) => {
                        has_terrain[index] = true;
                        shown[index].0 = value.text();
                    }
                    Some((index, "color")) => {
                        has_terrain[index] = true;
                        shown[index].1 = value.floats::<4>("Color").map(hex);
                    }
                    _ => extended = true,
                },
            }
        }
        if whole(resource.property("tile_size"))? != [size; 2]
            || number_or(resource, "terrain_set_0/mode", MATCH_CORNERS_AND_SIDES)?
                != self.content.rules.mode()
            || has_terrain.contains(&false)
        {
            return None;
        }
        extended |= shown.iter().enumerate().any(|(index, (name, color))| {
            !delivered.iter().any(|content| {
                content.rules.terrains().get(index).is_some_and(|terrain| {
                    Some(&*terrain.name) == *name && Some(&terrain.color) == color.as_ref()
                })
            })
        });

        let source = resource.property("sources/0")?.reference("SubResource")?;
        let source = part("sub_resource", "TileSetAtlasSource", source)?;
        let picture = source.property("texture")?.reference("ExtResource")?;
        let picture = part("ext_resource", "Texture2D", picture)?;
        if picture.attribute("path")?.text()? != self.picture
            || whole(source.property("texture_region_size"))? != [size; 2]
        {
            return None;
        }
        let ours = self.content.rules.tiles();
        let index: HashMap<_, _> = ours
            .iter()
            .enumerate()
            .map(|(index, (place, _))| ((place.x, place.y), index))
            .collect();
        let mut tiles: Vec<Option<Vec<FoundTile>>> = ours.iter().map(|_| None).collect();
        for (key, value) in &source.properties {
            match key.as_str() {
                "texture" | "texture_region_size" => continue,
                "margins" | "separation" => {
                    // Either one moves every tile.
                    if value.numbers::<2>("Vector2i")? != [0; 2] {
                        return None;
                    }
                    continue;
                }
                _ => {}
            }
            let tile = tile_key(key).and_then(|(place, rest)| {
                let index = *index.get(&place)?;
                Some((&mut tiles[index], &ours[index].1, rest))
            });
            let Some((tile, uses, rest)) = tile else {
                extended = true;
                continue;
            };
            let tile = tile.get_or_insert_with(|| {
                std::iter::repeat_with(FoundTile::default)
                    .take(uses.len())
                    .collect()
            });
            match rest {
                "size_in_atlas" => {
                    if value.numbers::<2>("Vector2i")? != [1; 2] {
                        return None;
                    }
                    continue;
                }
                NEXT_ALTERNATIVE => {
                    extended |= value.number() != Some(uses.len() as f64);
                    continue;
                }
                _ => {}
            }
            let (id, rest) = rest.split_once('/').unwrap_or((rest, ""));
            let known = id.parse().ok().and_then(|id: usize| {
                let stands_in = uses.get(id)?.stands_in;
                Some((tile.get_mut(id)?, stands_in))
            });
            let Some((tile, stands_in)) = known else {
                extended = true;
                continue;
            };
            match rest {
                "" => tile.exists = true,
                "terrain_set" => tile.set = Some(value.number()?),
                "terrain" => tile.terrain = Some(value.number()?),
                PROBABILITY if stands_in => {
                    extended |= value.number() != Some(STAND_IN_PROBABILITY);
                }
                _ => match rest.strip_prefix(PEERING_BIT) {
                    Some(bit) => tile.bits.push((bit, value.number()?)),
                    None => extended = true,
                },
            }
        }
        let mut missing = Vec::new();
        for ((place, uses), tile) in ours.iter().zip(&tiles) {
            match tile {
                None => missing.push(*place),
                Some(tile)
                    if tile
                        .iter()
                        .zip(uses)
                        .all(|(tile, wanted)| tile.follows(wanted)) => {}
                Some(_) => return None,
            }
        }
        Some(FoundTiles {
            missing,
            extended,
            source_end: source.end,
        })
    }
}

/// What the file says about one alternative of our tiles. Godot leaves out what is unset.
#[derive(Default)]
struct FoundTile<'a> {
    exists: bool,
    set: Option<f64>,
    terrain: Option<f64>,
    bits: Vec<(&'a str, f64)>,
}

impl FoundTile<'_> {
    fn follows(&self, wanted: &Use) -> bool {
        const UNSET: f64 = -1.0;
        let bits: Vec<_> = self.bits.iter().filter(|(_, bit)| *bit != UNSET).collect();
        self.exists
            && self.set == Some(0.0)
            && self.terrain == Some(f64::from(wanted.terrain))
            && bits.len() == wanted.bits.len()
            && wanted
                .bits
                .iter()
                .all(|&(name, terrain)| bits.contains(&&(name, f64::from(terrain))))
    }
}

fn number_or(section: &Section, key: &str, default: f64) -> Option<f64> {
    section
        .property(key)
        .map_or(Some(default), |value| value.number())
}

/// `terrain_set_0/terrain_1/name` as terrain 1 and `name`.
fn terrain_key(key: &str) -> Option<(usize, &str)> {
    let (index, rest) = key
        .strip_prefix("terrain_set_0/terrain_")?
        .split_once('/')?;
    Some((index.parse().ok()?, rest))
}

/// `3:1/0/terrain` as place 3:1 and `0/terrain`.
fn tile_key(key: &str) -> Option<((u32, u32), &str)> {
    let (place, rest) = key.split_once('/')?;
    let (x, y) = place.split_once(':')?;
    Some(((x.parse().ok()?, y.parse().ok()?), rest))
}

/// `#rrggbb` as numbers.
fn channels(color: &str) -> [u8; 3] {
    [1, 3, 5].map(|start| {
        color
            .get(start..start + 2)
            .and_then(|channel| u8::from_str_radix(channel, 16).ok())
            .unwrap_or_default()
    })
}

fn hex([red, green, blue, _]: [f64; 4]) -> String {
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "The value is kept inside a byte"
    )]
    let [red, green, blue] =
        [red, green, blue].map(|channel| (channel * 255.0).round().clamp(0.0, 255.0) as u8);
    super::hex([red, green, blue])
}
