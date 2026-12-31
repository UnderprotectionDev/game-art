//! Local edits of a generated effect, checked against the reference pictures
//! in `fixtures/vfx`: the parts, the prepared frames with their rim, and the
//! same frames cleaned, faded and scaled by an independent tool.
use gameartcraft_core::vfx::{
    VfxPart, VfxPartRole, VfxRecipe,
    pixels::{Edge, EditedFrame, edit_frame},
};
use image::{RgbaImage, imageops};
use uuid::Uuid;

const RAW: &[u8] = include_bytes!("fixtures/vfx/raw.png");
const CLEANED: &[u8] = include_bytes!("fixtures/vfx/done.png");
const EDGE_35: &[u8] = include_bytes!("fixtures/vfx/edge-35.png");
const EDGE_90: &[u8] = include_bytes!("fixtures/vfx/edge-90.png");
const OPACITY_70: &[u8] = include_bytes!("fixtures/vfx/opacity-70.png");
const SCALE_80: &[u8] = include_bytes!("fixtures/vfx/scale-80.png");
const SNOW: &[u8] = include_bytes!("fixtures/vfx/snow.png");
const CAVE: &[u8] = include_bytes!("fixtures/vfx/cave.png");
const PARTS: [(VfxPartRole, &[u8]); 3] = [
    (
        VfxPartRole::Glow,
        include_bytes!("fixtures/vfx/part-glow.png"),
    ),
    (
        VfxPartRole::Ring,
        include_bytes!("fixtures/vfx/part-ring.png"),
    ),
    (
        VfxPartRole::Sparks,
        include_bytes!("fixtures/vfx/part-sparks.png"),
    ),
];
/// The flat colour behind the effect before it was removed.
const KEY: [u8; 3] = [0x00, 0xB1, 0x40];

const AS_DRAWN: VfxRecipe = VfxRecipe {
    edge_colour: None,
    opacity: 100,
    scale: 100,
};

fn picture(png: &[u8]) -> RgbaImage {
    image::load_from_memory(png).unwrap().into_rgba8()
}

fn cells(sheet: &RgbaImage) -> Vec<RgbaImage> {
    let size = sheet.height();
    (0..sheet.width() / size)
        .map(|cell| imageops::crop_imm(sheet, cell * size, 0, size, size).to_image())
        .collect()
}

fn frames(png: &[u8]) -> Vec<RgbaImage> {
    cells(&picture(png))
}

fn parts() -> Vec<(VfxPart, RgbaImage)> {
    (1..)
        .zip(PARTS)
        .map(|(id, (role, png))| {
            let result_id = Uuid::from_u128(id);
            (VfxPart { result_id, role }, picture(png))
        })
        .collect()
}

fn kit_edge() -> Edge {
    Edge::new(KEY, &parts(), &frames(RAW)).unwrap()
}

fn edited(recipe: VfxRecipe) -> Vec<EditedFrame> {
    let edge = kit_edge();
    frames(RAW)
        .iter()
        .map(|frame| edit_frame(frame, Some(&edge), recipe))
        .collect()
}

fn at_edge(limit: u8) -> VfxRecipe {
    VfxRecipe {
        edge_colour: Some(limit),
        ..AS_DRAWN
    }
}

/// The furthest one channel of a visible pixel is from the reference.
fn furthest(ours: &RgbaImage, reference: &RgbaImage) -> Vec<u8> {
    ours.pixels()
        .zip(reference.pixels())
        .filter(|(ours, _)| ours[3] != 0)
        .map(|(ours, reference)| {
            (0..4)
                .map(|channel| ours[channel].abs_diff(reference[channel]))
                .max()
                .unwrap()
        })
        .collect()
}

/// Asserts that at most `strays` in 1,000 visible pixels are more than
/// `tolerance` away from the reference, and that alpha is the same everywhere.
fn assert_looks_like(ours: &[EditedFrame], reference: &[u8], tolerance: u8, strays: usize) {
    let reference = frames(reference);
    let away: Vec<u8> = ours
        .iter()
        .zip(&reference)
        .flat_map(|(ours, reference)| {
            let alpha = |picture: &RgbaImage| picture.pixels().map(|p| p[3]).collect::<Vec<_>>();
            assert_eq!(alpha(&ours.picture), alpha(reference));
            furthest(&ours.picture, reference)
        })
        .collect();
    let beyond = away.iter().filter(|away| **away > tolerance).count();
    assert!(
        beyond * 1000 <= away.len() * strays,
        "{beyond} of {} pixels are more than {tolerance} away",
        away.len()
    );
}

