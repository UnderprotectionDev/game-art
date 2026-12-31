// These integration tests require the Unix project directory lock.
#![cfg(unix)]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, JobError, Jobs, ProviderEvent, RetrySlot, SlotStatus,
        StartJob, TerminalOutcome,
    },
    projects::Projects,
};
use std::{
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

// This bounds a failed test, not the latency of a Generation Job. Multiple
// durable SQLite and PNG writes can take longer on busy CI filesystems.
const JOB_COMPLETION_TIMEOUT: Duration = Duration::from_secs(30);

struct Provider(AtomicUsize);
impl GenerationProvider for Provider {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        self.0.fetch_add(1, Ordering::SeqCst);
        TerminalOutcome::Failed
    }
}

#[test]
fn one_request_creates_one_persistent_job_with_independent_slots() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Test project").unwrap();
    let journal = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&journal).unwrap();
    let provider = Arc::new(Provider(AtomicUsize::new(0)));
    let input = StartJob {
        project_id: projects.current().unwrap().id,
        request_id: Uuid::new_v4(),
        prompt: "A knight".into(),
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
    };
    let mut oversized = input.clone();
    oversized
        .settings
        .as_mut()
        .unwrap()
        .target_size
        .as_mut()
        .unwrap()
        .width = 160;
    assert_eq!(
        jobs.start_with_provider(&projects, oversized, || {
            panic!("oversized generation reached the provider")
        }),
        Err(JobError::InvalidRequest)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());

    let first = jobs
        .start(&projects, input.clone(), provider.clone())
        .unwrap();
    let duplicate = jobs
        .start(&projects, input.clone(), provider.clone())
        .unwrap();
    let mut changed = input.clone();
    changed
        .settings
        .as_mut()
        .unwrap()
        .target_size
        .as_mut()
        .unwrap()
        .width = 64;
    assert_eq!(
        jobs.start(&projects, changed, provider.clone()),
        Err(JobError::InvalidRequest)
    );
    let mut changed = input;
    changed.prompt = "A chest".into();
    assert_eq!(
        jobs.start(&projects, changed, provider.clone()),
        Err(JobError::InvalidRequest)
    );
    assert_eq!(first.id, duplicate.id);
    assert_eq!(first.slots.len(), 4);
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let saved = jobs.list(&projects).unwrap();
        assert_eq!(saved.len(), 1);
        if saved[0]
            .slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Failed)
        {
            assert_eq!(
                saved[0]
                    .slots
                    .iter()
                    .map(|slot| slot.ordinal)
                    .collect::<Vec<_>>(),
                vec![1, 2, 3, 4]
            );
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(provider.0.load(Ordering::SeqCst), 4);
    let reopened = Jobs::new(&journal).unwrap().list(&projects).unwrap();
    assert_eq!(reopened[0].id, first.id);
}

use std::path::PathBuf;
struct ImageProvider {
    artifact_root: PathBuf,
    completed: std::sync::mpsc::SyncSender<()>,
    resume: std::sync::Mutex<std::sync::mpsc::Receiver<()>>,
}
impl GenerationProvider for ImageProvider {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.artifact_root.clone(),
            binary_version: "0.174.0".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            tool_id: "image".into(),
        });
        let event = |turn: &str, item: &str| ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id: turn.into(),
            tool_id: item.into(),
            observed_input_images: None,
            path: self.artifact_root.join("source.png"),
        };
        assert!(!observe(event("another-turn", "image")));
        assert!(!observe(event("turn", "another-image")));
        assert!(observe(event("turn", "image")));
        observe(event("turn", "image"));
        self.completed.send(()).unwrap();
        self.resume.lock().unwrap().recv().unwrap();
        TerminalOutcome::Failed
    }
}

