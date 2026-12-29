use gameartcraft_core::animations::{ClipPreviewInput, ClipReviewEditInput};
use gameartcraft_core::jobs::{
    CancelJobInput, CandidateSlot, GenerationJob, GenerationJobView, JobError, JournalSetAside,
    JournalStatus, RetrySlot, StartJob,
};
use serde_json::Value;

#[test]
fn motion_request_and_clip_preview_ids_match_the_shared_contract() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/motion-generation.json"
    ))
    .unwrap();
    let input: StartJob = serde_json::from_value(examples["request"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), examples["request"]);
    let preview: ClipPreviewInput =
        serde_json::from_value(examples["previewInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(preview).unwrap(),
        examples["previewInput"]
    );
    let mut request = examples["request"].clone();
    request["motion"] = examples["target"].clone();
    let parsed: StartJob = serde_json::from_value(request.clone()).unwrap();
    assert_eq!(serde_json::to_value(parsed).unwrap(), request);
    let edit = serde_json::json!({"clip": examples["previewInput"], "action": examples["approve"]});
    let parsed: ClipReviewEditInput = serde_json::from_value(edit.clone()).unwrap();
    assert_eq!(serde_json::to_value(parsed).unwrap(), edit);
    for example in examples["errors"].as_array().unwrap() {
        let error: JobError = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(serde_json::to_value(error).unwrap(), *example);
    }
}

