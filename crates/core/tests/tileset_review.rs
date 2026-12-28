//! Looking at a tileset and working on it: the cut, the checks and the local
//! steps, all on sheets a provider really drew.
#![cfg(any(unix, windows))]

mod tileset_support;

use gameartcraft_core::{
    ActionId,
    generation::{ArtType, TargetSize},
    jobs::StartJob,
    styles::{self, SavePaletteInput},
    tilesets::{
        Extras, MadeBy, PlatformSet, TextureRepeat, TilesetDetail, TilesetStep, TilesetWorkError,
    },
};
use image::RgbaImage;
use std::collections::BTreeSet;
use tileset_support::*;

fn colours(image: &RgbaImage) -> BTreeSet<[u8; 3]> {
    let visible = image.pixels().filter(|pixel| pixel[3] > 0);
    visible
        .map(|pixel| [pixel[0], pixel[1], pixel[2]])
        .collect()
}

#[test]
fn an_answer_is_cut_in_memory_into_one_atlas_whose_edges_match() {
    let studio = Studio::new();
    let sheet = fixture("platform-snow-even.png");
    let job = studio.generate(
        studio.request(platform(PlatformSet::Hills)),
        vec![sheet.clone()],
    );
    let id = result_id(&job, 0);
    assert_eq!(studio.candidate().result_id, id);
    assert_eq!(studio.candidate().made_by, MadeBy::Ai);

    let seen = studio.inspect(id);
    let inspection = &seen.inspection;
    assert_eq!((inspection.width, inspection.height), (12 * 32, 2 * 32));
    assert_eq!(inspection.sha256, sha(&seen.image));
    assert_eq!(inspection.tile_size, 32);
    assert!(seen.source.is_none());
    let (set, extras, filled, check) = detail(&seen);
    assert_eq!((set, extras), (PlatformSet::Hills, Extras::default()));
    assert!(filled.is_empty() && check.missing.is_empty() && check.blocked_sides.is_empty());
    let joins = check.joins.as_ref().unwrap();
    assert_eq!((joins.total, joins.breaks.len()), (144, 0));

    let atlas = decode(&seen.image);
    // The 24th cell holds nothing, and no background colour is left anywhere.
    assert!(cell(&atlas, 23).pixels().all(|pixel| pixel[3] == 0));
    assert!(cell(&atlas, 9).pixels().all(|pixel| pixel[3] == 255));
    assert!(!colours(&atlas).contains(&[255, 0, 255]));

    // Looking wrote nothing, and looking again shows the same bytes.
    assert_eq!(studio.inspect(id).image, seen.image);
    assert_eq!(studio.list()[0].candidates.len(), 1);
    let candidate = job.slots[0].attempts[0].candidate.as_ref().unwrap();
    assert_eq!(studio.read(&candidate.image_path), sheet);
}

#[test]
fn a_missing_tile_is_filled_from_tiles_that_are_there() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(platform(PlatformSet::Hills)),
        vec![snow_without(&[1, 14])],
    );
    let id = result_id(&job, 0);
    let before = studio.inspect(id);
    let (_, _, _, check) = detail(&before);
    let [corner, wall] = check.missing.as_slice() else {
        panic!("{check:?}");
    };
    assert_eq!((corner.tile, corner.sources), (tile(1), None));
    assert_eq!(wall.tile, tile(14));
    let sources = wall.sources.unwrap();
    assert!(check.joins.is_none());

    // Only a new request can draw tile 1, and tile 2 is not missing.
    for tiles in [vec![1], vec![2], vec![14, 14], vec![14, 1], vec![]] {
        let tiles = tiles.into_iter().map(tile).collect();
        assert_eq!(
            studio.derive(id, TilesetStep::Fill { tiles }),
            Err(TilesetWorkError::StepNotAllowed)
        );
    }
    let filled = studio
        .derive(
            id,
            TilesetStep::Fill {
                tiles: vec![tile(14)],
            },
        )
        .unwrap();
    let after = studio.inspect(filled.result_id);
    assert_eq!(after.image, studio.read(&filled.image_path));
    let (_, _, recorded, check) = detail(&after);
    assert_eq!(recorded.len(), 1);
    assert_eq!((recorded[0].tile, recorded[0].sources), (tile(14), sources));
    assert_eq!(check.missing.len(), 1);

    // Every other cell kept its pixels.
    let (old, new) = (decode(&before.image), decode(&after.image));
    for index in (0..24).filter(|&index| index != 13) {
        assert!(cell(&old, index) == cell(&new, index), "cell {index}");
    }
    let head = studio.candidate();
    assert_eq!(
        (head.result_id, head.made_by, head.input_result_id),
        (filled.result_id, MadeBy::Fill, Some(id))
    );
}

