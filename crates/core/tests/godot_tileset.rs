//! Tileset deliveries to a Godot project at the core seam: the picture and the
//! `TileSet` a user paints with, and what a later delivery leaves alone.
#![cfg(any(unix, windows))]

mod support;
mod terrain_support;
mod tileset_support;

use gameartcraft_core::{
    animations::{
        ClipPreset,
        clip_editor::{ApproveAs, ClipTarget},
    },
    assets::Approval,
    exports::{
        self, GodotAtlasPlace, GodotCheckResult, GodotDeliveryStatus, GodotExports,
        GodotFileBefore, GodotFileFailure, GodotFileOnDisk, GodotFileState, GodotOpenFile,
        GodotTilesetCheckResults, GodotTilesetContent, GodotTilesetDelivery, GodotTilesetDisk,
        GodotTilesetError, GodotTilesetFailure, GodotTilesetInput, GodotTilesetPicture,
        GodotTilesetProblem, GodotTilesetRules, GodotTilesetView, RecordGodotTilesetCheckInput,
        SentTileset, StartGodotClipInput, StartGodotTilesetInput,
    },
    generation::{ArtType, RevisionReference},
    tilesets::{
        ApproveTilesetInput, Extras, PlatformSet, SourceNow, TerrainSourceRef, TerrainSources,
        TilesetStep,
    },
};
use image::{Rgba, RgbaImage};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::{Path, PathBuf},
};
use terrain_support::{art, sources};
use tileset_support::{Studio, cell, decode, fixture, platform, result_id, sha};
use uuid::Uuid;

const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");

struct Game {
    studio: Studio,
    root: PathBuf,
}

/// One alternative of a tile in a `TileSet` text: its terrain and its bits by
/// Godot's own names.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
struct Painted {
    terrain: String,
    bits: BTreeMap<String, String>,
}

impl Game {
    fn new() -> Self {
        let studio = Studio::new();
        let root = studio.root.path().canonicalize().unwrap().join("game");
        new_godot_project(&root);
        let game = Self { studio, root };
        game.godot().save_target(&game.root).unwrap();
        game
    }

    fn godot(&self) -> GodotExports {
        exports::prepare_godot(&self.studio.projects, self.studio.project_id).unwrap()
    }

    /// An approved terrain of grass on dirt, and its two textures.
    fn terrain(&self, name: &str) -> (Approval, [Approval; 2]) {
        let textures =
            ["grass", "dirt"].map(|name| self.studio.approved_texture(name, 16, ArtType::PixelArt));
        let built = self
            .studio
            .build(name, sources(&textures[0], &textures[1]))
            .unwrap();
        (self.studio.approve_as(built.result_id, name), textures)
    }

    /// The next Revision of an approved tileset.
    fn revise(&self, asset: &Approval, step: TilesetStep) -> Approval {
        self.approve_next(self.derived(asset.revision.result_id, step))
    }

    fn approve_next(&self, result_id: Uuid) -> Approval {
        self.studio
            .approve(ApproveTilesetInput {
                name: None,
                accept_faults: true,
                ..self.studio.approve_input(result_id)
            })
            .unwrap()
    }

    /// Rebuilds a terrain from its textures as they are on the disk now.
    fn rebuild(&self, terrain: &Approval, textures: &[Approval; 2]) -> Approval {
        let [upper, lower] = textures.each_ref().map(|texture| TerrainSourceRef {
            revision: RevisionReference {
                source_id: texture.revision.source_id,
                asset_id: texture.asset_id,
                revision_id: texture.revision_id,
                sha256: texture.revision.sha256.clone(),
            },
            sha256: sha(&self.studio.read(&texture.revision.image_path)),
        });
        let sources = TerrainSources { upper, lower };
        self.revise(terrain, TilesetStep::Rebuild { sources })
    }

    /// Whether the Project folder keeps a file with these bytes.
    fn keeps(&self, bytes: &[u8]) -> bool {
        fs::read_dir(self.studio.folder().join("godot-tilesets/files"))
            .unwrap()
            .any(|entry| fs::read(entry.unwrap().path()).unwrap() == bytes)
    }

    /// The snow set, never approved yet.
    fn snow(&self) -> Uuid {
        let request = self.studio.request(platform(PlatformSet::Hills));
        let answer = fixture("platform-snow-even.png");
        result_id(&self.studio.generate(request, vec![answer]), 0)
    }

    fn derived(&self, result_id: Uuid, step: TilesetStep) -> Uuid {
        self.studio.derive(result_id, step).unwrap().result_id
    }

    fn view(&self, asset: &Approval) -> GodotTilesetView {
        self.godot()
            .tileset(asset.asset_id, asset.revision_id)
            .unwrap()
    }

    fn try_start(
        &self,
        asset: &Approval,
        replaces: Option<&GodotTilesetDelivery>,
    ) -> Result<GodotTilesetDelivery, GodotTilesetError> {
        self.godot().start_tileset(&StartGodotTilesetInput {
            project_id: self.studio.project_id,
            asset_id: asset.asset_id,
            revision_id: asset.revision_id,
            replaces: replaces.map(|delivery| delivery.delivery_id),
            seen: self.view(asset).seen,
        })
    }

    fn advance(&self, delivery: &GodotTilesetDelivery) -> GodotTilesetDelivery {
        self.godot().advance_tileset(delivery.delivery_id).unwrap()
    }

    fn deliver(
        &self,
        asset: &Approval,
        replaces: Option<&GodotTilesetDelivery>,
    ) -> GodotTilesetDelivery {
        let started = self.try_start(asset, replaces).unwrap();
        self.advance(&started);
        let delivered = self.advance(&started);
        assert_eq!(delivered.status, GodotDeliveryStatus::Delivered);
        assert_eq!(states(&delivered), [GodotFileState::Written; 2]);
        delivered
    }

    fn leave_picture_unconfirmed(&self, open: &GodotTilesetDelivery) {
        let name = format!("godot-tilesets/{}.json", open.delivery_id);
        let record = self.studio.folder().join(name);
        let mut content: Value = serde_json::from_slice(&fs::read(&record).unwrap()).unwrap();
        content["picture"]["unconfirmed"] = true.into();
        fs::write(&record, content.to_string()).unwrap();
    }

    fn path(&self, name: &str) -> PathBuf {
        self.root.join("gameartcraft").join(name)
    }

    fn text(&self, name: &str) -> String {
        fs::read_to_string(self.path(name)).unwrap()
    }

    fn write(&self, name: &str, text: &str) {
        fs::write(self.path(name), text).unwrap();
    }

    fn png(&self, name: &str) -> RgbaImage {
        decode(&fs::read(self.path(name)).unwrap())
    }
}

