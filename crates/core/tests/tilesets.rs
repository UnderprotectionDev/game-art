//! Behaviour of the local tileset work, on drawn sheets with known pixels.

use gameartcraft_core::{
    generation::ArtType,
    tilesets::{
        GUIDE_BACKGROUND, GUIDE_GROUND, Ground, PlatformSet, Quadrant, SAMPLE_GROUND,
        TextureRepeat, TileNumber, TileSet, TileSheet, TilesetError, measure_edges,
        prepare_texture, render_guide,
    },
};
use image::{Rgba, RgbaImage, imageops};
use std::collections::HashSet;
use tokio_util::sync::CancellationToken;

const CELL: u32 = 60;

fn tile(number: u8) -> TileNumber {
    TileNumber::new(number).unwrap()
}

/// Repeatable speckle, so no two cells of a drawn sheet are equal.
fn speckle(x: u32, y: u32) -> u8 {
    let mixed = (x / 4).wrapping_mul(0x9E37_79B1) ^ (y / 4).wrapping_mul(0x85EB_CA77);
    ((mixed ^ (mixed >> 13)).wrapping_mul(0xC2B2_AE35) >> 27) as u8
}

/// The guide painted the way a provider does: brown ground, green surface.
fn painted(ground: Ground) -> RgbaImage {
    let mut sheet = render_guide(ground, CELL);
    for (x, y, pixel) in sheet.enumerate_pixels_mut() {
        let tone = speckle(x, y);
        *pixel = match pixel.0 {
            [r, g, b, _] if [r, g, b] == GUIDE_BACKGROUND => *pixel,
            [214, ..] => Rgba([40 + tone, 150 + tone, 50, 255]),
            _ => Rgba([120 + tone, 80 + tone, 50, 255]),
        };
    }
    sheet
}

fn read(sheet: &RgbaImage, tile_size: u32, art_type: ArtType) -> TileSheet {
    let token = CancellationToken::new();
    TileSheet::read(sheet, GUIDE_GROUND, tile_size, art_type, &token).unwrap()
}

fn joined(sheet: &RgbaImage, tile_size: u32, art_type: ArtType) -> TileSet {
    let sheet = read(sheet, tile_size, art_type);
    sheet.joined(&CancellationToken::new()).unwrap()
}

/// Paint over every cell that shows `number`.
fn paint_cells(sheet: &mut RgbaImage, number: u8, paint: impl Fn(u32, u32) -> Option<Rgba<u8>>) {
    let [r, g, b] = GUIDE_BACKGROUND;
    for (column, row, _) in GUIDE_GROUND.cells().filter(|cell| cell.2 == tile(number)) {
        for y in 0..CELL {
            for x in 0..CELL {
                let pixel = paint(x, y).unwrap_or(Rgba([r, g, b, 255]));
                sheet.put_pixel(column * CELL + x, row * CELL + y, pixel);
            }
        }
    }
}

#[test]
fn the_approved_design_art_matches_144_of_144_joins_untouched() {
    let map = include_bytes!("fixtures/tileset-strategy/design-sample-ground.png");
    let map = image::load_from_memory(map).unwrap().to_rgba8();
    let token = CancellationToken::new();
    let sheet = TileSheet::read(&map, SAMPLE_GROUND, 64, ArtType::PixelArt, &token).unwrap();
    let set = sheet.cut_out();
    let first = imageops::crop_imm(&map, 192, 0, 64, 64).to_image();
    assert!(
        set.get(tile(1))
            .unwrap()
            .pixels()
            .zip(first.pixels())
            .all(|(a, b)| a == b || b[3] == 0)
    );
    let check = set.check(PlatformSet::Hills);
    let joins = check.joins.unwrap();
    assert_eq!((joins.matching(), joins.total), (144, 144));
    assert_eq!((check.missing, check.blocked_sides), (vec![], vec![]));
}

