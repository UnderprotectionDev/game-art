#![cfg(unix)]

use gameartcraft_core::{
    generation::providers::codex::{Connection, ImageToolStatus},
    jobs::{Jobs, SlotStatus, StartJob},
    projects::Projects,
};
use std::{
    fs,
    os::unix::fs::PermissionsExt,
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

#[test]
fn first_correlated_tool_failure_updates_same_connection_without_an_artifact() {
    let root = tempfile::tempdir().unwrap();
    let executable = root.path().join("codex");
    fs::write(&executable, r#"#!/bin/sh
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}'
read -r line
read -r line
echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line || exit
echo '{"id":4,"result":{"thread":{"id":"thread"}}}'
read -r line
echo '{"id":5,"result":{"turn":{"id":"turn","status":"inProgress"}}}'
echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"wrong-turn","status":"completed","error":null}}}'
echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Image generation tool is unavailable.","codexErrorInfo":null,"additionalDetails":null}}}}'
read -r line
"#).unwrap();
    fs::set_permissions(&executable, fs::Permissions::from_mode(0o755)).unwrap();
    let connection = Connection::default();
    let first = connection.diagnose(Some(&executable)).unwrap();
    assert_eq!(first.image_tool_status, ImageToolStatus::Unknown);
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.start(
        &projects,
        StartJob {
            project_id: projects.current().unwrap().id,
            request_id: Uuid::new_v4(),
            prompt: "Knight".into(),
            candidate_count: 1,
            settings: Some(Default::default()),
        },
        connection.provider().unwrap(),
    )
    .unwrap();
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let jobs = jobs.list(&projects).unwrap();
        let slot = &jobs[0].slots[0];
        if slot.status() == SlotStatus::Failed {
            assert!(slot.attempts[0].candidate.is_none());
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    let observed = connection.current().unwrap();
    assert_eq!(observed.diagnostic_id, first.diagnostic_id);
    assert_eq!(observed.image_tool_status, ImageToolStatus::Unavailable);
    assert!(connection.provider().is_err());
}

/// Explicitly opt in to spending image-generation quota. Each test creates a
/// fresh retained evidence directory; normal CI never executes these tests.
/// GAC_TEST_CODEX=/absolute/path/to/codex GAC_TEST_REAL_GENERATION=1 \
/// cargo test -p gameartcraft-core --test codex_generation real_codex_four_candidates -- --ignored --exact --nocapture
#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_four_candidates() {
    real_acceptance(
        "A tiny game sprite of a knight holding a sword and shield, centered, readable silhouette",
        4,
    );
}

#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_creature() {
    real_acceptance(
        "A small forest creature with moss-covered ears and a friendly expression, isolated game sprite",
        1,
    );
}

#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_npc() {
    real_acceptance(
        "A cheerful village blacksmith NPC wearing a leather apron, isolated game sprite",
        1,
    );
}

fn real_acceptance(prompt: &str, count: u32) {
    use gameartcraft_core::jobs::UsageLimitStatus;
    use serde_json::{Value, json};
    use std::{collections::HashSet, path::Path};

    assert_eq!(
        std::env::var("GAC_TEST_REAL_GENERATION").as_deref(),
        Ok("1")
    );
    let executable =
        std::env::var_os("GAC_TEST_CODEX").expect("Select the installed CLI explicitly");
    let connection = Connection::default();
    let initial = connection.diagnose(Some(Path::new(&executable))).unwrap();
    assert_eq!(initial.image_tool_status, ImageToolStatus::Unknown);
    let provider = connection
        .provider()
        .expect("An eligible ChatGPT session is required");
    // Retain the portable project and matching device journal for inspection.
    let root = tempfile::tempdir().unwrap().keep();
    eprintln!("Acceptance evidence folder: {}", root.display());
    let folder = root.join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Generation acceptance").unwrap();
    let jobs = Jobs::new(&root.join("jobs.sqlite3")).unwrap();
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
                request_id: Uuid::new_v4(),
                prompt: prompt.into(),
                candidate_count: count,
                settings: Some(Default::default()),
            },
            provider,
        )
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(u64::from(count) * 660);
    let finished = loop {
        let saved = jobs.list(&projects).unwrap().remove(0);
        assert_eq!(saved.id, job.id);
        if saved.slots.iter().all(|slot| {
            !matches!(
                slot.status(),
                SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
            )
        }) {
            break saved;
        }
        assert_eq!(
            jobs.usage_limit(),
            UsageLimitStatus::Available,
            "Quota stopped submissions"
        );
        assert!(Instant::now() < deadline, "Acceptance timed out");
        thread::sleep(Duration::from_millis(500));
    };
    assert_eq!(
        connection.current().unwrap().diagnostic_id,
        initial.diagnostic_id
    );
    assert_eq!(
        connection.current().unwrap().image_tool_status,
        ImageToolStatus::Verified
    );
    assert_eq!(finished.slots.len(), count as usize);
    let mut turns = HashSet::new();
    let mut results = HashSet::new();
    let mut sources = HashSet::new();
    for slot in &finished.slots {
        assert_eq!(slot.attempts.len(), 1);
        let attempt = &slot.attempts[0];
        let terminal = attempt
            .terminal
            .expect("Terminal outcome is recorded separately");
        eprintln!(
            "slot {} attempt {} terminal {:?}",
            slot.ordinal, attempt.id, terminal
        );
        assert!(turns.insert(attempt.turn_id.as_ref().expect("Bound turn")));
        let candidate = attempt.candidate.as_ref().expect("Verified PNG");
        assert!(results.insert(candidate.result_id));
        assert!(sources.insert(candidate.source_id));
        let record: Value =
            serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                .unwrap();
        assert_eq!(record["resultId"], json!(candidate.result_id));
        assert_eq!(record["sourceId"], json!(candidate.source_id));
        assert_eq!(record["sha256"], candidate.sha256);
        assert_eq!(record["width"], candidate.width);
        assert_eq!(record["height"], candidate.height);
        assert_eq!(record["targetSize"], json!({"width":32,"height":32}));
        assert_eq!(record["generation"]["jobId"], json!(job.id));
        assert_eq!(record["generation"]["slotId"], json!(slot.id));
        assert_eq!(record["generation"]["attemptId"], json!(attempt.id));
        assert_eq!(record["generation"]["turnId"], json!(attempt.turn_id));
        assert_eq!(record["generation"]["threadId"], json!(attempt.thread_id));
        assert_eq!(record["generation"]["toolId"], json!(attempt.tool_id));
        assert_eq!(record["generation"]["pngStatus"], "verified");
        assert_ne!(record["generation"]["turnStatus"], "pending");
        assert_eq!(record["generation"]["prompt"], prompt);
    }
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    assert_eq!(
        projects.open(&folder).unwrap().generation_records.len(),
        count as usize
    );
    assert_eq!(jobs.list(&projects).unwrap()[0], finished);
}
