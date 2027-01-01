//! Local edits of a generated effect, checked against the reference pictures
//! in `fixtures/vfx`: the parts, the prepared frames with their rim, and the
//! same frames cleaned, faded and scaled by an independent tool.
mod support;
use support::files;

use gameartcraft_core::{
    animations::{
        ClipPlays,
        clip_editor::{ApproveAs, ClipError, ClipTarget},
    },
    assets::{self, ProjectAssetsInput},
    exports::{self, GodotClipStatus, GodotClipTiming, StartGodotClipInput},
    generation::{GenerationSettings, Grid, TargetSize},
    jobs::{
        AttemptRequest, GenerationProvider, ProviderEvent, SlotStatus, StartJob, TerminalOutcome,
    },
    library::{GalleryError, Library, SaveSetAsideInput},
    vfx::{
        Pictured, ProjectVfx, SaveVfxEditInput, VfxCandidate, VfxCandidatesInput, VfxEdit,
        VfxEditInput, VfxEffect, VfxEffectInput, VfxError, VfxIntent, VfxKind, VfxOwnColour,
        VfxPart, VfxPartRole, VfxRecipe,
        pixels::{Edge, EditedFrame, edit_frame},
        prepare_vfx,
    },
};
use image::{Rgba, RgbaImage, imageops};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        Arc,
        atomic::{AtomicU32, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
use support::{Provider, Studio, png};
use uuid::Uuid;

const RAW: &[u8] = include_bytes!("fixtures/vfx/raw.png");
const CLEANED: &[u8] = include_bytes!("fixtures/vfx/done.png");
/// The untouched sheet: the same effect on the flat background colour.
const SOURCE: &[u8] = include_bytes!("fixtures/vfx/source.png");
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
        assert_eq!(faint.broken_line, None);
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
        assert!(small.broken_line.is_some());
    }
    // One arm of a spark, seven pixels long and one wide.
    let arm = small[4].broken_line.unwrap();
    assert_eq!((arm.x, arm.y, arm.width, arm.height), (58, 49, 1, 7));
}

#[test]
fn opacity_rounds_half_up() {
    let mut drawn = RgbaImage::new(8, 8);
    drawn.put_pixel(3, 3, Rgba([9, 8, 7, 5]));
    drawn.put_pixel(4, 3, Rgba([9, 8, 7, 255]));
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

struct Counted(Provider, Arc<AtomicU32>);

impl GenerationProvider for Counted {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        self.1.fetch_add(1, Ordering::SeqCst);
        self.0.generate(request, observe)
    }
}

/// A Project with three saved parts and one effect the fake provider drew.
struct Effect {
    studio: Studio,
    requests: Arc<AtomicU32>,
    job_id: Uuid,
    result_id: Uuid,
}

impl Effect {
    /// `sheet` is one row of `frames` cells in the Target Size.
    fn new(sheet: &RgbaImage, frames: u8, with_parts: bool) -> Self {
        let studio = Studio::new();
        let project = ProjectAssetsInput {
            project_id: studio.project_id,
        };
        let parts = PARTS
            .iter()
            .filter(|_| with_parts)
            .map(|(role, png)| {
                let file = studio.root.path().join("part.png");
                fs::write(&file, png).unwrap();
                let imported = assets::import_png(&studio.projects, project, &file).unwrap();
                VfxPart {
                    result_id: imported.result_id,
                    role: *role,
                }
            })
            .collect();
        let provider = studio.root.path().join("provider");
        fs::write(provider.join("image.png"), png(sheet)).unwrap();
        let requests = Arc::new(AtomicU32::new(0));
        let size = Some(TargetSize {
            width: sheet.height(),
            height: sheet.height(),
        });
        let start = StartJob {
            project_id: studio.project_id,
            request_id: Uuid::new_v4(),
            prompt: "Forest Ward".into(),
            candidate_count: 1,
            settings: Some(GenerationSettings {
                target_size: size,
                grid: Grid::None,
                ..GenerationSettings::default()
            }),
            vfx: Some(VfxIntent {
                effect: VfxKind::Aura,
                plays: ClipPlays::Loop,
                frames,
                parts,
            }),
            reference_revision_id: None,
            references: None,
            motion: None,
            tileset: None,
            ui_kit: None,
            view: None,
            edit_revision_id: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        };
        let fake = Arc::new(Counted(Provider(provider), requests.clone()));
        let job_id = studio.jobs.start(&studio.projects, start, fake).unwrap().id;
        let deadline = Instant::now() + Duration::from_secs(20);
        let result_id = loop {
            let jobs = studio.jobs.list(&studio.projects).unwrap();
            let slot = &jobs.iter().find(|job| job.id == job_id).unwrap().slots[0];
            if slot.status() == SlotStatus::Succeeded {
                break slot.attempts[0].candidate.as_ref().unwrap().result_id;
            }
            assert!(Instant::now() < deadline, "{slot:?}");
            thread::sleep(Duration::from_millis(5));
        };
        Self {
            studio,
            requests,
            job_id,
            result_id,
        }
    }

