#![cfg(unix)]

//! Opt-in paired 14.03 experiment. Only sanitized measurements and PNGs leave
//! the temporary Project; no provider transcript or full journal is exported.
use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{
        self, AlphaProfile, ApplyIntegerScaleInput, ApplyPixelGridInput, BackgroundMethod, GridFit,
        PixelGrid,
    },
    exports,
    generation::{TargetSize, providers::codex::Connection},
    jobs::{Jobs, SlotStatus, StartJob, UsageLimitStatus},
    projects::Projects,
};
use image::{DynamicImage, RgbaImage};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::Path,
    thread,
    time::{Duration, Instant},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn counts(image: &DynamicImage) -> Value {
    let pixels = image.to_rgba16();
    let mut counts = [0_u64; 3];
    for pixel in pixels.pixels() {
        counts[match pixel[3] {
            0 => 0,
            u16::MAX => 2,
            _ => 1,
        }] += 1;
    }
    json!({"width": image.width(), "height": image.height(), "zero": counts[0],
        "partial": counts[1], "opaque": counts[2]})
}

fn save_json(path: &Path, value: &Value) {
    fs::write(path, serde_json::to_vec_pretty(value).unwrap()).unwrap();
}

// Manual fixed canvas sampling (pitch rounded to the supported quarter-pixel
// unit), not a claim that native grid detection is reliable. The actual product grid and integer-scale paths publish the PNGs.
fn deliver(
    projects: &Projects,
    folder: &Path,
    output: &Path,
    label: &str,
    image: &DynamicImage,
) -> RgbaImage {
    let project_id = projects.current().unwrap().id;
    let scope = ProjectAssetsInput { project_id };
    let intermediate = output.join(format!("{label}-working.png"));
    image.save(&intermediate).unwrap();
    let source = assets::import_png(projects, scope, &intermediate).unwrap();
    fs::remove_file(intermediate).unwrap();
    let grid = editing::apply_pixel_grid(
        projects,
        ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id,
            result_id: source.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: Some(PixelGrid {
                pitch_x: (f64::from(image.width()) / 8.0).round().max(4.0) / 4.0,
                pitch_y: (f64::from(image.height()) / 8.0).round().max(4.0) / 4.0,
                phase_x: 0.0,
                phase_y: 0.0,
            }),
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        },
    )
    .unwrap();
    let preview = output.join(format!("{label}-32.png"));
    fs::copy(folder.join(&grid.candidate.image_path), &preview).unwrap();
    let pixels = image::open(&preview).unwrap().into_rgba8();
    assert_eq!(pixels.dimensions(), (32, 32));
    let scaled = editing::apply_integer_scale(
        projects,
        ApplyIntegerScaleInput {
            project_id,
            result_id: grid.candidate.result_id,
            factor: 2,
        },
    )
    .unwrap();
    let delivery = output.join(format!("{label}-64.png"));
    fs::copy(folder.join(&scaled.candidate.image_path), &delivery).unwrap();
    let inspected = exports::inspect_png(projects, scope, &delivery).unwrap();
    assert_eq!(
        (inspected.dimensions.width, inspected.dimensions.height),
        (64, 64)
    );
    let decoded = image::load_from_memory(&inspected.png)
        .unwrap()
        .into_rgba8();
    for (x, y, pixel) in decoded.enumerate_pixels() {
        assert_eq!(pixel, pixels.get_pixel(x / 2, y / 2));
    }
    pixels
}

fn process(
    projects: &Projects,
    folder: &Path,
    output: &Path,
    source: &DynamicImage,
    soft: bool,
) -> Value {
    let token = CancellationToken::new();
    // Both profiles keep native alpha before applying a cutoff.
    let single = editing::prepare_background(
        source,
        BackgroundMethod::NativeAlpha,
        AlphaProfile::SingleObject,
        &token,
    );
    let mut report = json!({"sourceAlpha": counts(source),
        "singleObject": single.as_ref().err().map_or("accepted".into(), |e| format!("{e:?}"))});
    let pre = match editing::prepare_background(
        source,
        BackgroundMethod::NativeAlpha,
        AlphaProfile::PreserveGradients,
        &token,
    ) {
        Ok(pre) => pre,
        Err(error) => {
            report["native"] = json!(format!("{error:?}"));
            return report;
        }
    };
    assert_eq!(pre.to_rgba16(), source.to_rgba16());
    let pre_path = output.join("pre.png");
    pre.save(&pre_path).unwrap();
    let pre_bytes = fs::read(&pre_path).unwrap();
    let gradual = editing::apply_alpha_threshold(
        &image::open(&pre_path).unwrap(),
        None,
        AlphaProfile::PreserveGradients,
        &token,
    )
    .unwrap();
    assert_eq!(gradual.to_rgba16(), pre.to_rgba16());
    let target = deliver(projects, folder, output, "gradual", &gradual);
    report["gradual32"] = counts(&DynamicImage::ImageRgba8(target));
    for (label, cutoff) in [("gradualLowCutoff", 32), ("gradualHighCutoff", 128)] {
        let refusal = editing::apply_alpha_threshold(
            &pre,
            Some(cutoff),
            AlphaProfile::PreserveGradients,
            &token,
        )
        .unwrap_err();
        report[label] = json!(format!("{refusal:?}"));
    }
    if !soft {
        let mut low = None;
        for (label, cutoff) in [("low", 32), ("high", 128), ("restored", 32)] {
            match editing::apply_alpha_threshold(
                &image::open(&pre_path).unwrap(),
                Some(cutoff),
                AlphaProfile::SingleObject,
                &token,
            ) {
                Ok(image) => {
                    let target = deliver(projects, folder, output, label, &image);
                    report[label] = counts(&DynamicImage::ImageRgba8(target.clone()));
                    if label == "low" {
                        low = Some(target);
                    } else if label == "restored" {
                        assert_eq!(low.as_ref(), Some(&target));
                    }
                }
                Err(error) => {
                    report[label] = json!(format!("{error:?}"));
                }
            }
        }
    }
    assert_eq!(fs::read(&pre_path).unwrap(), pre_bytes);
    report
}