#[test]
fn verified_artifact_is_available_before_terminal_and_survives_terminal_failure() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let artifact_root = root.path().join("provider");
    std::fs::create_dir(&folder).unwrap();
    std::fs::create_dir(&artifact_root).unwrap();
    let original = include_bytes!("fixtures/populated-project/assets/knight/source.png");
    std::fs::write(artifact_root.join("source.png"), original).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let (completed, ready) = std::sync::mpsc::sync_channel(0);
    let (resume, waiting) = std::sync::mpsc::sync_channel(0);
    jobs.start(
        &projects,
        StartJob {
            project_id: projects.current().unwrap().id,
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
        Arc::new(ImageProvider {
            artifact_root: artifact_root.clone(),
            completed,
            resume: std::sync::Mutex::new(waiting),
        }),
    )
    .unwrap();
    ready.recv_timeout(Duration::from_secs(5)).unwrap();
    let saved = jobs.list(&projects).unwrap();
    let slot = &saved[0].slots[0];
    assert_eq!(slot.status(), SlotStatus::CandidateAwaitingTurn);
    let candidate = slot.attempts[0].candidate.clone().unwrap();
    assert_eq!(
        (candidate.width, candidate.height, candidate.has_alpha),
        (2, 2, true)
    );
    assert_eq!(
        candidate.sha256,
        "5e9b433537f5a04b4f4d2ee36abd7352ed796d226e68b93611ededc94642db03"
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
    assert_eq!(
        std::fs::read(artifact_root.join("source.png")).unwrap(),
        original
    );
    let record: serde_json::Value =
        serde_json::from_slice(&std::fs::read(folder.join(&candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(
        record["targetSize"],
        serde_json::json!({"width":32,"height":32})
    );
    assert_eq!(
        record["generation"]["requestedSettings"]["artType"],
        "pixelArt"
    );
    assert_eq!(record["generation"]["requestedSettings"]["grid"], "auto");
    assert_eq!(
        record["generation"]["requestedSettings"]["transparentBackground"],
        true
    );
    assert_eq!(
        record["generation"]["requestedSettings"]["candidateCount"],
        1
    );
    assert_eq!(
        record["generation"]["sentSettings"]["prompt"],
        "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.\n\nCreate pixel art. Design a sprite that reads clearly at a logical size of 32 x 32 pixels. Use a clear silhouette, a limited color palette, and large, uniformly sized square pixels on a single grid. Keep the full sprite large in the frame with a small margin. Separate the defining features with high-contrast, solid color clusters and hard edges. Avoid antialiasing, gradients, and fine texture. Request a transparent background.\n\nKnight"
    );
    assert_eq!(
        record["generation"]["actualSettings"]["quality"],
        serde_json::Value::Null
    );
    assert_eq!(record["generation"]["turnStatus"], "pending");
    assert_eq!(record["generation"]["approval"], "pending");
    assert_eq!(record["generation"]["references"], serde_json::json!([]));
    assert_eq!(
        record["generation"]["usedReferences"],
        serde_json::Value::Null
    );
    let retry = RetrySlot {
        project_id: projects.current().unwrap().id,
        job_id: saved[0].id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    let retry_provider = Arc::new(Provider(AtomicUsize::new(0)));
    assert_eq!(
        jobs.retry(&projects, retry, retry_provider.clone()),
        Err(JobError::RetryNotEligible)
    );
    assert_eq!(retry_provider.0.load(Ordering::SeqCst), 0);
    resume.send(()).unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let saved = jobs.list(&projects).unwrap();
        let slot = &saved[0].slots[0];
        if slot.status() == SlotStatus::CandidateTurnIncomplete {
            assert_eq!(slot.attempts[0].candidate.as_ref(), Some(&candidate));
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(retry_provider.0.load(Ordering::SeqCst), 0);
    let original_record = std::fs::read(folder.join(&candidate.record_path)).unwrap();
    // Approval uses the verified Candidate, not an invented terminal success.
    use gameartcraft_core::{
        assets::{self, ApprovalInput, PreparedApproval},
        editing::{self, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
    };
    let request = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: retry.project_id,
        result_id: candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, request).unwrap();
    let job_before = jobs.list(&projects).unwrap();
    let approval = assets::approve(
        &projects,
        ApprovalInput {
            project_id: retry.project_id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256.clone(),
            correction_parent: None,
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            prepared: Some(PreparedApproval {
                request,
                metadata: preview.metadata,
            }),
        },
    )
    .unwrap();
    assert_eq!(jobs.list(&projects).unwrap(), job_before);
    assert_eq!(
        std::fs::read(folder.join(&approval.revision.image_path)).unwrap(),
        preview.target_png
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.record_path)).unwrap(),
        original_record
    );
    let revision_record: serde_json::Value = serde_json::from_slice(
        &std::fs::read(folder.join(&approval.revision.record_path)).unwrap(),
    )
    .unwrap();
    assert_eq!(
        revision_record["lineage"],
        serde_json::json!([candidate.result_id])
    );
    let parent = projects
        .current_snapshot()
        .unwrap()
        .unwrap()
        .generation_records
        .into_iter()
        .find_map(|entry| entry.approved_revision)
        .unwrap();
    let corrected = editing::apply_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            result_id: approval.revision.result_id,
            target_size: TargetSize {
                width: 64,
                height: 64,
            },
            ..request
        },
    )
    .unwrap()
    .candidate;
    let revision = assets::approve(
        &projects,
        ApprovalInput {
            project_id: retry.project_id,
            result_id: corrected.result_id,
            expected_sha256: corrected.sha256.clone(),
            prepared: None,
            correction_parent: Some(parent),
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
        },
    )
    .unwrap();
    assert_eq!(revision.asset_id, approval.asset_id);
    assert_ne!(revision.revision_id, approval.revision_id);
    assert_eq!(jobs.list(&projects).unwrap(), job_before);
    assert_eq!(
        projects
            .reference_preview(retry.project_id, approval.revision_id)
            .unwrap(),
        preview.target_png
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.record_path)).unwrap(),
        original_record
    );
    jobs.retry(&projects, retry, retry_provider.clone())
        .unwrap();
    loop {
        let saved = jobs.list(&projects).unwrap();
        let slot = &saved[0].slots[0];
        if slot.attempts.len() == 2 && slot.status() == SlotStatus::Failed {
            assert_eq!(saved[0].id, retry.job_id);
            assert_eq!(slot.id, retry.slot_id);
            assert_eq!(slot.attempts[0].candidate.as_ref(), Some(&candidate));
            assert_eq!(slot.attempts[0].terminal, Some(TerminalOutcome::Failed));
            assert_eq!(saved[0].view().verified_count, 1);
            assert_eq!(
                jobs.preview(
                    &projects,
                    &retry.project_id.to_string(),
                    &retry.job_id.to_string(),
                    &candidate.result_id.to_string()
                )
                .unwrap(),
                original
            );
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(retry_provider.0.load(Ordering::SeqCst), 1);
    assert_eq!(
        std::fs::read(folder.join(&candidate.record_path)).unwrap(),
        original_record
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let moved = root.path().join("moved-project");
    std::fs::rename(&folder, &moved).unwrap();
    // Recover in a fresh session using only the project folder.
    let recovered = Projects::default().open(&moved).unwrap();
    assert_eq!(recovered.generation_records.len(), 4);
    assert_eq!(
        recovered
            .generation_records
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref())
            .count(),
        2
    );
    let source_record = std::fs::read(moved.join(&candidate.record_path)).unwrap();
    assert_eq!(source_record, original_record);
    assert_eq!(
        std::fs::read(moved.join(&candidate.image_path)).unwrap(),
        original
    );
    let source_record: serde_json::Value = serde_json::from_slice(&source_record).unwrap();
    assert_eq!(source_record["schemaVersion"], 1);
    assert_eq!(source_record["sourceSha256"], candidate.sha256);
    let generation = &source_record["generation"];
    assert_eq!(generation["provider"], "codex-app-server");
    assert_eq!(generation["protocolVersion"], "v2");
    assert_eq!(generation["binaryVersion"], "0.174.0");
    assert_eq!(generation["prompt"], "Knight");
    assert_eq!(
        generation["actualSettings"]["quality"],
        serde_json::Value::Null
    );
    assert_eq!(generation["usedReferences"], serde_json::Value::Null);
    assert_eq!(generation["pngStatus"], "verified");
    assert_eq!(generation["turnStatus"], "failed");
    assert_eq!(generation["errorReason"], "failed");
    assert_eq!(generation["approval"], "pending");

    let local_record = std::fs::read(moved.join(&approval.revision.record_path)).unwrap();
    assert_eq!(
        serde_json::from_slice::<serde_json::Value>(&local_record).unwrap(),
        revision_record
    );
    assert_eq!(revision_record["kind"], "local");
    assert_eq!(revision_record["sourceSha256"], candidate.sha256);
    assert_eq!(revision_record["sha256"], approval.revision.sha256);
    assert_ne!(revision_record["sha256"], revision_record["sourceSha256"]);
    assert_eq!(
        std::fs::read(moved.join(&approval.revision.image_path)).unwrap(),
        preview.target_png
    );
}

struct FourOutcomes {
    root: PathBuf,
    submissions: AtomicUsize,
}
impl GenerationProvider for FourOutcomes {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let index = self.submissions.fetch_add(1, Ordering::SeqCst);
        if index == 3 {
            return TerminalOutcome::Unknown;
        }
        observe(ProviderEvent::Bound {
            thread_id: format!("thread-{index}"),
            turn_id: format!("turn-{index}"),
            artifact_root: self.root.clone(),
            binary_version: "0.174.0".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: format!("thread-{index}"),
            turn_id: format!("turn-{index}"),
            tool_id: "image".into(),
        });
        if index != 1 {
            observe(ProviderEvent::ImageCompleted {
                thread_id: format!("thread-{index}"),
                turn_id: format!("turn-{index}"),
                tool_id: "image".into(),
                observed_input_images: None,
                path: self.root.join(if index == 0 {
                    "valid.png"
                } else {
                    "invalid.png"
                }),
            });
        }
        TerminalOutcome::Completed
    }
}

#[test]
fn successful_terminal_does_not_rescue_missing_or_invalid_png_and_unknown_stays_distinct() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(
        root.path().join("valid.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    std::fs::write(root.path().join("invalid.png"), b"not a PNG").unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(FourOutcomes {
        root: root.path().into(),
        submissions: AtomicUsize::new(0),
    });
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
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
            provider.clone(),
        )
        .unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let saved = jobs.list(&projects).unwrap();
        let current = &saved[0];
        if current.slots[3].status() == SlotStatus::Unknown {
            assert_eq!(
                current
                    .slots
                    .iter()
                    .map(|slot| slot.status())
                    .collect::<Vec<_>>(),
                vec![
                    SlotStatus::Succeeded,
                    SlotStatus::Failed,
                    SlotStatus::Failed,
                    SlotStatus::Unknown
                ]
            );
            assert!(!current.slots[1].attempts[0].artifact_invalid);
            assert!(current.slots[2].attempts[0].artifact_invalid);
            assert_eq!(current.view().verified_count, 1);
            assert_eq!(current.view().succeeded_count, 1);
            let candidate = current.slots[0].attempts[0].candidate.as_ref().unwrap();
            let preview = jobs
                .preview(
                    &projects,
                    &projects.current().unwrap().id.to_string(),
                    &job.id.to_string(),
                    &candidate.result_id.to_string(),
                )
                .unwrap();
            assert_eq!(
                preview,
                include_bytes!("fixtures/populated-project/assets/knight/source.png")
            );
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 4);
    let before = jobs.list(&projects).unwrap().remove(0);
    let slot = &before.slots[3];
    let retry = RetrySlot {
        project_id: projects.current().unwrap().id,
        job_id: job.id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    jobs.retry(&projects, retry, provider.clone()).unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let after = jobs.list(&projects).unwrap().remove(0);
        if after.slots[3].attempts.len() == 2 && after.slots[3].status() == SlotStatus::Failed {
            assert_eq!(after.slots[..3], before.slots[..3]);
            assert_eq!(after.slots[3].attempts[0], slot.attempts[0]);
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 5);
}

