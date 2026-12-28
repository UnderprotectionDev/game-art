//! What the seam and join checks count, on sheets a provider really drew: an
//! untouched set matches everywhere, and an erased line never passes.

use gameartcraft_core::{
    generation::ArtType,
    tilesets::{
        EdgeJumps, GUIDE_GROUND, Ground, JoinBreak, JoinDirection, PlatformSet, SAMPLE_GROUND,
        TextureRepeat, TileNumber, TileSet, TileSheet, measure_edges, prepare_texture,
    },
};
use image::{Rgba, RgbaImage};
use tokio_util::sync::CancellationToken;

const CLEAR: Rgba<u8> = Rgba([0; 4]);

fn load(name: &str) -> RgbaImage {
    let folder = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/fixtures/tileset-strategy"
    );
    image::open(format!("{folder}/{name}.png"))
        .unwrap()
        .to_rgba8()
}

fn tile(number: u8) -> TileNumber {
    TileNumber::new(number).unwrap()
}

fn sheet(name: &str, ground: Ground, tile_size: u32, art_type: ArtType) -> TileSheet {
    let token = CancellationToken::new();
    TileSheet::read(&load(name), ground, tile_size, art_type, &token).unwrap()
}

fn snow(tile_size: u32) -> TileSet {
    let sheet = sheet(
        "platform-snow-even",
        GUIDE_GROUND,
        tile_size,
        ArtType::PixelArt,
    );
    sheet.joined(&CancellationToken::new()).unwrap()
}

/// The set with its missing tiles put together from the others.
fn completed(set: &TileSet, wanted: PlatformSet) -> TileSet {
    let mut all = set.clone();
    for tile in set.missing(wanted) {
        all.insert(tile, set.compose(tile).unwrap().image).unwrap();
    }
    all
}

fn breaks(set: &TileSet, wanted: PlatformSet) -> Vec<JoinBreak> {
    set.check(wanted).joins.unwrap().breaks
}

/// Clear pixels of one tile.
fn erase(set: &mut TileSet, number: u8, pixels: impl IntoIterator<Item = (u32, u32)>) {
    let mut image = set.get(tile(number)).unwrap().clone();
    for (x, y) in pixels {
        image.put_pixel(x, y, CLEAR);
    }
    set.insert(tile(number), image).unwrap();
}

/// Pixels that break the side-by-side join of two tiles.
fn beside(set: &TileSet, first: u8, second: u8) -> u32 {
    breaks(set, PlatformSet::Hills)
        .into_iter()
        .find(|found| {
            found.join.direction == JoinDirection::SideBySide
                && (found.join.first, found.join.second) == (tile(first), tile(second))
        })
        .map_or(0, |found| found.pixels)
}

#[test]
fn every_join_of_an_untouched_sheet_matches() {
    let token = CancellationToken::new();
    for (name, ground, sizes, art_type) in [
        (
            "platform-snow-even",
            GUIDE_GROUND,
            &[16, 32, 79, 128][..],
            ArtType::PixelArt,
        ),
        ("platform-snow", GUIDE_GROUND, &[32], ArtType::PixelArt),
        ("platform-guide-7x7", GUIDE_GROUND, &[32], ArtType::PixelArt),
        (
            "platform-guide-12x6",
            SAMPLE_GROUND,
            &[32],
            ArtType::PixelArt,
        ),
        ("platform-moss-hd", GUIDE_GROUND, &[64], ArtType::Hd),
        // The ground of this sheet starts lower than on the others: at 64 pixels
        // the outline lies 9 pixels inside the tile.
        ("platform-moss-low", GUIDE_GROUND, &[64], ArtType::PixelArt),
    ] {
        for &size in sizes {
            let hills = sheet(name, ground, size, art_type).joined(&token).unwrap();
            let hills = completed(&hills, PlatformSet::Hills);
            let any_shape = completed(&hills, PlatformSet::AnyShape);
            for (set, wanted, total) in [
                (&hills, PlatformSet::Hills, 144),
                (&any_shape, PlatformSet::AnyShape, 338),
            ] {
                let joins = set.check(wanted).joins.unwrap();
                assert_eq!(
                    (joins.total, joins.breaks),
                    (total, vec![]),
                    "{name} {size}"
                );
            }
            for extra in hills.extra_tiles(&token).unwrap() {
                let mut swapped = hills.clone();
                swapped.insert(extra.of, extra.image).unwrap();
                assert_eq!(breaks(&swapped, PlatformSet::Hills), [], "{name} {size}");
            }
        }
    }
    let art = sheet("design-sample-ground", SAMPLE_GROUND, 64, ArtType::PixelArt);
    assert_eq!(breaks(&art.cut_out(), PlatformSet::Hills), []);
}

