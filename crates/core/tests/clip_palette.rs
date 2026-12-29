use gameartcraft_core::{
    animations::{
        ClipOptions, ClipPlays, ClipPreset, Motion,
        clip_editor::{
            ApplyClipPaletteInput, ApproveAs, ClipAction, ClipDirection, ClipError,
            ClipPaletteDirection, ClipPaletteInput, ClipPaletteRecipe, ClipPaletteTarget,
            ClipTarget, Point,
        },
    },
    characters::{CameraAngle, Facing, ViewIntent, ViewPlan},
    editing::{ColorMask, MaterialPalette, MaterialVariation},
};
use image::{Rgba, RgbaImage};
use serde_json::Value;
use std::{collections::BTreeMap, fs, path::PathBuf};
use uuid::Uuid;

mod support;
use support::*;

fn palette(source_colors: Vec<[u8; 3]>) -> MaterialPalette {
    MaterialPalette {
        material_colors: vec![[3, 100, 120], [8, 200, 210]][..source_colors.len()].to_vec(),
        source_colors,
        material: MaterialVariation {
            material_id: "bronze".into(),
            seed: "42".into(),
        },
        mask: Some(ColorMask {
            x: 0,
            y: 0,
            width: 32,
            height: 64,
        }),
    }
}

#[test]
fn pure_mapping_preserves_rgba_and_uses_one_rotation_for_every_picture() {
    let mut input = palette(vec![[1, 2, 3], [4, 5, 6]]);
    input.mask = Some(ColorMask {
        x: 0,
        y: 0,
        width: 4,
        height: 1,
    });
    let samples = [
        [1, 2, 3, 123],
        [4, 5, 6, 255],
        [1, 2, 3, 0],
        [9, 9, 9, 255],
        [1, 2, 3, 255],
    ];
    let first = RgbaImage::from_fn(5, 1, |x, _| Rgba(samples[x as usize]));
    let second = RgbaImage::from_fn(6, 2, |_, _| Rgba(samples[0]));
    let run = |recipe: &MaterialPalette| recipe.recolor([first.clone(), second.clone()]).unwrap();
    let results = run(&input);
    assert_eq!(results, run(&input));
    input.source_colors.reverse();
    assert_eq!(results, run(&input));
    assert_eq!(results[0].0.get_pixel(0, 0), results[1].0.get_pixel(0, 0));
    assert_eq!(results[0].0.get_pixel(0, 0)[3], 123);
    assert_eq!(results[0].0.get_pixel(1, 0)[3], 255);
    for x in 2..5 {
        assert_eq!(results[0].0.get_pixel(x, 0), first.get_pixel(x, 0));
    }
    assert_eq!(results[0].0.dimensions(), first.dimensions());
    assert_eq!(results[1].0.dimensions(), second.dimensions());
    assert_eq!(results[1].0.get_pixel(0, 1), second.get_pixel(0, 1));
    assert_eq!((results[0].1, results[1].1), (2, 4));
    assert!((0..32).any(|seed| {
        input.material.seed = seed.to_string();
        run(&input) != results
    }));
}

const FACINGS: [Facing; 8] = [
    Facing::N,
    Facing::Ne,
    Facing::E,
    Facing::Se,
    Facing::S,
    Facing::Sw,
    Facing::W,
    Facing::Nw,
];

fn walking(facing: Facing) -> ViewIntent {
    ViewIntent {
        character_asset_id: KNIGHT_ASSET,
        character_name: "Knight".into(),
        facing,
        plan: ViewPlan {
            camera: CameraAngle::Side,
            equipment: vec![],
        },
    }
}

fn walk(facing: Facing) -> Motion {
    Motion::Clip(ClipOptions {
        preset: ClipPreset::Walk,
        name: "Walk".into(),
        frames: 6,
        plays: ClipPlays::Loop,
        view: Some(walking(facing)),
        step: None,
    })
}