fn states(delivery: &GodotTilesetDelivery) -> [GodotFileState; 2] {
    [delivery.picture.state, delivery.tile_set.state]
}

fn before(view: &GodotTilesetView) -> [GodotFileBefore; 2] {
    [view.picture.before, view.tile_set.before]
}

/// Every tile of the atlas source without its other alternatives.
fn tiles(tres: &str) -> BTreeMap<(u32, u32), Painted> {
    alternatives(tres, "0")
}

/// One alternative of every tile that has it, read line by line.
fn alternatives(tres: &str, alternative: &str) -> BTreeMap<(u32, u32), Painted> {
    let mut tiles: BTreeMap<(u32, u32), Painted> = BTreeMap::new();
    for line in tres.lines() {
        let Some((key, value)) = line.split_once(" = ") else {
            continue;
        };
        let Some((place, rest)) = key.split_once('/') else {
            continue;
        };
        let Some((x, y)) = place.split_once(':') else {
            continue;
        };
        let (found, rest) = rest.split_once('/').unwrap_or((rest, ""));
        if found != alternative {
            continue;
        }
        let tile = tiles
            .entry((x.parse().unwrap(), y.parse().unwrap()))
            .or_default();
        if rest == "terrain" {
            tile.terrain = value.into();
        } else if let Some(bit) = rest.strip_prefix("terrains_peering_bit/") {
            tile.bits.insert(bit.into(), value.into());
        }
    }
    tiles
}

fn tiles_and_alternatives(tres: &str) -> Vec<((u32, u32), Painted)> {
    (0..47)
        .flat_map(|id| alternatives(tres, &id.to_string()))
        .collect()
}

fn painted(terrain: &str, bits: &[(&str, &str)]) -> Painted {
    Painted {
        terrain: terrain.into(),
        bits: bits
            .iter()
            .map(|(bit, terrain)| ((*bit).into(), (*terrain).into()))
            .collect(),
    }
}

/// The four corners of a terrain tile: top left, top right, bottom left,
/// bottom right.
fn corners(terrain: &str, corners: [&str; 4]) -> Painted {
    painted(
        terrain,
        &[
            ("top_left_corner", corners[0]),
            ("top_right_corner", corners[1]),
            ("bottom_left_corner", corners[2]),
            ("bottom_right_corner", corners[3]),
        ],
    )
}

fn extended(view: &GodotTilesetView) -> bool {
    match view.disk {
        GodotTilesetDisk::Delivered { extended, .. } => extended,
        ref other => panic!("Expected a delivered tileset: {other:?}"),
    }
}

#[test]
fn a_terrain_arrives_as_its_own_png_and_a_tile_set_that_matches_corners() {
    let game = Game::new();
    let (grass, _) = game.terrain("Grass Path");
    let view = game.view(&grass);
    assert_eq!(view.name, "Grass Path");
    assert_eq!(view.picture.res_path, "res://gameartcraft/grass_path.png");
    assert_eq!(view.tile_set.res_path, "res://gameartcraft/grass_path.tres");
    assert_eq!(before(&view), [GodotFileBefore::Nothing; 2]);
    assert_eq!(view.disk, GodotTilesetDisk::New);
    assert_eq!(view.problems, []);
    assert!(view.origin.is_some());
    assert_eq!((view.tileset.tile_size, view.tileset.tiles), (16, 32));
    let GodotTilesetRules::Corners { upper, lower } = &view.tileset.rules else {
        panic!("a terrain matches corners")
    };
    assert_eq!((&*upper.name, &*lower.name), ("grass", "dirt"));

    let started = game.try_start(&grass, None).unwrap();
    assert_eq!(states(&started), [GodotFileState::Waiting; 2]);
    assert!(!game.path("").exists(), "starting writes nothing to Godot");
    let picture = game.advance(&started);
    assert!(game.path("grass_path.png").exists());
    assert_eq!(picture.status, GodotDeliveryStatus::Open);
    let delivered = game.advance(&started);
    assert_eq!(delivered.status, GodotDeliveryStatus::Delivered);

    let approved = game.studio.read(&grass.revision.image_path);
    assert_eq!(fs::read(game.path("grass_path.png")).unwrap(), approved);
    let (picture, bytes) = game
        .godot()
        .tileset_picture(grass.asset_id, grass.revision_id)
        .unwrap();
    assert_eq!(bytes, approved);
    assert_eq!((picture.width, picture.height), (128, 64));
    assert_eq!(picture.sha256, sha(&approved));

    let text = game.text("grass_path.tres");
    assert!(text.contains("path=\"res://gameartcraft/grass_path.png\""));
    assert!(text.contains("\ntile_size = Vector2i(16, 16)\n"));
    assert!(text.contains("\nterrain_set_0/mode = 1\n"));
    assert!(text.contains("\nterrain_set_0/terrain_0/name = \"dirt\"\n"));
    assert!(text.contains("\nterrain_set_0/terrain_1/name = \"grass\"\n"));
    let tiles = tiles(&text);
    assert_eq!(tiles.len(), 32);
    assert_eq!(tiles[&(0, 0)], corners("0", ["0", "0", "0", "0"]));
    assert_eq!(tiles[&(1, 0)], corners("0", ["0", "0", "0", "1"]));
    assert_eq!(tiles[&(2, 0)], corners("0", ["0", "0", "1", "0"]));
    assert_eq!(tiles[&(4, 0)], corners("0", ["0", "1", "0", "0"]));
    assert_eq!(tiles[&(0, 1)], corners("0", ["1", "0", "0", "0"]));
    assert_eq!(tiles[&(7, 1)], corners("1", ["1", "1", "1", "1"]));
    for ((x, y), tile) in tiles.iter().filter(|((_, y), _)| *y < 2) {
        assert_eq!(tile, &tiles[&(*x, y + 2)], "the second form at {x}:{y}");
    }
    // A cell painted with the upper texture shows the same picture.
    let upper = alternatives(&text, "1");
    assert_eq!(upper.len(), 28);
    for whole in [(0, 0), (7, 1), (0, 2), (7, 3)] {
        assert!(!upper.contains_key(&whole), "{whole:?}");
    }
    for (place, tile) in &upper {
        assert_eq!((&*tile.terrain, &tile.bits), ("1", &tiles[place].bits));
    }
    assert_eq!(text.matches("/next_alternative_id = 2\n").count(), 28);

    let view = game.view(&grass);
    assert_eq!(before(&view), [GodotFileBefore::Same; 2]);
    assert!(!extended(&view));
    assert_eq!(view.deliveries, [delivered]);
}