#[test]
fn a_tile_with_less_than_half_its_ground_is_missing() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(platform(PlatformSet::AnyShape)),
        vec![fixture("platform-snow-even.png")],
    );
    let prepared = studio
        .derive(result_id(&job, 0), TilesetStep::Prepare {})
        .unwrap();
    // The middle of tile 10, up to 4 pixels from each side.
    let gutted = studio.erase(prepared.result_id, 9 * TILE + 16, 16, 24);
    let seen = studio.inspect(gutted.result_id);
    assert!(cell(&decode(&seen.image), 9).pixels().any(|p| p[3] > 0));
    let (_, _, _, check) = detail(&seen);
    let missing: Vec<_> = check.missing.iter().map(|missing| missing.tile).collect();
    assert_eq!(missing, [tile(10)]);
    let mut approval = studio.approve_input(gutted.result_id);
    approval.accept_faults = true;
    assert_eq!(
        studio.approve(approval),
        Err(TilesetWorkError::TilesMissing)
    );
    // It can be put together again like any missing tile.
    let step = TilesetStep::Fill {
        tiles: vec![tile(10)],
    };
    let filled = studio.derive(gutted.result_id, step).unwrap();
    let seen = studio.inspect(filled.result_id);
    let (_, _, _, check) = detail(&seen);
    assert!(check.missing.is_empty());
    assert!(check.joins.as_ref().unwrap().breaks.is_empty());
}

#[test]
fn every_answer_stays_complete_once_it_is_one_atlas() {
    let studio = Studio::new();
    for (name, art_type) in [
        ("platform-snow-even.png", ArtType::PixelArt),
        ("platform-snow.png", ArtType::PixelArt),
        ("platform-guide-7x7.png", ArtType::PixelArt),
        ("platform-moss-hd.png", ArtType::Hd),
    ] {
        for size in [32, 64] {
            let mut input = studio.request(platform(PlatformSet::AnyShape));
            let settings = input.settings.as_mut().unwrap();
            settings.art_type = art_type;
            settings.target_size = Some(TargetSize {
                width: size,
                height: size,
            });
            let job = studio.generate(input, vec![fixture(name)]);
            // Read back from the saved atlas, with thin pieces and extra tiles.
            let saved = studio
                .derive(result_id(&job, 0), TilesetStep::ExtraTiles {})
                .unwrap();
            let seen = studio.inspect(saved.result_id);
            let (_, extras, filled, check) = detail(&seen);
            assert_eq!((extras.flat_top, extras.solid), (3, 3));
            assert_eq!(filled.len(), 24, "{name} {size}");
            assert_eq!(check.missing, [], "{name} {size}");
        }
    }
}

