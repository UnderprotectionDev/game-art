#![cfg(any(unix, windows))]

use gameartcraft_core::assets::Candidate;
use gameartcraft_core::{
    assets::{self, ApprovalInput},
    editing::{self, ApplyHdResizeInput, HdFit},
    generation::TargetSize,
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
fn frame_button_and_other_pieces_generate_and_a_waiting_button_can_be_a_new_asset() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let image = root.path().join("piece.png");
    let mut pixels = RgbaImage::from_pixel(48, 48, Rgba([88, 61, 32, 255]));
    pixels.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
    pixels.save(&image).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Provider {
        image,
        drawings: Mutex::default(),
    });

    let submit = |piece: &str, ready_revision| {
        let mut input = fixture()["panel"].clone();
        input["projectId"] = json!(project_id);
        input["requestId"] = json!(uuid::Uuid::new_v4());
        input["uiKit"]["piece"] = json!(piece);
        input["uiKit"]["plannedPieces"] = json!(["frame", "ready", "waiting", "other"]);
        if let Some(id) = ready_revision {
            input["referenceRevisionId"] = json!(id);
        }
        let request = serde_json::from_value(input).unwrap();
        let job = jobs.start(&projects, request, provider.clone()).unwrap();
        assert!(jobs.wait_for_project(project_id, Duration::from_secs(30)));
        let saved = jobs
            .list(&projects)
            .unwrap()
            .into_iter()
            .find(|saved| saved.id == job.id)
            .unwrap();
        assert_eq!(saved.slots[0].status(), SlotStatus::Succeeded);
        saved.slots[0].attempts[0].candidate.clone().unwrap()
    };
    let approve = |candidate: Candidate, name: &str| {
        assets::approve(
            &projects,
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

    submit("frame", None);
    submit("other", None);
    let ready = approve(submit("ready", None), "Spell button ready");
    let waiting = approve(
        submit("waiting", Some(ready.revision_id)),
        "Spell button waiting",
    );
    assert_ne!(ready.asset_id, waiting.asset_id);
    assert_eq!(
        fs::read(folder.join(&ready.revision.image_path)).unwrap(),
        fs::read(&provider.image).unwrap()
    );

    let drawings = provider.drawings.lock().unwrap();
    assert_eq!(drawings.len(), 4);
    for (direction, images) in [
        ("decorative game UI frame", 0),
        ("one game UI graphic", 0),
        ("Ready state", 0),
        ("Waiting state of the attached game button", 1),
    ] {
        assert!(drawings.iter().any(|(prompt, count)| {
            prompt.contains(direction) && prompt.contains("No text") && *count == images
        }));
    }
}