const ALL_AROUND: [(&str, &str); 8] = [
    ("right_side", "0"),
    ("bottom_right_corner", "0"),
    ("bottom_side", "0"),
    ("bottom_left_corner", "0"),
    ("left_side", "0"),
    ("top_left_corner", "0"),
    ("top_side", "0"),
    ("top_right_corner", "0"),
];

#[test]
fn a_platform_set_arrives_with_its_extra_tiles_behind_the_thin_pieces() {
    let game = Game::new();
    let with_extras = game.derived(game.snow(), TilesetStep::ExtraTiles {});
    let snow = game.studio.approve_as(with_extras, "Snow \"hills\" \\ ğ");
    let view = game.view(&snow);
    let GodotTilesetContent {
        tile_size,
        atlas,
        tiles: count,
        rules,
        ..
    } = &view.tileset;
    assert_eq!((*tile_size, atlas.columns, atlas.rows), (32, 12, 5));
    assert_eq!(*count, 29);
    let GodotTilesetRules::Sides {
        ground,
        set,
        extras,
    } = rules
    else {
        panic!("a platform matches corners and sides")
    };
    assert_eq!(*set, PlatformSet::Hills);
    let three = Extras {
        flat_top: 3,
        solid: 3,
    };
    assert_eq!(*extras, three);
    assert_eq!(ground.name, "Snow \"hills\" \\ ğ");
    assert!(view.origin.is_none());
    game.deliver(&snow, None);

    let approved = decode(&game.studio.read(&snow.revision.image_path));
    let delivered = game.png("snow_hills_g.png");
    assert_eq!(delivered.dimensions(), (384, 160));
    for index in 0..23 {
        assert!(cell(&delivered, index) == cell(&approved, index), "{index}");
    }
    for index in 23..47 {
        assert!(cell(&delivered, index).pixels().all(|pixel| pixel[3] == 0));
    }
    for extra in 0..6 {
        assert!(cell(&delivered, 47 + extra) == cell(&approved, 23 + extra));
    }

    let text = game.text("snow_hills_g.tres");
    assert!(text.contains("terrain_0/name = \"Snow \\\"hills\\\" \\\\ ğ\"\n"));
    let tiles = tiles(&text);
    assert_eq!(tiles.len(), 29);
    // The brush meets every shape while it paints, so a picture of the set
    // stands in for each thin piece.
    let known = tiles_and_alternatives(&text);
    let hills: BTreeSet<_> = tiles.values().map(|tile| &tile.bits).collect();
    let every: BTreeSet<_> = known.iter().map(|(_, tile)| &tile.bits).collect();
    assert_eq!((hills.len(), every.len(), known.len()), (23, 47, 29 + 24));
    assert_eq!(text.matches("/probability = 0.0001\n").count(), 24);
    let lines = text.lines().filter(|line| line.contains("/probability"));
    for line in lines {
        let place = line.split('/').next().unwrap();
        let (x, y) = place.split_once(':').unwrap();
        assert!(x.parse::<u32>().unwrap() + 12 * y.parse::<u32>().unwrap() < 23);
    }
    let ledge = [("left_side", "0"), ("right_side", "0")];
    let stands_in = known
        .iter()
        .find(|(_, tile)| *tile == painted("0", &ledge))
        .unwrap();
    assert_eq!(stands_in.0, (2, 0), "a ledge keeps its flat top");
    let flat_top = painted(
        "0",
        &[
            ("right_side", "0"),
            ("bottom_right_corner", "0"),
            ("bottom_side", "0"),
            ("bottom_left_corner", "0"),
            ("left_side", "0"),
        ],
    );
    let solid = painted("0", &ALL_AROUND);
    assert_eq!(tiles[&(2, 0)], flat_top);
    assert_eq!(tiles[&(9, 0)], solid);
    for (place, tile) in [
        ((11, 3), &flat_top),
        ((0, 4), &flat_top),
        ((1, 4), &flat_top),
    ] {
        assert_eq!(&tiles[&place], tile, "{place:?}");
    }
    for place in [(2, 4), (3, 4), (4, 4)] {
        assert_eq!(tiles[&place], solid, "{place:?}");
    }
    assert!(!extended(&game.view(&snow)));
}

/// What Godot 4.8 made of a delivered `TileSet` after a user added a physics
/// layer, custom data, an alternative tile, a terrain and a source, and renamed
/// ours. `extend.gd` beside it wrote it.
fn resaved(name: &str) -> String {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/godot-tileset");
    fs::read_to_string(folder.join(format!("resaved-{name}"))).unwrap()
}

/// Textures without a seam at any size.
fn new_grass() -> RgbaImage {
    RgbaImage::from_pixel(16, 16, Rgba([64, 160, 48, 255]))
}

fn new_dirt() -> RgbaImage {
    RgbaImage::from_pixel(16, 16, Rgba([112, 80, 48, 255]))
}

#[test]
fn a_rebuilt_atlas_changes_only_the_picture_and_keeps_what_the_user_added() {
    let game = Game::new();
    let (first, textures) = game.terrain("Grass Path");
    let delivered = game.deliver(&first, None);
    let ours = game.text("grass_path.tres");
    game.studio.replace(&textures[0].revision, &new_grass());

    let view = game.view(&first);
    let upper = view.origin.unwrap().upper;
    assert!(matches!(upper.now, SourceNow::Changed { .. }));
    assert_eq!(
        game.try_start(&first, Some(&delivered)),
        Err(GodotTilesetFailure::TilesetOutOfDate.into())
    );

    let second = game.rebuild(&first, &textures);
    let view = game.view(&second);
    assert_eq!(view.tileset.revision.number, 2);
    assert_eq!(
        before(&view),
        [GodotFileBefore::Delivered, GodotFileBefore::Same]
    );
    let delivered = game.deliver(&second, Some(&delivered));
    let approved = game.studio.read(&second.revision.image_path);
    assert_eq!(fs::read(game.path("grass_path.png")).unwrap(), approved);
    assert_eq!(game.text("grass_path.tres"), ours);
    // It keeps the colour of the first delivery, which is no addition.
    assert!(!extended(&game.view(&second)));

    let theirs = resaved("grass_path.tres");
    game.write("grass_path.tres", &theirs);
    fs::write(
        game.root.join("forest.tscn"),
        "[ext_resource path=\"res://gameartcraft/grass_path.tres\"]",
    )
    .unwrap();
    let view = game.view(&second);
    assert!(extended(&view));
    assert_eq!(before(&view), [GodotFileBefore::Same; 2]);
    assert_eq!(view.scenes.names, ["forest.tscn"]);
    game.studio.replace(&textures[1].revision, &new_dirt());
    let third = game.rebuild(&second, &textures);
    game.deliver(&third, Some(&delivered));
    assert_eq!(game.text("grass_path.tres"), theirs);
    assert!(extended(&game.view(&third)));
}

