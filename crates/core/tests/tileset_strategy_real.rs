use gameartcraft_core::{
    assets::{ApprovalInput, ProjectAssetsInput, approve, import_png},
    generation::{ArtType, GenerationSettings, Grid, TargetSize, providers::codex::Connection},
    jobs::{Jobs, SlotStatus, StartJob, UsageLimitStatus},
    projects::Projects,
    tilesets::{GUIDE_GROUND, Ground, SAMPLE_GROUND, render_guide},
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

#[test]
#[ignore = "writes the guide pictures without an image request"]
fn write_guides() {
    let output = PathBuf::from(std::env::var_os("GAC_TILESET_OUTPUT").expect("Select output"));
    fs::create_dir_all(&output).unwrap();
    render_guide(GUIDE_GROUND, 180)
        .save(output.join("guide-7x7.png"))
        .unwrap();
    render_guide(
        Ground::new(&["#####", "#####", "##.##", "#####", "#####"]),
        250,
    )
    .save(output.join("guide-5x5.png"))
    .unwrap();
    render_guide(SAMPLE_GROUND, 128)
        .save(output.join("guide-12x6.png"))
        .unwrap();
}

/// Sends one request per listed case through the product's own import, approval,
/// Job and provider path.
#[test]
#[ignore = "manual quota-consuming tileset capture"]
fn capture_tileset_strategy() {
    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let executable = PathBuf::from(std::env::var_os("GAC_TEST_CODEX").expect("Select Codex CLI"));
    let output = PathBuf::from(std::env::var_os("GAC_TILESET_OUTPUT").expect("Select output"));
    // `[{ "name", "prompt", "guide"?, "artType" }]`
    let cases: Vec<Value> = serde_json::from_slice(
        &fs::read(std::env::var_os("GAC_TILESET_CASES").expect("Select cases")).unwrap(),
    )
    .unwrap();
    fs::create_dir_all(&output).unwrap();
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    connection
        .provider()
        .expect("No eligible App-server session");
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Tileset strategy").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    for (index, case) in cases.iter().enumerate() {
        let name = case["name"].as_str().unwrap();
        assert!(
            !output.join(format!("{name}.json")).exists(),
            "{name} was already sent"
        );
        assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
        let guide = case["guide"].as_str().map(|guide| {
            let path = output.join(guide);
            let imported = import_png(
                &projects,
                ProjectAssetsInput {
                    project_id: project.id,
                },
                &path,
            )
            .unwrap();
            let approval = approve(
                &projects,
                ApprovalInput {
                    project_id: project.id,
                    result_id: imported.result_id,
                    expected_sha256: imported.sha256.clone(),
                    prepared: None,
                    correction_parent: None,
                    name: Some(format!("Guide {name}")),
                    tags: Vec::new(),
                    operation_id: None,
                },
            )
            .unwrap();
            (approval.revision_id, sha(&fs::read(path).unwrap()))
        });
        let prompt = case["prompt"].as_str().unwrap();
        let job = jobs
            .start(
                &projects,
                StartJob {
                    ui_kit: None,
                    vfx: None,
                    tileset: None,
                    references: None,
                    view: None,
                    project_id: project.id,
                    request_id: Uuid::new_v4(),
                    prompt: prompt.into(),
                    candidate_count: 1,
                    // The product still adds its single sprite direction here;
                    // the prompt overrides it.
                    settings: Some(if case["artType"] == "pixelArt" {
                        GenerationSettings {
                            target_size: Some(TargetSize {
                                width: 64,
                                height: 64,
                            }),
                            grid: Grid::None,
                            transparent_background: false,
                            ..Default::default()
                        }
                    } else {
                        GenerationSettings {
                            art_type: ArtType::Hd,
                            target_size: None,
                            grid: Grid::None,
                            transparent_background: false,
                        }
                    }),
                    reference_revision_id: guide.as_ref().map(|guide| guide.0),
                    edit_revision_id: None,
                    motion: None,
                    style_profile_id: None,
                    palette_id: None,
                    palette_lock: false,
                },
                connection.provider().unwrap(),
            )
            .unwrap();
        eprintln!("{name}: product job queued");
        let started = Instant::now();
        let (finished, journal_count) = loop {
            let journal = jobs.list(&projects).unwrap();
            let current = journal.iter().find(|entry| entry.id == job.id).unwrap();
            if !matches!(
                current.slots[0].status(),
                SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
            ) {
                break (current.clone(), journal.len());
            }
            assert!(
                started.elapsed() < Duration::from_secs(660),
                "{name}: timed out; do not resend"
            );
            thread::sleep(Duration::from_millis(500));
        };
        let slot = &finished.slots[0];
        let attempt = &slot.attempts[0];
        assert_eq!((journal_count, slot.attempts.len()), (index + 1, 1));
        let mut evidence = json!({
            "prompt": prompt,
            "artType": case["artType"],
            "guide": case["guide"],
            "guideSha256": guide.as_ref().map(|guide| &guide.1),
            "codexVersion": diagnosis.version,
            "requestCount": finished.request.candidate_count,
            "attemptCount": slot.attempts.len(),
            "turnBound": attempt.turn_id.is_some(),
            "toolBound": attempt.tool_id.is_some(),
            "terminal": attempt.terminal,
            "slotStatus": slot.status(),
            "seconds": started.elapsed().as_secs(),
        });
        if let Some(candidate) = &attempt.candidate {
            let bytes = fs::read(folder.join(&candidate.image_path)).unwrap();
            assert_eq!(sha(&bytes), candidate.sha256);
            let record: Value =
                serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                    .unwrap();
            let sent = &record["generation"]["sentReferences"];
            if let Some((revision, sha256)) = &guide {
                assert_eq!(sent[0]["revisionId"], json!(revision));
                assert_eq!(sent[0]["sha256"], json!(sha256));
            }
            // Re-encoding drops provider metadata and keeps every pixel.
            let image = image::load_from_memory(&bytes).unwrap();
            let portable = output.join(format!("{name}.png"));
            image.save(&portable).unwrap();
            let portable_bytes = fs::read(portable).unwrap();
            assert_eq!(image::load_from_memory(&portable_bytes).unwrap(), image);
            evidence["sourceSha256"] = json!(candidate.sha256);
            evidence["portableSourceSha256"] = json!(sha(&portable_bytes));
            evidence["sourceSize"] = json!([image.width(), image.height()]);
        }
        write_json(&output.join(format!("{name}.json")), &evidence);
        eprintln!("{name}: {evidence}");
        assert_eq!(
            slot.status(),
            SlotStatus::Succeeded,
            "Stop on provider failure"
        );
    }
}

fn write_json(path: &Path, value: &Value) {
    fs::write(path, serde_json::to_vec_pretty(value).unwrap()).unwrap();
}

fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
