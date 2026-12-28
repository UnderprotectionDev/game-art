//! Repeats the 27.03 measurements and comparison pictures from the captured
//! sheets, without a request. `GAC_TILESET_REPLAY_OUTPUT` writes them instead of
//! comparing them.

mod tileset_options;

use gameartcraft_core::{
    generation::ArtType,
    tilesets::{
        GUIDE_GROUND, Ground, PlatformSet, SAMPLE_GROUND, TextureRepeat, TileSheet, measure_edges,
        prepare_texture, render_guide,
    },
};
use image::{
    Rgba, RgbaImage,
    codecs::png::{CompressionType, FilterType, PngEncoder},
    imageops,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
};
use tileset_options::{
    Transition, colours, draw_ground, fade_joins, fade_texture, follows_guide, join_contrast,
    light_drift, mark_breaks, pieces, recompose, texture_contrast, transition_tile,
};
use tokio_util::sync::CancellationToken;

const RING_GROUND: Ground = Ground::new(&["#####", "#####", "##.##", "#####", "#####"]);
const SKY: Rgba<u8> = Rgba([54, 62, 84, 255]);

fn folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tileset-strategy")
}

fn load(name: &str) -> RgbaImage {
    let bytes = fs::read(folder().join(format!("{name}.png"))).unwrap();
    let record: Value =
        serde_json::from_slice(&fs::read(folder().join(format!("{name}.json"))).unwrap()).unwrap();
    assert_eq!(record["storedSha256"], sha(&bytes), "{name}");
    assert_eq!(
        (&record["requestCount"], &record["attemptCount"]),
        (&json!(1), &json!(1))
    );
    image::load_from_memory(&bytes).unwrap().to_rgba8()
}

/// The generated width. Two rejected sheets are stored at half size.
fn source_width(name: &str) -> u32 {
    let record = fs::read(folder().join(format!("{name}.json"))).unwrap();
    let record: Value = serde_json::from_slice(&record).unwrap();
    record["sourceSize"][0].as_u64().unwrap() as u32
}

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Compare with the recorded evidence, or write it.
fn record(name: &str, image: Option<&RgbaImage>, numbers: &Value) {
    let output = std::env::var_os("GAC_TILESET_REPLAY_OUTPUT").map(PathBuf::from);
    let place = output.clone().unwrap_or_else(folder);
    let (png, text) = (
        place.join(format!("{name}.png")),
        place.join(format!("{name}.json")),
    );
    if output.is_some() {
        fs::create_dir_all(&place).unwrap();
        fs::write(text, serde_json::to_string_pretty(numbers).unwrap() + "\n").unwrap();
        if let Some(image) = image {
            let file = fs::File::create(png).unwrap();
            let encoder =
                PngEncoder::new_with_quality(file, CompressionType::Best, FilterType::Adaptive);
            image.write_with_encoder(encoder).unwrap();
        }
        return;
    }
    let saved: Value = serde_json::from_slice(&fs::read(text).unwrap()).unwrap();
    assert_eq!(&saved, numbers, "{name}");
    if let Some(image) = image {
        assert!(
            image::open(png).unwrap().to_rgba8() == *image,
            "{name}.png differs"
        );
    }
}

/// Panels in rows, on a light ground.
fn board(panels: &[Vec<RgbaImage>], scale: u32) -> RgbaImage {
    const GAP: u32 = 12;
    let width = panels
        .iter()
        .map(|row| row.iter().map(|p| p.width() * scale + GAP).sum::<u32>());
    let heights = panels
        .iter()
        .map(|row| row.iter().map(|p| p.height() * scale).max().unwrap());
    let size = (
        width.max().unwrap() + GAP,
        heights.clone().map(|h| h + GAP).sum::<u32>() + GAP,
    );
    let mut image = RgbaImage::from_pixel(size.0, size.1, Rgba([236, 236, 236, 255]));
    let mut y = GAP;
    for (row, height) in panels.iter().zip(heights) {
        let mut x = GAP;
        for panel in row {
            let (width, height) = (panel.width() * scale, panel.height() * scale);
            let large = imageops::resize(panel, width, height, imageops::FilterType::Nearest);
            imageops::replace(&mut image, &large, i64::from(x), i64::from(y));
            x += width + GAP;
        }
        y += height + GAP;
    }
    image
}

