use gameartcraft_core::{
    assets::{ProjectAssetsInput, import_png},
    editing::{PaletteRemapInput, preview_palette_remap},
    jobs::Jobs,
    projects::Projects,
    styles::{SavePaletteInput, save_palette},
};
use image::{RgbaImage, imageops};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeSet,
    fs,
    path::{Path, PathBuf},
};

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const PHASES: [&str; 4] = [
    "left-contact",
    "left-passing",
    "right-contact",
    "right-passing",
];

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[test]
fn captured_sheet_replays_as_four_64_pixel_poses() {
    let folder = evidence_folder();
    let sheet = load_captured(&folder, "sheet");
    assert_eq!(sheet.dimensions(), (1254, 1254));
    let poses = sheet_poses(&sheet);
    for (index, pose) in poses.iter().enumerate() {
        assert_eq!(pose.dimensions(), (64, 64));
        assert!(!touches_edge(pose), "A sprite reaches its cell boundary");
        assert!(poses[..index].iter().all(|earlier| earlier != pose));
    }
}

#[test]
fn captured_paths_replay_with_one_palette_and_isolated_replacement() {
    let evidence = evidence_folder();
    let sheet = sheet_poses(&load_captured(&evidence, "sheet"));
    let singles = PHASES.map(|phase| resize_pose(&load_captured(&evidence, phase)));
    let reference = image::load_from_memory(KNIGHT).unwrap().to_rgba8();
    let reference_colors = colors(&reference);
    assert_eq!(reference_colors.len(), 8);
    let temp = tempfile::tempdir().unwrap();
    let project_path = temp.path().join("project");
    fs::create_dir(&project_path).unwrap();
    let mut projects = Projects::default();
    let project = projects
        .create(&project_path, "Animation strategy replay")
        .unwrap();
    let jobs = Jobs::new(&temp.path().join("jobs.sqlite3")).unwrap();
    let palette = save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Approved knight".into(),
            colors: reference_colors
                .iter()
                .map(|[r, g, b]| format!("#{r:02x}{g:02x}{b:02x}"))
                .collect(),
        },
    )
    .unwrap();
    let mut previews = RgbaImage::new(5 * 64, 4 * 64);
    let mut playback = RgbaImage::new(8 * 64, 2 * 64);
    let mut comparison = serde_json::Map::new();
    let mut head_preview = RgbaImage::new(4 * 64, 2 * 64);

    for (row, (path, poses)) in [("sheet", sheet), ("single", singles)]
        .into_iter()
        .enumerate()
    {
        let replacement = resize_pose(&load_captured(&evidence, &format!("{path}-replacement")));
        let mut mapped = Vec::new();
        let mut measurements = Vec::new();
        for (index, pose) in poses.iter().chain([&replacement]).enumerate() {
            let scratch = temp.path().join(format!("{path}-{index}.png"));
            pose.save(&scratch).unwrap();
            let input = import_png(
                &projects,
                ProjectAssetsInput {
                    project_id: project.id,
                },
                &scratch,
            )
            .unwrap();
            let preview = preview_palette_remap(
                &projects,
                PaletteRemapInput {
                    project_id: project.id,
                    result_id: input.result_id,
                    palette_id: palette.id,
                },
            )
            .unwrap();
            let remapped = image::load_from_memory(&preview.after_png)
                .unwrap()
                .to_rgba8();
            assert!(colors(&remapped).is_subset(&reference_colors));
            assert!(
                pose.pixels()
                    .zip(remapped.pixels())
                    .all(|(before, after)| before[3] == after[3])
            );
            imageops::replace(&mut previews, pose, (index * 64) as i64, (row * 128) as i64);
            imageops::replace(
                &mut previews,
                &remapped,
                (index * 64) as i64,
                (row * 128 + 64) as i64,
            );
            let raw_colors = colors(pose);
            let alpha_counts = pose.pixels().fold([0, 0, 0], |mut counts, pixel| {
                let bucket = match pixel[3] {
                    0 => 0,
                    255 => 2,
                    _ => 1,
                };
                counts[bucket] += 1;
                counts
            });
            measurements.push(json!({
                "boundsInclusive": bounds(pose),
                "alphaZeroPartialOpaque": alpha_counts,
                "touchesEdge": touches_edge(pose),
                "sourceColors": raw_colors.len(),
                "colorsOutsideApprovedPalette": raw_colors.difference(&reference_colors).count(),
                "paletteColorsAfterRemap": colors(&remapped).len(),
            }));
            mapped.push(remapped);
        }
        let replacement = mapped.pop().unwrap();
        let fit = if path == "sheet" {
            ([23, 4], [25, 24], [25, 19])
        } else {
            ([22, 3], [21, 27], [24, 20])
        };
        let (head_position, scaled_size, inner_position) = fit;
        let head = imageops::crop_imm(&reference, 11, 1, 11, 14).to_image();
        let visor = imageops::crop_imm(&reference, 12, 8, 8, 5).to_image();
        let canonical_head = imageops::resize(&head, 22, 28, imageops::FilterType::Nearest);
        let scaled_head = imageops::resize(
            &head,
            scaled_size[0],
            scaled_size[1],
            imageops::FilterType::Nearest,
        );
        let canonical_visor = imageops::resize(&visor, 16, 10, imageops::FilterType::Nearest);
        let original = &mapped[0];
        imageops::replace(&mut head_preview, original, 0, (64 * row) as i64);
        let mut lock_trials = serde_json::Map::new();
        for (column, (profile, mask, origin)) in [
            ("full", canonical_head, head_position),
            ("scaled", scaled_head, head_position),
            ("partial", canonical_visor, inner_position),
        ]
        .into_iter()
        .enumerate()
        {
            let (preview, measurements) = head_lock_trial(original, &mask, origin);
            imageops::replace(
                &mut head_preview,
                &preview,
                (64 * (column + 1)) as i64,
                (64 * row) as i64,
            );
            lock_trials.insert(profile.into(), measurements);
        }
        let mut replaced = mapped.clone();
        replaced[1] = replacement;
        let delta = mapped
            .iter()
            .zip(&replaced)
            .map(|(a, b)| different_pixels(a, b))
            .collect::<Vec<_>>();
        assert_eq!(
            delta
                .iter()
                .enumerate()
                .filter(|(_, count)| **count > 0)
                .map(|(position, _)| position)
                .collect::<Vec<_>>(),
            [1]
        );
        for (cell, pose) in mapped.iter().flat_map(|pose| [pose, pose]).enumerate() {
            imageops::replace(&mut playback, pose, (64 * cell) as i64, (row * 64) as i64);
        }
        comparison.insert(path.into(), json!({
            "measurements": measurements,
            "sourceKeyposes": mapped.len(),
            "playbackCells": mapped.len() * 2,
            "loopRgbaDifference": different_pixels(&mapped[3], &mapped[0]),
            "loopSilhouetteDifference": silhouette_difference(&mapped[3], &mapped[0]),
            "loopGroundLastMinusFirst": i64::from(bounds(&mapped[3])[3]) - i64::from(bounds(&mapped[0])[3]),
            "adjacentRgbaDifferences": mapped.windows(2).map(|pair| different_pixels(&pair[0], &pair[1])).collect::<Vec<_>>(),
            "replacementRgbaDifferences": delta,
            "headLockTrials": lock_trials,
        }));
    }
    assert!(
        jobs.list(&projects).unwrap().is_empty(),
        "Offline replay must add no jobs"
    );
    let images = [
        (
            "comparison.png",
            imageops::resize(&previews, 5 * 256, 4 * 256, imageops::FilterType::Nearest),
        ),
        ("playback-64.png", playback),
        (
            "head-lock-trials.png",
            imageops::resize(
                &head_preview,
                4 * 256,
                2 * 256,
                imageops::FilterType::Nearest,
            ),
        ),
    ];
    let comparison = Value::Object(comparison);
    if let Some(path) = std::env::var_os("GAC_ANIMATION_REPLAY_OUTPUT") {
        let output = PathBuf::from(path);
        fs::create_dir_all(&output).unwrap();
        for (name, image) in images {
            image.save(output.join(name)).unwrap();
        }
        fs::write(
            output.join("comparison.json"),
            serde_json::to_vec_pretty(&comparison).unwrap(),
        )
        .unwrap();
    } else if std::env::var_os("GAC_ANIMATION_REPLAY_INPUT").is_none() {
        for (name, image) in images {
            assert_eq!(image::open(evidence.join(name)).unwrap().to_rgba8(), image);
        }
        let saved: Value =
            serde_json::from_slice(&fs::read(evidence.join("comparison.json")).unwrap()).unwrap();
        assert_eq!(saved, comparison);
    }
}

