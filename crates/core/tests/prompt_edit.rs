#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalError, ApprovalInput, ProjectAssetsInput},
    exports::{self, ListExportsInput, WritePngInput},
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ObservedInputImage, ProviderEvent,
        SlotStatus, StartJob, TerminalOutcome,
    },
    library::{GalleryPreviewInput, Library},
    projects::Projects,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

fn hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

type Submission = (Vec<u8>, String);

struct EditProvider {
    artifact: PathBuf,
    submissions: Mutex<Vec<Submission>>,
}

impl GenerationProvider for EditProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let reference = request
            .reference
            .as_ref()
            .expect("verified approved Revision");
        self.submissions
            .lock()
            .unwrap()
            .push((reference.bytes.clone(), request.provider_prompt()));
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.artifact.clone(),
            binary_version: "fixture".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
            path: self.artifact.join("image.png"),
            observed_input_images: Some(vec![ObservedInputImage {
                sha256: hash(&reference.bytes),
                matches_sent_reference: true,
            }]),
        }));
        TerminalOutcome::Completed
    }
}

/// Breaks the approval records after admission, before the queued submission.
struct UnreadableBeforeSlot(PathBuf);

impl GenerationProvider for UnreadableBeforeSlot {
    fn generate(
        &self,
        _: &AttemptRequest,
        _: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        panic!("unreadable approval records must stop the queued submission")
    }

    fn accepts_submissions(&self) -> bool {
        fs::create_dir(&self.0).unwrap();
        fs::write(self.0.join("result.generation.json"), b"{").unwrap();
        true
    }
}