    /// The kit's spell on its flat background, drawn from the kit's parts.
    fn keyed() -> Self {
        Self::new(&picture(SOURCE), 8, true)
    }

    fn vfx(&self) -> ProjectVfx {
        prepare_vfx(&self.studio.projects, self.studio.project_id).unwrap()
    }

    fn candidates(&self) -> Vec<VfxCandidate> {
        let input = VfxCandidatesInput {
            project_id: self.studio.project_id,
            job_id: self.job_id,
        };
        self.vfx().candidates(input).unwrap()
    }

    fn try_open(&self, result_id: Uuid) -> Result<Pictured<VfxEffect>, VfxError> {
        self.vfx().open(VfxEffectInput {
            project_id: self.studio.project_id,
            job_id: self.job_id,
            result_id,
        })
    }

    fn open(&self, result_id: Uuid) -> Pictured<VfxEffect> {
        self.try_open(result_id).unwrap()
    }

    fn preview(&self, result_id: Uuid, recipe: VfxRecipe) -> Result<Pictured<VfxEdit>, VfxError> {
        self.vfx().preview_edit(VfxEditInput {
            project_id: self.studio.project_id,
            job_id: self.job_id,
            result_id,
            recipe,
        })
    }

    fn try_save(
        &self,
        result_id: Uuid,
        recipe: VfxRecipe,
        operation_id: Uuid,
    ) -> Result<VfxCandidate, VfxError> {
        self.vfx().save_edit(SaveVfxEditInput {
            project_id: self.studio.project_id,
            job_id: self.job_id,
            result_id,
            recipe,
            operation_id,
        })
    }

    fn save(&self, result_id: Uuid, recipe: VfxRecipe) -> VfxCandidate {
        self.try_save(result_id, recipe, Uuid::new_v4()).unwrap()
    }

    fn target(&self, result_id: Uuid) -> ClipTarget {
        ClipTarget::Candidate {
            job_id: self.job_id,
            result_id,
        }
    }

    fn saved_folder(&self, result_id: Uuid) -> PathBuf {
        let folder = self.studio.folder().join("vfx-candidates");
        folder.join(result_id.to_string())
    }
}

fn shown(effect: &Pictured<VfxEffect>, frame: usize) -> RgbaImage {
    picture(&effect.pictures[&effect.answer.frames[frame].picture])
}

/// The clean effect flattened over a background colour.
fn flattened(background: [u8; 3]) -> RgbaImage {
    let mut sheet = picture(CLEANED);
    for pixel in sheet.pixels_mut() {
        let alpha = f64::from(pixel[3]) / 255.0;
        for (channel, behind) in background.into_iter().enumerate() {
            let mixed = f64::from(pixel[channel]) * alpha + f64::from(behind) * (1.0 - alpha);
            pixel[channel] = mixed.round() as u8;
        }
        pixel[3] = 255;
    }
    sheet
}

/// The background Codex is asked for with the kit's parts.
const ASKED: [u8; 3] = [0xFF, 0x00, 0xFF];
/// Light from the background on the effect. No mix of the two gives it.
const SPILL: Rgba<u8> = Rgba([190, 110, 180, 255]);

/// The kit's spell on the asked background, which stained its edge.
fn stained() -> Effect {
    let mut sheet = flattened(ASKED);
    let (drawn, clean) = (picture(RAW), picture(CLEANED));
    for ((pixel, drawn), clean) in sheet.pixels_mut().zip(drawn.pixels()).zip(clean.pixels()) {
        if drawn != clean {
            *pixel = SPILL;
        }
    }
    Effect::new(&sheet, 8, true)
}

const FADED: VfxRecipe = VfxRecipe {
    opacity: 70,
    ..AS_DRAWN
};

#[test]
fn an_effect_can_be_set_aside_and_brought_back() {
    let effect = Effect::new(&picture(RAW), 8, false);
    let library = Library::new(&effect.studio.root.path().join("library"));
    let save = |set_aside| {
        library.save_set_aside(
            &effect.studio.projects,
            SaveSetAsideInput {
                project_id: effect.studio.project_id,
                result_ids: vec![effect.result_id],
                set_aside,
            },
        )
    };

    assert_eq!(save(true).unwrap(), vec![effect.result_id]);
    assert!(save(false).unwrap().is_empty());
}