fn head_lock_trial(
    original: &RgbaImage,
    mask: &RgbaImage,
    [left, top]: [u32; 2],
) -> (RgbaImage, Value) {
    let mut preview = original.clone();
    let mut covered = 0;
    let mut outside = 0;
    for (x, y, pixel) in mask.enumerate_pixels().filter(|(_, _, px)| px[3] > 0) {
        if original.get_pixel(left + x, top + y)[3] >= 128 {
            covered += 1;
        } else {
            outside += 1;
        }
        preview.put_pixel(left + x, top + y, *pixel);
    }
    let changed = different_pixels(original, &preview);
    let position = [left, top];
    for (x, y, pixel) in preview.enumerate_pixels() {
        let mask_pixel = x
            .checked_sub(left)
            .zip(y.checked_sub(top))
            .and_then(|(dx, dy)| mask.get_pixel_checked(dx, dy))
            .filter(|px| px[3] > 0);
        assert_eq!(
            pixel,
            mask_pixel.unwrap_or_else(|| original.get_pixel(x, y))
        );
    }
    (
        preview,
        json!({
            "origin": position,
            "maskSize": [mask.width(), mask.height()],
            "coveredForegroundPixels": covered,
            "maskPixelsOutsideForeground": outside,
            "rgbaChanged": changed,
            "requiresManualReview": true,
        }),
    )
}

