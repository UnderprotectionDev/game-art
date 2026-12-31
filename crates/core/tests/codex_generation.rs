#![cfg(unix)]

use gameartcraft_core::{
    generation::providers::codex::{Connection, DiagnosisStatus, ImageToolStatus},
    jobs::{Jobs, SlotStatus, StartJob},
    projects::Projects,
};
use serde_json::{Value, json};
use std::{
    fs,
    os::unix::fs::symlink,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

fn fake_codex(folder: &Path, body: &str) -> PathBuf {
    let executable = folder.join("codex");
    fs::write(executable.with_extension("body"), body).unwrap();
    // Keep writable fixture data off the executable inode during parallel tests.
    symlink(
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
        &executable,
    )
    .unwrap();
    executable
}

#[test]
fn first_correlated_tool_failure_updates_same_connection_without_an_artifact() {
    check_image_tool_scope("[]", "disabled", ImageToolStatus::Unavailable);
}

#[test]
fn enabled_mcp_server_prevents_turn_submission() {
    check_image_tool_scope("[]", "failed", ImageToolStatus::Unknown);
}

#[test]
fn unconfirmed_environment_scope_prevents_turn_submission() {
    check_image_tool_scope("null", "disabled", ImageToolStatus::Unknown);
}

fn check_image_tool_scope(
    environments: &str,
    mcp_status: &str,
    expected_tool_status: ImageToolStatus,
) {
    let root = tempfile::tempdir().unwrap();
    let executable = fake_codex(
        root.path(),
        r#"if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
printf '%s\n' "$line" > "$0.initialize"
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}'
read -r line
read -r line
echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line || exit
echo '{"id":4,"result":{"config":{"mcp_servers":{"local-files":{"command":"fixture"},"remote-tools":{"url":"https://fixture.example"}}}}}'
read -r line || exit
printf '%s\n' "$line" > "$0.thread"
printf '{"id":5,"result":{"thread":{"id":"thread","environments":%s}}}\n' "$(cat "$0.environments")"
read -r line || exit
printf '%s\n' "$line" > "$0.scope-check"
printf '{"id":6,"result":{"data":[{"name":"local-files","runtimeStatus":"%s"}],"nextCursor":null}}\n' "$(cat "$0.mcp-status")"
read -r line || exit
printf '%s\n' "$line" > "$0.turn"
echo '{"id":7,"result":{"turn":{"id":"turn","status":"inProgress"}}}'
echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"wrong-turn","status":"completed","error":null}}}'
echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Image generation tool is unavailable.","codexErrorInfo":null,"additionalDetails":null}}}}'
read -r line
"#,
    );
    fs::write(executable.with_extension("mcp-status"), mcp_status).unwrap();
    fs::write(executable.with_extension("environments"), environments).unwrap();
    let connection = Connection::default();
    let first = connection.diagnose(Some(&executable)).unwrap();
    assert_eq!(first.status, DiagnosisStatus::ChatgptSession);
    assert_eq!(first.image_tool_status, ImageToolStatus::Unknown);
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.start(
        &projects,
        StartJob {
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: "Knight".into(),
            candidate_count: 1,
            settings: Some(Default::default()),
            reference_revision_id: None,
            references: None,
            edit_revision_id: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            motion: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        },
        connection.provider().unwrap(),
    )
    .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
    let saved = jobs.list(&projects).unwrap();
    let slot = &saved[0].slots[0];
    let expected_turn = environments == "[]" && mcp_status == "disabled";
    if expected_turn {
        assert_eq!(slot.status(), SlotStatus::Failed);
        assert!(slot.attempts[0].candidate.is_none());
    } else {
        assert_eq!(slot.status(), SlotStatus::Waiting);
        assert!(slot.attempts.is_empty());
    }
    let initialize: Value =
        serde_json::from_slice(&fs::read(executable.with_extension("initialize")).unwrap())
            .unwrap();
    assert_eq!(
        initialize["params"]["capabilities"]["experimentalApi"],
        true
    );
    let thread_request: Value =
        serde_json::from_slice(&fs::read(executable.with_extension("thread")).unwrap()).unwrap();
    assert_eq!(thread_request["method"], "thread/start");
    assert_eq!(thread_request["params"]["config"]["web_search"], "disabled");
    assert_eq!(thread_request["params"]["environments"], json!([]));
    assert_eq!(
        thread_request["params"]["config"]["mcp_servers"],
        json!({"local-files": {"enabled": false}, "remote-tools": {"enabled": false}})
    );
    for feature in ["shell_tool", "view_image", "code_mode", "apps", "plugins"] {
        assert_eq!(
            thread_request["params"]["config"]["features"][feature],
            false
        );
    }
    assert_eq!(
        thread_request["params"]["config"]["features"]["image_generation"],
        true
    );
    let scope_check = executable.with_extension("scope-check");
    if environments == "[]" {
        let scope_check: Value = serde_json::from_slice(&fs::read(scope_check).unwrap()).unwrap();
        assert_eq!(scope_check["method"], "mcpServerStatus/list");
        assert_eq!(scope_check["params"]["threadId"], "thread");
    } else {
        assert!(!scope_check.exists());
    }
    assert_eq!(executable.with_extension("turn").exists(), expected_turn);
    let observed = connection.current().unwrap();
    assert_eq!(observed.diagnostic_id, first.diagnostic_id);
    assert_eq!(observed.image_tool_status, expected_tool_status);
    assert_eq!(connection.provider().is_err(), expected_turn);
}