#[test]
fn a_hole_across_a_join_is_a_break_even_when_both_sides_are_equal() {
    let set = snow(32);
    // Tiles 9 and 10 stand side by side inside solid ground.
    let line = 12..18;
    let mut one_side = set.clone();
    erase(&mut one_side, 9, line.clone().map(|y| (31, y)));
    assert_eq!(beside(&one_side, 9, 10), 6);
    let mut both_sides = one_side;
    erase(&mut both_sides, 10, line.map(|y| (0, y)));
    assert_eq!(beside(&both_sides, 9, 10), 6);
}

#[test]
fn small_and_uneven_sizes_match_in_both_art_types() {
    let token = CancellationToken::new();
    for name in ["platform-snow-even", "platform-moss-low"] {
        for size in [16, 20, 24, 48, 57] {
            for art_type in [ArtType::PixelArt, ArtType::Hd] {
                let set = sheet(name, GUIDE_GROUND, size, art_type);
                let set = set.joined(&token).unwrap();
                assert_eq!(
                    breaks(&set, PlatformSet::Hills),
                    [],
                    "{name} {size} {art_type:?}"
                );
            }
        }
    }
}

#[test]
fn an_open_end_follows_the_outline_and_a_ground_end_allows_nothing() {
    // Tiles 1 and 2 are the two ends of a surface: open above, ground below.
    let pair = |set: &TileSet, rows: std::ops::Range<u32>| {
        let mut set = set.clone();
        let last = set.tile_size() - 1;
        erase(&mut set, 1, rows.clone().map(|y| (last, y)));
        erase(&mut set, 2, rows.map(|y| (0, y)));
        beside(&set, 1, 2)
    };
    // The outline of these two tiles lies up to `outline` pixels inside them. A join
    // may move it by a tenth of the tile, and one pixel more is uneven art.
    for (name, size, outline) in [("platform-snow-even", 32, 4), ("platform-moss-low", 64, 9)] {
        let sheet = sheet(name, GUIDE_GROUND, size, ArtType::PixelArt);
        let set = sheet.joined(&CancellationToken::new()).unwrap();
        let allowed = outline + size / 10 + 1;
        assert_eq!(pair(&set, 0..allowed), 0, "{name}");
        assert_eq!(pair(&set, 0..allowed + 1), 1, "{name}");
        assert_eq!(pair(&set, 0..size / 2), size / 2 - allowed, "{name}");
        assert_eq!(pair(&set, 0..size), size - allowed, "nothing left to join");
        assert_eq!(pair(&set, size - 1..size), 1, "ground goes on below");
    }
}

#[test]
fn a_texture_edge_must_be_drawn() {
    let token = CancellationToken::new();
    for (name, art_type) in [
        ("texture-grass-calm", ArtType::PixelArt),
        ("texture-dirt", ArtType::PixelArt),
        ("texture-rock-hd", ArtType::Hd),
    ] {
        let source = load(name);
        for size in [16, 32, 64] {
            let repeat = TextureRepeat::EverySide;
            let mut tile = prepare_texture(&source, size, repeat, art_type, &token)
                .unwrap()
                .prepared;
            let jumps = |left_to_right, top_to_bottom| EdgeJumps {
                left_to_right,
                top_to_bottom,
            };
            assert_eq!(measure_edges(&tile), jumps(0, 0), "{name} {size}");
            for y in 5..9 {
                tile.put_pixel(size - 1, y, CLEAR);
            }
            assert_eq!(measure_edges(&tile), jumps(4, 0), "one side erased");
            for y in 5..9 {
                tile.put_pixel(0, y, CLEAR);
            }
            assert_eq!(measure_edges(&tile), jumps(4, 0), "both sides erased");
        }
    }
}