fn bounds(image: &RgbaImage) -> [u32; 4] {
    let mut visible = image
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] >= 128);
    let (x, y, _) = visible.next().expect("Expected a visible pose");
    visible.fold([x, y, x, y], |[left, top, right, bottom], (x, y, _)| {
        [left.min(x), top.min(y), right.max(x), bottom.max(y)]
    })
}

fn colors(image: &RgbaImage) -> BTreeSet<[u8; 3]> {
    image
        .pixels()
        .filter(|pixel| pixel[3] > 0)
        .map(|p| [p[0], p[1], p[2]])
        .collect()
}

fn different_pixels(a: &RgbaImage, b: &RgbaImage) -> usize {
    a.pixels().zip(b.pixels()).filter(|(a, b)| a != b).count()
}

fn silhouette_difference(a: &RgbaImage, b: &RgbaImage) -> usize {
    a.pixels()
        .zip(b.pixels())
        .filter(|(a, b)| (a[3] >= 128) != (b[3] >= 128))
        .count()
}

fn evidence_folder() -> PathBuf {
    std::env::var_os("GAC_ANIMATION_REPLAY_INPUT").map_or_else(
        || Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/animation-strategy"),
        PathBuf::from,
    )
}

fn load_captured(folder: &Path, name: &str) -> RgbaImage {
    let bytes = fs::read(folder.join(format!("{name}.png"))).unwrap();
    let summary: Value =
        serde_json::from_slice(&fs::read(folder.join(format!("{name}.json"))).unwrap()).unwrap();
    assert_eq!(summary["portableSourceSha256"], sha(&bytes));
    assert_eq!(summary["referenceSha256"], sha(KNIGHT));
    assert_eq!(summary["slotStatus"], "succeeded");
    assert_eq!(summary["terminal"], "completed");
    assert_eq!(summary["requestCount"], 1);
    assert_eq!(summary["attemptCount"], 1);
    assert_eq!(summary["turnBound"], true);
    assert_eq!(summary["toolBound"], true);
    image::load_from_memory(&bytes).unwrap().to_rgba8()
}

fn sheet_poses(sheet: &RgbaImage) -> [RgbaImage; 4] {
    assert_eq!(sheet.width() % 2, 0);
    assert_eq!(sheet.height() % 2, 0);
    let width = sheet.width() / 2;
    let height = sheet.height() / 2;
    std::array::from_fn(|index| {
        let x = (index as u32 % 2) * width;
        let y = (index as u32 / 2) * height;
        let cell = imageops::crop_imm(sheet, x, y, width, height).to_image();
        assert!(
            !touches_edge(&cell),
            "Source pose touches its cell boundary"
        );
        resize_pose(&cell)
    })
}

fn resize_pose(image: &RgbaImage) -> RgbaImage {
    imageops::resize(image, 64, 64, imageops::FilterType::Nearest)
}

fn touches_edge(image: &RgbaImage) -> bool {
    image.enumerate_pixels().any(|(x, y, pixel)| {
        pixel[3] >= 128 && (x == 0 || x + 1 == image.width() || y == 0 || y + 1 == image.height())
    })
}