#[test]
fn a_growing_set_adds_its_new_tiles_to_the_text_the_user_has() {
    let game = Game::new();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let delivered = game.deliver(&hills, None);
    let theirs = resaved("frozen_cave.tres");
    game.write("frozen_cave.tres", &theirs);

    let thin = game.derived(hills.revision.result_id, TilesetStep::ThinPieces {});
    let every = game.approve_next(game.derived(thin, TilesetStep::ExtraTiles {}));
    let view = game.view(&every);
    assert_eq!(view.problems, []);
    assert!(extended(&view));
    assert_eq!(before(&view), [GodotFileBefore::Delivered; 2]);
    assert_eq!((view.tileset.atlas.rows, view.tileset.tiles), (5, 53));
    game.deliver(&every, Some(&delivered));

    let grown = game.text("frozen_cave.tres");
    let kept = grown
        .bytes()
        .zip(theirs.bytes())
        .take_while(|(now, then)| now == then)
        .count();
    let added = grown.len() - theirs.len();
    assert_eq!([&grown[..kept], &grown[kept + added..]].concat(), theirs);
    let tiles = tiles(&grown);
    assert_eq!(tiles.len(), 53);
    assert_eq!(tiles[&(11, 1)], painted("0", &[]), "tile 24 stands alone");
    let ends_right = painted("0", &[("bottom_side", "0"), ("top_side", "0")]);
    assert_eq!(tiles[&(7, 2)], ends_right, "tile 32");
    assert_eq!(tiles[&(1, 4)], tiles[&(2, 0)], "an extra flat top");
    assert_eq!(tiles[&(4, 4)], painted("0", &ALL_AROUND));
    let stand_ins = grown.matches("/probability = 0.0001\n").count();
    assert_eq!(stand_ins, 24, "cells painted with one keep it");
    let view = game.view(&every);
    assert_eq!(before(&view), [GodotFileBefore::Same; 2]);
    assert!(extended(&view));
}

/// The disk of a delivery whose `TileSet` is not what it was.
fn other_tile_set(delivery: &GodotTilesetDelivery, tile_set: GodotFileOnDisk) -> GodotTilesetDisk {
    GodotTilesetDisk::Edited {
        delivery_id: delivery.delivery_id,
        picture: GodotFileOnDisk::Same,
        tile_set,
    }
}

#[test]
fn a_changed_tile_or_rule_is_an_edit_that_a_delivery_replaces_and_keeps() {
    let game = Game::new();
    let (grass, _) = game.terrain("Grass Path");
    let delivered = game.deliver(&grass, None);
    let ours = game.text("grass_path.tres");
    let bit = |alternative| format!("1:0/{alternative}/terrains_peering_bit/bottom_right_corner");
    for (from, to) in [
        (format!("{} = 1", bit(0)), format!("{} = 0", bit(0))),
        (format!("{} = 1\n", bit(1)), String::new()),
        ("1:0/1/terrain = 1".into(), "1:0/1/terrain = 0".into()),
        (
            "0:0/0 = 0".into(),
            "0:0/size_in_atlas = Vector2i(2, 1)\n0:0/0 = 0".into(),
        ),
        ("mode = 1".into(), "mode = 0".into()),
        (
            "tile_size = Vector2i(16, 16)".into(),
            "tile_size = Vector2i(32, 32)".into(),
        ),
        ("grass_path.png".into(), "other.png".into()),
        ("sources/0".into(), "sources/1".into()),
        ("[resource]".into(), "[resource".into()),
    ] {
        let edited = ours.replacen(&from, &to, 1);
        assert_ne!(edited, ours, "{from}");
        game.write("grass_path.tres", &edited);
        let view = game.view(&grass);
        let disk = other_tile_set(&delivered, GodotFileOnDisk::Edited);
        assert_eq!(view.disk, disk, "{from}");
        assert_eq!(view.tile_set.before, GodotFileBefore::Edited, "{from}");
    }
    let edited = resaved("grass_path.tres").replacen(&format!("{} = 1\n", bit(0)), "", 1);
    game.write("grass_path.tres", &edited);
    let again = game.deliver(&grass, Some(&delivered));
    assert!(game.keeps(edited.as_bytes()));
    let uid = " uid=\"uid://hjtajrs6jmx7\"]";
    assert!(edited.contains(uid));
    assert_eq!(game.text("grass_path.tres"), ours.replacen(']', uid, 1));

    fs::remove_file(game.path("grass_path.tres")).unwrap();
    let view = game.view(&grass);
    assert_eq!(view.disk, other_tile_set(&again, GodotFileOnDisk::Missing));
    assert_eq!(view.tile_set.before, GodotFileBefore::Nothing);
    game.deliver(&grass, Some(&again));
    assert_eq!(game.text("grass_path.tres"), ours.replacen(']', uid, 1));
}

#[test]
fn a_tile_the_user_made_where_a_new_one_goes_is_never_replaced_silently() {
    let game = Game::new();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let delivered = game.deliver(&hills, None);
    let ours = game.text("frozen_cave.tres");
    let theirs = ours.replacen("\n0:0/0 = 0", "\n0:3/0 = 0\n0:0/0 = 0", 1);
    game.write("frozen_cave.tres", &theirs);
    assert!(extended(&game.view(&hills)));
    let every = game.revise(&hills, TilesetStep::ThinPieces {});
    let view = game.view(&every);
    assert_eq!(
        view.disk,
        other_tile_set(&delivered, GodotFileOnDisk::Edited)
    );
}

fn places(places: &[(u32, u32)]) -> Vec<GodotAtlasPlace> {
    places
        .iter()
        .map(|&(x, y)| GodotAtlasPlace { x, y })
        .collect()
}

#[test]
fn a_revision_that_would_change_painted_cells_is_stopped() {
    let game = Game::new();
    let breaks_maps = Err(GodotTilesetFailure::TilesetBreaksMaps.into());
    let (grass, textures) = game.terrain("Grass Path");
    let holed = game
        .studio
        .erase(grass.revision.result_id, 2 * 16 + 8, 16 + 8, 16);
    let holed = game.approve_next(holed.result_id);
    let empty = GodotTilesetProblem::Empty {
        places: places(&[(2, 1)]),
    };
    assert_eq!(game.view(&holed).problems, [empty]);
    assert_eq!(game.try_start(&holed, None), breaks_maps);

    let delivered = game.deliver(&grass, None);
    for (texture, name) in textures.iter().zip(["grass", "dirt"]) {
        game.studio.replace(&texture.revision, &art(name));
    }
    let bigger = game.rebuild(&holed, &textures);
    let view = game.view(&bigger);
    assert_eq!(view.tileset.tile_size, 64);
    let other_size = GodotTilesetProblem::TileSize { delivered: 16 };
    assert_eq!(view.problems, [other_size]);
    assert!(!extended(&view));
    assert_eq!(game.try_start(&bigger, Some(&delivered)), breaks_maps);
    fs::remove_file(game.path("grass_path.tres")).unwrap();
    let other_size = GodotTilesetProblem::TileSize { delivered: 16 };
    assert_eq!(game.view(&bigger).problems, [other_size]);
}