#[test]
fn a_transparent_sheet_opens_with_its_own_pixels_and_no_edge() {
    let effect = Effect::new(&picture(RAW), 8, true);
    let opened = effect.open(effect.result_id);
    let answer = &opened.answer;

    assert_eq!(answer.picture_size, 96);
    assert_eq!(answer.plays, ClipPlays::Loop);
    assert_eq!(answer.loop_jump, Some(false));
    assert_eq!(answer.edge, None);
    assert_eq!((answer.source.width, answer.source.height), (768, 96));
    assert_eq!(answer.source.background, None);
    assert_eq!(answer.source.result_id, effect.result_id);
    let soft: u32 = answer.frames.iter().map(|f| f.measure.soft).sum();
    assert_eq!(soft, 45_258);
    for (index, source) in frames(RAW).iter().enumerate() {
        let frame = &answer.frames[index];
        assert_eq!(shown(&opened, index), *source);
        assert_eq!(picture(&opened.pictures[&frame.source]), *source);
        assert_eq!((frame.duration_ms, &frame.rim), (80, &None));
        let alpha = picture(&opened.pictures[&frame.alpha]);
        let cutoff = picture(&opened.pictures[&frame.cutoff]);
        for ((x, y, pixel), alpha) in source.enumerate_pixels().zip(alpha.pixels()) {
            assert_eq!(alpha.0, [pixel[3], pixel[3], pixel[3], 255]);
            let left = if pixel[3] < 128 { 0 } else { 255 };
            assert_eq!(cutoff.get_pixel(x, y)[3], left);
        }
    }
}

#[test]
fn cleaning_a_matte_baked_into_transparent_pixels_keeps_every_alpha() {
    let mut sheet = RgbaImage::new(4 * 96, 96);
    let own = [20_u8, 220, 90];
    let key = [255_u8, 0, 255]; // Text-only fallback.
    for pose in 0..4 {
        let x = 40 + pose * 96;
        sheet.put_pixel(x, 48, Rgba([own[0], own[1], own[2], 255]));
        for (offset, alpha) in (25_u8..=150).step_by(25).enumerate() {
            let mix = |channel: usize| {
                let weighted = u16::from(own[channel]) * u16::from(alpha)
                    + u16::from(key[channel]) * u16::from(255 - alpha);
                u8::try_from((weighted + 127) / 255).unwrap()
            };
            sheet.put_pixel(
                x + u32::try_from(offset).unwrap() + 1,
                48,
                Rgba([mix(0), mix(1), mix(2), alpha]),
            );
        }
        // A correctly coloured soft pixel and a deliberately pink solid spark.
        sheet.put_pixel(x, 47, Rgba([own[0], own[1], own[2], 60]));
        sheet.put_pixel(x, 49, Rgba([255, 0, 192, 255]));
    }
    let effect = Effect::new(&sheet, 4, false);
    let before = effect.open(effect.result_id);
    assert_eq!(before.answer.source.background, None);
    let edge = before.answer.edge.as_ref().unwrap();
    assert_eq!(edge.embedded_matte.as_deref(), Some("#FF00FF"));
    let saved = effect.save(effect.result_id, at_edge(edge.suggested));
    let after = effect.open(saved.result_id);
    for pose in 0..4 {
        assert_eq!(before.answer.frames[pose].measure.rim, 6);
        assert_eq!(after.answer.frames[pose].measure.rim, 0);
        for (old, new) in shown(&before, pose)
            .pixels()
            .zip(shown(&after, pose).pixels())
        {
            assert_eq!(old[3], new[3]);
            if old != new {
                assert_eq!(new.0[..3], own);
            }
        }
    }
}