fn repeated(tile: &RgbaImage, copies: u32) -> RgbaImage {
    RgbaImage::from_fn(tile.width() * copies, tile.height() * copies, |x, y| {
        *tile.get_pixel(x % tile.width(), y % tile.height())
    })
}

#[test]
fn sheets_with_a_guide_hold_the_tiles_and_a_text_only_sheet_does_not() {
    let guides = [
        ("guide-7x7", render_guide(GUIDE_GROUND, 180)),
        ("guide-12x6", render_guide(SAMPLE_GROUND, 128)),
        ("guide-5x5", render_guide(RING_GROUND, 250)),
    ];
    for (name, guide) in &guides {
        let saved = image::open(folder().join(format!("{name}.png")))
            .unwrap()
            .to_rgba8();
        assert!(saved == *guide, "{name}");
    }
    let mut numbers = serde_json::Map::new();
    for (name, ground, guide) in [
        ("platform-guide-7x7", GUIDE_GROUND, &guides[0].1),
        ("platform-guide-12x6", SAMPLE_GROUND, &guides[1].1),
        ("platform-guide-5x5", RING_GROUND, &guides[2].1),
        ("platform-snow", GUIDE_GROUND, &guides[0].1),
        ("platform-snow-even", GUIDE_GROUND, &guides[0].1),
        ("platform-moss-hd", GUIDE_GROUND, &guides[0].1),
    ] {
        let sheet = load(name);
        let art_type = if name.ends_with("hd") {
            ArtType::Hd
        } else {
            ArtType::PixelArt
        };
        let token = CancellationToken::new();
        let tiles = TileSheet::read(&sheet, ground, 32, art_type, &token)
            .unwrap()
            .cut_out();
        numbers.insert(
            name.into(),
            json!({
                "sourcePixelsPerTile": source_width(name) / ground.columns(),
                "percentWhereTheGuideWantsIt": follows_guide(&sheet, guide),
                "wholeTiles": 23 - tiles.missing(PlatformSet::Hills).len(),
                "openSidesNotClear": tiles.check(PlatformSet::Hills).blocked_sides.len(),
            }),
        );
    }
    let text = load("platform-text");
    numbers.insert(
        "platform-text".into(),
        json!({ "piecesWidthHeight": pieces(&text) }),
    );
    record("sheets", None, &Value::Object(numbers));
}

fn compare_joins(name: &str, tile_size: u32, scale: u32, art_type: ArtType) {
    let token = CancellationToken::new();
    let source = load(name);
    let sheet = TileSheet::read(&source, GUIDE_GROUND, tile_size, art_type, &token).unwrap();
    let raw = sheet.cut_out();
    let joined = sheet.joined(&token).unwrap();
    let options = [
        ("none", raw.clone()),
        ("fade", fade_joins(&raw, &joined)),
        ("quarters", recompose(&joined)),
        ("cut", joined),
    ];
    let source_colours = colours([&source].into_iter());
    let mut panels = Vec::new();
    let mut numbers = serde_json::Map::new();
    for (option, set) in &options {
        let mut map = draw_ground(SAMPLE_GROUND, set, SKY);
        let marked = mark_breaks(&mut map, SAMPLE_GROUND, set);
        panels.push(map);
        let joins = set.check(PlatformSet::Hills).joins.unwrap();
        let new = colours(set.iter().map(|(_, image)| image));
        numbers.insert(
            (*option).into(),
            json!({
                "joinsThatMatch": joins.matching(),
                "joins": joins.total,
                "joinContrast": join_contrast(set),
                "newColours": new.difference(&source_colours).count(),
                "breaksMarkedOnSampleGround": marked,
            }),
        );
    }
    let rows = panels
        .chunks(2)
        .map(<[RgbaImage]>::to_vec)
        .collect::<Vec<_>>();
    record(
        &format!("joins-{name}"),
        Some(&board(&rows, scale)),
        &Value::Object(numbers),
    );
}