#[test]
fn going_back_to_a_smaller_set_names_every_tile_that_would_go() {
    let game = Game::new();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let more = game.revise(&hills, TilesetStep::ExtraTiles {});
    let delivered = game.deliver(&more, None);
    let extras = [(11, 3), (0, 4), (1, 4), (2, 4), (3, 4), (4, 4)];
    let gone = GodotTilesetProblem::Gone {
        places: places(&extras),
    };
    assert_eq!(game.view(&hills).problems, [gone]);
    assert_eq!(
        game.try_start(&hills, Some(&delivered)),
        Err(GodotTilesetFailure::TilesetBreaksMaps.into())
    );
}

#[test]
fn a_missing_tile_set_counts_until_no_scene_can_name_it() {
    let game = Game::new();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let more = game.revise(&hills, TilesetStep::ExtraTiles {});
    let first = game.deliver(&more, None);
    let with_uid = game
        .text("frozen_cave.tres")
        .replacen(']', " uid=\"uid://b7cave\"]", 1);
    game.write("frozen_cave.tres", &with_uid);
    let delivered = game.deliver(&more, Some(&first));
    let assert_blocked = |why: &str| {
        let problems = game.view(&hills).problems;
        assert!(
            matches!(&problems[..], [GodotTilesetProblem::Gone { places }] if places.len() == 6),
            "{why}: {problems:?}"
        );
        assert_eq!(
            game.try_start(&hills, Some(&delivered)),
            Err(GodotTilesetFailure::TilesetBreaksMaps.into()),
            "{why}"
        );
    };

    let moved = game.root.join("moved.tres");
    fs::rename(game.path("frozen_cave.tres"), &moved).unwrap();
    assert_blocked("the moved TileSet still reads the picture");
    fs::remove_file(game.path("frozen_cave.png")).unwrap();
    let scene = game.root.join("forest.tscn");
    for name in ["res://gameartcraft/frozen_cave.tres", "uid://b7cave"] {
        fs::write(&scene, format!("[ext_resource path=\"{name}\"]")).unwrap();
        assert_blocked(name);
    }
    fs::remove_file(&scene).unwrap();
    let unreadable = fs::File::create(&scene).unwrap();
    unreadable.set_len(9 * 1024 * 1024).unwrap();
    drop(unreadable);
    assert_blocked("a scene that is too large to search");
    fs::remove_file(&scene).unwrap();

    let binary_scene = game.root.join("forest.scn");
    fs::write(&binary_scene, b"RSRC").unwrap();
    assert_blocked("a scene in a binary format");
    fs::remove_file(&binary_scene).unwrap();
    let resource = game.root.join("level.tres");
    fs::write(
        &resource,
        "[ext_resource path=\"res://gameartcraft/frozen_cave.tres\"]",
    )
    .unwrap();
    assert_blocked("a resource that can be used by a scene");
    fs::remove_file(&resource).unwrap();
    assert_blocked("the moved TileSet still has the delivered UID");
    fs::remove_file(&moved).unwrap();

    assert_eq!(game.view(&hills).problems, []);
    game.deliver(&hills, Some(&delivered));
}

#[test]
fn missing_files_in_a_moved_project_still_protect_its_painted_map() {
    let mut game = Game::new();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let more = game.revise(&hills, TilesetStep::ExtraTiles {});
    game.deliver(&more, None);
    fs::write(
        game.root.join("forest.tscn"),
        "[ext_resource path=\"res://gameartcraft/frozen_cave.tres\"]",
    )
    .unwrap();
    fs::remove_file(game.path("frozen_cave.png")).unwrap();
    fs::remove_file(game.path("frozen_cave.tres")).unwrap();
    let moved = game.root.with_file_name("moved-game");
    fs::rename(&game.root, &moved).unwrap();
    game.root = moved;
    game.godot().save_target(&game.root).unwrap();

    let view = game.view(&hills);
    assert!(matches!(
        &view.problems[..],
        [GodotTilesetProblem::Gone { places }] if places.len() == 6
    ));
    assert_eq!(view.scenes.names.len(), 1);
    assert_eq!(
        game.try_start(&hills, None),
        Err(GodotTilesetFailure::TilesetBreaksMaps.into())
    );
}

#[test]
fn a_source_that_cannot_be_read_does_not_stop_its_intact_atlas() {
    let game = Game::new();
    let (grass, textures) = game.terrain("Grass Path");
    fs::remove_file(game.studio.folder().join(&textures[0].revision.image_path)).unwrap();
    let upper = game.view(&grass).origin.unwrap().upper;
    assert!(matches!(upper.now, SourceNow::Unusable { .. }));
    game.deliver(&grass, None);
}

#[test]
fn an_open_delivery_can_be_finished_or_put_back_whatever_changed_meanwhile() {
    let game = Game::new();
    let (first, textures) = game.terrain("Grass Path");
    let started = game.try_start(&first, None).unwrap();
    game.advance(&started);
    game.studio.replace(&textures[0].revision, &new_grass());
    let open = |delivery: &GodotTilesetDelivery, picture, tile_set| GodotTilesetDisk::Open {
        delivery_id: delivery.delivery_id,
        picture,
        tile_set,
    };
    assert_eq!(
        game.view(&first).disk,
        open(&started, GodotOpenFile::After, GodotOpenFile::Before)
    );
    assert_eq!(
        game.try_start(&first, None),
        Err(GodotFileFailure::DeliveryChanged.into())
    );
    let delivered = game.advance(&started);
    assert_eq!(delivered.status, GodotDeliveryStatus::Delivered);

    let old_picture = fs::read(game.path("grass_path.png")).unwrap();
    let second = game.rebuild(&first, &textures);
    let started = game.try_start(&second, Some(&delivered)).unwrap();
    game.advance(&started);
    assert_ne!(fs::read(game.path("grass_path.png")).unwrap(), old_picture);
    let godot = game.godot();
    let returned = godot.return_tileset(started.delivery_id).unwrap();
    assert_eq!(
        states(&returned),
        [GodotFileState::Restored, GodotFileState::Untouched]
    );
    assert_eq!(fs::read(game.path("grass_path.png")).unwrap(), old_picture);

    let started = game.try_start(&second, Some(&delivered)).unwrap();
    game.write("grass_path.tres", "someone else");
    let failed = game.advance(&started);
    assert_eq!(failed.failure, Some(GodotFileFailure::FilesChanged.into()));
    assert_eq!(fs::read(game.path("grass_path.png")).unwrap(), old_picture);
    let returned = godot.return_tileset(started.delivery_id).unwrap();
    assert_eq!(returned.tile_set.state, GodotFileState::Left);
    assert_eq!(game.text("grass_path.tres"), "someone else");
}

