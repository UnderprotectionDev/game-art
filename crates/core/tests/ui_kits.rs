#![cfg(any(unix, windows))]

use gameartcraft_core::assets::Candidate;
use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    editing::{self, ApplyHdResizeInput, CleanupInput, CleanupPoint, HdFit, SaveCleanupInput},
    generation::{RevisionReference, TargetSize},
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    library::{GalleryPreviewInput, Library},
    projects::Projects,
};
use image::{Rgba, RgbaImage};
use serde_json::{Value, json};
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};

fn fixture() -> Value {
    serde_json::from_str::<Value>(include_str!(
        "../../../packages/contracts/tests/fixtures/ui-kit-generation.json"
    ))
    .unwrap()
}

struct Provider {
    image: PathBuf,
    drawings: Mutex<Vec<(String, usize)>>,
}

impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        assert!(observe(ProviderEvent::BeforeSubmission));
        self.drawings
            .lock()
            .unwrap()
            .push((request.provider_prompt(), request.attached_pngs().len()));
        let thread_id = request.attempt_id.to_string();
        let turn_id = "turn".to_owned();
        let tool_id = "image".to_owned();
        observe(ProviderEvent::Bound {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            artifact_root: self.image.parent().unwrap().to_path_buf(),
            binary_version: "fixture".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            tool_id: tool_id.clone(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id,
            turn_id,
            tool_id,
            path: self.image.clone(),
            observed_input_images: None,
        }));
        TerminalOutcome::Completed
    }
}

#[test]
fn an_inventory_panel_requests_one_text_free_image_and_retains_its_kit() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let image = root.path().join("panel.png");
    let mut pixels = RgbaImage::from_pixel(8, 8, Rgba([88, 61, 32, 255]));
    pixels.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
    pixels.save(&image).unwrap();

    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let mut input = fixture()["panel"].clone();
    input["projectId"] = json!(project_id);
    let request: StartJob = serde_json::from_value(input.clone()).unwrap();
    let provider = Arc::new(Provider {
        image,
        drawings: Mutex::default(),
    });
    let journal = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&journal).unwrap();
    let job = jobs
        .start(&projects, request.clone(), provider.clone())
        .unwrap();
    assert_eq!(
        jobs.start(&projects, request, provider.clone()).unwrap().id,
        job.id
    );

    assert!(jobs.wait_for_project(project_id, Duration::from_secs(30)));
    let saved = jobs.list(&projects).unwrap().pop().unwrap();
    let [slot] = saved.slots.as_slice() else {
        panic!("one selected piece with one Candidate takes one slot");
    };
    assert_eq!(slot.status(), SlotStatus::Succeeded);
    let result_id = slot.attempts[0].candidate.as_ref().unwrap().result_id;
    let drawings = provider.drawings.lock().unwrap();
    let [(prompt, 0)] = drawings.as_slice() else {
        panic!("one image was requested");
    };
    for words in ["inventory", "letters", "numbers", "pseudo-writing"] {
        assert!(prompt.contains(words), "missing {words}: {prompt}");
    }
    assert!(!prompt.contains("Brass UI"));

    let resized = editing::apply_hd_resize(
        &projects,
        ApplyHdResizeInput {
            project_id,
            result_id,
            target_size: Some(TargetSize {
                width: 48,
                height: 48,
            }),
            fit: HdFit::Contain,
        },
    )
    .unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: resized.candidate.result_id,
            expected_sha256: resized.candidate.sha256,
            prepared: None,
            correction_parent: None,
            name: Some("Inventory panel".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    let actual = image::open(folder.join(&approved.revision.image_path))
        .unwrap()
        .into_rgba8();
    assert_eq!(actual.dimensions(), (48, 48));
    assert_eq!(actual.get_pixel(0, 0)[3], 0);
    assert_eq!(actual.get_pixel(24, 24)[3], 255);

    let library = Library::new(root.path());
    let record = library
        .record(
            &projects,
            GalleryPreviewInput {
                project_id,
                result_id: approved.revision.result_id,
            },
        )
        .unwrap();
    let generation = record.generation.unwrap();
    assert_eq!(generation.prompt, input["prompt"]);
    assert_eq!(generation.requested_settings["uiKit"], input["uiKit"]);
    assert_eq!(generation.sent_settings["prompt"], json!(prompt));
    let gallery = library
        .list(&projects, ProjectAssetsInput { project_id })
        .unwrap();
    let [entry] = gallery.approved.as_slice() else {
        panic!("one approved panel");
    };
    assert_eq!(entry.result_id, approved.revision.result_id);
    assert_eq!(serde_json::to_value(&entry.ui_kit).unwrap(), input["uiKit"]);

    drop(jobs);
    let reopened = Jobs::new(&journal).unwrap().list(&projects).unwrap();
    assert_eq!(serde_json::to_value(&reopened[0].request).unwrap(), input);
}