#[test]
fn extra_tiles_and_thin_pieces_keep_every_join() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(platform(PlatformSet::Hills)),
        vec![fixture("platform-snow-even.png")],
    );
    let id = result_id(&job, 0);
    let extra = studio.derive(id, TilesetStep::ExtraTiles {}).unwrap();
    // 23 tiles and 6 extra pictures.
    assert_eq!((extra.width, extra.height), (12 * 32, 3 * 32));
    let seen = studio.inspect(extra.result_id);
    let (_, extras, _, check) = detail(&seen);
    assert_eq!((extras.flat_top, extras.solid), (3, 3));
    assert!(check.joins.as_ref().unwrap().breaks.is_empty());
    assert_eq!(
        studio.derive(extra.result_id, TilesetStep::ExtraTiles {}),
        Err(TilesetWorkError::StepNotAllowed)
    );

    let thin = studio
        .derive(extra.result_id, TilesetStep::ThinPieces {})
        .unwrap();
    // 47 tiles and the same 6 extra pictures, which moved behind the new ones.
    assert_eq!((thin.width, thin.height), (12 * 32, 5 * 32));
    let (old, new) = (decode(&seen.image), decode(&studio.read(&thin.image_path)));
    for index in 0..6 {
        assert!(cell(&old, 23 + index) == cell(&new, 47 + index));
    }
    let seen = studio.inspect(thin.result_id);
    let (set, extras, filled, check) = detail(&seen);
    assert_eq!(set, PlatformSet::AnyShape);
    assert_eq!((extras.flat_top, extras.solid), (3, 3));
    assert_eq!(filled.len(), 24);
    assert!(check.missing.is_empty());
    assert!(check.joins.as_ref().unwrap().breaks.is_empty());
    assert_eq!(studio.candidate().made_by, MadeBy::ThinPieces);
}

#[test]
fn an_any_shape_request_puts_its_thin_pieces_together_on_the_first_look() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(platform(PlatformSet::AnyShape)),
        vec![fixture("platform-snow-even.png")],
    );
    let id = result_id(&job, 0);
    let seen = studio.inspect(id);
    let (set, _, filled, check) = detail(&seen);
    assert_eq!((set, filled.len()), (PlatformSet::AnyShape, 24));
    assert!(check.missing.is_empty());
    assert_eq!(
        studio.derive(id, TilesetStep::ThinPieces {}),
        Err(TilesetWorkError::StepNotAllowed)
    );
    // Opening the set in the Editor saves exactly what was seen, once.
    let prepared = studio.derive(id, TilesetStep::Prepare {}).unwrap();
    assert_eq!(studio.read(&prepared.image_path), seen.image);
    assert_eq!(
        studio.derive(prepared.result_id, TilesetStep::Prepare {}),
        Err(TilesetWorkError::StepNotAllowed)
    );
}

#[test]
fn a_texture_shows_its_seams_before_and_after_the_work() {
    let studio = Studio::new();
    for repeats in [TextureRepeat::EverySide, TextureRepeat::Sideways] {
        let job = studio.generate(
            studio.request(texture(repeats)),
            vec![fixture("texture-dirt.png")],
        );
        let id = result_id(&job, 0);
        let seen = studio.inspect(id);
        assert_eq!((seen.inspection.width, seen.inspection.height), (32, 32));
        let TilesetDetail::Texture {
            repeats: shown,
            seams,
            ..
        } = &seen.inspection.detail
        else {
            panic!("Expected a texture");
        };
        assert_eq!(*shown, repeats);
        assert!(seams.left_to_right.source > 0);
        assert_eq!(seams.left_to_right.prepared, 0);
        assert_eq!(
            seams
                .top_to_bottom
                .map(|seam| (seam.source > 0, seam.prepared)),
            (repeats == TextureRepeat::EverySide).then_some((true, 0))
        );
        let plain = decode(seen.source.as_ref().unwrap());
        assert_eq!(plain.dimensions(), (32, 32));
        assert_eq!(
            studio.derive(id, TilesetStep::ExtraTiles {}),
            Err(TilesetWorkError::StepNotAllowed)
        );
        // A saved copy still compares with the untouched answer.
        let prepared = studio.derive(id, TilesetStep::Prepare {}).unwrap();
        let again = studio.inspect(prepared.result_id);
        assert_eq!(again.inspection.detail, seen.inspection.detail);
        assert_eq!((again.image, again.source), (seen.image, seen.source));
    }
}