#[test]
fn every_join_matches_at_every_tile_size() {
    let sheet = painted(GUIDE_GROUND);
    for (tile_size, art_type) in [
        (16, ArtType::PixelArt),
        (17, ArtType::PixelArt),
        (24, ArtType::PixelArt),
        (45, ArtType::PixelArt),
        (64, ArtType::PixelArt),
        (128, ArtType::PixelArt),
        (33, ArtType::Hd),
        (256, ArtType::Hd),
    ] {
        let cut_out = read(&sheet, tile_size, art_type).cut_out();
        let before = cut_out.check(PlatformSet::Hills).joins.unwrap();
        assert!(
            before.matching() < 72,
            "{tile_size}: the drawing has no equal edges"
        );
        let check = joined(&sheet, tile_size, art_type).check(PlatformSet::Hills);
        assert_eq!(check.missing, [], "{tile_size}");
        assert_eq!(check.blocked_sides, [], "{tile_size}");
        let joins = check.joins.unwrap();
        assert_eq!((joins.total, joins.breaks), (144, vec![]), "{tile_size}");
    }
}

#[test]
fn join_work_uses_only_colours_the_sheet_has_and_keeps_the_middle() {
    let sheet = painted(GUIDE_GROUND);
    let cut_out = read(&sheet, 64, ArtType::PixelArt).cut_out();
    let set = joined(&sheet, 64, ArtType::PixelArt);
    let colours = sheet.pixels().collect::<HashSet<_>>();
    for (number, image) in set.iter() {
        assert!(
            image
                .pixels()
                .all(|pixel| pixel[3] == 0 || colours.contains(pixel))
        );
        let cells = GUIDE_GROUND.cells().filter(|cell| cell.2 == number).count();
        if cells == 1 {
            let middle = |image| imageops::crop_imm(image, 11, 11, 42, 42).to_image();
            assert_eq!(middle(image), middle(cut_out.get(number).unwrap()));
        }
    }
}

#[test]
fn a_sheet_with_real_transparency_reads_like_one_on_a_flat_background() {
    let flat = painted(GUIDE_GROUND);
    let mut clear = flat.clone();
    for pixel in clear.pixels_mut() {
        if pixel.0[..3] == GUIDE_BACKGROUND {
            *pixel = Rgba([0; 4]);
        }
    }
    let shape = |sheet| {
        let set = joined(sheet, 32, ArtType::PixelArt);
        let alpha = |image: &RgbaImage| image.pixels().map(|pixel| pixel[3]).collect::<Vec<_>>();
        set.iter()
            .map(|(_, image)| alpha(image))
            .collect::<Vec<_>>()
    };
    assert_eq!(shape(&flat), shape(&clear));
}

#[test]
fn a_tile_that_is_not_drawn_is_missing_until_it_is_put_together() {
    let mut sheet = painted(GUIDE_GROUND);
    paint_cells(&mut sheet, 14, |_, _| None);
    let mut set = joined(&sheet, 32, ArtType::PixelArt);
    let check = set.check(PlatformSet::Hills);
    assert_eq!(check.missing, [tile(14)]);
    assert_eq!(check.joins, None, "Joins need every tile");

    let filled = set.compose(tile(14)).unwrap();
    assert_eq!(
        filled.sources,
        [
            (Quadrant::TopLeft, tile(16)),
            (Quadrant::TopRight, tile(16)),
            (Quadrant::BottomLeft, tile(1)),
            (Quadrant::BottomRight, tile(1)),
        ]
    );
    set.insert(tile(14), filled.image).unwrap();
    let check = set.check(PlatformSet::Hills);
    assert_eq!((check.missing, check.blocked_sides), (vec![], vec![]));
    assert_eq!(check.joins.unwrap().matching(), 144);
}

#[test]
fn all_but_the_four_outer_corner_tiles_can_be_put_together_from_the_others() {
    let set = joined(&painted(GUIDE_GROUND), 48, ArtType::PixelArt);
    let mut impossible = Vec::new();
    for number in PlatformSet::Hills.tiles() {
        let mut filled = set.clone();
        filled.remove(number);
        let composed = match filled.compose(number) {
            // No other tile shows an outer corner in the same quarter.
            Err(error) => {
                assert_eq!(error, TilesetError::NoDonor(number));
                impossible.push(number.get());
                continue;
            }
            Ok(composed) => composed,
        };
        assert!(composed.sources.iter().all(|&(quadrant, source)| {
            source != number && quadrant.kind(source) == quadrant.kind(number)
        }));
        filled.insert(number, composed.image).unwrap();
        let joins = filled.check(PlatformSet::Hills).joins.unwrap();
        assert_eq!(joins.breaks, [], "tile {}", number.get());
    }
    assert_eq!(impossible, [1, 2, 12, 16]);
}