#[test]
fn invalid_ui_kit_requests_are_refused_without_enqueuing_or_opening_the_provider() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let fixture = fixture();

    for change in fixture["invalidOverrides"].as_array().unwrap() {
        let mut input = fixture["panel"].as_object().unwrap().clone();
        input.extend(change.as_object().unwrap().clone());
        input.insert("projectId".into(), json!(project_id));
        let request: StartJob = serde_json::from_value(input.into()).unwrap();
        assert_eq!(
            jobs.start_with_provider(&projects, request, || panic!("invalid request: {change}")),
            Err(JobError::InvalidRequest),
            "{change}"
        );
    }
    assert!(jobs.list(&projects).unwrap().is_empty());
}

#[test]
fn only_the_missing_spell_button_state_is_generated_and_approved_after_reopen() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let image = root.path().join("piece.png");
    let mut pixels = RgbaImage::from_pixel(48, 48, Rgba([88, 61, 32, 255]));
    pixels.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
    pixels.save(&image).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let journal = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&journal).unwrap();
    let provider = Arc::new(Provider {
        image,
        drawings: Mutex::default(),
    });

    let request = |piece: &str, ready_revision| {
        let mut input = fixture()["panel"].clone();
        input["projectId"] = json!(project_id);
        input["requestId"] = json!(uuid::Uuid::new_v4());
        input["uiKit"]["piece"] = json!(piece);
        input["uiKit"]["plannedPieces"] =
            json!(["frame", "ready", "waiting", "unavailable", "other"]);
        if let Some(id) = ready_revision {
            input["referenceRevisionId"] = json!(id);
        }
        serde_json::from_value::<StartJob>(input).unwrap()
    };
    let finish = |projects: &Projects, jobs: &Jobs, job_id, slot: usize| {
        assert!(jobs.wait_for_project(project_id, Duration::from_secs(30)));
        let saved = jobs
            .list(projects)
            .unwrap()
            .into_iter()
            .find(|saved| saved.id == job_id)
            .unwrap();
        assert_eq!(saved.slots[slot].status(), SlotStatus::Succeeded);
        saved.slots[slot].attempts[0].candidate.clone().unwrap()
    };
    let submit = |projects: &Projects, jobs: &Jobs, request: StartJob| {
        let job = jobs.start(projects, request, provider.clone()).unwrap();
        finish(projects, jobs, job.id, 0)
    };
    let approve = |projects: &Projects, candidate: Candidate, name: &str| {
        assets::approve(
            projects,
            ApprovalInput {
                project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                prepared: None,
                correction_parent: None,
                name: Some(name.into()),
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap()
    };

    submit(&projects, &jobs, request("frame", None));
    submit(&projects, &jobs, request("other", None));
    let mut ready_request = request("ready", None);
    ready_request.candidate_count = 2;
    let ready_job = jobs
        .start(&projects, ready_request, provider.clone())
        .unwrap();
    let ready = approve(
        &projects,
        finish(&projects, &jobs, ready_job.id, 0),
        "Spell button ready",
    );
    let alternate = finish(&projects, &jobs, ready_job.id, 1);
    assert_eq!(
        assets::approve(
            &projects,
            ApprovalInput {
                project_id,
                result_id: alternate.result_id,
                expected_sha256: alternate.sha256,
                prepared: None,
                correction_parent: None,
                name: Some("A second Ready Asset".into()),
                tags: vec![],
                operation_id: None,
            },
        ),
        Err(assets::ApprovalError::UiKitPieceApproved)
    );
    let mut wrong_kit = request("waiting", Some(ready.revision_id));
    wrong_kit.ui_kit.as_mut().unwrap().kit_id = uuid::Uuid::new_v4();
    assert_eq!(
        jobs.start_with_provider(&projects, wrong_kit, || panic!(
            "no provider for another kit"
        )),
        Err(JobError::InvalidRequest)
    );
    let waiting = approve(
        &projects,
        submit(
            &projects,
            &jobs,
            request("waiting", Some(ready.revision_id)),
        ),
        "Spell button waiting",
    );
    assert_ne!(ready.asset_id, waiting.asset_id);

    let mut edit = request("ready", None);
    edit.ui_kit = None;
    edit.edit_revision_id = Some(ready.revision_id);
    edit.prompt = "Sharpen the brass button rim".into();
    let edit = submit(&projects, &jobs, edit);
    let edited = assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: edit.result_id,
            expected_sha256: edit.sha256,
            prepared: None,
            correction_parent: Some(RevisionReference {
                asset_id: ready.asset_id,
                revision_id: ready.revision_id,
                source_id: ready.revision.source_id,
                sha256: ready.revision.sha256.clone(),
            }),
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(edited.asset_id, ready.asset_id);
    assert_ne!(edited.revision.source_id, ready.revision.source_id);
    let ready = edited;

    drop(jobs);
    projects.close();
    let reopened = projects.open(&folder).unwrap();
    let approved = |project: &gameartcraft_core::projects::Project| {
        project
            .generation_records
            .iter()
            .filter(|entry| entry.active_revision == Some(true))
            .map(|entry| serde_json::to_value(entry).unwrap())
            .collect::<Vec<_>>()
    };
    let before = approved(&reopened);
    assert_eq!(before.len(), 2);
    for (piece, state) in [("ready", &ready), ("waiting", &waiting)] {
        let revision = before
            .iter()
            .find(|revision| revision["approvedRevision"]["revisionId"] == json!(state.revision_id))
            .unwrap();
        assert_eq!(revision["uiKit"]["piece"], json!(piece));
        assert_eq!(
            revision["uiKit"]["plannedPieces"],
            json!(["frame", "ready", "waiting", "unavailable", "other"])
        );
    }
    let gallery = Library::new(root.path())
        .list(&projects, ProjectAssetsInput { project_id })
        .unwrap();
    assert!(gallery.approved.iter().any(|entry| {
        entry.result_id == ready.revision.result_id
            && entry
                .ui_kit
                .as_ref()
                .is_some_and(|intent| intent.piece == gameartcraft_core::ui_kits::UiKitPiece::Ready)
    }));

    let jobs = Jobs::new(&journal).unwrap();
    assert_eq!(
        jobs.start_with_provider(
            &projects,
            request("unavailable", Some(waiting.revision_id)),
            || panic!("a Waiting approval is not a Ready Reference"),
        ),
        Err(JobError::InvalidRequest)
    );
    // Hold the fake provider before its drawing so a second submission races
    // with the first job while the target is still missing.
    let provider_gate = provider.drawings.lock().unwrap();
    let targeted = request("unavailable", Some(ready.revision_id));
    let job = jobs
        .start(&projects, targeted.clone(), provider.clone())
        .unwrap();
    let replay =
        jobs.start_with_provider(&projects, targeted.clone(), || panic!("idempotent replay"));
    let duplicate = jobs.start(
        &projects,
        request("unavailable", Some(ready.revision_id)),
        provider.clone(),
    );
    drop(provider_gate);
    assert_eq!(replay.unwrap().id, job.id);
    assert_eq!(duplicate, Err(JobError::InvalidRequest));
    let candidate = finish(&projects, &jobs, job.id, 0);
    let ready_revision = projects
        .current()
        .unwrap()
        .generation_records
        .iter()
        .filter_map(|entry| entry.approved_revision.clone())
        .find(|revision| revision.revision_id == ready.revision_id)
        .unwrap();
    assert_eq!(
        assets::approve(
            &projects,
            ApprovalInput {
                project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                prepared: None,
                correction_parent: Some(ready_revision.clone()),
                name: None,
                tags: vec![],
                operation_id: None,
            },
        ),
        Err(assets::ApprovalError::CorrectionParentInvalid)
    );
    let unavailable = approve(&projects, candidate, "Spell button unavailable");
    assert_ne!(unavailable.asset_id, ready.asset_id);
    assert_ne!(unavailable.asset_id, waiting.asset_id);
    let after = approved(&projects.current_snapshot().unwrap().unwrap());
    assert_eq!(after.len(), 3);
    assert!(before.iter().all(|state| after.contains(state)));
    assert!(after.iter().any(|revision| {
        revision["approvedRevision"]["revisionId"] == json!(unavailable.revision_id)
            && revision["uiKit"]["piece"] == "unavailable"
    }));
    assert_eq!(
        jobs.start_with_provider(&projects, targeted, || panic!("idempotent replay"))
            .unwrap()
            .id,
        job.id
    );
    assert_eq!(
        jobs.start_with_provider(
            &projects,
            request("unavailable", Some(ready.revision_id)),
            || panic!("no provider for an already approved state"),
        ),
        Err(JobError::InvalidRequest)
    );
    assert_eq!(
        fs::read(folder.join(&ready.revision.image_path)).unwrap(),
        fs::read(&provider.image).unwrap()
    );

    let cleanup = CleanupInput {
        project_id,
        result_id: ready.revision.result_id,
        strokes: vec![vec![vec![CleanupPoint { x: 1, y: 1 }]].into()],
    };
    let preview = editing::preview_cleanup(&projects, cleanup.clone()).unwrap();
    let cleaned = editing::apply_cleanup(
        &projects,
        SaveCleanupInput {
            input: cleanup,
            expected_sha256: preview.metadata.sha256,
        },
    )
    .unwrap();
    let corrected = assets::approve(
        &projects,
        ApprovalInput {
            project_id,
            result_id: cleaned.result_id,
            expected_sha256: cleaned.sha256,
            prepared: None,
            correction_parent: Some(ready_revision),
            name: None,
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(corrected.asset_id, ready.asset_id);
    assert_ne!(corrected.revision_id, ready.revision_id);
    let corrected_snapshot = approved(&projects.current_snapshot().unwrap().unwrap());
    assert!(corrected_snapshot.iter().any(|revision| {
        revision["approvedRevision"]["revisionId"] == json!(corrected.revision_id)
            && revision["activeRevision"] == true
            && revision["uiKit"]["piece"] == "ready"
    }));

    let mut variant = request("ready", None);
    variant.ui_kit = None;
    variant.reference_revision_id = Some(corrected.revision_id);
    variant.prompt = "Draw a separate copper icon".into();
    let variant = approve(
        &projects,
        submit(&projects, &jobs, variant),
        "Separate copper icon",
    );
    assert_ne!(variant.asset_id, ready.asset_id);
    let entries = approved(&projects.current_snapshot().unwrap().unwrap());
    let revision = entries
        .iter()
        .find(|entry| entry["approvedRevision"]["revisionId"] == json!(variant.revision_id))
        .unwrap();
    assert!(revision.get("uiKit").is_none());

    let drawings = provider.drawings.lock().unwrap();
    assert_eq!(drawings.len(), 8);
    for (direction, images, expected) in [
        ("decorative game UI frame", 0, 1),
        ("one game UI graphic", 0, 1),
        ("Ready state", 0, 2),
        ("Waiting state of the attached game button", 1, 1),
        ("Unavailable state of the attached game button", 1, 1),
    ] {
        let actual = drawings
            .iter()
            .filter(|(prompt, count)| {
                prompt.contains(direction) && prompt.contains("No text") && *count == images
            })
            .count();
        assert_eq!(actual, expected, "{direction}");
    }
}
