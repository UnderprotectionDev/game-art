//! A terrain of two approved textures: built, checked, repaired and approved
//! through the project operations. Every texture is drawn sample art.

mod terrain_support;
mod tileset_support;

use gameartcraft_core::{
    ActionId,
    assets::{
        self, Approval, ApprovalError, ApprovalInput, Candidate, DiscardCandidatesInput,
        ProjectAssetsInput, RestoreDiscardedInput,
    },
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::{ArtType, TargetSize},
    tilesets::{
        BuildTerrainInput, ListedContent, MadeBy, MatchedEdge, SourceNow, SourceProblem,
        SourceSide, SourceVersion, TerrainContent, TerrainOrigin, TerrainSide, TerrainSource,
        TerrainSourceInput, TerrainSourceRef, TerrainSources, TextureRepeat, Tileset,
        TilesetDetail, TilesetStep, TilesetWorkError,
    },
};
use image::RgbaImage;
use std::{collections::HashSet, fs};
use terrain_support::{art, cut, faults, joins, numbers, sources, terrain_tile};
use tileset_support::{Studio, decode, encode, sha};
use uuid::Uuid;

fn grass_dirt(studio: &Studio) -> TerrainSources {
    let [grass, dirt] =
        ["grass", "dirt"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    sources(&grass, &dirt)
}

fn in_atlas(studio: &Studio, result_id: Uuid, source: SourceSide) -> RgbaImage {
    let input = TerrainSourceInput {
        project_id: studio.project_id,
        result_id,
        source,
        version: SourceVersion::InAtlas,
    };
    decode(&studio.tilesets().terrain_source(input).unwrap().1)
}

fn colours(image: &RgbaImage) -> HashSet<[u8; 4]> {
    image.pixels().map(|pixel| pixel.0).collect()
}

/// The outer lines of a tile: top, bottom, left and right.
fn outline(tile: &RgbaImage) -> Vec<[u8; 4]> {
    let last = tile.width() - 1;
    let places = (0..=last).flat_map(|at| [(at, 0), (at, last), (0, at), (last, at)]);
    places.map(|(x, y)| tile.get_pixel(x, y).0).collect()
}

#[test]
fn every_tile_of_two_terrains_joins_every_neighbour() {
    let studio = Studio::new();
    for [upper, lower] in [["grass", "dirt"], ["stone", "snow"]] {
        let [over, under] =
            [upper, lower].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
        let built = studio
            .build(&format!("{upper}-{lower}"), sources(&over, &under))
            .unwrap();
        let atlas = studio.inspect(built.result_id);
        assert_eq!(
            (atlas.inspection.width, atlas.inspection.height),
            (512, 256)
        );
        let joins = joins(&atlas);
        for direction in [&joins.side_by_side, &joins.stacked] {
            assert_eq!(direction.total, 256);
            assert_eq!(direction.breaks, []);
        }
        // Kept for the engine check, which is not part of the test run.
        if let Some(folder) = std::env::var_os("GAMEARTCRAFT_TERRAIN_ATLASES") {
            fs::create_dir_all(&folder).unwrap();
            let path = std::path::Path::new(&folder).join(format!("{upper}-{lower}.png"));
            fs::write(path, &atlas.image).unwrap();
        }
    }
}

#[test]
fn a_terrain_joins_at_every_tile_size_and_in_hd() {
    let studio = Studio::new();
    for (size, art_type) in [
        (16, ArtType::PixelArt),
        (48, ArtType::PixelArt),
        (128, ArtType::PixelArt),
        (64, ArtType::Hd),
    ] {
        let [grass, dirt] =
            ["grass", "dirt"].map(|name| studio.approved_texture(name, size, art_type));
        let built = studio.build("Meadow", sources(&grass, &dirt)).unwrap();
        let atlas = studio.inspect(built.result_id);
        assert_eq!(atlas.inspection.tile_size, size);
        assert_eq!(atlas.inspection.width, size * 8);
        let joins = joins(&atlas);
        assert_eq!((joins.side_by_side.total, joins.stacked.total), (256, 256));
        assert!(joins.side_by_side.breaks.is_empty() && joins.stacked.breaks.is_empty());
    }
}

#[test]
fn pixel_art_keeps_its_colours_and_the_second_form_changes_only_the_middle() {
    let studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    let atlas = decode(&studio.inspect(built.result_id).image);
    let [upper, lower] =
        [SourceSide::Upper, SourceSide::Lower].map(|side| in_atlas(&studio, built.result_id, side));
    let known = &colours(&upper) | &colours(&lower);
    assert!(colours(&atlas).is_subset(&known));
    // Tile 1 is all dirt and tile 16 all grass.
    assert_eq!(cut(&atlas, 1), lower);
    assert_eq!(cut(&atlas, 16), upper);
    for number in 1..=16 {
        let (first, second) = (cut(&atlas, number), cut(&atlas, number + 16));
        assert_eq!(outline(&first), outline(&second), "tile {number}");
        assert_ne!(first, second, "tile {number}");
    }
}

#[test]
fn drawing_shows_the_tiles_a_build_saves_and_saves_nothing() {
    let studio = Studio::new();
    let sources = grass_dirt(&studio);
    let saved = || {
        fs::read_dir(studio.folder().join("assets"))
            .unwrap()
            .count()
    };
    let before = saved();
    let all: Vec<u8> = (1..=32).collect();
    let drawn = studio.draw(sources.clone(), &all).unwrap();
    let some = decode(&studio.draw(sources.clone(), &[29, 2]).unwrap());
    assert_eq!(saved(), before);
    assert_eq!(some.dimensions(), (128, 64));

    let input = BuildTerrainInput {
        project_id: studio.project_id,
        name: "Meadow".into(),
        sources,
    };
    let action = ActionId::new();
    let built = studio
        .tilesets()
        .build_terrain(input.clone(), action)
        .unwrap();
    assert_eq!(studio.inspect(built.result_id).image, drawn);
    let atlas = decode(&drawn);
    let second = image::imageops::crop_imm(&some, 64, 0, 64, 64).to_image();
    assert_eq!(second, cut(&atlas, 2));
    // The same action again is the same atlas.
    let again = studio.tilesets().build_terrain(input, action).unwrap();
    assert_eq!(again.result_id, built.result_id);
    assert_eq!(saved(), before + 1);
}

#[test]
fn one_damaged_edge_breaks_eight_joins_and_matching_it_repairs_only_that_tile() {
    let studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    let whole = decode(&studio.inspect(built.result_id).image);
    // Three pixels on the right edge of tile 29: column 5 of row 4.
    let erased = studio.erase(built.result_id, 5 * 64 - 2, 3 * 64 + 20, 3);
    let broken = studio.inspect(erased.result_id);
    let found = joins(&broken);
    assert_eq!(found.stacked.breaks, []);
    let side_by_side = &found.side_by_side.breaks;
    assert_eq!(side_by_side.len(), 8);
    assert!(numbers(side_by_side).iter().all(|&(first, _)| first == 29));
    assert!(side_by_side.iter().all(|found| found.pixels == 3));
    assert_eq!(faults(&broken), [(29, TerrainSide::Right)]);

    let step = TilesetStep::MatchEdge {
        tile: terrain_tile(29),
        side: TerrainSide::Right,
    };
    let matched = studio.derive(erased.result_id, step.clone()).unwrap();
    let repaired = studio.inspect(matched.result_id);
    let TilesetDetail::Terrain {
        matched: Some(edge),
        joins,
        ..
    } = &repaired.inspection.detail
    else {
        panic!("Expected a matched terrain");
    };
    assert!(joins.side_by_side.breaks.is_empty() && joins.stacked.breaks.is_empty());
    assert_eq!(faults(&repaired), []);
    let (before, after) = (decode(&broken.image), decode(&repaired.image));
    let changed: Vec<_> = before
        .enumerate_pixels()
        .filter(|(x, y, pixel)| after.get_pixel(*x, *y) != *pixel)
        .map(|(x, y, _)| (x, y))
        .collect();
    assert_eq!(
        *edge,
        MatchedEdge {
            tile: terrain_tile(29),
            side: TerrainSide::Right,
            pixels: changed.len() as u32,
        }
    );
    // Only the quarter of the tile next to that side.
    assert!(
        changed
            .iter()
            .all(|&(x, y)| (304..320).contains(&x) && y >= 192)
    );
    for number in (1..=32).filter(|&number| number != 29) {
        assert_eq!(cut(&after, number), cut(&whole, number));
    }
    assert_eq!(
        studio.derive(matched.result_id, step),
        Err(TilesetWorkError::StepNotAllowed)
    );
}

#[test]
fn two_tiles_erased_at_the_same_place_are_still_a_break() {
    let studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    // The right edge of tile 1 and the left edge of tile 2, side by side in the
    // atlas, both ends all dirt.
    let erased = studio.erase(built.result_id, 64, 32, 3);
    let atlas = studio.inspect(erased.result_id);
    let breaks = numbers(&joins(&atlas).side_by_side.breaks);
    assert!(breaks.contains(&(1, 2)), "{breaks:?}");
    // Eight neighbours of either tile, one pair counted once.
    assert_eq!(breaks.len(), 15);
    assert_eq!(
        faults(&atlas),
        [(1, TerrainSide::Right), (2, TerrainSide::Left)]
    );
}

#[test]
fn a_terrain_goes_through_the_editor_review_and_approval_like_any_tileset() {
    let mut studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    studio.lose_journal();
    let listed = studio.listed("Meadow");
    assert_eq!(listed.id, built.result_id);
    assert_eq!(
        listed.content,
        ListedContent::Joined(TerrainContent::Terrain {})
    );
    assert_eq!((listed.tile_size, listed.art_type), (64, ArtType::PixelArt));
    let [candidate] = &listed.candidates[..] else {
        panic!("{listed:?}");
    };
    assert_eq!(candidate.made_by, MadeBy::Terrain);
    let origin = candidate.terrain.clone().unwrap();
    assert_eq!([&origin.upper.name, &origin.lower.name], ["grass", "dirt"]);
    assert_eq!(origin.upper.now, SourceNow::Same {});
    let copy = built.image_path.with_file_name("upper.png");
    assert_eq!(studio.read(&copy), studio.read(&origin.upper.path));

    let edited = studio.erase(built.result_id, 5 * 64 - 2, 3 * 64 + 20, 3);
    let [candidate] = &studio.listed("Meadow").candidates[..] else {
        panic!("Expected one candidate");
    };
    assert_eq!(candidate.result_id, edited.result_id);
    assert_eq!(candidate.made_by, MadeBy::Editor);
    assert_eq!(candidate.terrain.as_ref(), Some(&origin));

    // Counted before the approval too, from one square picture of both textures.
    for (result_id, fault_tiles) in [(built.result_id, 0), (edited.result_id, 1)] {
        let (cover, png) = studio
            .tilesets()
            .cover(result_id, studio.root.path())
            .unwrap();
        assert_eq!((cover.tiles, cover.fault_tiles), (Some(32), fault_tiles));
        assert_eq!(decode(&png).dimensions(), (48, 48));
    }

    let mut input = studio.approve_input(edited.result_id);
    input.name = Some("Meadow".into());
    assert_eq!(
        studio.approve(input.clone()),
        Err(TilesetWorkError::FaultsNotAccepted)
    );
    studio.set_aside(edited.result_id, true);
    assert_eq!(
        studio.listed("Meadow").candidates[0].result_id,
        built.result_id
    );
    studio.set_aside(edited.result_id, false);
    input.accept_faults = true;
    let approval = studio.approve(input).unwrap();
    studio.reopen();
    let approved = studio.listed("Meadow");
    assert_eq!(approved.active_revision_id, Some(approval.revision_id));
    assert_eq!(approved.candidates, []);
    assert_eq!(approved.revisions[0].terrain.as_ref(), Some(&origin));
    let (cover, png) = studio
        .tilesets()
        .cover(approval.revision.result_id, studio.root.path())
        .unwrap();
    assert_eq!((cover.tiles, cover.fault_tiles), (Some(32), 1));
    assert_eq!(decode(&png).dimensions(), (48, 48));
}

#[test]
fn textures_that_do_not_fit_or_are_not_what_the_user_saw_make_no_atlas() {
    let studio = Studio::new();
    let grass = studio.approved_texture("grass", 64, ArtType::PixelArt);
    let dirt = studio.approved_texture("dirt", 64, ArtType::PixelArt);
    let small = studio.approved_texture("stone", 32, ArtType::PixelArt);
    let smooth = studio.approved_texture("snow", 64, ArtType::Hd);
    let sideways = studio.texture_result(
        &art("stone"),
        64,
        ArtType::PixelArt,
        TextureRepeat::Sideways,
    );
    let sideways = studio.approve_as(sideways, "Ledge");
    let refused = |sources: &TerrainSources| {
        let build = studio.build("Meadow", sources.clone()).unwrap_err();
        assert_eq!(studio.draw(sources.clone(), &[1]).unwrap_err(), build);
        build
    };
    for lower in [&grass, &small, &smooth, &sideways] {
        assert_eq!(
            refused(&sources(&grass, lower)),
            TilesetWorkError::SourcesDontFit
        );
    }
    let seen = sources(&grass, &dirt);
    assert_eq!(
        studio.build("  ", seen.clone()),
        Err(TilesetWorkError::NameRequired)
    );
    let mut unknown = seen.clone();
    unknown.lower.revision.asset_id = Uuid::new_v4();
    assert_eq!(refused(&unknown), TilesetWorkError::SourceUnavailable);
    // Dirt got a second Revision after the user picked the first one.
    let resized = studio
        .derive(
            dirt.revision.result_id,
            TilesetStep::Resize { tile_size: 48 },
        )
        .unwrap();
    studio
        .approve(studio.approve_input(resized.result_id))
        .unwrap();
    assert_eq!(refused(&seen), TilesetWorkError::SourceChanged);
    let dirt = studio.approved_texture("dirt", 64, ArtType::PixelArt);
    let seen = sources(&grass, &dirt);

    studio.replace(&grass.revision, &art("grass-new"));
    assert_eq!(refused(&seen), TilesetWorkError::SourceChanged);
    // The user looked at the new file, but never approved it.
    let mut looked = seen.clone();
    looked.upper.sha256 = sha(&studio.read(&grass.revision.image_path));
    assert_eq!(
        studio.build("Meadow", looked),
        Err(TilesetWorkError::SourceChanged)
    );
    fs::remove_file(studio.folder().join(&grass.revision.image_path)).unwrap();
    assert_eq!(refused(&seen), TilesetWorkError::SourceUnavailable);
}

#[test]
fn a_texture_is_cut_again_at_another_size_from_the_same_answer() {
    let studio = Studio::new();
    let candidate = studio.texture_result(
        &art("grass"),
        32,
        ArtType::PixelArt,
        TextureRepeat::EverySide,
    );
    let grass = studio.approve_as(candidate, "grass");
    let resize = |tile_size| TilesetStep::Resize { tile_size };
    for refused in [32, 15, 513] {
        assert_eq!(
            studio.derive(grass.revision.result_id, resize(refused)),
            Err(TilesetWorkError::StepNotAllowed)
        );
    }
    let bigger = studio.derive(grass.revision.result_id, resize(64)).unwrap();
    let seen = studio.inspect(bigger.result_id).inspection;
    assert_eq!((seen.tile_size, seen.width, seen.height), (64, 64, 64));
    // Not the small texture enlarged: the same cut as a request for 64 px.
    let direct = studio.approved_texture("grass", 64, ArtType::PixelArt);
    assert_eq!(
        studio.inspect(bigger.result_id).image,
        studio.read(&direct.revision.image_path)
    );
    let listed = studio.list();
    let resized = listed
        .iter()
        .find(|tileset| tileset.active_revision_id == Some(grass.revision_id))
        .unwrap();
    assert_eq!(resized.tile_size, 32);
    assert_eq!(resized.candidates[0].made_by, MadeBy::Resize);
    let revision = studio
        .approve(studio.approve_input(bigger.result_id))
        .unwrap();
    assert_eq!(revision.asset_id, grass.asset_id);

    // An answer of 512 px cannot fill a tile of 512 px and its overlap.
    let mut request = studio.request(tileset_support::texture(TextureRepeat::EverySide));
    request.settings.as_mut().unwrap().art_type = ArtType::PixelArt;
    let sheet = decode(&terrain_support::answer(&art("dirt")));
    let sheet = image::imageops::crop_imm(&sheet, 0, 0, 512, 512).to_image();
    let job = studio.generate(request, vec![tileset_support::encode(&sheet)]);
    let answer = tileset_support::result_id(&job, 0);
    assert_eq!(
        studio.derive(answer, resize(512)),
        Err(TilesetWorkError::StepNotAllowed)
    );
    assert!(studio.derive(answer, resize(256)).is_ok());
}

fn changed_sources(origin: &TerrainOrigin) -> TerrainSources {
    let now = |source: &TerrainSource| match &source.now {
        SourceNow::Changed {
            revision, sha256, ..
        } => TerrainSourceRef {
            revision: revision.clone(),
            sha256: sha256.clone(),
        },
        SourceNow::Same {} => TerrainSourceRef {
            revision: source.revision.clone(),
            sha256: source.sha256.clone(),
        },
        SourceNow::Unusable { reason, .. } => panic!("{reason:?}"),
    };
    TerrainSources {
        upper: now(&origin.upper),
        lower: now(&origin.lower),
    }
}

fn origin(tileset: &Tileset) -> &TerrainOrigin {
    let newest = tileset.revisions.last().unwrap();
    newest.terrain.as_ref().unwrap()
}

#[test]
fn a_replaced_source_png_marks_only_its_own_atlas_and_a_rebuild_adds_a_revision() {
    let mut studio = Studio::new();
    let [grass, dirt, stone, snow] = ["grass", "dirt", "stone", "snow"]
        .map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    let [meadow, cave] =
        [("Meadow", &grass, &dirt), ("Cave", &stone, &snow)].map(|(name, upper, lower)| {
            let built = studio.build(name, sources(upper, lower)).unwrap();
            studio.approve_as(built.result_id, name)
        });
    let old_atlas = studio.read(&meadow.revision.image_path);
    let new_grass = art("grass-new");
    studio.replace(&grass.revision, &new_grass);
    let new_sha = sha(&studio.read(&grass.revision.image_path));
    // Seen at once, and after the open that sets the grass record aside.
    for _ in 0..2 {
        let listed = studio.listed("Meadow");
        assert_eq!(listed.active_revision_id, Some(meadow.revision_id));
        let origin = origin(&listed);
        let SourceNow::Changed {
            revision,
            sha256,
            saved_at,
        } = &origin.upper.now
        else {
            panic!("{origin:?}");
        };
        assert_eq!((revision.asset_id, sha256), (grass.asset_id, &new_sha));
        let age = time::OffsetDateTime::now_utc() - *saved_at;
        assert!(age.whole_minutes().abs() < 5, "{age}");
        assert_eq!(origin.lower.now, SourceNow::Same {});
        let cave = studio.listed("Cave");
        let other = self::origin(&cave);
        assert_eq!(
            [&other.upper.now, &other.lower.now],
            [&SourceNow::Same {}, &SourceNow::Same {}]
        );
        studio.reopen();
    }
    let seen = |version| {
        let input = TerrainSourceInput {
            project_id: studio.project_id,
            result_id: meadow.revision.result_id,
            source: SourceSide::Upper,
            version,
        };
        decode(&studio.tilesets().terrain_source(input).unwrap().1)
    };
    assert_eq!(seen(SourceVersion::Now), new_grass);
    assert_ne!(seen(SourceVersion::InAtlas), new_grass);

    let sources = changed_sources(origin(&studio.listed("Meadow")));
    let all: Vec<u8> = (1..=32).collect();
    let preview = studio.draw(sources.clone(), &all).unwrap();
    let rebuilt = studio
        .derive(meadow.revision.result_id, TilesetStep::Rebuild { sources })
        .unwrap();
    let atlas = studio.inspect(rebuilt.result_id);
    assert_eq!(atlas.image, preview);
    assert_eq!(cut(&decode(&atlas.image), 16), new_grass);
    let listed = studio.listed("Meadow");
    let [candidate] = &listed.candidates[..] else {
        panic!("{listed:?}");
    };
    assert_eq!(candidate.made_by, MadeBy::Rebuild);
    let parent = candidate.correction_parent.as_ref().unwrap();
    assert_eq!(parent.revision_id, meadow.revision_id);
    assert_eq!(
        candidate.terrain.as_ref().unwrap().upper.now,
        SourceNow::Same {}
    );

    studio.replace(&grass.revision, &art("grass"));
    assert_eq!(
        studio.approve(studio.approve_input(rebuilt.result_id)),
        Err(TilesetWorkError::SourceChanged)
    );
    studio.replace(&grass.revision, &new_grass);
    let approval = studio
        .approve(studio.approve_input(rebuilt.result_id))
        .unwrap();
    assert_eq!(approval.asset_id, meadow.asset_id);
    studio.reopen();
    let listed = studio.listed("Meadow");
    assert_eq!(listed.active_revision_id, Some(approval.revision_id));
    assert_eq!(listed.revisions.last().unwrap().number, 2);
    assert_eq!(origin(&listed).upper.now, SourceNow::Same {});
    assert_eq!(studio.read(&meadow.revision.image_path), old_atlas);
    let cave_now = studio.listed("Cave");
    assert_eq!(cave_now.active_revision_id, Some(cave.revision_id));
}

#[test]
fn a_new_revision_of_a_source_changes_its_atlas_too() {
    let studio = Studio::new();
    let [grass, dirt] =
        ["grass", "dirt"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    let built = studio.build("Meadow", sources(&grass, &dirt)).unwrap();
    let next = |approval: &Approval| {
        let step = TilesetStep::Resize { tile_size: 48 };
        let resized = studio.derive(approval.revision.result_id, step).unwrap();
        studio
            .approve(studio.approve_input(resized.result_id))
            .unwrap()
    };
    let now = || {
        let listed = studio.listed("Meadow");
        listed.candidates[0].terrain.clone().unwrap()
    };
    let smaller = next(&grass);
    let size = SourceNow::Unusable {
        reason: SourceProblem::Size,
        sha256: Some(smaller.revision.sha256.clone()),
    };
    assert_eq!(now().upper.now, size);
    assert_eq!(now().lower.now, SourceNow::Same {});

    // Once both have the new size they fit again, and the atlas takes it on.
    next(&dirt);
    let origin = now();
    let SourceNow::Changed { revision, .. } = &origin.upper.now else {
        panic!("{origin:?}");
    };
    assert_eq!(revision.revision_id, smaller.revision_id);
    let step = TilesetStep::Rebuild {
        sources: changed_sources(&origin),
    };
    let rebuilt = studio.derive(built.result_id, step).unwrap();
    assert_eq!(studio.inspect(rebuilt.result_id).inspection.tile_size, 48);
    assert_eq!(studio.listed("Meadow").tile_size, 48);
    let edited = studio.erase(rebuilt.result_id, 47, 20, 1);
    assert_eq!(studio.inspect(edited.result_id).inspection.tile_size, 48);
}

#[test]
fn a_source_that_a_rebuild_cannot_use_says_why() {
    let mut studio = Studio::new();
    let [grass, dirt, stone] =
        ["grass", "dirt", "stone"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    let built = studio.build("Meadow", sources(&grass, &dirt)).unwrap();
    let path = studio.folder().join(&grass.revision.image_path);
    let mut torn = art("grass");
    for y in 0..64 {
        torn.put_pixel(0, y, image::Rgba([255, 0, 0, 255]));
    }
    let mut hole = art("grass-new");
    hole.put_pixel(30, 30, image::Rgba([0; 4]));
    let wide = decode(&terrain_support::answer(&art("grass")));
    for (bytes, reason) in [
        (Some(tileset_support::encode(&torn)), SourceProblem::Seams),
        (Some(tileset_support::encode(&hole)), SourceProblem::Seams),
        (Some(tileset_support::encode(&wide)), SourceProblem::Size),
        (Some(b"not a png".to_vec()), SourceProblem::Unreadable),
        (None, SourceProblem::Missing),
    ] {
        let sha256 = bytes.as_deref().map(sha);
        match bytes {
            Some(bytes) => fs::write(&path, bytes).unwrap(),
            None => fs::remove_file(&path).unwrap(),
        }
        studio.reopen();
        let listed = studio.listed("Meadow");
        let origin = listed.candidates[0].terrain.clone().unwrap();
        assert_eq!(origin.upper.now, SourceNow::Unusable { reason, sha256 });
        assert_eq!(origin.lower.now, SourceNow::Same {});
    }
    // The atlas itself still opens, but not from other textures.
    let step = TilesetStep::Rebuild {
        sources: sources(&stone, &dirt),
    };
    assert_eq!(
        studio.derive(built.result_id, step),
        Err(TilesetWorkError::StepNotAllowed)
    );
    let step = TilesetStep::Rebuild {
        sources: sources(&grass, &dirt),
    };
    assert_eq!(
        studio.derive(built.result_id, step),
        Err(TilesetWorkError::SourceUnavailable)
    );
}

/// A Project that stays open while another program replaces the picture of its
/// approved grass, with the rebuilt terrain waiting for approval.
struct ReplacedGrass {
    studio: Studio,
    grass: Approval,
    dirt: Approval,
    meadow: Approval,
    rebuilt: Uuid,
}

impl ReplacedGrass {
    fn new() -> Self {
        let studio = Studio::new();
        let [grass, dirt] =
            ["grass", "dirt"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
        let built = studio.build("Meadow", sources(&grass, &dirt)).unwrap();
        let meadow = studio.approve_as(built.result_id, "Meadow");
        studio.replace(&grass.revision, &art("grass-new"));
        let sources = changed_sources(origin(&studio.listed("Meadow")));
        let step = TilesetStep::Rebuild { sources };
        let rebuilt = studio.derive(meadow.revision.result_id, step).unwrap();
        Self {
            studio,
            grass,
            dirt,
            meadow,
            rebuilt: rebuilt.result_id,
        }
    }

    fn approve(&self) -> Result<Approval, TilesetWorkError> {
        self.studio.approve(self.studio.approve_input(self.rebuilt))
    }
}

/// Approve an ordinary Candidate as a new Asset.
fn approve_new(studio: &Studio, candidate: &Candidate) -> Result<Approval, ApprovalError> {
    let input = ApprovalInput {
        project_id: studio.project_id,
        result_id: candidate.result_id,
        expected_sha256: candidate.sha256.clone(),
        prepared: None,
        correction_parent: None,
        name: Some("Stone".into()),
        tags: vec![],
        operation_id: None,
    };
    assets::approve(&studio.projects, input)
}

fn approve_import(studio: &Studio) -> Result<Approval, ApprovalError> {
    let external = studio.root.path().join("stone.png");
    fs::write(&external, encode(&art("stone"))).unwrap();
    let input = ProjectAssetsInput {
        project_id: studio.project_id,
    };
    let imported = assets::import_png(&studio.projects, input, &external).unwrap();
    approve_new(studio, &imported)
}

#[test]
fn a_replaced_picture_stops_no_approval_of_another_asset_in_the_same_session() {
    let mut replaced = ReplacedGrass::new();
    let grass = replaced.grass.revision.clone();
    let on_disk =
        |studio: &Studio| [&grass.image_path, &grass.record_path].map(|path| studio.read(path));
    let before = on_disk(&replaced.studio);

    let next = replaced.approve().unwrap();
    assert_eq!(next.asset_id, replaced.meadow.asset_id);
    let stone = approve_import(&replaced.studio).unwrap();

    let listed = replaced.studio.listed("Meadow");
    assert_eq!(listed.active_revision_id, Some(next.revision_id));
    let project = replaced.studio.projects.current_snapshot();
    let project = project.unwrap().unwrap();
    replaced.studio.reopen();
    assert_eq!(replaced.studio.listed("Meadow"), listed);
    assert_eq!(on_disk(&replaced.studio), before);
    let reopened = replaced.studio.projects.current().unwrap();
    assert_eq!(project.damaged_records, reopened.damaged_records);
    let damaged: HashSet<_> = project
        .damaged_records
        .iter()
        .map(|record| record.result_id.unwrap())
        .collect();
    assert_eq!(damaged, HashSet::from([grass.result_id]));
    let active: HashSet<_> = project
        .generation_records
        .iter()
        .filter(|entry| entry.active_revision == Some(true))
        .filter_map(|entry| Some(entry.approved_revision.as_ref()?.revision_id))
        .collect();
    let knight = tileset_support::KNIGHT_REVISION.parse().unwrap();
    let [next, stone, dirt] = [next, stone, replaced.dirt].map(|approval| approval.revision_id);
    assert_eq!(active, HashSet::from([knight, next, stone, dirt]));
}

#[test]
fn the_asset_of_a_replaced_or_missing_picture_takes_no_revision() {
    let studio = Studio::new();
    let grass = studio.approved_texture("grass", 64, ArtType::PixelArt);
    let step = TilesetStep::Resize { tile_size: 48 };
    let smaller = studio.derive(grass.revision.result_id, step).unwrap();
    let input = studio.approve_input(smaller.result_id);
    let saved = studio.read(&grass.revision.image_path);
    let path = studio.folder().join(&grass.revision.image_path);

    studio.replace(&grass.revision, &art("grass-new"));
    assert!(studio.approve(input.clone()).is_err());
    fs::remove_file(&path).unwrap();
    assert!(studio.approve(input.clone()).is_err());
    approve_import(&studio).unwrap();
    fs::write(&path, saved).unwrap();
    assert_eq!(studio.approve(input).unwrap().asset_id, grass.asset_id);
}

#[test]
fn a_candidate_approved_before_its_picture_was_replaced_becomes_no_second_asset() {
    let studio = Studio::new();
    let grass = studio.approved_texture("grass", 64, ArtType::PixelArt);
    let stone = approve_import(&studio).unwrap();
    let texture = studio.approve_input(grass.candidate_result_id);
    let import = Candidate {
        result_id: stone.candidate_result_id,
        ..stone.revision.clone()
    };
    let saved = [&grass, &stone].map(|approval| studio.read(&approval.revision.image_path));
    studio.replace(&grass.revision, &art("grass-new"));
    studio.replace(&stone.revision, &art("snow"));
    assert!(studio.approve(texture).is_err());
    let refused = Err(ApprovalError::ArtifactUnavailable);
    assert_eq!(approve_new(&studio, &import), refused);
    for (approval, bytes) in [&grass, &stone].into_iter().zip(saved) {
        fs::write(studio.folder().join(&approval.revision.image_path), bytes).unwrap();
    }
    assert_eq!(approve_new(&studio, &import).unwrap(), stone);
}

#[test]
fn work_on_a_replaced_picture_becomes_no_new_asset() {
    let studio = Studio::new();
    let stone = approve_import(&studio).unwrap();
    let request = ApplyPixelGridInput {
        project_id: studio.project_id,
        result_id: stone.revision.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        palette_id: None,
        alpha_threshold: None,
    };
    let smaller = editing::apply_pixel_grid(&studio.projects, request)
        .unwrap()
        .candidate;
    let saved = studio.read(&stone.revision.image_path);
    studio.replace(&stone.revision, &art("snow"));
    let refused = Err(ApprovalError::ArtifactUnavailable);
    assert_eq!(approve_new(&studio, &smaller), refused);
    fs::write(studio.folder().join(&stone.revision.image_path), saved).unwrap();
    approve_new(&studio, &smaller).unwrap();
}

#[test]
fn a_lost_or_changed_revision_record_still_stops_every_approval() {
    let replaced = ReplacedGrass::new();
    let folder = replaced.studio.folder();
    let refused = |what: &str| {
        assert!(replaced.approve().is_err(), "{what}");
        let refusal = Err(ApprovalError::ArtifactUnavailable);
        assert_eq!(approve_import(&replaced.studio), refusal, "{what}");
    };
    for approval in [&replaced.dirt, &replaced.grass] {
        let record = folder.join(&approval.revision.record_path);
        let saved = fs::read(&record).unwrap();
        fs::write(&record, b"broken record").unwrap();
        refused("unreadable");
        let mut changed: serde_json::Value = serde_json::from_slice(&saved).unwrap();
        changed["assetId"] = serde_json::json!(Uuid::new_v4());
        fs::write(&record, serde_json::to_vec(&changed).unwrap()).unwrap();
        refused("another Asset");
        fs::write(&record, &saved).unwrap();

        let revision = record.parent().unwrap();
        let away = replaced.studio.root.path().join("away");
        fs::rename(revision, &away).unwrap();
        refused("gone");
        fs::rename(&away, revision).unwrap();
    }
    let nameless = folder.join("assets/revision-unreadable");
    fs::create_dir(&nameless).unwrap();
    fs::write(nameless.join("result.generation.json"), b"{").unwrap();
    refused("names no Asset");
    fs::remove_dir_all(nameless).unwrap();
    replaced.approve().unwrap();
}

/// What another program can do to the record of a texture.
#[derive(Clone, Copy, Debug)]
enum RecordDamage {
    /// No reader can tell which Asset it was.
    Torn,
    /// It still names its Asset.
    WrongField,
    /// The result that the Revision was approved from.
    Candidate,
}

fn damage_record(studio: &Studio, texture: &Approval, damage: RecordDamage) {
    let candidate = texture.candidate_result_id.to_string();
    let path = match damage {
        RecordDamage::Candidate => {
            let folder = studio.folder().join("assets").join(candidate);
            folder.join("result.generation.json")
        }
        _ => studio.folder().join(&texture.revision.record_path),
    };
    let record = fs::read_to_string(&path).unwrap();
    let damaged = match damage {
        RecordDamage::WrongField => {
            record.replace("\"schemaVersion\": 1", "\"schemaVersion\": \"\"")
        }
        _ => record[..40].to_owned(),
    };
    assert_ne!(record, damaged);
    fs::write(path, damaged).unwrap();
}

#[test]
fn an_unchanged_png_counts_and_rebuilds_its_atlas_when_its_record_is_damaged() {
    for damage in [
        RecordDamage::Torn,
        RecordDamage::WrongField,
        RecordDamage::Candidate,
    ] {
        let mut studio = Studio::new();
        let [first, dirt] =
            ["grass", "dirt"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
        let resized = |from: &Approval, tile_size| {
            let step = TilesetStep::Resize { tile_size };
            let result = studio.derive(from.revision.result_id, step).unwrap();
            studio
                .approve(studio.approve_input(result.result_id))
                .unwrap()
        };
        let grass = resized(&resized(&first, 48), 64);
        let seen = sources(&grass, &dirt);
        let built = studio.build("Meadow", seen.clone()).unwrap();
        damage_record(&studio, &grass, damage);
        for _ in 0..2 {
            let listed = studio.listed("Meadow");
            let origin = listed.candidates[0].terrain.clone().unwrap();
            assert_eq!(origin.upper.now, SourceNow::Same {}, "{damage:?}");
            assert_eq!(origin.lower.now, SourceNow::Same {}, "{damage:?}");
            studio.reopen();
        }

        let edited = studio.erase(built.result_id, 5 * 64 - 2, 3 * 64 + 20, 3);
        let step = TilesetStep::Rebuild {
            sources: seen.clone(),
        };
        let rebuilt = studio.derive(edited.result_id, step).unwrap();
        let atlas = studio.inspect(rebuilt.result_id).image;
        assert_eq!(atlas, studio.inspect(built.result_id).image);
        let all: Vec<u8> = (1..=32).collect();
        let drawn = studio.draw_for(Some(edited.result_id), seen.clone(), &all);
        assert_eq!(drawn.unwrap(), atlas);
        // A new terrain still needs textures whose records are whole.
        assert!(studio.draw(seen.clone(), &[1]).is_err());
        assert!(studio.build("Other", seen.clone()).is_err());

        let replaced = tileset_support::encode(&art("grass-new"));
        fs::write(studio.folder().join(&grass.revision.image_path), &replaced).unwrap();
        let step = TilesetStep::Rebuild { sources: seen };
        assert!(matches!(
            studio.derive(edited.result_id, step),
            Err(TilesetWorkError::SourceChanged | TilesetWorkError::SourceUnavailable)
        ));
        let listed = studio.listed("Meadow");
        let origin = listed.candidates[0].terrain.clone().unwrap();
        let (SourceNow::Changed { sha256: now, .. }
        | SourceNow::Unusable {
            sha256: Some(now), ..
        }) = origin.upper.now
        else {
            panic!("{origin:?}");
        };
        assert_eq!(now, sha(&replaced));
    }
}

#[test]
fn tiles_are_drawn_only_for_an_atlas_of_the_same_two_textures() {
    let studio = Studio::new();
    let [grass, dirt, stone] =
        ["grass", "dirt", "stone"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    let built = studio.build("Meadow", sources(&grass, &dirt)).unwrap();
    for (result_id, sources) in [
        (built.result_id, sources(&stone, &dirt)),
        (grass.revision.result_id, sources(&grass, &dirt)),
    ] {
        assert_eq!(
            studio.draw_for(Some(result_id), sources, &[1]),
            Err(TilesetWorkError::StepNotAllowed)
        );
    }
}

#[test]
fn two_terrains_share_the_tiles_of_their_common_texture() {
    let studio = Studio::new();
    let [grass, dirt, stone] =
        ["grass", "dirt", "stone"].map(|name| studio.approved_texture(name, 64, ArtType::PixelArt));
    let [meadow, quarry] =
        [("Meadow", &grass, &dirt), ("Quarry", &dirt, &stone)].map(|(name, upper, lower)| {
            let built = studio.build(name, sources(upper, lower)).unwrap();
            decode(&studio.inspect(built.result_id).image)
        });
    // Dirt alone: below everywhere in the first terrain, on top in the second.
    for (below, above) in [(1, 16), (17, 32)] {
        assert_eq!(cut(&meadow, below), cut(&quarry, above));
    }
    // So any of the four can stand next to any other.
    assert_eq!(outline(&cut(&meadow, 1)), outline(&cut(&quarry, 32)));
    assert_eq!(outline(&cut(&meadow, 17)), outline(&cut(&quarry, 16)));
}

#[test]
fn the_rest_of_a_crashed_save_goes_away_at_the_next_open() {
    let mut studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    let saved = studio.folder().join(built.image_path.parent().unwrap());
    // In the order they are written; the last one is cut off.
    let files = [
        "result.png",
        "upper.png",
        "lower.png",
        "result.generation.json",
    ];
    let stage = |written: usize| {
        let path = studio
            .folder()
            .join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
        fs::create_dir(&path).unwrap();
        for (index, file) in files.iter().take(written).enumerate() {
            let bytes = fs::read(saved.join(file)).unwrap();
            let end = if index + 1 == written {
                30
            } else {
                bytes.len()
            };
            fs::write(path.join(file), &bytes[..end]).unwrap();
        }
        path
    };
    let stages: Vec<_> = (0..=files.len()).map(stage).collect();
    studio.reopen();
    for path in stages {
        assert!(!path.exists(), "{path:?}");
    }
    assert_eq!(
        studio.listed("Meadow").candidates[0].result_id,
        built.result_id
    );
}

#[test]
fn a_terrain_goes_to_the_trash_and_comes_back_whole() {
    let mut studio = Studio::new();
    let built = studio.build("Meadow", grass_dirt(&studio)).unwrap();
    let before = studio.inspect(built.result_id).image;
    let folder = studio.folder().join(built.image_path.parent().unwrap());
    let input = DiscardCandidatesInput {
        project_id: studio.project_id,
        result_ids: vec![built.result_id],
    };
    let discarded = assets::discard_candidates(&studio.projects, input).unwrap();
    assert_eq!(discarded.removed, [built.result_id]);
    assert!(!folder.exists());
    let gone = |studio: &Studio| studio.list().iter().all(|tileset| tileset.name != "Meadow");
    assert!(gone(&studio));
    studio.reopen();
    assert!(gone(&studio));

    let input = RestoreDiscardedInput {
        project_id: studio.project_id,
        discard_id: discarded.discard_id,
    };
    let restored = assets::restore_discarded(&studio.projects, input).unwrap();
    assert_eq!(restored.restored, [built.result_id]);
    assert_eq!(studio.inspect(built.result_id).image, before);
    for side in [SourceSide::Upper, SourceSide::Lower] {
        in_atlas(&studio, built.result_id, side);
    }
    studio.reopen();
    assert_eq!(studio.inspect(built.result_id).image, before);
}