/// Requires one unused output directory, a selected CLI and explicit quota
/// opt-in. Sequential requests stop at the first provider or quota failure.
#[test]
#[ignore = "manual quota-consuming acceptance; exactly three paired reference requests"]
fn real_background_pairs() {
    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let executable = std::env::var_os("GAC_TEST_CODEX").expect("select CLI");
    let output =
        std::env::var_os("GAC_BACKGROUND_REAL_OUTPUT").expect("select new output directory");
    let output = Path::new(&output);
    fs::create_dir(output).unwrap();
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(Path::new(&executable))).unwrap();
    save_json(
        &output.join("diagnosis.json"),
        &json!({
            "version": diagnosis.version, "status": diagnosis.status,
            "imageGenerationCapability": diagnosis.image_generation_capability,
            "imageToolStatus": diagnosis.image_tool_status
        }),
    );
    eprintln!(
        "Diagnosis: {:?}; capability: {:?}",
        diagnosis.status, diagnosis.image_generation_capability
    );
    connection
        .provider()
        .expect("No eligible existing session; no image requests made");

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects
        .create(&folder, "Background paired acceptance")
        .unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let fixtures =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/background-transparency");
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let start = match std::env::var("GAC_BACKGROUND_REAL_START_AT").as_deref() {
        Ok("gradient") => 1,
        Ok("potion") => 2,
        Ok("knight") | Err(std::env::VarError::NotPresent) => 0,
        _ => panic!("Select knight, gradient, or potion"),
    };
    for (index, (name, input, soft)) in [
        ("knight", "knight-composited.png", false),
        ("gradient", "gradient-background.png", false),
        ("potion", "potion-composited.png", true),
    ]
    .into_iter()
    .skip(start)
    .enumerate()
    {
        assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
        let case = output.join(name);
        fs::create_dir(&case).unwrap();
        let reference_path = fixtures.join(input);
        let reference_bytes = fs::read(&reference_path).unwrap();
        let imported = assets::import_png(&projects, scope, &reference_path).unwrap();
        let approved = assets::approve(
            &projects,
            ApprovalInput {
                project_id: project.id,
                result_id: imported.result_id,
                expected_sha256: imported.sha256.clone(),
                prepared: None,
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap();
        assert_eq!(approved.revision.sha256, imported.sha256);
        assert_eq!(
            fs::read(folder.join(&approved.revision.image_path)).unwrap(),
            reference_bytes
        );
        let request_id = Uuid::new_v4();
        let job = jobs.start(&projects, StartJob {
            project_id: project.id, request_id,
            prompt: if soft {
                "Isolate the exact reference potion, retaining its translucent soft edges and glow. Remove only the background; use real PNG alpha."
            } else {
                "Remove only the reference image background, preserving shape, colors and tiny pixel details including any thin tip. Use real PNG alpha."
            }.into(),
            candidate_count: 1, settings: Some(Default::default()),
            reference_revision_id: Some(approved.revision_id),
            references: None,
            edit_revision_id: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            motion: None,
            style_profile_id: None, palette_id: None, palette_lock: false,
        }, connection.provider().unwrap()).unwrap();
        eprintln!("{name}: one job submitted");
        let deadline = Instant::now() + Duration::from_secs(660);
        let (finished, journal_count) = loop {
            let journal = jobs.list(&projects).unwrap();
            let saved = journal.iter().find(|record| record.id == job.id).unwrap();
            let status = saved.slots[0].status();
            if !matches!(
                status,
                SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
            ) {
                break (saved.clone(), journal.len());
            }
            assert!(
                Instant::now() < deadline,
                "Acceptance timed out; no retries"
            );
            thread::sleep(Duration::from_millis(500));
        };
        let slot = &finished.slots[0];
        let attempt = &slot.attempts[0];
        let mut report = json!({
            "referenceFixture": input, "referenceSha256": sha(&reference_bytes),
            "jobCount": journal_count, "requestCount": finished.request.candidate_count,
            "attemptCount": slot.attempts.len(), "turnBound": attempt.turn_id.is_some(),
            "toolBound": attempt.tool_id.is_some(), "terminal": attempt.terminal,
            "slotStatus": slot.status(), "referenceSent": false
        });
        assert_eq!(journal_count, index + 1);
        assert_eq!(finished.request.request_id, request_id);
        assert_eq!(finished.slots.len(), 1);
        assert_eq!(slot.attempts.len(), 1);
        if let Some(candidate) = &attempt.candidate {
            let source_path = folder.join(&candidate.image_path);
            let source_bytes = fs::read(&source_path).unwrap();
            assert_eq!(sha(&source_bytes), candidate.sha256);
            let record: Value =
                serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                    .unwrap();
            assert_eq!(record["generation"]["jobId"], json!(job.id));
            assert_eq!(record["generation"]["attemptId"], json!(attempt.id));
            assert_eq!(record["generation"]["turnId"], json!(attempt.turn_id));
            assert_eq!(record["generation"]["toolId"], json!(attempt.tool_id));
            assert_eq!(record["generation"]["pngStatus"], "verified");
            assert_eq!(
                record["generation"]["references"][0]["sha256"],
                approved.revision.sha256
            );
            assert_eq!(
                record["generation"]["sentReferences"],
                record["generation"]["references"]
            );
            report["referenceSent"] = json!(true);
            report["sourceSha256"] = json!(candidate.sha256);
            report["providerObservedReference"] = json!(
                !record["generation"]["usedReferences"]
                    .as_array()
                    .is_none_or(Vec::is_empty)
            );
            let source = image::load_from_memory(&source_bytes).unwrap();
            // Re-encode only decoded pixels, excluding any optional provider metadata.
            source.save(case.join("source.png")).unwrap();
            let portable = fs::read(case.join("source.png")).unwrap();
            assert_eq!(image::load_from_memory(&portable).unwrap(), source);
            report["portableSourceSha256"] = json!(sha(&portable));
            report["sourceAlpha"] = counts(&source);
            save_json(&case.join("evidence.json"), &report);
            report["processing"] = process(&projects, &folder, &case, &source, soft);
            assert_eq!(fs::read(source_path).unwrap(), source_bytes);
            assert_eq!(fs::read(reference_path).unwrap(), reference_bytes);
        }
        assert_eq!(jobs.list(&projects).unwrap().len(), journal_count);
        report["jobCountAfterLocalProcessing"] = json!(journal_count);
        save_json(&case.join("evidence.json"), &report);
        eprintln!("{name}: {:?}; journal jobs {journal_count}", slot.status());
        assert_eq!(
            slot.status(),
            SlotStatus::Succeeded,
            "Provider/terminal failure; stop without retry"
        );
        assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
    }
}

/// Offline replay after a provider PNG was captured. No provider or session
/// diagnostics are invoked; this can recover a local preparation error
/// without spending another request.
#[test]
#[ignore = "explicit offline evidence replay; no AI requests"]
fn replay_captured_background() {
    let input = std::env::var_os("GAC_BACKGROUND_CAPTURED_CASE").expect("select case directory");
    let input = Path::new(&input);
    let source_path = input.join("source.png");
    let bytes = fs::read(&source_path).unwrap();
    let source = image::load_from_memory(&bytes).unwrap();
    let mut report: Value =
        serde_json::from_slice(&fs::read(input.join("evidence.json")).unwrap()).unwrap();
    assert_eq!(report["portableSourceSha256"], sha(&bytes));
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("replay");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects
        .create(&folder, "Background offline replay")
        .unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    let imported = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: projects.current().unwrap().id,
        },
        &source_path,
    )
    .unwrap();
    assert_eq!(imported.sha256, sha(&bytes));
    let soft = report["referenceFixture"] == "potion-composited.png";
    report["processing"] = process(&projects, &folder, input, &source, soft);
    assert_eq!(fs::read(source_path).unwrap(), bytes);
    assert_eq!(fs::read(folder.join(imported.image_path)).unwrap(), bytes);
    assert!(jobs.list(&projects).unwrap().is_empty());
    report["offlineReplayJobCount"] = json!(0);
    save_json(&input.join("evidence.json"), &report);
}

