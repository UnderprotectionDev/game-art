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