fn approve_walks(studio: &Studio) -> (Vec<ClipTarget>, ClipPaletteInput) {
    let mut sources = Vec::new();
    let mut clips = Vec::new();
    for (index, facing) in FACINGS.into_iter().enumerate() {
        let poses = [
            body(20 + index as u32, 53),
            body(22, 51),
            body(23, 49),
            body(24, 47),
        ];
        let view = walking(facing);
        studio.approve_view(&view);
        let source = candidate(studio.generate(walk(facing), &sheet(&poses.map(Some))));
        studio.open(source);
        studio.edit(
            source,
            ClipAction::SetDuration {
                frame: 1,
                duration_ms: 137,
            },
        );
        studio.edit(
            source,
            ClipAction::SetPivot {
                frame: 1,
                pivot: Point { x: 24, y: 54 },
            },
        );
        // The only Frame of the fourth pose. It can be shown again later.
        studio.edit(
            source,
            ClipAction::SetHidden {
                frame: 6,
                hidden: true,
            },
        );
        let edited = studio.edit(
            source,
            ClipAction::SetRootOffset {
                frame: 1,
                root_offset: 3,
            },
        );
        let approved = studio.approve_direction(&edited, &view);
        let ClipTarget::Asset { asset_id } = approved.target else {
            panic!("approved")
        };
        clips.push(ClipPaletteTarget {
            asset_id,
            revision_id: approved.base.revision.unwrap().revision_id,
        });
        sources.push(source);
    }
    let rgb = knight_colour().0[..3].try_into().unwrap();
    (
        sources,
        ClipPaletteInput {
            project_id: studio.project_id,
            clips,
            palette: palette(vec![rgb]),
        },
    )
}

fn revision_folder(studio: &Studio, target: ClipPaletteTarget) -> PathBuf {
    studio
        .folder()
        .join("clips")
        .join(format!("{}.{}", target.asset_id, target.revision_id))
}

fn revision_files(studio: &Studio, target: ClipPaletteTarget) -> BTreeMap<String, Vec<u8>> {
    fs::read_dir(revision_folder(studio, target))
        .unwrap()
        .map(|entry| {
            let entry = entry.unwrap();
            (
                entry.file_name().into_string().unwrap(),
                fs::read(entry.path()).unwrap(),
            )
        })
        .collect()
}