#[test]
fn an_effect_on_a_flat_background_opens_with_its_edge_and_source() {
    let effect = Effect::keyed();
    let opened = effect.open(effect.result_id);
    let answer = &opened.answer;

    assert_eq!(answer.source.background.as_deref(), Some("#00B140"));
    let edge = answer.edge.as_ref().unwrap();
    assert_eq!(edge.suggested, 60);
    let roles: Vec<_> = edge
        .own_colours
        .iter()
        .map(|own| (own.part.unwrap().role, own.colour.as_str()))
        .collect();
    assert!(roles.contains(&(VfxPartRole::Glow, "#54D6AA")), "{roles:?}");
    assert!(roles.contains(&(VfxPartRole::Ring, "#70ECB0")), "{roles:?}");
    assert!(
        roles.contains(&(VfxPartRole::Sparks, "#FFD66E")),
        "{roles:?}"
    );
    let nearest = |own: &VfxOwnColour| {
        let channel = |at: usize| i32::from_str_radix(&own.colour[at..at + 2], 16).unwrap();
        (0..3)
            .map(|at| (channel(at * 2 + 1) - i32::from(KEY[at])).pow(2))
            .sum::<i32>()
    };
    let least = edge.own_colours.iter().map(nearest).min().unwrap();
    assert_eq!(nearest(&edge.own_colours[edge.nearest_own_colour]), least);
    for (index, source) in frames(SOURCE).iter().enumerate() {
        let frame = &answer.frames[index];
        assert_eq!(picture(&opened.pictures[&frame.source]), *source);
        assert_eq!(frame.rim, None);
    }
    // The ring is as green as the background and still leaves none of it.
    assert!(answer.frames.iter().all(|frame| frame.measure.rim == 0));
    let drawn = VfxCandidate {
        result_id: effect.result_id,
        parent_result_id: None,
        recipe: None,
    };
    assert_eq!(answer.lineage, [drawn]);
    assert_eq!(effect.candidates(), answer.lineage);
}

#[test]
fn a_flat_background_leaves_the_soft_glow_and_none_of_its_colour() {
    let on = |pixel: &Rgba<u8>, ground: f64, channel: usize| {
        let alpha = f64::from(pixel[3]) / 255.0;
        f64::from(pixel[channel]) * alpha + ground * (1.0 - alpha)
    };
    let clean = frames(CLEANED);
    // Without parts, the most solid step of a glow can't be told from a solid colour.
    for (background, with_parts, most) in [
        (KEY, true, 10),
        (KEY, false, 15),
        (ASKED, true, 1),
        (ASKED, false, 80),
    ] {
        let effect = Effect::new(&flattened(background), 8, with_parts);
        let opened = effect.open(effect.result_id);
        let (mut off, mut visible) = (0, 0);
        for (index, clean) in clean.iter().enumerate() {
            visible += opened.answer.frames[index].measure.visible;
            for (ours, clean) in shown(&opened, index).pixels().zip(clean.pixels()) {
                let differs = [30.0, 235.0].into_iter().any(|ground| {
                    (0..3).any(|at| (on(ours, ground, at) - on(clean, ground, at)).abs() > 16.0)
                });
                off += u32::from(differs);
            }
        }
        assert!(
            off * 1000 <= visible * most,
            "{off} of {visible} pixels over {background:?}, parts: {with_parts}"
        );
    }
}

#[test]
fn a_background_that_stained_the_edge_leaves_a_rim_to_clean() {
    let effect = stained();
    let opened = effect.open(effect.result_id);
    let edge = opened.answer.edge.as_ref().unwrap();
    let mut held = 0;
    for frame in &opened.answer.frames {
        assert_eq!(frame.rim.is_some(), frame.measure.rim > 0);
        assert_eq!(frame.rim_box.is_some(), frame.measure.rim > 0);
        if let Some(rim) = &frame.rim {
            let shown = picture(&opened.pictures[rim]);
            let count = shown.pixels().filter(|pixel| pixel[3] != 0).count();
            assert_eq!(count, frame.measure.rim as usize);
            let top = shown.enumerate_pixels().find(|(_, _, p)| p[3] != 0);
            let top = top.unwrap().1;
            let columns: Vec<_> = shown
                .enumerate_pixels()
                .filter(|(_, y, pixel)| pixel[3] != 0 && *y < top + 6)
                .map(|(x, _, _)| x)
                .collect();
            let (left, right) = (
                *columns.iter().min().unwrap(),
                *columns.iter().max().unwrap(),
            );
            let mark = frame.rim_box.unwrap();
            assert_eq!((mark.x, mark.y), (left, top));
            assert_eq!((mark.width, mark.height), (right - left + 1, 6));
            held += count;
        }
    }
    assert!(held > 4000, "{held}");

    let cleaned = effect.save(effect.result_id, at_edge(edge.suggested));
    let after = effect.open(cleaned.result_id);
    for (index, frame) in after.answer.frames.iter().enumerate() {
        assert_eq!((frame.measure.rim, frame.measure.own_colour_lost), (0, 0));
        for (before, after) in shown(&opened, index)
            .pixels()
            .zip(shown(&after, index).pixels())
        {
            assert_eq!(before[3], after[3]);
        }
    }
}