// Limited, reproducible color comparison, not automatic semantic attribution.
fn visible_key_counts(image: &RgbaImage, key: [u8; 3]) -> (usize, usize) {
    let visible = image.pixels().filter(|pixel| pixel[3] != 0);
    let near_key = visible
        .clone()
        .filter(|pixel| (0..3).all(|i| pixel[i].abs_diff(key[i]) <= 16))
        .count();
    let green = visible
        .filter(|pixel| {
            u16::from(pixel[1]) > u16::from(pixel[0]) + 20
                && u16::from(pixel[1]) > u16::from(pixel[2]) + 20
        })
        .count();
    (near_key, green)
}

/// Reproduce the local analysis of captured provider pixels, without a
/// provider, changing journal records, or requiring an authorized session.
#[test]
fn captured_background_evidence_replays_without_ai() {
    let fixtures =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/background-transparency/real");
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Captured backgrounds").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let scope = ProjectAssetsInput {
        project_id: projects.current().unwrap().id,
    };
    let mut sources = Vec::new();
    for name in ["knight", "gradient", "potion"] {
        let expected = fixtures.join(name);
        let report: Value =
            serde_json::from_slice(&fs::read(expected.join("evidence.json")).unwrap()).unwrap();
        let reference = fixtures
            .parent()
            .unwrap()
            .join(report["referenceFixture"].as_str().unwrap());
        assert_eq!(
            report["referenceSha256"],
            sha(&fs::read(reference).unwrap())
        );
        let source_path = expected.join("source.png");
        let source_bytes = fs::read(&source_path).unwrap();
        let imported = assets::import_png(&projects, scope, &source_path).unwrap();
        assert_eq!(imported.sha256, sha(&source_bytes));
        assert_eq!(report["portableSourceSha256"], sha(&source_bytes));
        let source = image::load_from_memory(&source_bytes).unwrap();
        let output = root.path().join(name);
        fs::create_dir(&output).unwrap();
        let processing = process(&projects, &folder, &output, &source, true);
        for field in [
            "sourceAlpha",
            "gradual32",
            "gradualHighCutoff",
            "gradualLowCutoff",
        ] {
            assert_eq!(
                processing[field], report["processing"][field],
                "{name}: {field}"
            );
        }
        assert_eq!(processing["singleObject"], "accepted", "{name}");
        if name != "potion" {
            // Verify cutoffs on the captured image at its actual resolution.
            let source_rgba = source.to_rgba16();
            let token = CancellationToken::new();
            let cutoff = |level| {
                editing::apply_alpha_threshold(
                    &source,
                    Some(level),
                    AlphaProfile::SingleObject,
                    &token,
                )
                .unwrap()
                .to_rgba16()
            };
            let low = cutoff(32);
            let high = cutoff(128);
            assert_eq!(low, cutoff(32));
            for ((before, after_low), after_high) in
                source_rgba.pixels().zip(low.pixels()).zip(high.pixels())
            {
                assert_eq!(&before.0[..3], &after_low.0[..3]);
                assert_eq!(&before.0[..3], &after_high.0[..3]);
                assert_eq!(
                    after_low[3],
                    if before[3] >= 32 * 257 { u16::MAX } else { 0 }
                );
                assert_eq!(
                    after_high[3],
                    if before[3] >= 128 * 257 { u16::MAX } else { 0 }
                );
            }
        }
        let (key, expected_green, local) = match name {
            "knight" => ([30, 210, 80], 0, Some(("knight-composited-low-32.png", 2))),
            "gradient" => (
                [40, 120, 160],
                0,
                Some(("gradient-background-low-32.png", 0)),
            ),
            "potion" => ([30, 210, 80], 1, None),
            _ => unreachable!(),
        };
        assert_eq!(
            visible_key_counts(
                &image::open(output.join("gradual-32.png"))
                    .unwrap()
                    .into_rgba8(),
                key
            ),
            (0, expected_green)
        );
        if let Some((local, green)) = local {
            let local = fixtures.parent().unwrap().join("calibration").join(local);
            assert_eq!(
                visible_key_counts(&image::open(local).unwrap().into_rgba8(), key),
                (0, green)
            );
        }
        for file in ["pre.png", "gradual-32.png", "gradual-64.png"] {
            assert_eq!(
                image::open(output.join(file)).unwrap(),
                image::open(expected.join(file)).unwrap()
            );
        }
        assert_eq!(fs::read(&source_path).unwrap(), source_bytes);
        let project_source = folder.join(imported.image_path);
        assert_eq!(fs::read(&project_source).unwrap(), source_bytes);
        sources.push((project_source, source_bytes));
        assert!(jobs.list(&projects).unwrap().is_empty());
    }
    projects.close();
    projects.open(&folder).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    for (path, bytes) in sources {
        assert_eq!(fs::read(path).unwrap(), bytes);
    }
}