#[test]
fn join_options_on_the_forest_sheet() {
    compare_joins("platform-guide-7x7", 32, 2, ArtType::PixelArt);
}

#[test]
fn join_options_on_layered_stone() {
    compare_joins("platform-snow", 32, 2, ArtType::PixelArt);
}

#[test]
fn join_options_on_even_stone() {
    compare_joins("platform-snow-even", 32, 2, ArtType::PixelArt);
}

#[test]
fn join_options_on_an_hd_sheet() {
    compare_joins("platform-moss-hd", 64, 1, ArtType::Hd);
}

/// A cave, a ledge and single tiles: everything the 23 tiles cannot draw.
const THIN_GROUND: Ground = Ground::new(&[
    "#....###....",
    "..#..#.#.##.",
    "####.###..#.",
    ".#.#..#..###",
    ".#.####...#.",
]);

#[test]
fn local_tiles_for_thin_ground_and_less_repetition() {
    let token = CancellationToken::new();
    let source = load("platform-snow-even");
    let sheet = TileSheet::read(&source, GUIDE_GROUND, 32, ArtType::PixelArt, &token).unwrap();
    let set = sheet.joined(&token).unwrap();
    let mut all = set.clone();
    for thin in set.missing(PlatformSet::AnyShape) {
        all.insert(thin, set.compose(thin).unwrap().image).unwrap();
    }
    let check = all.check(PlatformSet::AnyShape);
    let extra = set.extra_tiles(&token).unwrap();
    let flat = Ground::new(&[
        "############",
        "############",
        "############",
        "############",
    ]);
    let before = draw_ground(flat, &set, SKY);
    let mut after = before.clone();
    for (column, row, tile) in flat.cells() {
        let pick = ((column * 5 + row * 7 + column * row) % 4) as u8;
        if let Some(found) = extra
            .iter()
            .find(|extra| extra.of == tile && extra.variant == pick)
        {
            let (x, y) = (i64::from(column * 32), i64::from(row * 32));
            let mut cell = RgbaImage::from_pixel(32, 32, SKY);
            imageops::overlay(&mut cell, &found.image, 0, 0);
            imageops::replace(&mut after, &cell, x, y);
        }
    }
    let thin = draw_ground(THIN_GROUND, &all, SKY);
    let numbers = json!({
        "tiles": all.iter().count(),
        "joins": check.joins.as_ref().unwrap().total,
        "joinsThatMatch": check.joins.as_ref().unwrap().matching(),
        "extraTiles": extra.len(),
        "requests": 0,
    });
    let rows = [vec![thin], vec![before], vec![after]];
    record("local-tiles", Some(&board(&rows, 3)), &numbers);
}

#[test]
fn texture_options() {
    let token = CancellationToken::new();
    let mut numbers = serde_json::Map::new();
    let mut rows = Vec::new();
    for (name, art_type) in [
        ("texture-grass-calm", ArtType::PixelArt),
        ("texture-dirt", ArtType::PixelArt),
        ("texture-rock-hd", ArtType::Hd),
    ] {
        let source = load(name);
        let size = 64;
        let texture =
            prepare_texture(&source, size, TextureRepeat::EverySide, art_type, &token).unwrap();
        // The larger art behind the rejected options, at a similar scale.
        let wide = if art_type == ArtType::Hd {
            96
        } else {
            source.width() / 12
        };
        let filter = match art_type {
            ArtType::Hd => imageops::FilterType::Triangle,
            ArtType::PixelArt => imageops::FilterType::Nearest,
        };
        let art = imageops::resize(&source, wide, wide, filter);
        let whole = imageops::resize(&source, size, size, filter);
        let options = [
            ("crop", texture.source.clone(), false),
            ("promptOnly", whole, false),
            ("fade", fade_texture(&art, size, true), true),
            ("fadeRealNeighbour", fade_texture(&art, size, false), false),
            ("cut", texture.prepared.clone(), true),
        ];
        let known = colours([&art, &texture.source, &source].into_iter());
        let mut row = Vec::new();
        let mut result = serde_json::Map::new();
        for (option, tile, shares_line) in &options {
            let edges = measure_edges(tile);
            result.insert(
                (*option).into(),
                json!({
                    "jumps": [edges.left_to_right, edges.top_to_bottom],
                    "of": size,
                    "seamContrast": texture_contrast(tile, *shares_line),
                    "newColours": colours([tile].into_iter()).difference(&known).count(),
                }),
            );
            // Looks like the other fade; only its numbers differ.
            if *option != "fadeRealNeighbour" {
                row.push(repeated(tile, 3));
            }
        }
        result.insert("lightDrift".into(), json!(light_drift(&source)));
        numbers.insert(name.into(), Value::Object(result));
        rows.push(row);
    }
    record("textures", Some(&board(&rows, 2)), &Value::Object(numbers));
}