#[test]
fn only_an_approved_set_or_terrain_can_be_delivered() {
    let game = Game::new();
    let texture = game.studio.approved_texture("grass", 16, ArtType::PixelArt);
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let candidate = Approval {
        revision_id: game.derived(hills.revision.result_id, TilesetStep::ExtraTiles {}),
        ..hills.clone()
    };
    for asset in [&texture, &candidate] {
        let (asset_id, revision_id) = (asset.asset_id, asset.revision_id);
        let unavailable = GodotTilesetFailure::TilesetUnavailable;
        let godot = game.godot();
        assert_eq!(
            godot.tileset(asset_id, revision_id),
            Err(unavailable.into())
        );
        let picture = godot.tileset_picture(asset_id, revision_id);
        assert_eq!(picture, Err(unavailable.into()));
    }
}

/// Copies the delivery records of one Project into another copy of it.
fn copy_records(from: &Path, to: &Path, kind: &str) {
    fs::create_dir_all(to.join(kind)).unwrap();
    for entry in fs::read_dir(from.join(kind)).unwrap() {
        let path = entry.unwrap().path();
        if path.is_file() {
            fs::copy(&path, to.join(kind).join(path.file_name().unwrap())).unwrap();
        }
    }
}

fn approved_clip(clips: &support::Studio, name: &str) -> (Uuid, Uuid) {
    let clip = clips.clip(ClipPreset::Walk, 4, support::STILL);
    let name = name.into();
    let approved = clips.approve(&clips.open(clip), ApproveAs::Asset { name });
    let ClipTarget::Asset { asset_id } = approved.target else {
        panic!("an approved clip is an Asset")
    };
    (asset_id, approved.base.revision.unwrap().revision_id)
}

fn new_godot_project(root: &Path) {
    fs::create_dir(root).unwrap();
    fs::write(root.join("project.godot"), GODOT_PROJECT).unwrap();
}

fn delivered_files(root: &Path) -> BTreeMap<String, Vec<u8>> {
    let Ok(folder) = fs::read_dir(root.join("gameartcraft")) else {
        return BTreeMap::new();
    };
    folder
        .map(|entry| entry.unwrap())
        .map(|entry| {
            let name = entry.file_name().into_string().unwrap();
            (name, fs::read(entry.path()).unwrap())
        })
        .collect()
}

#[test]
fn a_matching_tileset_in_another_project_keeps_its_own_delivery() {
    let game = Game::new();
    let first = game.studio.approve_as(game.snow(), "Frozen cave");
    game.deliver(&first, None);

    let other = game.root.with_file_name("other-game");
    new_godot_project(&other);
    game.godot().save_target(&other).unwrap();
    let second = game.studio.approve_as(game.snow(), "Frozen cave");
    let delivery = game.deliver(&second, None);
    let original = delivered_files(&other);

    let view = game.view(&first);
    assert_eq!(view.disk, GodotTilesetDisk::New);
    assert_ne!(view.tile_set.name, delivery.tile_set.name);
    game.deliver(&first, None);
    let delivered = delivered_files(&other);
    for (name, bytes) in original {
        assert_eq!(delivered.get(&name), Some(&bytes));
    }
}

#[test]
fn an_open_delivery_never_takes_a_name_that_another_asset_has_in_the_next_godot_project() {
    for written in 0..=2 {
        let game = Game::new();
        let cave = game.studio.approve_as(game.snow(), "Cave");
        let open = game.try_start(&cave, None).unwrap();
        assert_eq!(open.tile_set.name, "cave.tres");

        let other = game.root.with_file_name("other-game");
        new_godot_project(&other);
        let clips = support::Studio::new();
        let (asset_id, revision_id) = approved_clip(&clips, "Cave");
        let clip_godot = exports::prepare_godot(&clips.projects, clips.project_id).unwrap();
        clip_godot.save_target(&other).unwrap();
        let view = clip_godot.clip(asset_id, revision_id).unwrap();
        assert_eq!(view.animation.name, "cave.tres");
        let clip = clip_godot
            .start_clip(&StartGodotClipInput {
                project_id: clips.project_id,
                asset_id,
                revision_id,
                replaces: None,
                seen: view.seen,
                timing: exports::GodotClipTiming::Clip,
            })
            .unwrap();
        for _ in 0..written {
            clip_godot.advance_clip(clip.delivery_id).unwrap();
        }
        copy_records(&clips.folder(), &game.studio.folder(), "godot-clips");
        let theirs = delivered_files(&other);
        assert_eq!(theirs.len(), written);

        game.leave_picture_unconfirmed(&open);
        fs::remove_dir_all(&game.root).unwrap();
        let godot = game.godot();
        godot.save_target(&other).unwrap();
        assert_eq!(
            game.view(&cave).disk,
            GodotTilesetDisk::Open {
                delivery_id: open.delivery_id,
                picture: GodotOpenFile::Other,
                tile_set: GodotOpenFile::Other,
            }
        );
        for _ in 0..2 {
            let stopped = game.advance(&open);
            assert_eq!(stopped.failure, Some(GodotFileFailure::FilesChanged.into()));
            assert_eq!(delivered_files(&other), theirs);
        }
        let returned = godot.return_tileset(open.delivery_id).unwrap();
        assert_eq!(returned.status, GodotDeliveryStatus::Returned);
        assert_eq!(states(&returned), [GodotFileState::Left; 2]);
        assert_eq!(delivered_files(&other), theirs);
    }
}

#[test]
fn an_open_delivery_leaves_a_foreign_file_in_the_next_godot_project_alone() {
    let game = Game::new();
    let cave = game.studio.approve_as(game.snow(), "Cave");
    let open = game.try_start(&cave, None).unwrap();
    game.leave_picture_unconfirmed(&open);
    let other = game.root.with_file_name("other-game");
    new_godot_project(&other);
    fs::create_dir(other.join("gameartcraft")).unwrap();
    fs::write(other.join("gameartcraft/cave.png"), "theirs").unwrap();
    let theirs = delivered_files(&other);
    fs::remove_dir_all(&game.root).unwrap();
    let godot = game.godot();
    godot.save_target(&other).unwrap();
    for _ in 0..2 {
        let stopped = game.advance(&open);
        assert_eq!(stopped.failure, Some(GodotFileFailure::FilesChanged.into()));
        assert_eq!(delivered_files(&other), theirs);
    }
    godot.return_tileset(open.delivery_id).unwrap();
    assert_eq!(delivered_files(&other), theirs);
}