#[test]
fn a_last_frame_far_from_the_first_is_a_loop_jump() {
    let growing = |sides: [u32; 4]| {
        let mut sheet = RgbaImage::new(4 * 96, 96);
        for (cell, side) in (0..).zip(sides) {
            for (x, y) in (0..side).flat_map(|x| (0..side).map(move |y| (x, y))) {
                let (x, y) = (cell * 96 + 48 - side / 2 + x, 48 - side / 2 + y);
                sheet.put_pixel(x, y, Rgba([90, 200, 160, 120]));
            }
        }
        let effect = Effect::new(&sheet, 4, false);
        effect.open(effect.result_id).answer.loop_jump
    };
    // The centre never moves; only the size of the glow tells them apart.
    assert_eq!(growing([20, 28, 36, 44]), Some(true));
    assert_eq!(growing([20, 28, 36, 28]), Some(false));
}

#[test]
fn a_preview_shows_what_a_save_writes_and_writes_nothing_itself() {
    let effect = stained();
    let before = files(&effect.studio.folder());
    let recipe = VfxRecipe {
        edge_colour: Some(100),
        opacity: 80,
        scale: 90,
    };
    let preview = effect.preview(effect.result_id, recipe).unwrap();
    assert_eq!(files(&effect.studio.folder()), before);

    let took: u32 = preview.answer.recoloured.iter().map(|own| own.pixels).sum();
    assert!(took > 0);
    for own in &preview.answer.recoloured {
        assert!(!own.frames.is_empty() && own.frames.iter().all(|f| (1..=8).contains(f)));
    }
    let saved = effect.save(effect.result_id, recipe);
    let opened = effect.open(saved.result_id);
    for (index, frame) in preview.answer.frames.iter().enumerate() {
        assert_eq!(frame.measure.rim, 0);
        assert_eq!(opened.answer.frames[index].measure, frame.measure);
        assert_eq!(
            shown(&opened, index),
            picture(&preview.pictures[&frame.picture])
        );
    }
}

#[test]
fn a_saved_copy_keeps_its_line_back_to_the_untouched_source() {
    let mut effect = Effect::keyed();
    let before = files(&effect.studio.folder());
    let cleaned = effect.save(effect.result_id, at_edge(60));
    let fainter = effect.save(cleaned.result_id, FADED);
    assert_eq!(cleaned.parent_result_id, Some(effect.result_id));
    assert_eq!(fainter.parent_result_id, Some(cleaned.result_id));
    assert_eq!(fainter.recipe, Some(FADED));
    let opened = effect.open(fainter.result_id);

    effect.studio.reopen();
    let again = effect.open(fainter.result_id);
    assert_eq!(again.answer, opened.answer);
    assert_eq!(again.pictures, opened.pictures);
    assert_eq!(again.answer.lineage.len(), 3);
    assert_eq!(again.answer.lineage[1..], [cleaned.clone(), fainter]);
    assert_eq!(again.answer.source.result_id, effect.result_id);
    assert_eq!(effect.candidates(), again.answer.lineage);

    // The second copy starts from the first one's saved pixels.
    let first = effect.open(cleaned.result_id);
    for index in 0..8 {
        let expected = edit_frame(&shown(&first, index), None, FADED).picture;
        assert_eq!(shown(&again, index), expected);
    }
    assert_eq!(effect.requests.load(Ordering::SeqCst), 1);
    let after = files(&effect.studio.folder());
    for (path, bytes) in before {
        assert_eq!(after[&path], bytes, "{} changed", path.display());
    }
}

#[test]
fn saving_again_with_the_same_id_returns_the_first_candidate() {
    let mut effect = Effect::keyed();
    let operation = Uuid::new_v4();
    let first = effect.try_save(effect.result_id, FADED, operation).unwrap();
    effect.studio.reopen();
    let again = effect.try_save(effect.result_id, FADED, operation).unwrap();
    assert_eq!(first, again);
    assert_eq!(effect.candidates().len(), 2);
}

#[test]
fn a_retry_can_still_find_an_old_effect_saved_under_its_own_result_id() {
    let effect = Effect::keyed();
    let action = Uuid::new_v4();
    let saved = effect.try_save(effect.result_id, FADED, action).unwrap();
    let legacy_id = Uuid::new_v4();
    fs::rename(
        effect.saved_folder(saved.result_id),
        effect.saved_folder(legacy_id),
    )
    .unwrap();
    let document = effect.saved_folder(legacy_id).join("effect.json");
    let mut record: serde_json::Value =
        serde_json::from_slice(&fs::read(&document).unwrap()).unwrap();
    record["resultId"] = serde_json::json!(legacy_id);
    fs::write(document, serde_json::to_vec(&record).unwrap()).unwrap();

    let retried = effect.try_save(effect.result_id, FADED, action).unwrap();
    assert_eq!(retried.result_id, legacy_id);
    assert_eq!(effect.candidates().len(), 2);
}