#[cfg(unix)]
mod ownership {
    use super::*;
    use gameartcraft_core::projects::ProjectError;
    use std::{fs, io::Write, process::Command};

    struct BlockingProvider {
        requests: PathBuf,
        active: Option<std::sync::mpsc::SyncSender<()>>,
        resume: Option<std::sync::Mutex<std::sync::mpsc::Receiver<()>>>,
    }
    impl GenerationProvider for BlockingProvider {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            let mut file = fs::OpenOptions::new()
                .append(true)
                .create(true)
                .open(&self.requests)
                .unwrap();
            writeln!(file, "{}", request.attempt_id).unwrap();
            file.sync_all().unwrap();
            if let Some(active) = &self.active {
                active.send(()).unwrap();
            }
            if let Some(resume) = &self.resume {
                resume.lock().unwrap().recv().unwrap();
            }
            TerminalOutcome::Failed
        }
    }

    #[test]
    fn contender_process() {
        let Some(root) = std::env::var_os("GAC_JOB_CONTENDER_ROOT") else {
            return;
        };
        let root = PathBuf::from(root);
        let mut contender = Projects::default();
        assert_eq!(
            contender.open(&root.join("project")),
            Err(ProjectError::OwnershipBlocked)
        );
        let jobs = Jobs::new(&root.join("jobs.sqlite3")).unwrap();
        let result = jobs.start(
            &contender,
            StartJob {
                project_id: Uuid::new_v4(),
                request_id: Uuid::new_v4(),
                prompt: "Contender".into(),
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
            Arc::new(BlockingProvider {
                requests: root.join("requests"),
                active: None,
                resume: None,
            }),
        );
        assert_eq!(result, Err(JobError::ProjectRequired));
    }

    #[test]
    fn active_attempt_retains_lock_across_project_close_and_blocks_independent_process() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let mut owner = Projects::default();
        owner.create(&folder, "Project").unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let (active, started) = std::sync::mpsc::sync_channel(0);
        let (resume, waiting) = std::sync::mpsc::sync_channel(0);
        jobs.start(
            &owner,
            StartJob {
                project_id: owner.current().unwrap().id,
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
            Arc::new(BlockingProvider {
                requests: root.path().join("requests"),
                active: Some(active),
                resume: Some(std::sync::Mutex::new(waiting)),
            }),
        )
        .unwrap();
        started.recv_timeout(Duration::from_secs(5)).unwrap();
        let before = jobs.list(&owner).unwrap();
        assert_eq!(before[0].slots[0].status(), SlotStatus::Running);
        owner.close();
        let result = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "ownership::contender_process"])
            .env("GAC_JOB_CONTENDER_ROOT", root.path())
            .status()
            .unwrap();
        assert!(result.success());
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
        resume.send(()).unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        loop {
            match owner.open(&folder) {
                Ok(_) => break,
                Err(ProjectError::OwnershipBlocked) => {
                    assert!(Instant::now() < deadline);
                    thread::sleep(Duration::from_millis(10));
                }
                result => panic!("Unexpected project outcome {result:?}"),
            }
        }
        let after = jobs.list(&owner).unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(after[0].id, before[0].id);
        assert_eq!(after[0].slots[0].attempts.len(), 1);
        assert_eq!(
            after[0].slots[0].attempts[0].id,
            before[0].slots[0].attempts[0].id
        );
        assert_eq!(after[0].slots[0].status(), SlotStatus::Failed);
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
    }
}