/// Corner states of a small map, one bit per grid point.
const CORNER_MAP: [&str; 7] = [
    "..........",
    ".###...##.",
    ".####..#..",
    "..###.....",
    ".##...###.",
    ".#...####.",
    "..........",
];

#[test]
fn transition_options() {
    let token = CancellationToken::new();
    let prepare = |name: &str| {
        let repeat = TextureRepeat::EverySide;
        prepare_texture(&load(name), 32, repeat, ArtType::PixelArt, &token)
            .unwrap()
            .prepared
    };
    let (grass, dirt) = (prepare("texture-grass-calm"), prepare("texture-dirt"));
    let base_colours = colours([&grass, &dirt].into_iter());
    let mut numbers = serde_json::Map::new();
    let mut row = Vec::new();
    for (name, kind) in [
        ("cornerCut", Transition::CornerCut),
        ("alphaFade", Transition::AlphaFade),
        ("quarters", Transition::Quarters),
    ] {
        // 16 corner states in two centre forms.
        let atlas = (0..32_u8)
            .map(|index| {
                (
                    index % 16,
                    transition_tile(kind, &grass, &dirt, index % 16, index / 16),
                )
            })
            .collect::<Vec<_>>();
        let (mut pairs, mut equal) = ([0, 0], [0, 0]);
        for (a, first) in &atlas {
            for (b, second) in &atlas {
                let bits = |corners: u8, one: u8, two: u8| (corners >> one & 1, corners >> two & 1);
                if bits(*a, 1, 3) == bits(*b, 0, 2) {
                    pairs[0] += 1;
                    equal[0] += u32::from(
                        (0..32).all(|y| first.get_pixel(31, y) == second.get_pixel(0, y)),
                    );
                }
                if bits(*a, 2, 3) == bits(*b, 0, 1) {
                    pairs[1] += 1;
                    equal[1] += u32::from(
                        (0..32).all(|x| first.get_pixel(x, 31) == second.get_pixel(x, 0)),
                    );
                }
            }
        }
        let new = colours(atlas.iter().map(|(_, tile)| tile));
        numbers.insert(
            name.into(),
            json!({
                "tiles": atlas.len(),
                "pairs": pairs,
                "equalPairs": equal,
                "newColours": new.difference(&base_colours).count(),
            }),
        );
        let mut map = RgbaImage::new(9 * 32, 6 * 32);
        for y in 0..6 {
            for x in 0..9 {
                let on = |x: usize, y: usize| u8::from(CORNER_MAP[y].as_bytes()[x] == b'#');
                let corners =
                    on(x, y) | on(x + 1, y) << 1 | on(x, y + 1) << 2 | on(x + 1, y + 1) << 3;
                let tile = &atlas[usize::from(corners) + 16 * ((x * 3 + y) % 2)].1;
                imageops::replace(&mut map, tile, (x * 32) as i64, (y * 32) as i64);
            }
        }
        row.push(map);
    }
    record(
        "transitions",
        Some(&board(&[row], 2)),
        &Value::Object(numbers),
    );
}