#[test]
fn an_effect_save_retry_rejects_different_or_damaged_content() {
    let effect = Effect::keyed();
    let operation = Uuid::new_v4();
    assert_eq!(
        effect.try_save(effect.result_id, FADED, effect.result_id),
        Err(VfxError::ActionConflict)
    );
    let saved = effect.try_save(effect.result_id, FADED, operation).unwrap();

    assert_eq!(
        effect.try_save(effect.result_id, at_edge(60), operation),
        Err(VfxError::ActionConflict)
    );
    assert_eq!(
        effect.try_save(saved.result_id, FADED, operation),
        Err(VfxError::ActionConflict)
    );
    assert_eq!(effect.candidates().len(), 2);
    fs::write(
        effect.saved_folder(saved.result_id).join("pose-1.png"),
        b"damaged",
    )
    .unwrap();
    assert_eq!(
        effect.try_save(effect.result_id, FADED, operation),
        Err(VfxError::ActionConflict)
    );
    fs::remove_file(effect.saved_folder(saved.result_id).join("effect.json")).unwrap();
    assert_eq!(
        effect.try_save(effect.result_id, FADED, operation),
        Err(VfxError::ActionConflict)
    );
}

#[test]
fn an_edit_that_leaves_nothing_or_fits_no_effect_is_refused() {
    let faint = |alpha| {
        let mut sheet = RgbaImage::new(4 * 96, 96);
        for frame in 0..4 {
            for (x, y) in (40..50).flat_map(|x| (40..50).map(move |y| (x, y))) {
                sheet.put_pixel(frame * 96 + x, y, Rgba([90, 200, 160, alpha]));
            }
        }
        sheet
    };
    let effect = Effect::new(&faint(9), 4, false);
    let recipe = |edge_colour, opacity, scale| VfxRecipe {
        edge_colour,
        opacity,
        scale,
    };
    for refused in [
        recipe(None, 5, 100),
        recipe(None, 4, 100),
        recipe(None, 101, 100),
        recipe(None, 100, 24),
        recipe(None, 100, 101),
        recipe(Some(101), 100, 100),
        // No background was removed, so there is no edge to clean.
        recipe(Some(60), 100, 100),
    ] {
        let preview = effect.preview(effect.result_id, refused);
        assert_eq!(preview.err(), Some(VfxError::EditInvalid), "{refused:?}");
        let saved = effect.try_save(effect.result_id, refused, Uuid::new_v4());
        assert_eq!(saved, Err(VfxError::EditInvalid));
    }
    assert_eq!(effect.candidates().len(), 1);
}

#[test]
fn a_sheet_that_cannot_be_cut_is_told_apart_from_one_that_cannot_be_read() {
    let mut empty = picture(RAW);
    for (_, _, pixel) in empty.enumerate_pixels_mut().filter(|(x, _, _)| *x >= 672) {
        *pixel = Rgba([0; 4]);
    }
    let effect = Effect::new(&empty, 8, false);
    let opened = effect.try_open(effect.result_id);
    assert_eq!(opened.err(), Some(VfxError::SheetInvalid));
}

#[test]
fn a_damaged_or_missing_file_makes_only_its_effect_unavailable() {
    let effect = Effect::keyed();
    let whole = effect.save(effect.result_id, at_edge(60));
    let damage: [fn(&Path); 4] = [
        |folder| fs::remove_file(folder.join("pose-8.png")).unwrap(),
        |folder| {
            fs::copy(folder.join("pose-2.png"), folder.join("pose-1.png"))
                .map(|_| ())
                .unwrap()
        },
        |folder| fs::write(folder.join("effect.json"), "{}").unwrap(),
        |folder| fs::remove_file(folder.join("effect.json")).unwrap(),
    ];
    for damage in damage {
        let broken = effect.save(effect.result_id, FADED).result_id;
        damage(&effect.saved_folder(broken));
        assert_eq!(
            effect.try_open(broken).err(),
            Some(VfxError::EffectUnavailable)
        );
        assert_eq!(
            effect.preview(broken, AS_DRAWN).err(),
            Some(VfxError::EffectUnavailable)
        );
        let clip = effect.studio.try_open(effect.target(broken));
        assert_eq!(clip.err(), Some(ClipError::ClipUnavailable));
    }
    effect.open(whole.result_id);
    effect.open(effect.result_id);

    let unknown = effect.try_open(Uuid::new_v4());
    assert_eq!(unknown.err(), Some(VfxError::EffectUnavailable));
    let other_job = effect.vfx().open(VfxEffectInput {
        project_id: effect.studio.project_id,
        job_id: Uuid::new_v4(),
        result_id: whole.result_id,
    });
    assert_eq!(other_job.err(), Some(VfxError::EffectUnavailable));
}