#[test]
fn edits_an_exact_approved_revision_and_activates_a_correction_only_on_approval() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight edit").unwrap();
    let original = include_bytes!("fixtures/target-review/sword-tip-kept.png");
    let import_path = root.path().join("knight.png");
    fs::write(&import_path, original).unwrap();
    let imported = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &import_path,
    )
    .unwrap();
    let knight = assets::approve(
        &projects,
        ApprovalInput {
            project_id: project.id,
            result_id: imported.result_id,
            expected_sha256: imported.sha256,
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: None,
        },
    )
    .unwrap();

    let revision_path = folder.join(&knight.revision.image_path);
    let original_revision = fs::read(&revision_path).unwrap();
    let record_path = folder.join(&knight.revision.record_path);
    let original_record = fs::read(&record_path).unwrap();
    let export_path = root.path().join("game-knight.png");
    let receipt = exports::prepare_png_export(
        &projects,
        WritePngInput {
            project_id: project.id,
            revision_id: knight.revision_id,
        },
    )
    .unwrap()
    .run(&export_path, None)
    .unwrap();
    let delivered = fs::read(&export_path).unwrap();
    let parent = receipt.revision.clone();

    let artifact = root.path().join("provider");
    fs::create_dir(&artifact).unwrap();
    // The fake tool changes the sword and returns its full image as a PNG.
    let mut blue_knight = image::load_from_memory(original).unwrap().into_rgba8();
    for pixel in blue_knight
        .pixels_mut()
        .filter(|pixel| pixel.0 == [255, 240, 0, 255])
    {
        pixel.0 = [0, 80, 255, 255];
    }
    assert!(
        blue_knight
            .pixels()
            .any(|pixel| pixel.0 == [0, 80, 255, 255])
    );
    blue_knight.save(artifact.join("image.png")).unwrap();
    let edited_bytes = fs::read(artifact.join("image.png")).unwrap();
    assert_ne!(edited_bytes, original_revision);
    let provider = Arc::new(EditProvider {
        artifact,
        submissions: Mutex::default(),
    });
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let input: StartJob = serde_json::from_value(json!({
        "projectId": project.id,
        "requestId": Uuid::new_v4(),
        "prompt": "Make the sword blue",
        "candidateCount": 1,
        "settings": {"artType":"hd", "targetSize":null, "grid":"none", "transparentBackground":true},
        "editRevisionId": knight.revision_id
    })).unwrap();
    for invalid in [
        StartJob {
            candidate_count: 2,
            ..input.clone()
        },
        StartJob {
            reference_revision_id: Some(knight.revision_id),
            ..input.clone()
        },
    ] {
        assert_eq!(
            jobs.start(&projects, invalid, provider.clone()),
            Err(JobError::InvalidRequest)
        );
    }
    fs::write(&revision_path, &edited_bytes).unwrap();
    assert_eq!(
        jobs.start(&projects, input.clone(), provider.clone()),
        Err(JobError::InvalidRequest)
    );
    fs::write(&revision_path, &original_revision).unwrap();
    assert!(provider.submissions.lock().unwrap().is_empty());
    let started = jobs
        .start(&projects, input.clone(), provider.clone())
        .unwrap();
    assert_eq!(
        jobs.start(&projects, input.clone(), provider.clone())
            .unwrap()
            .id,
        started.id
    );
    let deadline = Instant::now() + Duration::from_secs(5);
    let completed = loop {
        let job = jobs.list(&projects).unwrap().remove(0);
        if job.slots[0].status() == SlotStatus::Succeeded {
            break job;
        }
        assert!(Instant::now() < deadline, "{job:?}");
        thread::sleep(Duration::from_millis(10));
    };
    let submissions = provider.submissions.lock().unwrap();
    assert_eq!(submissions.len(), 1);
    let (sent_png, sent_prompt) = &submissions[0];
    assert_eq!(sent_png, &original_revision);
    assert!(sent_prompt.contains("Edit the attached approved Revision"));
    assert!(sent_prompt.contains("Make the sword blue"));
    let candidate = completed.slots[0].attempts[0].candidate.as_ref().unwrap();
    assert_ne!(candidate.source_id, knight.revision.source_id);
    assert_ne!(candidate.result_id, knight.revision.result_id);
    assert_eq!(
        fs::read(folder.join(&candidate.image_path)).unwrap(),
        edited_bytes
    );
    let record: Value =
        serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap()).unwrap();
    assert_eq!(record["sha256"], hash(&edited_bytes));
    assert_eq!(record["generation"]["sentSettings"]["prompt"], *sent_prompt);
    assert_eq!(record["generation"]["prompt"], "Make the sword blue");
    let reference = json!({
        "role": "editSource", "assetId": knight.asset_id, "revisionId": knight.revision_id,
        "sourceId": knight.revision.source_id, "sourceVersion": knight.revision_id, "sha256": knight.revision.sha256
    });
    assert_eq!(record["generation"]["references"], json!([reference]));
    assert_eq!(record["generation"]["sentReferences"], json!([reference]));
    assert_eq!(record["generation"]["usedReferences"], json!([reference]));
    assert_eq!(record["lineage"], json!([knight.revision_id]));
    let detail = Library::new(root.path())
        .record(
            &projects,
            GalleryPreviewInput {
                project_id: project.id,
                result_id: candidate.result_id,
            },
        )
        .unwrap();
    assert_eq!(detail.edit_source.as_ref(), Some(&parent));

    let approval = ApprovalInput {
        project_id: project.id,
        result_id: candidate.result_id,
        expected_sha256: candidate.sha256.clone(),
        correction_parent: None,
        name: Some("Test Asset".into()),
        tags: vec![],
        operation_id: None,
        prepared: None,
    };
    assert_eq!(
        assets::approve(&projects, approval.clone()),
        Err(ApprovalError::CorrectionParentInvalid)
    );
    let original_entry = |projects: &Projects| {
        projects
            .current_snapshot()
            .unwrap()
            .unwrap()
            .generation_records
            .into_iter()
            .find(|entry| entry.approved_revision.as_ref() == Some(&parent))
            .unwrap()
    };
    assert_eq!(original_entry(&projects).active_revision, Some(true));
    assert_eq!(fs::read(&revision_path).unwrap(), original_revision);
    assert_eq!(fs::read(&export_path).unwrap(), delivered);
    let corrected = assets::approve(
        &projects,
        ApprovalInput {
            correction_parent: Some(parent.clone()),
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            ..approval
        },
    )
    .unwrap();
    assert_eq!(corrected.asset_id, knight.asset_id);
    assert_ne!(corrected.revision_id, knight.revision_id);
    assert_eq!(corrected.revision.source_id, candidate.source_id);
    assert_eq!(original_entry(&projects).active_revision, Some(false));
    assert_eq!(
        jobs.start(&projects, input.clone(), provider.clone())
            .unwrap()
            .id,
        started.id
    );
    assert_eq!(
        jobs.start_with_provider(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                ..input.clone()
            },
            || panic!("a historical edit source must be rejected before provider admission")
        ),
        Err(JobError::InvalidRequest)
    );
    assert_eq!(fs::read(&revision_path).unwrap(), original_revision);
    assert_eq!(fs::read(&record_path).unwrap(), original_record);
    assert_eq!(fs::read(&export_path).unwrap(), delivered);
    assert_eq!(
        exports::list_exports(
            &projects,
            ListExportsInput {
                project_id: project.id,
                asset_id: knight.asset_id,
            }
        )
        .unwrap()
        .entries[0]
            .receipt,
        receipt
    );

    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let reopened = projects.open(&folder).unwrap();
    assert!(reopened.generation_records.iter().any(|entry| {
        entry
            .approved_revision
            .as_ref()
            .is_some_and(|revision| revision.revision_id == corrected.revision_id)
            && entry.active_revision == Some(true)
            && entry.correction_parent.as_ref() == Some(&parent)
    }));
    assert_eq!(jobs.list(&projects).unwrap(), vec![completed]);
    let unreadable_revision = folder.join("assets/revision-unreadable");
    fs::create_dir(&unreadable_revision).unwrap();
    fs::write(unreadable_revision.join("result.generation.json"), b"{").unwrap();
    assert_eq!(
        jobs.start_with_provider(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                edit_revision_id: Some(corrected.revision_id),
                ..input.clone()
            },
            || panic!("unreadable approval records must stop provider admission")
        ),
        Err(JobError::ArtifactUnavailable)
    );
    fs::remove_dir_all(&unreadable_revision).unwrap();
    let queued = jobs
        .start(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                edit_revision_id: Some(corrected.revision_id),
                ..input
            },
            Arc::new(UnreadableBeforeSlot(unreadable_revision)),
        )
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let (failed, failure) = loop {
        let job = jobs
            .list(&projects)
            .unwrap()
            .into_iter()
            .find(|job| job.id == queued.id)
            .unwrap();
        let view = jobs.view(&job);
        if let Some(failure) = view.persistence_failure {
            break (view, failure);
        }
        assert!(Instant::now() < deadline, "{job:?}");
        thread::sleep(Duration::from_millis(10));
    };
    assert_eq!(failure.error, JobError::ArtifactUnavailable);
    assert!(failed.slots[0].attempts.is_empty());
}