#[test]
fn the_effect_as_drawn_is_measured_like_the_reference() {
    let drawn = edited(AS_DRAWN);

    let rims: Vec<_> = drawn.iter().map(|frame| frame.measure.rim).collect();
    for (rim, reference) in rims.iter().zip([0_u32, 0, 681, 915, 954, 996, 748, 0]) {
        assert!(rim.abs_diff(reference) * 50 <= reference, "{rims:?}");
    }
    assert_eq!(drawn.iter().map(|f| f.measure.soft).sum::<u32>(), 45_258);
    let erased: Vec<_> = drawn.iter().map(|f| f.measure.cutoff_erases).collect();
    assert_eq!(erased, [3935, 4285, 4344, 4508, 4215, 3910, 3991, 3828]);
    assert_eq!(erased.iter().sum::<u32>(), 33_016);
    for (frame, source) in drawn.iter().zip(frames(RAW)) {
        assert_eq!(frame.picture, source);
        assert_eq!(frame.taken, None);
        assert!(!frame.measure.touches_edge);
        assert_eq!(frame.measure.own_colour_lost, 0);
        assert_eq!(frame.measure.broken_lines, 0);
    }
}

#[test]
fn the_suggested_limit_takes_the_whole_rim_and_nothing_else() {
    let edge = kit_edge();
    assert_eq!(edge.suggested(), 60);
    let cleaned = edited(at_edge(edge.suggested()));

    assert_looks_like(&cleaned, CLEANED, 24, 1);
    let own: Vec<_> = parts()
        .iter()
        .flat_map(|(_, part)| part.pixels().map(|p| p.0).collect::<Vec<_>>())
        .filter(|pixel| pixel[3] != 0)
        .map(|[r, g, b, _]| [r, g, b])
        .collect();
    for (frame, source) in cleaned.iter().zip(frames(RAW)) {
        assert_eq!(frame.measure.rim, 0);
        assert_eq!(frame.measure.own_colour_lost, 0);
        assert_eq!(frame.measure.transparency_changed, 0);
        for (before, after) in source.pixels().zip(frame.picture.pixels()) {
            assert_eq!(before[3], after[3]);
            if own.contains(&[before[0], before[1], before[2]]) {
                assert_eq!(before, after);
            }
        }
    }
}

#[test]
fn the_rim_takes_the_part_colour_it_was_mixed_from() {
    let edge = kit_edge();
    let mut by_role = [[0_u32; 8]; 3];
    for (frame, edited) in edited(at_edge(60)).iter().enumerate() {
        for (own, pixels) in &edited.recoloured {
            let role = edge.own_colours()[*own].part.unwrap().role;
            by_role[role as usize][frame] += pixels;
        }
    }
    let [glow, ring, sparks] = by_role;
    assert!((2..7).all(|frame| ring[frame] > 700), "{ring:?}");
    assert_eq!([ring[0], ring[1], ring[7]], [0; 3]);
    assert!(sparks[5] >= 130, "the gold sparks of F6: {sparks:?}");
    let strays = glow.iter().sum::<u32>() + sparks.iter().sum::<u32>() - sparks[5];
    assert!(strays < 25, "glow {glow:?}, sparks {sparks:?}");
}

#[test]
fn a_lower_limit_leaves_some_rim() {
    let edited = edited(at_edge(35));
    assert_looks_like(&edited, EDGE_35, 24, 1);
    let left: u32 = edited.iter().map(|frame| frame.measure.rim).sum();
    assert!((1..4276).contains(&left), "{left}");
    assert!(edited.iter().all(|f| f.measure.own_colour_lost == 0));
}

#[test]
fn a_limit_past_the_suggestion_greys_own_colours_and_counts_them() {
    let edited = edited(at_edge(90));
    // The reference also greys the lightest greens, which are further away.
    assert_looks_like(&edited, EDGE_90, 24, 50);
    for frame in &edited {
        assert_eq!(frame.measure.rim, 0);
        assert_eq!(frame.measure.transparency_changed, 0);
    }
    let lost: u32 = edited.iter().map(|f| f.measure.own_colour_lost).sum();
    assert!(lost.abs_diff(43_171) * 25 <= 43_171, "{lost}");
}