#[test]
fn preview_and_apply_match_eight_directions_and_keep_approved_geometry() {
    let studio = Studio::new();
    let (sources, input) = approve_walks(&studio);
    let editor = studio
        .jobs
        .clip_editor(&studio.projects, studio.project_id)
        .unwrap();
    let saved: Vec<_> = input
        .clips
        .iter()
        .map(|&clip| revision_files(&studio, clip))
        .collect();
    let states: Vec<Value> = saved
        .iter()
        .map(|files| serde_json::from_slice(&files["clip.json"]).unwrap())
        .collect();
    assert!(
        states
            .iter()
            .all(|value| value.get("paletteRecipe").is_none())
    );
    let preview = editor.preview_palette(input.clone()).unwrap();
    assert_eq!(
        preview.pngs,
        editor.preview_palette(input.clone()).unwrap().pngs
    );
    assert_eq!(
        preview
            .directions
            .iter()
            .map(|clip| clip.direction.view.facing)
            .collect::<Vec<_>>(),
        FACINGS
    );
    assert!(
        preview
            .directions
            .iter()
            .all(|clip| clip.pictures.len() == 4)
    );
    assert!(
        preview
            .directions
            .iter()
            .flat_map(|clip| &clip.pictures)
            .all(|picture| picture.changed_pixels > 0)
    );
    for clip in &preview.directions {
        assert_eq!(
            clip.changed_pixels,
            clip.pictures
                .iter()
                .map(|picture| picture.changed_pixels)
                .sum::<u32>()
        );
    }
    assert_eq!(studio.list().clips.len(), 8);
    assert!(
        studio
            .list()
            .clips
            .iter()
            .all(|clip| clip.active.number == 1)
    );

    let request = ApplyClipPaletteInput {
        operation_id: Uuid::new_v4(),
        input: input.clone(),
    };
    let applied = editor.apply_palette(request.clone()).unwrap();
    assert_eq!(applied.len(), 8);
    assert_eq!(editor.apply_palette(request).unwrap(), applied);
    assert_eq!(
        editor.preview_palette(input.clone()).unwrap_err(),
        ClipError::EditStale
    );
    let mut preview_pngs = preview.pngs.iter();
    for ((source, state), before) in input.clips.iter().zip(&states).zip(&saved) {
        assert_eq!(&revision_files(&studio, *source), before);
        let applied = applied
            .iter()
            .find(|clip| clip.asset_id == source.asset_id)
            .unwrap();
        let latest = revision_files(&studio, *applied);
        let version: Value = serde_json::from_slice(&latest["clip.json"]).unwrap();
        assert_eq!(version["number"], 2);
        assert_eq!(state["state"], version["state"]);
        let recipe: ClipPaletteRecipe =
            serde_json::from_value(version["paletteRecipe"].clone()).unwrap();
        assert_eq!(recipe.source_revision_id, source.revision_id);
        assert_eq!(recipe.algorithm_version, 1);
        assert_eq!(recipe.palette, input.palette);
        for (name, old) in before.iter().filter(|(name, _)| name.ends_with(".png")) {
            let new = &latest[name];
            assert_eq!(Some(new), preview_pngs.next());
            let old = image::load_from_memory(old).unwrap().into_rgba8();
            let new = image::load_from_memory(new).unwrap().into_rgba8();
            assert_eq!(old.dimensions(), new.dimensions());
            for (x, y, pixel) in old.enumerate_pixels() {
                let expected = if x < 32 && pixel[3] != 0 {
                    Rgba([3, 100, 120, pixel[3]])
                } else {
                    *pixel
                };
                assert_eq!(*new.get_pixel(x, y), expected);
            }
        }
    }
    assert!(preview_pngs.next().is_none());

    studio.replace_pose(sources[0], 0, body(25, 53));
    let target = ClipTarget::Asset {
        asset_id: input.clips[0].asset_id,
    };
    let opened = studio.try_open(target).unwrap();
    let replacement = &opened.pictures[&opened.document.edit.frames[0].picture];
    let replacement = image::load_from_memory(replacement).unwrap().into_rgba8();
    assert_eq!(*replacement.get_pixel(25, 40), Rgba([3, 100, 120, 255]));
    assert!(replacement.enumerate_pixels().all(|(x, _, pixel)| {
        pixel[3] == 0
            || if x < 32 {
                pixel.0[..3] == [3, 100, 120]
            } else {
                *pixel == knight_colour()
            }
    }));
}

#[test]
fn a_redraw_leaves_the_palette_of_the_earlier_revision_behind() {
    let studio = Studio::new();
    let (_, mut input) = approve_walks(&studio);
    input.clips.truncate(1);
    let target = ClipTarget::Asset {
        asset_id: input.clips[0].asset_id,
    };
    studio
        .jobs
        .clip_editor(&studio.projects, studio.project_id)
        .unwrap()
        .apply_palette(ApplyClipPaletteInput {
            operation_id: Uuid::new_v4(),
            input,
        })
        .unwrap();
    let redrawn = candidate(studio.generate(walk(Facing::N), &sheet(&STILL.map(Some))));
    let approved = studio.approve_direction(&studio.open(redrawn), &walking(Facing::N));
    assert_eq!(approved.target, target);
    assert_eq!(approved.base.revision.unwrap().number, 3);

    // A walk's replacement is aligned to its clip, so the same body gives the
    // same picture unless the earlier recolor is applied to it.
    studio.replace_pose(redrawn, 0, body(25, 53));
    let opened = studio.try_open(target).unwrap().document;
    assert_eq!(opened.edit.frames, opened.base.frames);
}