#[test]
fn returning_a_delivery_records_where_its_files_were_restored() {
    let mut game = Game::new();
    let cave = game.studio.approve_as(game.snow(), "Cave");
    let open = game.try_start(&cave, None).unwrap();
    game.advance(&open);
    let moved = game.root.with_file_name("moved-game");
    fs::rename(&game.root, &moved).unwrap();
    game.root = moved;
    let godot = game.godot();
    godot.save_target(&game.root).unwrap();

    let returned = godot.return_tileset(open.delivery_id).unwrap();
    assert_eq!(returned.status, GodotDeliveryStatus::Returned);
    assert!(!game.path("cave.png").exists());
    assert_eq!(game.view(&cave).deliveries, [returned]);
}

fn copy_game(from: &Path, to: &Path) {
    new_godot_project(to);
    fs::create_dir(to.join("gameartcraft")).unwrap();
    for (name, bytes) in delivered_files(from) {
        fs::write(to.join("gameartcraft").join(name), bytes).unwrap();
    }
}

#[test]
fn a_renamed_godot_project_keeps_its_deliveries_and_a_living_copy_has_its_own() {
    let mut game = Game::new();
    let (first, textures) = game.terrain("Grass Path");
    let mut last = game.deliver(&first, None);
    let mut expected = vec![last.delivery_id];
    let ids = |view: GodotTilesetView| -> Vec<_> {
        view.deliveries
            .iter()
            .map(|delivery| delivery.delivery_id)
            .collect()
    };
    let mut asset = first;
    let looks = [
        (&textures[0], new_grass(), "moved"),
        (&textures[1], new_dirt(), "moved-again"),
    ];
    for (texture, look, name) in looks {
        let moved = game.root.with_file_name(name);
        fs::rename(&game.root, &moved).unwrap();
        game.root = moved;
        game.godot().save_target(&game.root).unwrap();
        game.studio.replace(&texture.revision, &look);
        asset = game.rebuild(&asset, &textures);
        last = game.deliver(&asset, Some(&last));
        expected.insert(0, last.delivery_id);
        let view = game.view(&asset);
        assert!(!extended(&view));
        assert_eq!(ids(view), expected);
    }

    let original = game.root.clone();
    game.root = original.with_file_name("copy");
    copy_game(&original, &game.root);
    game.godot().save_target(&game.root).unwrap();
    let in_copy = game.deliver(&asset, Some(&last));
    let in_copy = game.deliver(&asset, Some(&in_copy));
    assert_eq!(ids(game.view(&asset))[0], in_copy.delivery_id);
    assert!(!ids(game.view(&asset)).contains(&last.delivery_id));
    game.godot().save_target(&original).unwrap();
    assert_eq!(ids(game.view(&asset)), expected);
}

#[test]
fn an_untouched_older_copy_of_the_game_is_no_edit() {
    let game = Game::new();
    let (first, textures) = game.terrain("Grass Path");
    let older = game.deliver(&first, None);
    let copy = game.root.with_file_name("copy");
    copy_game(&game.root, &copy);
    game.studio.replace(&textures[0].revision, &new_grass());
    let second = game.rebuild(&first, &textures);
    game.deliver(&second, Some(&older));

    game.godot().save_target(&copy).unwrap();
    let untouched = GodotTilesetDisk::Delivered {
        delivery_id: older.delivery_id,
        extended: false,
    };
    assert_eq!(game.view(&second).disk, untouched);
    fs::write(copy.join("gameartcraft/grass_path.png"), "theirs").unwrap();
    assert!(matches!(
        game.view(&second).disk,
        GodotTilesetDisk::Edited {
            picture: GodotFileOnDisk::Edited,
            tile_set: GodotFileOnDisk::Same,
            ..
        }
    ));
}

#[test]
fn a_clip_and_a_tileset_of_one_name_never_plan_the_same_files() {
    let game = Game::new();
    let clips = support::Studio::new();
    assert_eq!(clips.project_id, game.studio.project_id);
    let (asset_id, revision_id) = approved_clip(&clips, "Walk");
    let godot = exports::prepare_godot(&clips.projects, clips.project_id).unwrap();
    godot.save_target(&game.root).unwrap();
    let clip = godot.clip(asset_id, revision_id).unwrap();
    assert_eq!(clip.animation.name, "walk.tres");

    let walk = game.studio.approve_as(game.snow(), "Walk");
    let started = game.try_start(&walk, None).unwrap();
    assert_eq!(started.tile_set.name, "walk.tres");
    let (clip_folder, tileset_folder) = (clips.folder(), game.studio.folder());
    copy_records(&tileset_folder, &clip_folder, "godot-tilesets");
    let clip = godot.clip(asset_id, revision_id).unwrap();
    let short_id = |id: Uuid| id.simple().to_string()[..8].to_owned();
    assert_eq!(
        clip.animation.name,
        format!("walk_{}.tres", short_id(asset_id))
    );

    game.godot().return_tileset(started.delivery_id).unwrap();
    fs::remove_dir_all(clip_folder.join("godot-tilesets")).unwrap();
    godot
        .start_clip(&StartGodotClipInput {
            project_id: clips.project_id,
            asset_id,
            revision_id,
            replaces: None,
            seen: godot.clip(asset_id, revision_id).unwrap().seen,
            timing: exports::GodotClipTiming::Clip,
        })
        .unwrap();
    copy_records(&clip_folder, &tileset_folder, "godot-clips");
    let view = game.view(&walk);
    let distinct = format!("walk_{}.tres", short_id(walk.asset_id));
    assert_eq!(view.tile_set.name, distinct);
}