#[test]
fn a_surface_at_the_wrong_height_breaks_its_joins() {
    let mut sheet = painted(GUIDE_GROUND);
    // The guide leaves a tenth of the tile clear above the surface. Tile 1 is
    // drawn with a quarter clear.
    paint_cells(&mut sheet, 1, |x, y| {
        (x >= CELL / 10 && y >= CELL / 4).then_some(Rgba([130, 90, 50, 255]))
    });
    let check = joined(&sheet, 64, ArtType::PixelArt).check(PlatformSet::Hills);
    assert_eq!(check.missing, []);
    let breaks = check.joins.unwrap().breaks;
    assert!(!breaks.is_empty());
    assert!(
        breaks
            .iter()
            .all(|found| found.join.first == tile(1) && found.pixels > 0)
    );
}

#[test]
fn art_on_an_open_side_is_reported() {
    let mut sheet = painted(GUIDE_GROUND);
    paint_cells(&mut sheet, 16, |x, y| {
        Some(Rgba([120 + speckle(x, y), 80, 50, 255]))
    });
    let check = joined(&sheet, 32, ArtType::PixelArt).check(PlatformSet::Hills);
    assert_eq!(check.blocked_sides, [tile(16)]);
}

#[test]
fn thin_pieces_complete_the_47_set() {
    let token = CancellationToken::new();
    for (tile_size, art_type) in [
        (17, ArtType::PixelArt),
        (64, ArtType::PixelArt),
        (96, ArtType::Hd),
    ] {
        let set = joined(&painted(GUIDE_GROUND), tile_size, art_type);
        let all = set.with_thin_pieces(&token).unwrap();
        assert!(
            set.iter()
                .all(|(number, image)| all.get(number) == Some(image))
        );
        let check = all.check(PlatformSet::AnyShape);
        assert_eq!((check.missing, check.blocked_sides), (vec![], vec![]));
        let joins = check.joins.unwrap();
        assert_eq!((joins.total, joins.breaks), (338, vec![]));
    }
}

#[test]
fn extra_tiles_keep_the_edges_and_change_the_middle() {
    let token = CancellationToken::new();
    let set = joined(&painted(GUIDE_GROUND), 64, ArtType::PixelArt);
    let extra = set.extra_tiles(&token).unwrap();
    let kinds = extra
        .iter()
        .map(|extra| (extra.of.get(), extra.variant))
        .collect::<Vec<_>>();
    assert_eq!(kinds, [(3, 1), (3, 2), (3, 3), (10, 1), (10, 2), (10, 3)]);
    for (index, tile) in extra.iter().enumerate() {
        assert_ne!(Some(&tile.image), set.get(tile.of));
        assert!(
            extra[..index]
                .iter()
                .all(|earlier| earlier.image != tile.image)
        );
        let mut swapped = set.clone();
        swapped.insert(tile.of, tile.image.clone()).unwrap();
        let check = swapped.check(PlatformSet::Hills);
        assert_eq!(check.joins.unwrap().breaks, []);
        assert_eq!(check.blocked_sides, []);
    }
}