#[test]
fn job_view_matches_the_shared_contract_fixture() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    let reference: StartJob = serde_json::from_value(examples["referenceInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(reference).unwrap(),
        examples["referenceInput"]
    );
    let mut invalid_ref = examples["referenceInput"].clone();
    invalid_ref["referenceRevisionId"] = "/tmp/reference.png".into();
    assert!(serde_json::from_value::<StartJob>(invalid_ref).is_err());
    let cancel: CancelJobInput = serde_json::from_value(examples["cancel"].clone()).unwrap();
    assert_eq!(serde_json::to_value(cancel).unwrap(), examples["cancel"]);
    let input: StartJob = serde_json::from_value(examples["input"].clone()).unwrap();
    let mut missing_project = examples["input"].clone();
    missing_project.as_object_mut().unwrap().remove("projectId");
    assert!(serde_json::from_value::<StartJob>(missing_project).is_err());
    let retry: RetrySlot = serde_json::from_value(examples["retryInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(retry).unwrap(), examples["retryInput"]);
    let mut invalid = examples["retryInput"].clone();
    invalid["prompt"] = "changed".into();
    assert!(serde_json::from_value::<RetrySlot>(invalid).is_err());
    let view: GenerationJobView = serde_json::from_value(examples["job"].clone()).unwrap();
    let job = GenerationJob {
        id: view.id,
        request: input,
        reference: None,
        pictures: vec![],
        step: None,
        art_direction: None,
        slots: view
            .slots
            .iter()
            .map(|slot| CandidateSlot {
                cancelled_before_submission: false,
                id: slot.id,
                ordinal: slot.ordinal,
                attempts: slot.attempts.clone(),
            })
            .collect(),
    };
    assert_eq!(serde_json::to_value(job.view()).unwrap(), examples["job"]);
    for error in examples["errors"].as_array().unwrap() {
        let code: JobError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(serde_json::to_value(code).unwrap(), *error);
    }
    for example in examples["journalStatuses"].as_array().unwrap() {
        let status: JournalStatus = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(serde_json::to_value(status).unwrap(), *example);
    }
    let kept: JournalSetAside =
        serde_json::from_value(examples["journalSetAside"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(kept).unwrap(),
        examples["journalSetAside"]
    );
}

#[test]
fn edit_job_round_trips_the_pinned_revision_and_invalid_request_code() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    let input: StartJob = serde_json::from_value(examples["editInput"].clone()).unwrap();
    assert_eq!(serde_json::to_value(input).unwrap(), examples["editInput"]);
    let view: GenerationJobView = serde_json::from_value(examples["editJob"].clone()).unwrap();
    assert_eq!(serde_json::to_value(view).unwrap(), examples["editJob"]);
    // Paths are invalid JSON inputs to the native boundary. The other
    // examples are semantic errors at Jobs::start.
    assert!(serde_json::from_value::<StartJob>(examples["invalidEditInputs"][0].clone()).is_err());
    #[cfg(unix)]
    {
        use gameartcraft_core::{jobs::Jobs, projects::Projects};
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        std::fs::create_dir(&folder).unwrap();
        let mut projects = Projects::default();
        let project = projects.create(&folder, "Project").unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        for input in &examples["invalidEditInputs"].as_array().unwrap()[1..] {
            let mut input = serde_json::from_value::<StartJob>(input.clone()).unwrap();
            input.project_id = project.id;
            assert_eq!(
                jobs.start_with_provider(&projects, input, || panic!(
                    "invalid edit reached provider admission"
                )),
                Err(JobError::InvalidRequest)
            );
        }
    }
    assert_eq!(
        serde_json::to_value(JobError::InvalidRequest).unwrap(),
        "INVALID_REQUEST"
    );
}

#[test]
fn profile_and_independent_palette_selections_match_shared_contract() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    for key in ["styleProfileInput", "independentPaletteInput"] {
        let request: StartJob = serde_json::from_value(examples[key].clone()).unwrap();
        assert_eq!(serde_json::to_value(request).unwrap(), examples[key]);
    }
    let job: GenerationJobView = serde_json::from_value(examples["styledJob"].clone()).unwrap();
    assert_eq!(serde_json::to_value(job).unwrap(), examples["styledJob"]);
    let mut invalid = examples["styleProfileInput"].clone();
    invalid["styleProfileId"] = serde_json::json!(["multiple", "profiles"]);
    assert!(serde_json::from_value::<StartJob>(invalid).is_err());
}

#[test]
fn start_job_rejects_each_unsupported_native_generation_control() {
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    for (key, value) in examples["unsupportedNativeControls"].as_object().unwrap() {
        let mut invalid = examples["input"].clone();
        invalid[key] = value.clone();
        assert!(
            serde_json::from_value::<StartJob>(invalid).is_err(),
            "{key}"
        );
    }
}

// This migration test reopens a real project, requiring Unix directory ownership.
#[cfg(unix)]
#[test]
fn legacy_job_journal_migrates_project_scope_without_changing_job_identity() {
    use gameartcraft_core::{jobs::Jobs, projects::Projects};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let path = root.path().join("jobs.sqlite3");
    let connection = rusqlite::Connection::open(&path).unwrap();
    connection.execute_batch("CREATE TABLE jobs (project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL, job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL, UNIQUE(project_id, folder, request_id)); PRAGMA user_version = 1;").unwrap();
    let id = uuid::Uuid::new_v4();
    let request_id = uuid::Uuid::new_v4();
    let slot_id = uuid::Uuid::new_v4();
    let old = serde_json::json!({"id": id, "request": {"requestId": request_id, "prompt": "Knight", "candidateCount": 1}, "slots": [{"id": slot_id, "ordinal": 1, "attempts": []}]});
    connection
        .execute(
            "INSERT INTO jobs VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![
                project.id.to_string(),
                project.folder.to_str(),
                request_id.to_string(),
                id.to_string(),
                old.to_string()
            ],
        )
        .unwrap();
    // One malformed old row must not stop the migration of the others.
    connection
        .execute(
            "INSERT INTO jobs VALUES (?1, ?2, 'request', 'malformed', '{')",
            rusqlite::params![project.id.to_string(), project.folder.to_str()],
        )
        .unwrap();
    drop(connection);
    let jobs = Jobs::new(&path).unwrap();
    assert_eq!(
        jobs.journal_status(&projects, project.id),
        Ok(JournalStatus::Available {
            damaged_job_ids: vec!["malformed".into()]
        })
    );
    let saved = jobs.list(&projects).unwrap();
    assert_eq!(saved.len(), 1);
    assert_eq!(saved[0].id, id);
    assert_eq!(saved[0].request.request_id, request_id);
    assert_eq!(saved[0].request.project_id, project.id);
    assert!(saved[0].request.settings.is_none());
    assert_eq!(
        serde_json::to_value(saved[0].view()).unwrap()["request"]["settings"],
        Value::Null
    );
    assert_eq!(saved[0].slots[0].id, slot_id);
    assert!(saved[0].slots[0].attempts.is_empty());
}

/// Rust validates the same fixtures at the public Jobs boundary, before a
/// validly shaped but semantically invalid request can create a journal row.
#[cfg(unix)]
#[test]
fn invalid_generation_settings_do_not_admit_a_job() {
    use gameartcraft_core::{jobs::Jobs, projects::Projects};
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/jobs.json"
    ))
    .unwrap();
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let mut request = examples["input"].clone();
    request["projectId"] = serde_json::json!(project.id);
    for invalid in examples["settingsExamples"]["invalid"].as_array().unwrap() {
        request["settings"] = invalid.clone();
        if let Ok(input) = serde_json::from_value::<StartJob>(request.clone()) {
            assert_eq!(
                jobs.start_with_provider(&projects, input, || panic!(
                    "Invalid settings reached provider"
                )),
                Err(JobError::InvalidRequest)
            );
        }
    }
    assert!(jobs.list(&projects).unwrap().is_empty());
    request["settings"] = examples["settingsExamples"]["validHd"].clone();
    assert_eq!(
        jobs.start_with_provider(&projects, serde_json::from_value(request).unwrap(), || {
            Err(JobError::ProviderUnavailable)
        }),
        Err(JobError::ProviderUnavailable)
    );
}