#[test]
fn a_blocked_folder_saves_nothing_and_a_closed_project_ends_the_work() {
    let mut effect = Effect::keyed();
    let blocked = effect.studio.folder().join("vfx-candidates");
    fs::write(&blocked, "a file").unwrap();
    let saved = effect.try_save(effect.result_id, FADED, Uuid::new_v4());
    assert_eq!(saved, Err(VfxError::WriteFailed));
    assert_eq!(effect.candidates().len(), 1);

    let vfx = effect.vfx();
    effect.studio.projects.close();
    let input = VfxEffectInput {
        project_id: effect.studio.project_id,
        job_id: effect.job_id,
        result_id: effect.result_id,
    };
    assert_eq!(vfx.open(input).err(), Some(VfxError::ProjectRequired));
}

#[test]
fn an_interrupted_save_is_cleaned_up_when_the_project_opens() {
    let mut effect = Effect::keyed();
    let saved = effect.save(effect.result_id, FADED).result_id;
    let staging = effect
        .studio
        .folder()
        .join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&staging).unwrap();
    for file in ["pose-1.png", "pose-8.png", "effect.json"] {
        fs::copy(effect.saved_folder(saved).join(file), staging.join(file)).unwrap();
    }
    effect.studio.reopen();
    assert!(!staging.exists());
    effect.open(saved);
}

#[test]
fn a_saved_copy_is_approved_and_packed_in_the_clip_editor() {
    let mut effect = Effect::keyed();
    // So faint that no pixel is solid.
    let faint = VfxRecipe {
        edge_colour: Some(60),
        opacity: 40,
        scale: 100,
    };
    let saved = effect.save(effect.result_id, faint).result_id;
    effect.studio.reopen();
    let expected: Vec<_> = {
        let opened = effect.open(saved);
        (0..8).map(|index| shown(&opened, index)).collect()
    };

    let library = Library::new(&effect.studio.root.path().join("library"));
    let set_aside = |result_id, set_aside| {
        library.save_set_aside(
            &effect.studio.projects,
            SaveSetAsideInput {
                project_id: effect.studio.project_id,
                result_ids: vec![result_id],
                set_aside,
            },
        )
    };
    assert_eq!(set_aside(saved, true).unwrap(), vec![saved]);
    assert!(set_aside(saved, false).unwrap().is_empty());

    let clip = effect.studio.open(effect.target(saved));
    assert_eq!(clip.origin.result_id, saved);
    assert_eq!(clip.edit.frames.len(), 8);
    assert!(clip.edit.frames.iter().all(|frame| frame.duration_ms == 80));
    let name = "Forest Ward, fainter".to_owned();
    let approved = effect.studio.approve(&clip, ApproveAs::Asset { name });
    let listed = effect.studio.list().clips;
    assert_eq!(listed[0].approved_result_ids, [saved]);
    assert_eq!(listed[0].made_from_result_ids, [effect.result_id]);
    for result in [saved, effect.result_id] {
        assert_eq!(
            set_aside(result, true),
            Err(GalleryError::CandidateRequired)
        );
    }
    let (sheet, packed) = effect.studio.sprite_sheet(approved.target, None).unwrap();
    assert_eq!((sheet.width, sheet.height), (8 * 96, 96));
    assert_eq!(cells(&picture(&packed)), expected);
    assert_eq!(effect.requests.load(Ordering::SeqCst), 1);
}