#[test]
fn a_prepared_texture_has_equal_opposite_edges() {
    let token = CancellationToken::new();
    let source = RgbaImage::from_fn(610, 604, |x, y| {
        let tone = speckle(x, y);
        // Darker to the right, so a plain crop shows its edge.
        Rgba([40 + tone + (x / 8) as u8, 120 + tone, 40, 255])
    });
    for (tile_size, art_type) in [
        (16, ArtType::PixelArt),
        (33, ArtType::PixelArt),
        (64, ArtType::PixelArt),
        (128, ArtType::PixelArt),
        (101, ArtType::Hd),
        (512, ArtType::Hd),
    ] {
        let texture = prepare_texture(
            &source,
            tile_size,
            TextureRepeat::EverySide,
            art_type,
            &token,
        )
        .unwrap();
        assert_eq!(texture.source.dimensions(), (tile_size, tile_size));
        assert_eq!(texture.prepared.dimensions(), (tile_size, tile_size));
        let before = measure_edges(&texture.source);
        assert!(
            before.left_to_right > tile_size / 2,
            "{tile_size}: {before:?}"
        );
        let after = measure_edges(&texture.prepared);
        assert_eq!(
            (after.left_to_right, after.top_to_bottom),
            (0, 0),
            "{tile_size}"
        );
        assert_eq!(
            source.pixels().all(|pixel| pixel[3] == 255),
            texture.prepared.pixels().all(|p| p[3] == 255)
        );
    }
}

#[test]
fn a_sideways_texture_keeps_its_top_and_bottom() {
    let token = CancellationToken::new();
    let source = RgbaImage::from_fn(400, 320, |x, y| {
        Rgba([speckle(x, y), (y / 2) as u8, 40, 255])
    });
    let texture =
        prepare_texture(&source, 64, TextureRepeat::Sideways, ArtType::Hd, &token).unwrap();
    let edges = measure_edges(&texture.prepared);
    assert_eq!((edges.left_to_right, edges.top_to_bottom), (0, 64));
    let bright = |y| texture.prepared.get_pixel(32, y)[1];
    assert!(bright(0) < 10 && bright(63) > 145);
}

#[test]
fn a_changed_edge_pixel_is_counted() {
    let mut tile = RgbaImage::from_pixel(20, 30, Rgba([9, 9, 9, 255]));
    tile.put_pixel(19, 4, Rgba([10, 9, 9, 255]));
    let edges = measure_edges(&tile);
    assert_eq!((edges.left_to_right, edges.top_to_bottom), (1, 0));
}

#[test]
fn unusable_input_is_refused() {
    let token = CancellationToken::new();
    let sheet = painted(GUIDE_GROUND);
    let read = |sheet: &RgbaImage, size, token: &CancellationToken| {
        TileSheet::read(sheet, GUIDE_GROUND, size, ArtType::PixelArt, token).unwrap_err()
    };
    assert_eq!(read(&sheet, 15, &token), TilesetError::TileSize);
    assert_eq!(read(&sheet, 513, &token), TilesetError::TileSize);
    assert_eq!(
        read(&RgbaImage::new(0, 0), 32, &token),
        TilesetError::SheetTooSmall
    );
    let wide = imageops::resize(&sheet, 800, 500, imageops::FilterType::Nearest);
    assert_eq!(read(&wide, 32, &token), TilesetError::SheetShape);
    // A flat picture has no tiles, and nothing to build them from.
    let flat = RgbaImage::from_pixel(700, 700, Rgba([1, 2, 3, 255]));
    let empty = joined(&flat, 32, ArtType::PixelArt);
    assert_eq!(empty.missing(PlatformSet::Hills).len(), 23);
    assert_eq!(
        empty.compose(tile(10)).unwrap_err(),
        TilesetError::NoDonor(tile(10))
    );
    assert!(empty.extra_tiles(&token).is_err());
    let texture = |source: &RgbaImage, size, token: &CancellationToken| {
        prepare_texture(
            source,
            size,
            TextureRepeat::EverySide,
            ArtType::PixelArt,
            token,
        )
    };
    assert_eq!(
        texture(&RgbaImage::new(3, 900), 32, &token).unwrap_err(),
        TilesetError::SheetTooSmall
    );
    assert_eq!(
        texture(&flat, 8, &token).unwrap_err(),
        TilesetError::TileSize
    );

    let stopped = CancellationToken::new();
    stopped.cancel();
    assert_eq!(read(&sheet, 32, &stopped), TilesetError::Cancelled);
    assert_eq!(
        texture(&flat, 32, &stopped).unwrap_err(),
        TilesetError::Cancelled
    );
}
