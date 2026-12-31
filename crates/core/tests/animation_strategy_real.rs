use gameartcraft_core::{
    generation::{GenerationSettings, TargetSize, providers::codex::Connection},
    jobs::{Jobs, SlotStatus, StartJob, UsageLimitStatus},
    projects::Projects,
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

const KNIGHT: &[u8] = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
const KNIGHT_RECORD: &[u8] =
    include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json");
const SHEET: &str = "Make one square 2 by 2 sprite sheet, with four equal logical 64 by 64 cells. Use square hard-edged pixels, aligned grid, and generous transparent padding on every side of each sprite. No labels, grid lines, shadows, or overlap. Reading order: left foot forward contact, passing with left leg planted, right foot forward contact, passing with right leg planted.";
const BASE: &str = "Animate the exact reference knight walking in place, facing the same way as the reference. Keep the red plume, helmet, armor, gold cross shield and sword recognizable and keep the reference palette, proportions and scale. Use a stable root at the horizontal center and a ground line near the bottom. The planted foot touches that line. Keep the full character, sword and plume inside the frame. Real transparent PNG background.";
const SINGLE: &str =
    "Draw just one full pose with margins, centered in a square logical 64 by 64 cell.";
const PHASES: [(&str, &str); 4] = [
    ("left-contact", "Left foot forward contact."),
    ("left-passing", "Passing pose with left leg planted."),
    ("right-contact", "Right foot forward contact."),
    ("right-passing", "Passing pose with right leg planted."),
];

#[test]
#[ignore = "manual App-server diagnosis, without an image request"]
fn animation_strategy_preflight() {
    let executable = PathBuf::from(std::env::var_os("GAC_TEST_CODEX").expect("Select Codex CLI"));
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    eprintln!(
        "Codex {:?}, status {:?}, image generation {:?}, image tool {:?}",
        diagnosis.version,
        diagnosis.status,
        diagnosis.image_generation_capability,
        diagnosis.image_tool_status,
    );
    assert!(
        connection.provider().is_ok(),
        "No eligible App-server session"
    );
}

#[test]
#[ignore = "manual quota-consuming comparison with the approved knight"]
fn capture_animation_strategy() {
    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let executable = PathBuf::from(std::env::var_os("GAC_TEST_CODEX").expect("Select Codex CLI"));
    let output = PathBuf::from(std::env::var_os("GAC_ANIMATION_OUTPUT").expect("Select output"));
    fs::create_dir(&output).expect("Use a fresh output directory");
    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    write_json(
        &output.join("diagnosis.json"),
        &json!({
            "version": diagnosis.version,
            "status": diagnosis.status,
            "imageGenerationCapability": diagnosis.image_generation_capability,
            "imageToolStatus": diagnosis.image_tool_status,
        }),
    );
    connection
        .provider()
        .expect("No eligible App-server session");

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let knight = folder.join("assets/knight");
    let revision_png = knight.join("revision.png");
    let revision_record = knight.join("revision.generation.json");
    fs::create_dir_all(&knight).unwrap();
    fs::write(
        folder.join("gameartcraft.json"),
        include_bytes!("fixtures/approved-knight/gameartcraft.json"),
    )
    .unwrap();
    fs::write(&revision_png, KNIGHT).unwrap();
    fs::write(&revision_record, KNIGHT_RECORD).unwrap();
    let mut projects = Projects::default();
    let project = projects.open(&folder).unwrap();
    let revision = project.generation_records[0]
        .approved_revision
        .as_ref()
        .unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let cases = [
        ("sheet", SHEET, 128),
        (PHASES[0].0, PHASES[0].1, 64),
        (PHASES[1].0, PHASES[1].1, 64),
        (PHASES[2].0, PHASES[2].1, 64),
        (PHASES[3].0, PHASES[3].1, 64),
        ("sheet-replacement", PHASES[1].1, 64),
        ("single-replacement", PHASES[1].1, 64),
    ];
    for (index, (name, direction, size)) in cases.into_iter().enumerate() {
        assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
        let single = if size == 64 { SINGLE } else { "" };
        let job = jobs
            .start(
                &projects,
                StartJob {
                    ui_kit: None,
                    vfx: None,
                    tileset: None,
                    view: None,
                    project_id: project.id,
                    request_id: Uuid::new_v4(),
                    prompt: format!("{BASE} {single} {direction}"),
                    candidate_count: 1,
                    settings: Some(GenerationSettings {
                        target_size: Some(TargetSize {
                            width: size,
                            height: size,
                        }),
                        ..Default::default()
                    }),
                    reference_revision_id: Some(revision.revision_id),
                    references: None,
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
        let deadline = Instant::now() + Duration::from_secs(660);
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
                Instant::now() < deadline,
                "{name}: timed out; do not resend"
            );
            thread::sleep(Duration::from_millis(500));
        };
        let slot = &finished.slots[0];
        let attempt = &slot.attempts[0];
        assert_eq!(journal_count, index + 1);
        assert_eq!(slot.attempts.len(), 1);
        assert_eq!(finished.slots.len(), 1);
        let mut evidence = json!({
            "journalJobCount": journal_count,
            "requestCount": finished.request.candidate_count,
            "attemptCount": slot.attempts.len(),
            "turnBound": attempt.turn_id.is_some(),
            "toolBound": attempt.tool_id.is_some(),
            "terminal": attempt.terminal,
            "slotStatus": slot.status(),
            "referenceSha256": sha(KNIGHT),
        });
        if let Some(candidate) = &attempt.candidate {
            let path = folder.join(&candidate.image_path);
            let bytes = fs::read(&path).unwrap();
            assert_eq!(sha(&bytes), candidate.sha256);
            let record: Value =
                serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                    .unwrap();
            let generation = &record["generation"];
            assert_eq!(generation["jobId"], json!(job.id));
            assert_eq!(generation["attemptId"], json!(attempt.id));
            assert_eq!(generation["turnId"], json!(attempt.turn_id));
            assert_eq!(generation["toolId"], json!(attempt.tool_id));
            assert_eq!(generation["pngStatus"], "verified");
            let reference = &generation["references"];
            assert_eq!(reference[0]["sha256"], sha(KNIGHT));
            assert_eq!(reference[0]["revisionId"], json!(revision.revision_id));
            assert_eq!(generation["sentReferences"], *reference);
            let observed = !generation["observedInputImages"].is_null();
            if observed {
                assert_eq!(generation["usedReferences"], *reference);
            }
            let image = image::load_from_memory(&bytes).unwrap();
            let portable = output.join(format!("{name}.png"));
            image.save(&portable).unwrap();
            let portable_bytes = fs::read(portable).unwrap();
            assert_eq!(image::load_from_memory(&portable_bytes).unwrap(), image);
            assert_eq!(fs::read(path).unwrap(), bytes);
            evidence["sourceSha256"] = json!(candidate.sha256);
            evidence["portableSourceSha256"] = json!(sha(&portable_bytes));
            evidence["sourceSize"] = json!([image.width(), image.height()]);
            evidence["providerObservedReference"] = json!(observed);
        }
        assert_eq!(fs::read(&revision_png).unwrap(), KNIGHT);
        assert_eq!(fs::read(&revision_record).unwrap(), KNIGHT_RECORD);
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