#[test]
fn a_palette_lock_colours_the_cut_tiles_and_never_the_answer() {
    let studio = Studio::new();
    let ice = ["#10182A", "#4A6078", "#8FA8C0", "#F2F8FF"];
    let palette = styles::save_palette(
        &studio.projects,
        SavePaletteInput {
            editing_id: None,
            project_id: studio.project_id,
            name: "Ice".into(),
            colors: ice.map(Into::into).into(),
        },
    )
    .unwrap();
    let allowed = BTreeSet::from([
        [0x10, 0x18, 0x2A],
        [0x4A, 0x60, 0x78],
        [0x8F, 0xA8, 0xC0],
        [0xF2, 0xF8, 0xFF],
    ]);
    let sheet = fixture("platform-snow-even.png");
    let input = StartJob {
        palette_id: Some(palette.id),
        palette_lock: true,
        ..studio.request(platform(PlatformSet::Hills))
    };
    let job = studio.generate(input, vec![sheet.clone()]);
    let candidate = job.slots[0].attempts[0].candidate.as_ref().unwrap();
    assert_eq!(studio.read(&candidate.image_path), sheet);

    let seen = studio.inspect(candidate.result_id);
    assert!(colours(&decode(&seen.image)).is_subset(&allowed));
    let (_, _, _, check) = detail(&seen);
    assert!(check.joins.as_ref().unwrap().breaks.is_empty());
    let extra = studio
        .derive(candidate.result_id, TilesetStep::ExtraTiles {})
        .unwrap();
    let thin = studio
        .derive(extra.result_id, TilesetStep::ThinPieces {})
        .unwrap();
    assert!(colours(&decode(&studio.read(&thin.image_path))).is_subset(&allowed));
}

#[test]
fn an_answer_that_ignores_the_layout_stays_listed_and_says_so() {
    let studio = Studio::new();
    let wide = encode(&RgbaImage::from_pixel(
        600,
        300,
        image::Rgba([90, 90, 90, 255]),
    ));
    let empty = encode(&RgbaImage::from_pixel(
        700,
        700,
        image::Rgba([255, 0, 255, 255]),
    ));
    let large = encode(&RgbaImage::new(4100, 4100));
    let mut input = studio.request(platform(PlatformSet::Hills));
    input.candidate_count = 3;
    let job = studio.generate(input, vec![wide, empty, large]);
    let errors = [0, 1, 2].map(|slot| {
        studio
            .tilesets()
            .inspect(result_id(&job, slot))
            .err()
            .unwrap()
    });
    assert_eq!(
        errors,
        [
            TilesetWorkError::SheetUnreadable,
            TilesetWorkError::SheetUnreadable,
            TilesetWorkError::ProcessingLimit
        ]
    );
    assert_eq!(studio.list()[0].candidates.len(), 3);
}

#[test]
fn a_step_covers_only_what_was_seen_and_is_saved_once() {
    let studio = Studio::new();
    let job = studio.generate(
        studio.request(platform(PlatformSet::Hills)),
        vec![fixture("platform-snow-even.png")],
    );
    let id = result_id(&job, 0);
    let input = studio.derive_input(id, TilesetStep::Prepare {});
    let mut stale = input.clone();
    stale.expected_sha256 = "0".repeat(64);
    assert_eq!(
        studio.tilesets().derive(stale, ActionId::new()),
        Err(TilesetWorkError::StalePreview)
    );
    let action = ActionId::new();
    let first = studio.tilesets().derive(input.clone(), action).unwrap();
    assert_eq!(studio.tilesets().derive(input, action), Ok(first));
    let other = studio.derive_input(id, TilesetStep::ExtraTiles {});
    assert_eq!(
        studio.tilesets().derive(other, action),
        Err(TilesetWorkError::ActionConflict)
    );
}
