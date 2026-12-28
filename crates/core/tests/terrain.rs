//! A terrain of two approved textures: built, checked, repaired and approved
//! through the project operations. Every texture is drawn sample art.

mod terrain_support;
mod tileset_support;

use gameartcraft_core::{
    ActionId,
    generation::ArtType,
    tilesets::{
        BuildTerrainInput, ListedContent, MadeBy, MatchedEdge, SourceNow, SourceSide,
        SourceVersion, TerrainContent, TerrainSide, TerrainSourceInput, TerrainSources,
        TextureRepeat, TilesetDetail, TilesetStep, TilesetWorkError,
    },
};
use image::RgbaImage;
use std::{collections::HashSet, fs};
use terrain_support::{art, cut, joins, numbers, sources, terrain_tile};
use tileset_support::{Studio, decode, sha};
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
    let mut outdated = seen.clone();
    outdated.lower.revision.revision_id = Uuid::new_v4();
    assert_eq!(refused(&outdated), TilesetWorkError::SourceChanged);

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