#[test]
fn what_an_edge_edit_took_is_the_colour_it_replaced() {
    let source = &frames(RAW)[4];
    let edited = &edited(at_edge(60))[4];
    let taken = edited.taken.as_ref().unwrap();
    for ((before, after), taken) in source
        .pixels()
        .zip(edited.picture.pixels())
        .zip(taken.pixels())
    {
        let expected = if before == after { [0; 4] } else { before.0 };
        assert_eq!(taken.0, expected);
    }
}

/// How much greener than its other channels a pixel looks on a scene.
fn green_on(frame: &RgbaImage, scene: &RgbaImage) -> Vec<f64> {
    let left = (scene.width() - frame.width()) / 2;
    frame
        .enumerate_pixels()
        .map(|(x, y, pixel)| {
            let ground = scene.get_pixel(left + x, y);
            let alpha = f64::from(pixel[3]) / 255.0;
            let [r, g, b] = [0, 1, 2].map(|channel| {
                f64::from(pixel[channel]) * alpha + f64::from(ground[channel]) * (1.0 - alpha)
            });
            g - r.max(b)
        })
        .collect()
}

#[test]
fn no_background_colour_is_left_over_snow_or_cave() {
    let greener = |frame: &RgbaImage, clean: &RgbaImage, scene: &RgbaImage| {
        green_on(frame, scene)
            .iter()
            .zip(green_on(clean, scene))
            .filter(|(shown, clean)| **shown > clean + 8.0)
            .count()
    };
    let (drawn, clean) = (frames(RAW), frames(CLEANED));
    let edited = edited(at_edge(60));
    for scene in [SNOW, CAVE].map(picture) {
        for frame in 0..8 {
            assert_eq!(greener(&edited[frame].picture, &clean[frame], &scene), 0);
        }
        for frame in 2..7 {
            assert!(greener(&drawn[frame], &clean[frame], &scene) > 100);
        }
    }
}

#[test]
fn a_fainter_or_smaller_copy_keeps_the_glow_and_the_picture_size() {
    let edge = kit_edge();
    let cleaned = frames(CLEANED);
    let copies = |recipe| -> Vec<_> {
        cleaned
            .iter()
            .map(|frame| edit_frame(frame, Some(&edge), recipe))
            .collect()
    };
    let faint = copies(VfxRecipe {
        opacity: 70,
        ..AS_DRAWN
    });
    for (faint, reference) in faint.iter().zip(frames(OPACITY_70)) {
        // The reference rounds some halves down.
        assert!(
            furthest(&faint.picture, &reference)
                .iter()
                .all(|away| *away <= 1)
        );
        assert_eq!(faint.measure.broken_lines, 0);
    }
    let small = copies(VfxRecipe {
        scale: 80,
        ..AS_DRAWN
    });
    for (small, reference) in small.iter().zip(frames(SCALE_80)) {
        assert_eq!(small.picture.dimensions(), (96, 96));
        let away = furthest(&small.picture, &reference);
        let strays = away.iter().filter(|away| **away != 0).count();
        assert!(strays * 200 <= away.len(), "{strays} of {}", away.len());
        assert!(small.measure.broken_lines > 0);
    }
}

#[test]
fn opacity_rounds_half_up() {
    let mut drawn = RgbaImage::new(8, 8);
    drawn.put_pixel(3, 3, image::Rgba([9, 8, 7, 5]));
    drawn.put_pixel(4, 3, image::Rgba([9, 8, 7, 255]));
    let half = VfxRecipe {
        opacity: 50,
        ..AS_DRAWN
    };
    let faint = edit_frame(&drawn, None, half).picture;
    assert_eq!(faint.get_pixel(3, 3).0, [9, 8, 7, 3]);
    assert_eq!(faint.get_pixel(4, 3).0, [9, 8, 7, 128]);
}

#[test]
fn own_colours_are_read_from_the_effect_when_no_part_was_sent() {
    let edge = Edge::new(KEY, &[], &frames(RAW)).unwrap();
    assert!(edge.own_colours().iter().all(|own| own.part.is_none()));
    assert!(
        (50..=60).contains(&edge.suggested()),
        "{}",
        edge.suggested()
    );
    let limit = VfxRecipe {
        edge_colour: Some(edge.suggested()),
        ..AS_DRAWN
    };
    for frame in frames(RAW) {
        let cleaned = edit_frame(&frame, Some(&edge), limit);
        assert_eq!(cleaned.measure.rim, 0);
        assert_eq!(cleaned.measure.own_colour_lost, 0);
        assert_eq!(cleaned.measure.transparency_changed, 0);
    }
}