#[test]
fn a_delivery_is_remembered_with_its_check_its_files_and_its_godot_project() {
    let game = Game::new();
    let sent = || game.godot().sent_tilesets().unwrap();
    let hills = game.studio.approve_as(game.snow(), "Frozen cave");
    let started = game.try_start(&hills, None).unwrap();
    assert_eq!(sent(), []);
    game.advance(&started);
    let delivered = game.advance(&started);
    fs::remove_file(game.path("frozen_cave.png")).unwrap();
    let remembered = SentTileset {
        asset_id: hills.asset_id,
        delivery_id: delivered.delivery_id,
        revision: delivered.tileset.revision,
        res_path: "res://gameartcraft/frozen_cave.tres".into(),
        delivered_at: delivered.updated_at,
    };
    assert_eq!(sent(), [remembered]);

    let results = GodotTilesetCheckResults {
        import: GodotCheckResult::Ok,
        brush: GodotCheckResult::Ok,
        joins: GodotCheckResult::Problem,
        map: GodotCheckResult::Unchecked,
    };
    let godot = game.godot();
    let checked = godot
        .record_tileset_check(delivered.delivery_id, results)
        .unwrap();
    assert_eq!(checked.check.as_ref().unwrap().results, results);
    assert_eq!(game.view(&hills).deliveries, [checked]);

    let shown = godot.delivery_path(delivered.delivery_id).unwrap();
    assert_eq!(shown, Some(game.path("frozen_cave.tres")));
    let inspected = godot.inspect(exports::GodotFolder::Picked, Some(&game.root));
    assert_eq!(inspected.unwrap().delivered_files, 1);

    let other = game.root.with_file_name("other-game");
    new_godot_project(&other);
    godot.save_target(&other).unwrap();
    assert_eq!(sent(), []);
}

#[test]
fn tileset_delivery_contract_matches_the_shared_examples() {
    fn round_trip<T: Serialize + DeserializeOwned>(examples: &Value) {
        for example in examples.as_array().unwrap() {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let one = |example: &Value| Value::Array(vec![example.clone()]);
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/godot-tileset.json"
    ))
    .unwrap();
    round_trip::<GodotTilesetView>(&examples["views"]);
    round_trip::<GodotTilesetDelivery>(&examples["deliveries"]);
    round_trip::<GodotTilesetInput>(&one(&examples["input"]));
    round_trip::<StartGodotTilesetInput>(&examples["startInputs"]);
    round_trip::<RecordGodotTilesetCheckInput>(&one(&examples["checkInput"]));
    round_trip::<SentTileset>(&examples["sent"]);
    round_trip::<GodotTilesetPicture>(&one(&examples["picture"]));
    round_trip::<GodotTilesetError>(&examples["errors"]);
}

/// Runs a script of the fixtures with the Godot that `GODOT` names.
fn run_godot(game: &Game, script: &str, resources: &[&str]) -> String {
    let godot = std::env::var("GODOT").expect("GODOT names the Godot 4 executable");
    let run = |arguments: &[&str]| {
        let output = std::process::Command::new(&godot)
            .args(["--headless", "--path"])
            .arg(game.root.to_str().unwrap().trim_start_matches(r"\\?\"))
            .args(arguments)
            .output()
            .unwrap();
        String::from_utf8_lossy(&output.stdout).into_owned()
            + &String::from_utf8_lossy(&output.stderr)
    };
    let fixtures = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/godot-tileset");
    fs::copy(fixtures.join(script), game.root.join(script)).unwrap();
    run(&["--import"]);
    let mut arguments = vec!["-s", script, "--"];
    arguments.extend(resources);
    run(&arguments)
}

/// `cargo test --test godot_tileset -- --ignored` with `GODOT` set. With
/// `RESAVED` it also writes Godot's re-saves of both kinds to that folder.
#[test]
#[ignore = "needs Godot 4"]
fn godot_reads_every_tile_rule_and_name_of_both_kinds() {
    let game = Game::new();
    let (grass, _) = game.terrain("Grass Path");
    game.deliver(&grass, None);
    let cave = game.studio.approve_as(game.snow(), "Frozen cave");
    let delivered = game.deliver(&cave, None);
    let names = ["grass_path.tres", "frozen_cave.tres"];
    let resources = names.map(|name| format!("res://gameartcraft/{name}"));
    let resources = resources.each_ref().map(String::as_str);
    let printed = run_godot(&game, "read.gd", &resources);
    let facts: Vec<_> = printed
        .lines()
        .filter_map(|line| line.strip_prefix("FACT "))
        .collect();
    println!("{}", facts.join("\n"));
    assert!(!printed.contains("ERROR"), "{printed}");
    for fact in [
        "set (16, 16) mode 1 sources 1",
        "picture res://gameartcraft/grass_path.png (128.0, 64.0) region (16, 16)",
        "set (32, 32) mode 0 sources 1",
        "picture res://gameartcraft/frozen_cave.png (384.0, 64.0) region (32, 32)",
        "tile 1:0/0 set 0 terrain 0 bottom_right_corner=1 bottom_left_corner=0 top_left_corner=0 top_right_corner=0",
        "tile 1:0/1 set 0 terrain 1 bottom_right_corner=1 bottom_left_corner=0 top_left_corner=0 top_right_corner=0",
        "tile 7:3/0 set 0 terrain 1 bottom_right_corner=1 bottom_left_corner=1 top_left_corner=1 top_right_corner=1",
        "tile 0:0/0 set 0 terrain 0 right_side=0 bottom_right_corner=0 bottom_side=0",
    ] {
        assert!(facts.contains(&fact), "{fact}\n{printed}");
    }
    let named = |start: &str| facts.iter().filter(|fact| fact.starts_with(start)).count();
    assert_eq!(named("tile "), 32 + 28 + 23 + 24);
    assert_eq!(named("terrain "), 3);

    let printed = run_godot(&game, "extend.gd", &resources);
    assert!(!printed.contains("ERROR"), "{printed}");
    for (asset, name) in [(&grass, names[0]), (&cave, names[1])] {
        let view = game.view(asset);
        assert!(extended(&view));
        assert_eq!(view.tile_set.before, GodotFileBefore::Same);
        if let Ok(folder) = std::env::var("RESAVED") {
            fs::copy(game.path(name), PathBuf::from(folder).join(name)).unwrap();
        }
    }

    let thin = game.derived(cave.revision.result_id, TilesetStep::ThinPieces {});
    let every = game.approve_next(game.derived(thin, TilesetStep::ExtraTiles {}));
    game.deliver(&every, Some(&delivered));
    let printed = run_godot(&game, "read.gd", &resources[1..]);
    assert!(!printed.contains("ERROR"), "{printed}");
    for fact in [
        "FACT set (32, 32) mode 0 sources 2",
        "FACT picture res://gameartcraft/frozen_cave.png (384.0, 160.0) region (32, 32)",
        "FACT tile 7:2/0 set 0 terrain 0 bottom_side=0 top_side=0",
        "FACT tile 1:4/0 set 0 terrain 0 right_side=0 bottom_right_corner=0 bottom_side=0 bottom_left_corner=0 left_side=0",
    ] {
        assert!(
            printed.lines().any(|line| line == fact),
            "{fact}\n{printed}"
        );
    }
    // Ours, the thin pieces that pictures of the smaller set stand in for, and
    // the alternative tile the user made.
    let tiles = printed
        .lines()
        .filter(|line| line.starts_with("FACT tile "));
    assert_eq!(tiles.count(), 53 + 24 + 1);
}