#[test]
fn usable_recheck_keeps_queued_slots_submitting() {
    let root = tempfile::tempdir().unwrap();
    let turns = root.path().join("turns");
    fs::write(
        root.path().join("fixture.png"),
        include_bytes!("fixtures/target-review/sword-tip-kept.png"),
    )
    .unwrap();
    let executable = fake_codex(
        root.path(),
        r#"if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
home=${0%/*}
read -r line
printf '{"id":1,"result":{"codexHome":"%s","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\n' "$home"
read -r line
read -r line
echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line || exit
case "$line" in
    *'"method":"account/rateLimits/read"'*) echo '{"id":4,"result":{}}'; read -r line; exit ;;
    *'"method":"config/read"'*) echo '{"id":4,"result":{"config":{}}}' ;;
    *) exit 1 ;;
esac
read -r line || exit
echo '{"id":5,"result":{"thread":{"id":"thread","environments":[]}}}'
read -r line || exit
echo '{"id":6,"result":{"data":[],"nextCursor":null}}'
read -r line || exit
case "$line" in *'"method":"turn/start"'*) ;; *) exit 1 ;; esac
echo '{"id":7,"result":{"turn":{"id":"turn","status":"inProgress"}}}'
echo 'turn/start' >> "$home/turns"
while [ ! -f "$home/release" ]; do
    [ -d "$home" ] || exit
    sleep 0.01
done
mkdir -p "$home/generated_images/thread"
artifact="$home/generated_images/thread/image.png"
cp "$home/fixture.png" "$artifact"
echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"in_progress"}}}'
printf '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"completed","savedPath":"%s"}}}\n' "$artifact"
echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"completed","error":null}}}'
read -r line
"#,
    );

    let connection = Connection::default();
    let initial = connection.diagnose(Some(&executable)).unwrap();
    assert_eq!(initial.status, DiagnosisStatus::ChatgptSession);
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let project_id = projects.current().unwrap().id;
    jobs.start(
        &projects,
        StartJob {
            project_id,
            request_id: Uuid::new_v4(),
            prompt: "Knight".into(),
            candidate_count: 4,
            settings: Some(Default::default()),
            reference_revision_id: None,
            references: None,
            edit_revision_id: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            motion: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        },
        connection.provider().unwrap(),
    )
    .unwrap();

    let deadline = Instant::now() + Duration::from_secs(10);
    while !matches!(fs::read_to_string(&turns).as_deref(), Ok("turn/start\n")) {
        assert!(Instant::now() < deadline, "first turn was not submitted");
        thread::sleep(Duration::from_millis(10));
    }
    let rechecked = connection
        .diagnose_with_jobs(Some(&executable), Some(&jobs))
        .unwrap();
    assert_ne!(rechecked.diagnostic_id, initial.diagnostic_id);
    assert_eq!(rechecked.image_tool_status, ImageToolStatus::Unknown);
    fs::write(root.path().join("release"), "").unwrap();

    // Wait for the FIFO worker to finish persisting its results before reading
    // the journal that also serves its writes. Under CPU throttling, four
    // serial slots can take over 13 seconds after the fixture is released.
    let drained = jobs.wait_for_project(project_id, Duration::from_secs(20));
    let statuses: Vec<_> = jobs.list(&projects).unwrap()[0]
        .slots
        .iter()
        .map(|slot| slot.status())
        .collect();
    let submitted = fs::read_to_string(turns).unwrap().lines().count();
    assert!(
        drained,
        "worker did not drain: {statuses:?}, {submitted} turns submitted, usage gate {:?}",
        jobs.usage_limit().unwrap()
    );
    assert_eq!(
        statuses,
        [SlotStatus::Succeeded; 4],
        "{submitted} turns submitted, usage gate {:?}",
        jobs.usage_limit().unwrap()
    );
    assert_eq!(submitted, 4);
}

#[test]
fn provider_secret_never_persists() {
    const SECRET: &str = "GAC_FIXTURE_SECRET_9e640a11";
    const PROMPT: &str = "A knight holding a lantern beside the gate";

    let root = tempfile::tempdir().unwrap();
    let logs = root.path().join("logs");
    gameartcraft_core::diagnostics::initialize(&logs).unwrap();
    fs::write(root.path().join("secret"), SECRET).unwrap();
    fs::write(
        root.path().join("fixture.png"),
        include_bytes!("fixtures/target-review/sword-tip-kept.png"),
    )
    .unwrap();
    let executable = fake_codex(
        root.path(),
        r#"set -e
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
root=${0%/*}
home="$root/codex-home"
secret=$(cat "$root/secret")
mkdir -p "$home/generated_images/thread"
printf '{"tokens":{"access_token":"%s"}}\n' "$secret" > "$home/auth.json"
printf '%s\n' "$secret" >&2
read -r line
printf '{"id":1,"result":{"codexHome":"%s","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\n' "$home"
read -r line
read -r line
printf '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":"%s@example.test","workspaceName":"%s","planType":"pro"}}}\n' "$secret" "$secret"
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line || exit 0
case "$line" in
    *'"method":"account/rateLimits/read"'*) echo '{"id":4,"result":{}}'; read -r line || exit 0; exit ;;
    *'"method":"config/read"'*) echo '{"id":4,"result":{"config":{}}}' ;;
    *) exit 1 ;;
esac
read -r line
echo '{"id":5,"result":{"thread":{"id":"thread","environments":[]}}}'
read -r line
echo '{"id":6,"result":{"data":[],"nextCursor":null}}'
read -r line
case "$line" in *'"method":"turn/start"'*) ;; *) exit 1 ;; esac
echo '{"id":7,"result":{"turn":{"id":"turn","status":"inProgress"}}}'
printf '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"id":"agent","type":"agentMessage","text":"%s"}}}\n' "$secret"
if [ ! -f "$root/emitted" ]; then
    artifact="$home/generated_images/thread/image.png"
    cp "$root/fixture.png" "$artifact"
    echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"in_progress"}}}'
    printf '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"completed","savedPath":"%s","result":"%s","revisedPrompt":"%s"}}}\n' "$artifact" "$secret" "$secret"
    echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"completed","error":null}}}'
    echo 'auth stderr account agent image completed' >> "$root/emitted"
else
    printf '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"%s","additionalDetails":"%s","codexErrorInfo":null}}}}\n' "$secret" "$secret"
    echo 'auth stderr account agent error failed' >> "$root/emitted"
fi
read -r line || exit 0
"#,
    );

    let connection = Connection::default();
    assert_eq!(
        connection.diagnose(Some(&executable)).unwrap().status,
        DiagnosisStatus::ChatgptSession
    );
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.start(
        &projects,
        StartJob {
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: PROMPT.into(),
            candidate_count: 2,
            settings: Some(Default::default()),
            reference_revision_id: None,
            references: None,
            edit_revision_id: None,
            ui_kit: None,
            vfx: None,
            tileset: None,
            view: None,
            motion: None,
            style_profile_id: None,
            palette_id: None,
            palette_lock: false,
        },
        connection.provider().unwrap(),
    )
    .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(saved.slots[0].status(), SlotStatus::Succeeded);
    assert_eq!(saved.slots[1].status(), SlotStatus::Failed);
    assert_eq!(
        fs::read_to_string(root.path().join("emitted")).unwrap(),
        "auth stderr account agent image completed\nauth stderr account agent error failed\n"
    );

    assert!(
        contains_bytes(
            &fs::read(root.path().join("codex-home/auth.json")).unwrap(),
            SECRET.as_bytes()
        ),
        "fixture auth.json missed the secret"
    );

    let candidate = saved.slots[0].attempts[0].candidate.as_ref().unwrap();
    assert!(folder.join(&candidate.record_path).is_file());

    let scan = |path: &Path| {
        let bytes = fs::read(path).unwrap();
        assert!(
            !contains_bytes(&bytes, SECRET.as_bytes()),
            "provider secret persisted in {}",
            path.display()
        );
        bytes
    };
    let mut found_prompt = false;
    for entry in fs::read_dir(root.path()).unwrap() {
        let entry = entry.unwrap();
        if entry
            .file_name()
            .to_string_lossy()
            .starts_with("jobs.sqlite3")
        {
            found_prompt |= contains_bytes(&scan(&entry.path()), PROMPT.as_bytes());
        }
    }
    assert!(found_prompt, "prompt absent from journal files");

    let attempt_id = saved.slots[1].attempts[0].id.to_string();
    let mut found_attempt = false;
    visit_files(&logs, &mut |path| {
        found_attempt |= contains_bytes(&scan(path), attempt_id.as_bytes());
    });
    assert!(found_attempt, "failed attempt ID absent from logs");

    visit_files(&folder, &mut |path| {
        scan(path);
    });
}

fn contains_bytes(bytes: &[u8], needle: &[u8]) -> bool {
    bytes.windows(needle.len()).any(|window| window == needle)
}

fn visit_files(folder: &Path, visit: &mut impl FnMut(&Path)) {
    for entry in fs::read_dir(folder).unwrap() {
        let entry = entry.unwrap();
        if entry.file_type().unwrap().is_dir() {
            visit_files(&entry.path(), visit);
        } else {
            visit(&entry.path());
        }
    }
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
        false,
    );
}

#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_creature() {
    real_acceptance(
        "A small forest creature with moss-covered ears and a friendly expression, isolated game sprite",
        1,
        false,
    );
}

#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_npc() {
    real_acceptance(
        "A cheerful village blacksmith NPC wearing a leather apron, isolated game sprite",
        1,
        false,
    );
}

#[test]
#[ignore = "manual quota-consuming acceptance; requires an explicitly selected CLI and opt-in"]
fn real_codex_reference() {
    real_acceptance(
        "Create a new pose of exactly the attached knight with the same distinctive helmet, red plume, shield and armor. Raise the sword overhead in a triumphant pose. Keep the isolated character readable as a tiny game sprite.",
        1,
        true,
    );
}

fn real_acceptance(prompt: &str, count: u32, reference: bool) {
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
    let revision: Option<Uuid> = if reference {
        let knight = folder.join("assets/knight");
        fs::create_dir_all(&knight).unwrap();
        fs::write(
            folder.join("gameartcraft.json"),
            include_bytes!("fixtures/approved-knight/gameartcraft.json"),
        )
        .unwrap();
        fs::write(
            knight.join("revision.png"),
            include_bytes!("fixtures/approved-knight/assets/knight/revision.png"),
        )
        .unwrap();
        fs::write(
            knight.join("revision.generation.json"),
            include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
        )
        .unwrap();
        let project = projects.open(&folder).unwrap();
        Some(
            project.generation_records[0]
                .approved_revision
                .as_ref()
                .unwrap()
                .revision_id,
        )
    } else {
        projects.create(&folder, "Generation acceptance").unwrap();
        None
    };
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
                reference_revision_id: revision,
                references: None,
                edit_revision_id: None,
                ui_kit: None,
                vfx: None,
                tileset: None,
                view: None,
                motion: None,
                style_profile_id: None,
                palette_id: None,
                palette_lock: false,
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
            jobs.usage_limit().unwrap(),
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
        if reference {
            let expected = json!([{
                "role": "reference",
                "sourceId":"b85a670f-ae81-4c1d-99e9-51fe8ea47abc",
                "assetId":"81ca6336-3809-4716-a15d-1eaa75f5fe6b",
                "revisionId":revision,
                "sourceVersion":revision,
                "sha256":"df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46"
            }]);
            assert_eq!(record["generation"]["references"], expected);
            assert_eq!(record["generation"]["sentReferences"], expected);
            let used = &record["generation"]["usedReferences"];
            eprintln!("Provider reference evidence: {used}");
            assert!(
                record["generation"]["observedInputImages"].is_null() || *used == expected,
                "Reported reference differs from the requested image"
            );
            assert_ne!(
                candidate.source_id.to_string(),
                "b85a670f-ae81-4c1d-99e9-51fe8ea47abc"
            );
            assert_ne!(
                candidate.sha256,
                "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46"
            );
            assert!(record["assetId"].is_null());
            assert!(record["revisionId"].is_null());
            assert_eq!(
                fs::read(folder.join("assets/knight/revision.png")).unwrap(),
                include_bytes!("fixtures/approved-knight/assets/knight/revision.png")
            );
            assert_eq!(
                fs::read(folder.join("assets/knight/revision.generation.json")).unwrap(),
                include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json")
            );
        }
    }
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    assert_eq!(
        projects.open(&folder).unwrap().generation_records.len(),
        count as usize + usize::from(reference)
    );
    assert_eq!(jobs.list(&projects).unwrap()[0], finished);
}