#[test]
fn a_batch_checks_edits_and_staleness_then_resumes_from_published_revisions() {
    let studio = Studio::new();
    let (_, mut input) = approve_walks(&studio);
    let untouched = input.clips.split_off(3);
    let before: Vec<_> = untouched
        .iter()
        .map(|&clip| revision_files(&studio, clip))
        .collect();
    let editor = studio
        .jobs
        .clip_editor(&studio.projects, studio.project_id)
        .unwrap();
    let request = ApplyClipPaletteInput {
        operation_id: Uuid::new_v4(),
        input: input.clone(),
    };
    let mut stale = request.clone();
    stale.input.clips[1].revision_id = Uuid::new_v4();
    assert_eq!(editor.apply_palette(stale), Err(ClipError::EditStale));
    let mut no_changes = request.clone();
    no_changes.input.palette = palette(vec![[0, 0, 0]]);
    assert!(editor.apply_palette(no_changes).unwrap().is_empty());

    let target = ClipTarget::Asset {
        asset_id: input.clips[2].asset_id,
    };
    let edited = studio.edit(
        target,
        ClipAction::SetDuration {
            frame: 1,
            duration_ms: 231,
        },
    );
    assert_eq!(
        editor.apply_palette(request.clone()),
        Err(ClipError::EditInvalid)
    );
    assert_eq!(studio.open(target).edit, edited.edit);
    assert!(
        studio
            .list()
            .clips
            .iter()
            .all(|clip| clip.active.number == 1)
    );
    let approved = studio.approve(&edited, ApproveAs::Revision);
    input.clips[2].revision_id = approved.base.revision.unwrap().revision_id;
    let request = ApplyClipPaletteInput { input, ..request };

    let applied = editor.apply_palette(request.clone()).unwrap();
    // The durable state of an interruption after only the first publication.
    let first = revision_files(&studio, applied[0]);
    for &clip in &applied[1..] {
        fs::rename(
            revision_folder(&studio, clip),
            studio.root.path().join(clip.revision_id.to_string()),
        )
        .unwrap();
    }
    let mut conflicting = request.clone();
    conflicting.input.palette.material.seed = "7".into();
    assert_eq!(
        editor.apply_palette(conflicting),
        Err(ClipError::EditInvalid)
    );
    let recovered = editor.apply_palette(request.clone()).unwrap();
    assert_eq!(recovered.len(), 3);
    assert_eq!(recovered[0], applied[0]);
    assert_eq!(revision_files(&studio, recovered[0]), first);
    assert_eq!(editor.apply_palette(request).unwrap(), recovered);
    for (clip, bytes) in untouched.into_iter().zip(before) {
        assert_eq!(revision_files(&studio, clip), bytes);
        assert_eq!(
            studio
                .open(ClipTarget::Asset {
                    asset_id: clip.asset_id
                })
                .base
                .revision
                .unwrap()
                .revision_id,
            clip.revision_id
        );
    }
}

#[test]
fn contract_examples_round_trip() {
    fn check<T: serde::Serialize + serde::de::DeserializeOwned>(example: &Value) {
        let typed: T = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(&serde_json::to_value(typed).unwrap(), example);
    }
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/clip-palette.json"
    ))
    .unwrap();
    check::<ClipPaletteInput>(&examples["input"]);
    check::<ApplyClipPaletteInput>(&examples["apply"]);
    check::<ClipPaletteRecipe>(&examples["recipe"]);
    check::<Result<Vec<ClipPaletteDirection>, ClipError>>(&examples["preview"]);
    check::<Result<Vec<ClipPaletteTarget>, ClipError>>(&examples["applied"]);
    check::<Result<Vec<ClipPaletteTarget>, ClipError>>(&examples["stale"]);
    check::<ClipDirection>(&examples["preview"]["Ok"][0]["direction"]);
}