#[test]
fn retries_only_the_explicit_failed_slot_in_the_same_job() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(RetryProvider {
        artifact_root: root.path().into(),
        submissions: Default::default(),
    });
    std::fs::write(
        root.path().join("source.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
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
            provider.clone(),
        )
        .unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    let before = loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        if current.slots[3].status() == SlotStatus::Failed {
            break current;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    assert_eq!(before.view().succeeded_count, 3);
    assert_eq!(provider.submissions.lock().unwrap().len(), 4);
    let slot = &before.slots[3];
    let retry = RetrySlot {
        project_id: project.id,
        job_id: job.id,
        slot_id: slot.id,
        attempt_id: slot.attempts[0].id,
    };
    assert_eq!(
        jobs.retry(
            &projects,
            RetrySlot {
                slot_id: before.slots[0].id,
                attempt_id: before.slots[0].attempts[0].id,
                ..retry
            },
            provider.clone()
        ),
        Err(JobError::RetryNotEligible)
    );
    jobs.retry(&projects, retry, provider.clone()).unwrap();
    // A duplicate command can arrive before or after the new attempt starts.
    let _ = jobs.retry(&projects, retry, provider.clone());
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let current = jobs.list(&projects).unwrap().remove(0);
        if current.slots[3].attempts.len() == 2
            && current.slots[3].status() == SlotStatus::Succeeded
        {
            assert_eq!(current.id, before.id);
            assert_eq!(current.slots[..3], before.slots[..3]);
            assert_eq!(current.slots[3].attempts[0], slot.attempts[0]);
            assert_ne!(current.slots[3].attempts[1].id, slot.attempts[0].id);
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(
        jobs.retry(&projects, retry, provider.clone()),
        Err(JobError::RetryNotEligible)
    );
    let sent = provider.submissions.lock().unwrap();
    assert_eq!(
        *sent,
        vec![
            before.slots[0].id,
            before.slots[1].id,
            before.slots[2].id,
            slot.id,
            slot.id
        ]
    );
    let reopened = Jobs::new(&root.path().join("jobs.sqlite3"))
        .unwrap()
        .list(&projects)
        .unwrap();
    assert_eq!(reopened[0].view().succeeded_count, 4);
    assert_eq!(reopened[0].slots[3].attempts.len(), 2);
}

struct RetryProvider {
    artifact_root: PathBuf,
    submissions: std::sync::Mutex<Vec<Uuid>>,
}

impl GenerationProvider for RetryProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let mut submissions = self.submissions.lock().unwrap();
        submissions.push(request.slot_id);
        if submissions.len() == 4 {
            return TerminalOutcome::Failed;
        }
        let turn_id = request.attempt_id.to_string();
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: turn_id.clone(),
            artifact_root: self.artifact_root.clone(),
            binary_version: "0.174.0".into(),
        });
        observe(ProviderEvent::ImageStarted {
            thread_id: "thread".into(),
            turn_id: turn_id.clone(),
            tool_id: "image".into(),
        });
        assert!(observe(ProviderEvent::ImageCompleted {
            thread_id: "thread".into(),
            turn_id,
            tool_id: "image".into(),
            observed_input_images: None,
            path: self.artifact_root.join("source.png"),
        }));
        TerminalOutcome::Completed
    }
}

struct FailThenWait {
    entered: std::sync::mpsc::SyncSender<()>,
    resume: std::sync::Mutex<std::sync::mpsc::Receiver<()>>,
    count: AtomicUsize,
}

impl GenerationProvider for FailThenWait {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        if self.count.fetch_add(1, Ordering::SeqCst) == 1 {
            self.entered.send(()).unwrap();
            self.resume.lock().unwrap().recv().unwrap();
        }
        TerminalOutcome::Failed
    }
}