/// A Godot project that got the cleaned effect through the clip's own delivery.
fn delivered(effect: &Effect) -> (PathBuf, Vec<RgbaImage>) {
    let game = effect.studio.root.path().canonicalize().unwrap();
    let game = game.join("game");
    fs::create_dir(&game).unwrap();
    let project = include_bytes!("fixtures/godot-effect/project.godot");
    fs::write(game.join("project.godot"), project).unwrap();
    let cleaned = effect.save(effect.result_id, at_edge(100)).result_id;
    let opened = effect.open(cleaned);
    let frames = (0..8).map(|index| shown(&opened, index)).collect();
    let name = "Forest Ward".to_owned();
    let clip = effect.studio.open(effect.target(cleaned));
    let approved = effect.studio.approve(&clip, ApproveAs::Asset { name });
    let ClipTarget::Asset { asset_id } = approved.target else {
        panic!("an approved effect is an Asset")
    };
    let revision_id = approved.base.revision.unwrap().revision_id;
    let godot = exports::prepare_godot(&effect.studio.projects, effect.studio.project_id).unwrap();
    godot.save_target(&game).unwrap();
    let started = godot
        .start_clip(&StartGodotClipInput {
            project_id: effect.studio.project_id,
            asset_id,
            revision_id,
            replaces: None,
            seen: godot.clip(asset_id, revision_id).unwrap().seen,
            timing: GodotClipTiming::Clip,
        })
        .unwrap();
    godot.advance_clip(started.delivery_id).unwrap();
    let done = godot.advance_clip(started.delivery_id).unwrap();
    assert_eq!(done.status, GodotClipStatus::Delivered);
    (game, frames)
}

#[test]
fn a_cleaned_effect_is_delivered_to_godot_with_every_alpha_level() {
    let effect = stained();
    let (game, frames) = delivered(&effect);
    let folder = game.join("gameartcraft");
    let sheet = picture(&fs::read(folder.join("forest_ward.png")).unwrap());
    assert_eq!(cells(&sheet), frames);
    let animation = fs::read_to_string(folder.join("forest_ward.tres")).unwrap();
    assert_eq!(animation.matches("AtlasTexture\" id=").count(), 8);
}

/// `GAC_VERIFY_GODOT=<Godot 4.8> cargo test --test vfx_edit godot_plays -- --ignored --nocapture`
#[test]
#[ignore = "needs a Godot 4.8 binary"]
fn godot_plays_the_effect_softly_over_snow_and_cave() {
    let godot = std::env::var("GAC_VERIFY_GODOT").unwrap();
    let effect = stained();
    let (game, _) = delivered(&effect);
    let check = include_bytes!("fixtures/godot-effect/check.gd");
    fs::write(game.join("check.gd"), check).unwrap();
    fs::write(game.join("snow.png"), SNOW).unwrap();
    fs::write(game.join("cave.png"), CAVE).unwrap();
    let expected = r#"{"animation": "res://gameartcraft/forest_ward.tres", "picture": "res://gameartcraft/forest_ward.png", "grounds": ["res://snow.png", "res://cave.png"], "frames": 8, "durationMs": 80}"#;
    fs::write(game.join("expected.json"), expected).unwrap();
    let run = |args: &[&str]| {
        let output = Command::new(&godot)
            .arg("--path")
            .arg(&game)
            .args(args)
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout).into_owned();
        let errors = String::from_utf8_lossy(&output.stderr).into_owned();
        (output.status.success(), text, errors)
    };
    let (imported, _, errors) = run(&["--headless", "--import"]);
    assert!(imported, "{errors}");
    let (played, report, errors) = run(&[
        "--position",
        "-10000,-10000",
        "--fixed-fps",
        "240",
        "--script",
        "res://check.gd",
    ]);
    println!("{report}");
    if let Ok(kept) = std::env::var("GAC_VERIFY_EVIDENCE") {
        fs::write(Path::new(&kept).join("report.txt"), &report).unwrap();
        for ground in ["snow", "cave"] {
            let name = format!("{ground}-proof.png");
            fs::copy(game.join(".godot").join(&name), Path::new(&kept).join(name)).unwrap();
        }
    }
    assert!(played, "{errors}");
    assert!(report.contains("\"ok\":true"));
}

#[test]
fn without_parts_a_limit_past_the_guess_recolours_instead_of_greying() {
    let drawn = frames(RAW);
    let edge = Edge::new(KEY, &[], &drawn).unwrap();
    let limit = edge.suggested() + 10;
    let mut recoloured = 0;
    for frame in &drawn {
        let edited = edit_frame(frame, Some(&edge), at_edge(limit));
        assert_eq!(edited.measure.own_colour_lost, 0);
        assert_eq!(edited.measure.transparency_changed, 0);
        recoloured += edited.recoloured.values().sum::<u32>();
        for own in edited.recoloured.keys() {
            assert!(edge.own_colours()[*own].part.is_none());
        }
        // Every pixel the limit reached took a colour that is further away.
        let again = edit_frame(&edited.picture, Some(&edge), at_edge(limit));
        assert!(again.recoloured.is_empty(), "{:?}", again.recoloured);
    }
    assert!(recoloured > 0);
}