#[test]
fn retry_queued_during_another_slot_keeps_newer_progress_and_deduplicates_delivery() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let (entered, active) = std::sync::mpsc::sync_channel(0);
    let (resume, waiting) = std::sync::mpsc::sync_channel(0);
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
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
            Arc::new(FailThenWait {
                entered,
                resume: std::sync::Mutex::new(waiting),
                count: AtomicUsize::new(0),
            }),
        )
        .unwrap();
    active.recv_timeout(Duration::from_secs(5)).unwrap();
    let before = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(before.slots[1].status(), SlotStatus::Running);
    let retry_provider = Arc::new(Provider(AtomicUsize::new(0)));
    let retry = RetrySlot {
        project_id: project.id,
        job_id: job.id,
        slot_id: before.slots[0].id,
        attempt_id: before.slots[0].attempts[0].id,
    };
    assert_eq!(
        jobs.retry(
            &projects,
            RetrySlot {
                slot_id: before.slots[1].id,
                attempt_id: before.slots[1].attempts[0].id,
                ..retry
            },
            retry_provider.clone()
        ),
        Err(JobError::RetryNotEligible)
    );
    jobs.retry(&projects, retry, retry_provider.clone())
        .unwrap();
    jobs.retry(&projects, retry, retry_provider.clone())
        .unwrap();
    // A subsequent job is a FIFO barrier for both queued commands.
    let barrier = jobs
        .start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
                request_id: Uuid::new_v4(),
                prompt: "Barrier".into(),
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
            Arc::new(Provider(AtomicUsize::new(0))),
        )
        .unwrap();
    assert_eq!(retry_provider.0.load(Ordering::SeqCst), 0);
    resume.send(()).unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    loop {
        let saved = jobs.list(&projects).unwrap();
        if saved
            .iter()
            .find(|current| current.id == barrier.id)
            .unwrap()
            .slots[0]
            .status()
            == SlotStatus::Failed
        {
            let current = saved.iter().find(|current| current.id == job.id).unwrap();
            assert_eq!(current.slots[0].attempts.len(), 2);
            assert_eq!(current.slots[0].attempts[0], before.slots[0].attempts[0]);
            assert_eq!(current.slots[1].attempts.len(), 1);
            assert_eq!(
                current.slots[1].attempts[0].id,
                before.slots[1].attempts[0].id
            );
            assert_eq!(current.slots[1].status(), SlotStatus::Failed);
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(retry_provider.0.load(Ordering::SeqCst), 1);
}

#[test]
fn stale_start_command_cannot_target_a_different_open_project() {
    let root = tempfile::tempdir().unwrap();
    let mut projects = Projects::default();
    let first = root.path().join("first");
    let second = root.path().join("second");
    std::fs::create_dir(&first).unwrap();
    std::fs::create_dir(&second).unwrap();
    let project = projects.create(&first, "First").unwrap();
    let input = StartJob {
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
    };
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.close_project_session(&mut projects, Duration::from_secs(5))
        .unwrap();
    projects.create(&second, "Second").unwrap();
    let provider = Arc::new(Provider(AtomicUsize::new(0)));
    assert_eq!(
        jobs.start(&projects, input, provider.clone()),
        Err(JobError::ProjectRequired)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());
    assert_eq!(provider.0.load(Ordering::SeqCst), 0);
}

#[test]
fn terminal_artifact_persistence_failure_is_correlated_and_cancel_reconciles_without_resubmission()
{
    terminal_persistence_failure(false);
}
#[test]
fn terminal_journal_persistence_failure_is_correlated_and_saved_without_cancel() {
    terminal_persistence_failure(true);
}
fn terminal_persistence_failure(journal_failure: bool) {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let artifact_root = root.path().join("provider");
    std::fs::create_dir(&folder).unwrap();
    std::fs::create_dir(&artifact_root).unwrap();
    let original = include_bytes!("fixtures/populated-project/assets/knight/source.png");
    std::fs::write(artifact_root.join("source.png"), original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    let (completed, ready) = std::sync::mpsc::sync_channel(0);
    let (resume, waiting) = std::sync::mpsc::sync_channel(0);
    let job = jobs
        .start(
            &projects,
            StartJob {
                project_id: project.id,
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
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
            Arc::new(ImageProvider {
                artifact_root,
                completed,
                resume: std::sync::Mutex::new(waiting),
            }),
        )
        .unwrap();
    ready.recv_timeout(Duration::from_secs(5)).unwrap();
    let saved = jobs.list(&projects).unwrap();
    let slot = &saved[0].slots[0];
    let attempt = &slot.attempts[0];
    let candidate = attempt.candidate.clone().unwrap();
    let record = folder.join(&candidate.record_path);
    let backup = root.path().join("record-backup");
    if journal_failure {
        let connection = rusqlite::Connection::open(&path).unwrap();
        connection.execute_batch("CREATE TRIGGER fail_terminal_save BEFORE UPDATE ON jobs BEGIN SELECT RAISE(ABORT, 'fixture write failure'); END;").unwrap();
    } else {
        std::fs::rename(&record, &backup).unwrap();
    }
    resume.send(()).unwrap();
    if journal_failure {
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        let locked = loop {
            let view = jobs.view(&jobs.list(&projects).unwrap()[0]);
            if view.persistence_failure.is_some() {
                break view;
            }
            assert!(std::time::Instant::now() < deadline, "{view:#?}");
            std::thread::sleep(Duration::from_millis(20));
        };
        let failure = locked.persistence_failure.unwrap();
        assert_eq!(failure.error, JobError::JournalUnavailable);
        assert_eq!(failure.slot_id, Some(slot.id));
        assert_eq!(failure.attempt_id, Some(attempt.id));
        assert!(failure.retrying);
        assert!(locked.can_cancel);
        assert!(!locked.slots[0].retry_eligible);
        assert_eq!(locked.slots[0].status, SlotStatus::CandidateTurnIncomplete);
        assert_eq!(
            locked.slots[0].attempts[0].terminal,
            Some(TerminalOutcome::Failed)
        );
        assert_eq!(
            locked.slots[0].attempts[0].candidate.as_ref(),
            Some(&candidate)
        );
        assert!(locked.slots[1].attempts.is_empty());
        assert!(!jobs.wait_for_project(project.id, Duration::from_millis(300)));
        assert!(matches!(
            ready.try_recv(),
            Err(std::sync::mpsc::TryRecvError::Empty)
        ));

        rusqlite::Connection::open(&path)
            .unwrap()
            .execute_batch("DROP TRIGGER fail_terminal_save;")
            .unwrap();
        ready.recv_timeout(Duration::from_secs(5)).unwrap();
        resume.send(()).unwrap();
        assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
        let saved = jobs.view(&jobs.list(&projects).unwrap()[0]);
        assert!(saved.persistence_failure.is_none());
        assert!(!saved.can_cancel);
        assert_eq!(saved.slots[0].attempts, locked.slots[0].attempts);
        assert_eq!(saved.slots[1].attempts.len(), 1);
        assert_eq!(
            std::fs::read(folder.join(&candidate.image_path)).unwrap(),
            original
        );
        return;
    }
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap();
    let view = jobs.view(&saved[0]);
    let failure = view.persistence_failure.unwrap();
    assert_eq!(failure.error, JobError::ArtifactUnavailable);
    assert!(!failure.retrying);
    assert_eq!(failure.slot_id, Some(slot.id));
    assert_eq!(failure.attempt_id, Some(attempt.id));
    assert!(view.can_cancel);
    assert!(!view.paused);
    assert!(!view.slots[0].retry_eligible);
    assert_eq!(
        jobs.cancel(&projects, project.id, job.id),
        Err(JobError::ArtifactUnavailable)
    );
    assert!(
        jobs.view(&jobs.list(&projects).unwrap()[0])
            .persistence_failure
            .is_some()
    );
    std::fs::rename(&backup, &record).unwrap();
    let reconciled = jobs.cancel(&projects, project.id, job.id).unwrap();
    assert_eq!(
        reconciled.slots[0].status(),
        SlotStatus::CandidateTurnIncomplete
    );
    assert_eq!(
        reconciled.slots[0].attempts[0].terminal,
        Some(TerminalOutcome::Unknown)
    );
    assert_eq!(
        reconciled.slots[0].attempts[0].candidate.as_ref(),
        Some(&candidate)
    );
    assert_eq!(reconciled.slots[1].status(), SlotStatus::Cancelled);
    assert!(reconciled.slots[1].attempts.is_empty());
    assert!(jobs.view(&reconciled).persistence_failure.is_none());
    assert_eq!(
        std::fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
}

#[test]
fn distinct_text_jobs_preserve_pixel_art_and_hd_intent_for_every_candidate() {
    use gameartcraft_core::generation::{ArtType, GenerationSettings, Grid, TargetSize};
    use serde_json::{Value, json};
    use std::collections::HashSet;

    struct TextProvider {
        root: PathBuf,
        requests: std::sync::Mutex<Vec<(Uuid, String, GenerationSettings)>>,
    }
    impl GenerationProvider for TextProvider {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            self.requests.lock().unwrap().push((
                request.attempt_id,
                request.provider_prompt(),
                request.settings.unwrap(),
            ));
            let turn = request.attempt_id.to_string();
            observe(ProviderEvent::Bound {
                thread_id: format!("thread-{turn}"),
                turn_id: turn.clone(),
                artifact_root: self.root.clone(),
                binary_version: "0.174.0".into(),
            });
            observe(ProviderEvent::ImageStarted {
                thread_id: format!("thread-{turn}"),
                turn_id: turn.clone(),
                tool_id: "image".into(),
            });
            assert!(observe(ProviderEvent::ImageCompleted {
                thread_id: format!("thread-{turn}"),
                turn_id: turn,
                tool_id: "image".into(),
                path: self.root.join("source.png"),
                observed_input_images: Some(vec![]),
            }));
            TerminalOutcome::Completed
        }
    }

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let artifact_root = root.path().join("provider");
    std::fs::create_dir(&folder).unwrap();
    std::fs::create_dir(&artifact_root).unwrap();
    std::fs::write(
        artifact_root.join("source.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(TextProvider {
        root: artifact_root,
        requests: Default::default(),
    });
    let pixel_art = GenerationSettings::default();
    let rectangular_pixel_art = GenerationSettings {
        target_size: Some(TargetSize {
            width: 24,
            height: 40,
        }),
        grid: Grid::None,
        transparent_background: false,
        ..pixel_art
    };
    let hd = GenerationSettings {
        art_type: ArtType::Hd,
        target_size: Some(TargetSize {
            width: 1920,
            height: 1080,
        }),
        grid: Grid::None,
        transparent_background: false,
    };
    let mut result_ids = HashSet::new();
    let mut source_ids = HashSet::new();
    let mut turn_ids = HashSet::new();
    for (prompt, count, settings, direction) in [
        (
            "A merchant NPC",
            1,
            rectangular_pixel_art,
            "Create pixel art. Design a sprite that reads clearly at a logical size of 24 x 40 pixels. Use a clear silhouette, a limited color palette, and large, uniformly sized square pixels on a single grid. Keep the full sprite large in the frame with a small margin. Separate the defining features with high-contrast, solid color clusters and hard edges. Avoid antialiasing, gradients, and fine texture.",
        ),
        (
            "A knight",
            4,
            pixel_art,
            "Create pixel art. Design a sprite that reads clearly at a logical size of 32 x 32 pixels. Use a clear silhouette, a limited color palette, and large, uniformly sized square pixels on a single grid. Keep the full sprite large in the frame with a small margin. Separate the defining features with high-contrast, solid color clusters and hard edges. Avoid antialiasing, gradients, and fine texture. Request a transparent background.",
        ),
        ("A creature", 1, hd, "Create HD artwork, not pixel art."),
    ] {
        let accepted = jobs
            .start(
                &projects,
                StartJob {
                    project_id: project.id,
                    request_id: Uuid::new_v4(),
                    prompt: prompt.into(),
                    candidate_count: count,
                    settings: Some(settings),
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
                provider.clone(),
            )
            .unwrap();
        let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
        let saved = loop {
            let job = jobs
                .list(&projects)
                .unwrap()
                .into_iter()
                .find(|job| job.id == accepted.id)
                .unwrap();
            if job
                .slots
                .iter()
                .all(|slot| slot.status() == SlotStatus::Succeeded)
            {
                break job;
            }
            assert!(Instant::now() < deadline);
            thread::sleep(Duration::from_millis(10));
        };
        assert_eq!(saved.request, accepted.request);
        assert_eq!(saved.slots.len(), count as usize);
        for slot in saved.slots {
            assert_eq!(slot.attempts.len(), 1);
            let attempt = &slot.attempts[0];
            assert!(turn_ids.insert(attempt.turn_id.clone().unwrap()));
            let candidate = attempt.candidate.as_ref().unwrap();
            assert!(result_ids.insert(candidate.result_id));
            assert!(source_ids.insert(candidate.source_id));
            let record: Value = serde_json::from_slice(
                &std::fs::read(folder.join(&candidate.record_path)).unwrap(),
            )
            .unwrap();
            assert_eq!(record["targetSize"], json!(settings.target_size));
            assert_eq!(record["width"], 2);
            assert_eq!(record["height"], 2);
            assert_eq!(record["resultId"], json!(candidate.result_id));
            assert_eq!(record["sourceId"], json!(candidate.source_id));
            let generation = &record["generation"];
            assert_eq!(generation["jobId"], json!(accepted.id));
            assert_eq!(generation["slotId"], json!(slot.id));
            assert_eq!(generation["attemptId"], json!(attempt.id));
            assert_eq!(generation["turnId"], json!(attempt.turn_id));
            assert_eq!(generation["prompt"], prompt);
            assert_eq!(
                generation["requestedSettings"]["artType"],
                json!(settings.art_type)
            );
            assert_eq!(
                generation["requestedSettings"]["grid"],
                json!(settings.grid)
            );
            assert_eq!(
                generation["requestedSettings"]["targetSize"],
                json!(settings.target_size)
            );
            assert_eq!(generation["requestedSettings"]["candidateCount"], count);
            assert_eq!(generation["usedReferences"], json!([]));
            let requests = provider.requests.lock().unwrap();
            let (_, sent, sent_settings) = requests
                .iter()
                .find(|request| request.0 == attempt.id)
                .unwrap();
            assert_eq!(*sent_settings, settings);
            assert_eq!(
                sent,
                &format!(
                    "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.\n\n{direction}\n\n{prompt}"
                )
            );
            assert_eq!(generation["sentSettings"], json!({"prompt": sent}));
            assert_eq!(generation["actualSettings"]["artType"], Value::Null);
            assert_eq!(
                generation["actualSettings"]["transparentBackground"],
                Value::Null
            );
            assert_eq!(generation["turnStatus"], "completed");
        }
    }
    assert_eq!(provider.requests.lock().unwrap().len(), 6);
    assert_eq!(result_ids.len(), 6);
    assert_eq!(source_ids.len(), 6);
    assert_eq!(turn_ids.len(), 6);
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    assert_eq!(projects.open(&folder).unwrap().generation_records.len(), 6);
}

#[test]
fn four_slot_target_review_distinguishes_a_lost_sword_tip_without_another_job() {
    use gameartcraft_core::{
        editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
        generation::TargetSize,
    };
    struct FourCandidates {
        root: PathBuf,
        submissions: AtomicUsize,
    }
    impl GenerationProvider for FourCandidates {
        fn generate(
            &self,
            _: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            let index = self.submissions.fetch_add(1, Ordering::SeqCst);
            let thread_id = format!("thread-{index}");
            let turn_id = format!("turn-{index}");
            observe(ProviderEvent::Bound {
                thread_id: thread_id.clone(),
                turn_id: turn_id.clone(),
                artifact_root: self.root.clone(),
                binary_version: "0.174.0".into(),
            });
            observe(ProviderEvent::ImageStarted {
                thread_id: thread_id.clone(),
                turn_id: turn_id.clone(),
                tool_id: "image".into(),
            });
            assert!(observe(ProviderEvent::ImageCompleted {
                thread_id,
                turn_id,
                tool_id: "image".into(),
                observed_input_images: None,
                path: self.root.join(format!("{index}.png")),
            }));
            TerminalOutcome::Completed
        }
    }

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    // The sword ends at (25, 5) in the logical grid. One Candidate has a
    // full cell at its tip; another has a thin, off-center source detail.
    std::fs::write(
        root.path().join("0.png"),
        include_bytes!("fixtures/target-review/sword-tip-kept.png"),
    )
    .unwrap();
    std::fs::write(
        root.path().join("1.png"),
        include_bytes!("fixtures/target-review/sword-tip-lost.png"),
    )
    .unwrap();
    std::fs::write(
        root.path().join("2.png"),
        include_bytes!("fixtures/real-grid/uncertain-draft.png"),
    )
    .unwrap();
    std::fs::write(
        root.path().join("3.png"),
        include_bytes!("fixtures/real-grid/clean-guided.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Review").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(FourCandidates {
        root: root.path().into(),
        submissions: AtomicUsize::new(0),
    });
    jobs.start(
        &projects,
        StartJob {
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: "Knight with sword".into(),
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
        provider.clone(),
    )
    .unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    let job = loop {
        let mut list = jobs.list(&projects).unwrap();
        if list[0].view().succeeded_count == 4 {
            break list.remove(0);
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(20));
    };
    let mut previews = Vec::new();
    let mut inputs = Vec::new();
    let mut originals = Vec::new();
    for slot in &job.slots {
        let candidate = slot.attempts[0].candidate.as_ref().unwrap();
        let original = std::fs::read(folder.join(&candidate.image_path)).unwrap();
        let input = ApplyPixelGridInput {
            sampling: None,
            guide_revision_id: None,
            colors: None,
            trim: false,
            project_id: project.id,
            result_id: candidate.result_id,
            target_size: TargetSize {
                width: 32,
                height: 32,
            },
            manual_grid: None,
            fit: GridFit::Pad,
            palette_id: None,
            alpha_threshold: None,
        };
        let preview = editing::preview_pixel_grid(&projects, input).unwrap();
        assert_eq!(&preview.metadata.input_candidate, candidate);
        assert_eq!(preview.metadata.source.source_id, candidate.source_id);
        assert_eq!(
            preview.metadata.settings.input_result_id,
            candidate.result_id
        );
        let source = image::load_from_memory(&preview.input_png)
            .unwrap()
            .into_rgba8();
        assert_eq!(
            source,
            image::load_from_memory(&original).unwrap().into_rgba8()
        );
        let target = image::load_from_memory(&preview.target_png)
            .unwrap()
            .into_rgba8();
        assert_eq!(target.dimensions(), (32, 32));
        previews.push((target, preview.metadata.settings.detected_grid));
        inputs.push(input);
        originals.push(original.clone());
        assert_eq!(
            std::fs::read(folder.join(&candidate.image_path)).unwrap(),
            original
        );
    }
    assert_eq!(previews[0].0.get_pixel(25, 5).0, [255, 240, 0, 255]);
    assert_eq!(previews[1].0.get_pixel(25, 5).0, [0; 4]);
    assert!(previews[0].1.is_some());
    assert!(previews[1].1.is_some());
    assert!(previews[2].1.is_none());
    assert!(previews[3].1.is_some());
    let manual = PixelGrid {
        pitch_x: 19.0,
        pitch_y: 20.0,
        phase_x: 0.5,
        phase_y: 9.5,
    };
    let adjusted = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            manual_grid: Some(manual),
            ..inputs[2]
        },
    )
    .unwrap();
    assert_eq!(adjusted.metadata.settings.manual_grid, Some(manual));
    assert!(adjusted.metadata.settings.detected_grid.is_none());
    assert_eq!(
        adjusted.metadata.input_candidate.result_id,
        inputs[2].result_id
    );
    let adjusted_target = image::load_from_memory(&adjusted.target_png)
        .unwrap()
        .into_rgba8();
    assert_eq!(adjusted_target.dimensions(), (32, 32));
    assert_ne!(adjusted_target, previews[2].0);
    assert_eq!(
        image::load_from_memory(&adjusted.input_png)
            .unwrap()
            .into_rgba8(),
        image::load_from_memory(&originals[2]).unwrap().into_rgba8()
    );
    for (index, input) in inputs.iter().enumerate() {
        let other = editing::preview_pixel_grid(&projects, *input).unwrap();
        assert_eq!(
            image::load_from_memory(&other.target_png)
                .unwrap()
                .into_rgba8(),
            previews[index].0
        );
        assert_eq!(
            std::fs::read(folder.join(&other.metadata.input_candidate.image_path)).unwrap(),
            originals[index]
        );
    }
    let repeated = editing::preview_pixel_grid(
        &projects,
        ApplyPixelGridInput {
            manual_grid: Some(manual),
            ..inputs[2]
        },
    )
    .unwrap();
    assert_eq!(adjusted.metadata, repeated.metadata);
    assert_eq!(adjusted.target_png, repeated.target_png);

    assert_eq!(provider.submissions.load(Ordering::SeqCst), 4);
    assert_eq!(jobs.list(&projects).unwrap(), vec![job]);
    assert_eq!(std::fs::read_dir(folder.join("assets")).unwrap().count(), 4);
}

#[test]
fn verified_referenced_candidate_can_be_approved_as_correction_after_incomplete_turn() {
    use gameartcraft_core::{
        assets::{self, ApprovalInput, PreparedApproval, ProjectAssetsInput},
        editing::{self, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
    };
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    let artifact_root = root.path().join("provider");
    std::fs::create_dir(&folder).unwrap();
    std::fs::create_dir(&artifact_root).unwrap();
    let original = include_bytes!("fixtures/pixel-grid-soft.png");
    let external = root.path().join("knight.png");
    std::fs::write(&external, original).unwrap();
    std::fs::write(
        artifact_root.join("source.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let imported = assets::import_png(
        &projects,
        ProjectAssetsInput {
            project_id: project.id,
        },
        &external,
    )
    .unwrap();
    let first = assets::approve(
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
    let parent = projects
        .current_snapshot()
        .unwrap()
        .unwrap()
        .generation_records
        .into_iter()
        .find_map(|entry| entry.approved_revision)
        .unwrap();
    let first_png = std::fs::read(folder.join(&first.revision.image_path)).unwrap();
    let record = std::fs::read(folder.join(&first.revision.record_path)).unwrap();

    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let (completed, ready) = std::sync::mpsc::sync_channel(0);
    let (resume, waiting) = std::sync::mpsc::sync_channel(0);
    jobs.start(
        &projects,
        StartJob {
            project_id: project.id,
            request_id: Uuid::new_v4(),
            prompt: "Correct the knight".into(),
            candidate_count: 1,
            settings: Some(Default::default()),
            reference_revision_id: Some(first.revision_id),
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
        Arc::new(ImageProvider {
            artifact_root,
            completed,
            resume: std::sync::Mutex::new(waiting),
        }),
    )
    .unwrap();
    ready.recv_timeout(Duration::from_secs(5)).unwrap();
    resume.send(()).unwrap();
    let deadline = Instant::now() + JOB_COMPLETION_TIMEOUT;
    let saved = loop {
        let saved = jobs.list(&projects).unwrap();
        if saved[0].slots[0].status() == SlotStatus::CandidateTurnIncomplete {
            break saved;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    };
    let candidate = saved[0].slots[0].attempts[0].candidate.as_ref().unwrap();
    let candidate_record = std::fs::read(folder.join(&candidate.record_path)).unwrap();
    let record_json: serde_json::Value = serde_json::from_slice(&candidate_record).unwrap();
    assert_eq!(
        record_json["generation"]["sentSettings"]["prompt"],
        "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image. Use the attached Reference to preserve the subject identity while following the requested pose or other changes. Create a new independent image.\n\nCreate pixel art. Design a sprite that reads clearly at a logical size of 32 x 32 pixels. Use a clear silhouette, a limited color palette, and large, uniformly sized square pixels on a single grid. Keep the full sprite large in the frame with a small margin. Separate the defining features with high-contrast, solid color clusters and hard edges. Avoid antialiasing, gradients, and fine texture. Request a transparent background.\n\nCorrect the knight"
    );
    let candidate_png = std::fs::read(folder.join(&candidate.image_path)).unwrap();
    let request = ApplyPixelGridInput {
        sampling: None,
        guide_revision_id: None,
        colors: None,
        trim: false,
        project_id: project.id,
        result_id: candidate.result_id,
        target_size: TargetSize {
            width: 32,
            height: 32,
        },
        manual_grid: None,
        fit: GridFit::Pad,
        palette_id: None,
        alpha_threshold: None,
    };
    let preview = editing::preview_pixel_grid(&projects, request).unwrap();
    let approved = assets::approve(
        &projects,
        ApprovalInput {
            name: Some("Test Asset".into()),
            tags: vec![],
            operation_id: None,
            project_id: project.id,
            result_id: candidate.result_id,
            expected_sha256: candidate.sha256.clone(),
            prepared: Some(PreparedApproval {
                request,
                metadata: preview.metadata,
            }),
            correction_parent: Some(parent.clone()),
        },
    )
    .unwrap();
    assert_eq!(approved.asset_id, first.asset_id);
    assert_ne!(approved.revision_id, first.revision_id);
    assert_eq!(jobs.list(&projects).unwrap(), saved);
    assert_eq!(
        projects
            .reference_preview(project.id, approved.revision_id)
            .unwrap(),
        preview.target_png
    );
    assert_eq!(
        projects
            .reference_preview(project.id, first.revision_id)
            .unwrap(),
        first_png
    );
    assert_eq!(
        std::fs::read(folder.join(&first.revision.record_path)).unwrap(),
        record
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.record_path)).unwrap(),
        candidate_record
    );
    assert_eq!(
        std::fs::read(folder.join(&candidate.image_path)).unwrap(),
        candidate_png
    );
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let reopened = projects.open(&folder).unwrap();
    let active = reopened
        .generation_records
        .iter()
        .find(|entry| entry.active_revision == Some(true))
        .unwrap();
    assert_eq!(active.correction_parent, Some(parent));
    assert_eq!(
        active.approved_revision.as_ref().unwrap().revision_id,
        approved.revision_id
    );
}

#[test]
fn jobs_reject_a_damaged_palette_before_contacting_the_provider() {
    use gameartcraft_core::styles::{self, SavePaletteInput};
    use std::fs;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Forest").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let palette = styles::save_palette(
        &projects,
        SavePaletteInput {
            editing_id: None,
            project_id: project.id,
            name: "Ember".into(),
            colors: vec!["#123ABC".into()],
        },
    )
    .unwrap();
    let broken = Uuid::new_v4();
    let damaged = folder.join(format!("palettes/{broken}.json"));
    fs::write(&damaged, b"{").unwrap();
    let input = StartJob {
        project_id: project.id,
        request_id: Uuid::new_v4(),
        prompt: "A knight".into(),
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
        palette_id: Some(broken),
        palette_lock: true,
    };

    assert_eq!(
        jobs.start_with_provider(&projects, input.clone(), || {
            panic!("damaged palette reached the provider")
        }),
        Err(JobError::InvalidRequest)
    );
    assert!(jobs.list(&projects).unwrap().is_empty());

    let job = jobs
        .start(
            &projects,
            StartJob {
                palette_id: Some(palette.id),
                ..input
            },
            Arc::new(Provider(AtomicUsize::new(0))),
        )
        .unwrap();
    assert_eq!(job.art_direction.unwrap().palette, Some(palette));
    assert_eq!(fs::read(damaged).unwrap(), b"{");
}
