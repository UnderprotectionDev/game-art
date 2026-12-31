// Project-backed recovery tests require Unix directory ownership; the clock test does not.
#[cfg(unix)]
use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    projects::Projects,
};
use std::time::Duration;
#[cfg(unix)]
use std::{
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::Instant,
};
#[cfg(unix)]
use uuid::Uuid;

#[cfg(unix)]
struct Provider {
    root: PathBuf,
    submissions: AtomicUsize,
}
#[cfg(unix)]
impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        self.submissions.fetch_add(1, Ordering::SeqCst);
        observe(ProviderEvent::Bound {
            thread_id: "thread".into(),
            turn_id: "turn".into(),
            artifact_root: self.root.clone(),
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
            observed_input_images: None,
            path: self.root.join("valid.png")
        }));
        while !request.cancellation.is_cancelled() {
            thread::sleep(Duration::from_millis(5));
        }
        TerminalOutcome::Interrupted
    }
}
#[cfg(unix)]
#[test]
fn cancelling_a_job_preserves_verified_candidate_and_stops_remaining_submissions() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let original = include_bytes!("fixtures/populated-project/assets/knight/source.png");
    std::fs::write(root.path().join("valid.png"), original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Provider {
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
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        if jobs.list(&projects).unwrap()[0].slots[0].status() == SlotStatus::CandidateAwaitingTurn {
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    jobs.cancel(&projects, project.id, job.id).unwrap();
    loop {
        let saved = &jobs.list(&projects).unwrap()[0];
        if saved.slots[3].status() == SlotStatus::Cancelled {
            assert!(saved.slots[1..].iter().all(|slot| slot.attempts.is_empty()));
            assert_eq!(saved.slots[0].status(), SlotStatus::CandidateTurnIncomplete);
            let candidate = saved.slots[0].attempts[0].candidate.as_ref().unwrap();
            assert_eq!(
                std::fs::read(folder.join(&candidate.image_path)).unwrap(),
                original
            );
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
mod crash {
    use super::*;
    use std::{
        fs,
        io::Write,
        process::{Child, Command},
    };

    struct CrashProvider {
        root: PathBuf,
        mode: String,
    }
    impl GenerationProvider for CrashProvider {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if self.mode == "before" {
                fs::write(self.root.join("ready"), b"before").unwrap();
                loop {
                    thread::park();
                }
            }
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            let mut requests = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(self.root.join("requests"))
                .unwrap();
            writeln!(requests, "{}", request.attempt_id).unwrap();
            requests.sync_all().unwrap();
            if self.mode == "after" {
                fs::write(self.root.join("ready"), b"after").unwrap();
                loop {
                    thread::park();
                }
            }
            observe(ProviderEvent::Bound {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                artifact_root: self.root.clone(),
                binary_version: "fixture".into(),
            });
            observe(ProviderEvent::ImageStarted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
            });
            fs::write(self.root.join("ready"), b"image").unwrap();
            wait_for(|| self.root.join("publish").exists());
            assert!(observe(ProviderEvent::ImageCompleted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
                observed_input_images: None,
                path: self.root.join("valid.png")
            }));
            if self.mode == "terminal-window" {
                fs::write(self.root.join("published"), b"published").unwrap();
                wait_for(|| self.root.join("terminal").exists());
                return TerminalOutcome::Completed;
            }
            if self.mode == "completed" {
                return TerminalOutcome::Completed;
            }
            if self.mode == "failed" {
                return TerminalOutcome::Failed;
            }
            loop {
                thread::park();
            }
        }
    }

    fn wait_for(mut predicate: impl FnMut() -> bool) {
        let deadline = Instant::now() + Duration::from_secs(10);
        while !predicate() {
            assert!(
                Instant::now() < deadline,
                "Fixture did not reach crash barrier"
            );
            thread::sleep(Duration::from_millis(5));
        }
    }

    #[test]
    fn child_process() {
        let Some(root) = std::env::var_os("GAC_RECOVERY_ROOT") else {
            return;
        };
        let root = PathBuf::from(root);
        let mode = std::env::var("GAC_RECOVERY_MODE").unwrap();
        let mut projects = Projects::default();
        projects.create(&root.join("project"), "Project").unwrap();
        gameartcraft_core::diagnostics::initialize(&root.join("logs")).unwrap();
        let style_profile_id = (mode == "image-locked" || mode == "image-preparing").then(|| {
            use gameartcraft_core::{
                generation::ArtType,
                styles::{self, SavePaletteInput, SaveStyleProfileInput},
            };
            let project_id = projects.current().unwrap().id;
            let palette = styles::save_palette(
                &projects,
                SavePaletteInput {
                    editing_id: None,
                    project_id,
                    name: "Ember".into(),
                    colors: if mode == "image-preparing" {
                        (0..256).map(|n| format!("#{n:02X}0000")).collect()
                    } else {
                        vec!["#FF0000".into()]
                    },
                },
            )
            .unwrap();
            styles::save_style_profile(
                &projects,
                SaveStyleProfileInput {
                    reference_names: None,
                    editing_id: None,
                    project_id,
                    name: "Alevli".into(),
                    rules: "Warm outlines".into(),
                    art_type: ArtType::PixelArt,
                    palette_lock: true,
                    palette_id: Some(palette.id),
                    reference_revision_id: None,
                },
            )
            .unwrap()
            .id
        });
        let jobs = Jobs::new(&root.join("jobs.sqlite3")).unwrap();
        jobs.start(
            &projects,
            StartJob {
                project_id: projects.current().unwrap().id,
                request_id: Uuid::new_v4(),
                prompt: "private prompt fixture".into(),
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
                style_profile_id,
                palette_id: None,
                palette_lock: false,
            },
            Arc::new(CrashProvider {
                root: root.clone(),
                mode: mode.clone(),
            }),
        )
        .unwrap();
        if mode == "completed" || mode == "failed" {
            let expected = if mode == "completed" {
                SlotStatus::Succeeded
            } else {
                SlotStatus::CandidateTurnIncomplete
            };
            wait_for(|| jobs.list(&projects).unwrap()[0].slots[0].status() == expected);
            assert!(jobs.wait_for_project(projects.current().unwrap().id, Duration::from_secs(5)));
            fs::write(root.join("done"), b"terminal").unwrap();
        }
        loop {
            thread::park();
        }
    }

    struct Worker(Child);
    impl Drop for Worker {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
    fn launch(root: &std::path::Path, mode: &str) -> Worker {
        fs::create_dir(root.join("project")).unwrap();
        fs::write(
            root.join("valid.png"),
            include_bytes!("fixtures/populated-project/assets/knight/source.png"),
        )
        .unwrap();
        if mode == "image-preparing" {
            image::RgbaImage::from_pixel(1024, 1024, image::Rgba([127, 100, 30, 255]))
                .save(root.join("valid.png"))
                .unwrap();
        }
        let worker = Worker(
            Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "crash::child_process"])
                .env("GAC_RECOVERY_ROOT", root)
                .env("GAC_RECOVERY_MODE", mode)
                .spawn()
                .unwrap(),
        );
        wait_for(|| root.join("ready").exists());
        worker
    }

    #[test]
    fn crash_before_and_after_submission_never_automatically_resubmits() {
        for (mode, count) in [("before", 0), ("after", 1)] {
            let root = tempfile::tempdir().unwrap();
            let worker = launch(root.path(), mode);
            drop(worker);
            let folder = root.path().join("project");
            let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
            fs::create_dir(&staging).unwrap();
            fs::write(staging.join("source.png"), b"incomplete staging").unwrap();
            let mut projects = Projects::default();
            let project = projects.open(&folder).unwrap();
            assert!(project.generation_records.is_empty());
            assert!(!folder.join("assets").exists());
            let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
            let saved = jobs.list(&projects).unwrap();
            assert_eq!(saved[0].slots[0].status(), SlotStatus::Unknown);
            let provider = Arc::new(Provider {
                root: root.path().into(),
                submissions: AtomicUsize::new(0),
            });
            // Replaying the same request id cannot create a new submission.
            assert_eq!(
                jobs.start(&projects, saved[0].request.clone(), provider.clone())
                    .unwrap()
                    .id,
                saved[0].id
            );
            assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
            assert_eq!(
                fs::read_to_string(root.path().join("requests"))
                    .unwrap_or_default()
                    .lines()
                    .count(),
                count
            );
            // Moving a Project onto another device does not migrate its queue.
            projects.close();
            fs::rename(root.path().join("project"), root.path().join("moved")).unwrap();
            projects.open(&root.path().join("moved")).unwrap();
            assert!(jobs.list(&projects).unwrap().is_empty());
        }
    }

    #[test]
    fn crash_between_atomic_publication_and_journal_update_recovers_original() {
        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "image");
        // Simulate a blocked journal write at precisely the artifact/publication
        // boundary, then force the worker to exit before it can save the snapshot.
        let connection = rusqlite::Connection::open(root.path().join("jobs.sqlite3")).unwrap();
        connection.execute_batch("BEGIN IMMEDIATE").unwrap();
        fs::write(root.path().join("publish"), b"publish").unwrap();
        let folder = root.path().join("project");
        wait_for(|| fs::read_dir(folder.join("assets")).is_ok_and(|mut dir| dir.next().is_some()));
        drop(worker);
        connection.execute_batch("ROLLBACK").unwrap();
        let mut projects = Projects::default();
        let project = projects.open(&folder).unwrap();
        assert_eq!(project.generation_records.len(), 1);
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let job = &jobs.list(&projects).unwrap()[0];
        assert_eq!(job.slots[0].status(), SlotStatus::CandidateTurnIncomplete);
        let candidate = job.slots[0].attempts[0].candidate.as_ref().unwrap();
        assert_eq!(
            fs::read(folder.join(&candidate.image_path)).unwrap(),
            fs::read(root.path().join("valid.png")).unwrap()
        );
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
    }

    #[test]
    fn a_missing_job_source_does_not_block_project_open_or_replay_the_attempt() {
        use gameartcraft_core::jobs::{JobError, RetrySlot};

        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "completed");
        fs::write(root.path().join("publish"), b"publish").unwrap();
        wait_for(|| root.path().join("done").exists());
        drop(worker);

        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let folder = root.path().join("project");
        let mut projects = Projects::default();
        jobs.open_project(&mut projects, &folder).unwrap();
        let original = jobs.list(&projects).unwrap().pop().unwrap();
        let candidate = original.slots[0].attempts[0].candidate.as_ref().unwrap();
        let record = fs::read(folder.join(&candidate.record_path)).unwrap();
        let image = folder.join(&candidate.image_path);
        let bytes = fs::read(&image).unwrap();
        projects.close();

        // The portable record can have the terminal outcome before SQLite.
        rusqlite::Connection::open(root.path().join("jobs.sqlite3"))
            .unwrap()
            .execute(
                "UPDATE jobs SET snapshot = json_set(snapshot, '$.slots[0].attempts[0].terminal', NULL)",
                [],
            )
            .unwrap();
        fs::remove_file(&image).unwrap();

        let reopened = jobs.open_project(&mut projects, &folder).unwrap();
        assert_eq!(reopened.damaged_records.len(), 1);
        let job = jobs.list(&projects).unwrap().pop().unwrap();
        let view = jobs.view(&job);
        assert_eq!(view.slots[0].status, SlotStatus::Failed);
        assert!(!view.slots[0].retry_eligible);
        assert!(view.slots[0].attempts[0].artifact_invalid);
        assert!(view.slots[0].attempts[0].candidate.is_none());
        assert!(job.slots[0].attempts[0].terminal.is_none());
        assert_eq!(view.verified_count, 0);
        assert_eq!(view.succeeded_count, 0);
        assert_eq!(job.slots[0].attempts[0].candidate.as_ref(), Some(candidate));
        let retry = RetrySlot {
            project_id: reopened.id,
            job_id: job.id,
            slot_id: job.slots[0].id,
            attempt_id: job.slots[0].attempts[0].id,
        };
        assert_eq!(
            jobs.retry_with_provider(&projects, retry, || panic!("damaged Candidate was retried")),
            Err(JobError::RetryNotEligible)
        );
        assert_eq!(
            fs::read(folder.join(&candidate.record_path)).unwrap(),
            record
        );
        assert!(
            jobs.close_project(&mut projects, Duration::from_secs(1))
                .unwrap()
        );

        fs::write(&image, bytes).unwrap();
        jobs.open_project(&mut projects, &folder).unwrap();
        assert_eq!(
            fs::read(folder.join(&candidate.record_path)).unwrap(),
            record
        );
        let sidecar = folder.join(&candidate.record_path);
        assert_eq!(jobs.list(&projects).unwrap(), vec![original.clone()]);
        projects.close();
        fs::remove_file(&sidecar).unwrap();

        jobs.open_project(&mut projects, &folder).unwrap();
        let job = jobs.list(&projects).unwrap().pop().unwrap();
        assert_eq!(job.slots[0].status(), SlotStatus::Failed);
        assert!(!job.slots[0].retry_eligible());
        assert!(!sidecar.exists());

        jobs.close_project(&mut projects, Duration::from_secs(1))
            .unwrap();
        fs::write(&sidecar, record).unwrap();
        jobs.open_project(&mut projects, &folder).unwrap();
        assert_eq!(jobs.list(&projects).unwrap(), vec![original]);
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
    }

    #[test]
    fn crash_during_local_preparation_recovers_verified_source_without_retry() {
        use gameartcraft_core::jobs::Preparation;
        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "image-preparing");
        fs::write(root.path().join("publish"), b"publish").unwrap();
        let folder = root.path().join("project");
        wait_for(|| {
            fs::read_dir(folder.join("assets")).is_ok_and(|mut dirs| {
                dirs.any(|entry| {
                    entry.is_ok_and(|entry| entry.path().join("source.generation.json").is_file())
                })
            })
        });
        drop(worker);
        let mut projects = Projects::default();
        let project = projects.open(&folder).unwrap();
        assert_eq!(project.generation_records.len(), 1);
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let recovered = jobs.list(&projects).unwrap();
        let slot = &recovered[0].slots[0];
        assert_eq!(slot.status(), SlotStatus::PreparationFailed);
        let attempt = &slot.attempts[0];
        assert_eq!(attempt.preparation, Some(Preparation::Interrupted));
        assert_eq!(attempt.terminal, Some(TerminalOutcome::Unknown));
        let source = attempt.candidate.as_ref().unwrap();
        assert_eq!(
            fs::read(folder.join(&source.image_path)).unwrap(),
            fs::read(root.path().join("valid.png")).unwrap()
        );
        assert!(!slot.retry_eligible());
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
        let record: serde_json::Value =
            serde_json::from_slice(&fs::read(folder.join(&source.record_path)).unwrap()).unwrap();
        assert_eq!(record["generation"]["preparation"], "interrupted");
        assert_eq!(record["generation"]["turnStatus"], "unknown");
    }

    #[test]
    fn crash_after_locked_candidate_publication_recovers_source_and_prepared_result() {
        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "image-locked");
        let connection = rusqlite::Connection::open(root.path().join("jobs.sqlite3")).unwrap();
        connection.execute_batch("BEGIN IMMEDIATE").unwrap();
        fs::write(root.path().join("publish"), b"publish").unwrap();
        let folder = root.path().join("project");
        wait_for(|| {
            fs::read_dir(folder.join("assets")).is_ok_and(|mut dirs| {
                dirs.any(|entry| {
                    entry.is_ok_and(|entry| {
                        entry.path().join("result.generation.json").is_file()
                            && !entry.path().join("source.generation.json").exists()
                    })
                })
            })
        });
        drop(worker);
        connection.execute_batch("ROLLBACK").unwrap();
        let mut projects = Projects::default();
        let project = projects.open(&folder).unwrap();
        assert_eq!(project.generation_records.len(), 1);
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let recovered = jobs.list(&projects).unwrap();
        assert_eq!(
            recovered[0].slots[0].status(),
            SlotStatus::CandidateTurnIncomplete
        );
        let candidate = recovered[0].slots[0].attempts[0]
            .candidate
            .as_ref()
            .unwrap();
        assert_eq!(
            fs::read(
                folder
                    .join(&candidate.image_path)
                    .with_file_name("source.png")
            )
            .unwrap(),
            fs::read(root.path().join("valid.png")).unwrap()
        );
        assert_eq!(
            image::open(folder.join(&candidate.image_path))
                .unwrap()
                .to_rgba8()
                .as_raw(),
            &[0, 0, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]
        );
        let record: serde_json::Value =
            serde_json::from_slice(&fs::read(folder.join(&candidate.record_path)).unwrap())
                .unwrap();
        assert_eq!(record["generation"]["paletteLockAlgorithmVersion"], "1");
        assert_eq!(record["generation"]["turnStatus"], "unknown");
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
    }

    #[test]
    fn crash_after_portable_success_before_journal_terminal_preserves_success() {
        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "terminal-window");
        fs::write(root.path().join("publish"), b"publish").unwrap();
        wait_for(|| root.path().join("published").exists());
        let connection = rusqlite::Connection::open(root.path().join("jobs.sqlite3")).unwrap();
        connection.execute_batch("BEGIN IMMEDIATE").unwrap();
        fs::write(root.path().join("terminal"), b"terminal").unwrap();
        let folder = root.path().join("project");
        let record = fs::read_dir(folder.join("assets"))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path()
            .join("source.generation.json");
        wait_for(|| {
            let value: serde_json::Value =
                serde_json::from_slice(&fs::read(&record).unwrap()).unwrap();
            value["generation"]["turnStatus"] == "completed"
        });
        drop(worker);
        connection.execute_batch("ROLLBACK").unwrap();
        let mut projects = Projects::default();
        projects.open(&folder).unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        assert_eq!(
            jobs.list(&projects).unwrap()[0].slots[0].status(),
            SlotStatus::Succeeded
        );
        assert_eq!(
            fs::read_to_string(root.path().join("requests"))
                .unwrap()
                .lines()
                .count(),
            1
        );
    }

    #[test]
    fn recorded_terminal_survives_forced_shutdown_and_logs_correlate_without_prompt() {
        for (mode, expected) in [
            ("completed", SlotStatus::Succeeded),
            ("failed", SlotStatus::CandidateTurnIncomplete),
        ] {
            let root = tempfile::tempdir().unwrap();
            let worker = launch(root.path(), mode);
            fs::write(root.path().join("publish"), b"publish").unwrap();
            wait_for(|| root.path().join("done").exists());
            drop(worker);
            let mut projects = Projects::default();
            projects.open(&root.path().join("project")).unwrap();
            let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
            let saved = jobs.list(&projects).unwrap();
            assert_eq!(saved[0].slots[0].status(), expected);
            let log = fs::read_dir(root.path().join("logs"))
                .unwrap()
                .map(|entry| fs::read_to_string(entry.unwrap().path()).unwrap())
                .collect::<String>();
            assert!(log.contains(&saved[0].slots[0].attempts[0].id.to_string()));
            assert!(log.contains(&saved[0].id.to_string()));
            assert!(!log.contains("private prompt fixture"));
            assert!(!log.contains("valid.png"));
        }
    }
}

#[test]
fn fake_clock_bounds_the_verified_turn_and_uses_a_separate_normal_turn_budget() {
    use gameartcraft_core::generation::providers::codex::{CleanupAction, ProviderTiming};
    use tokio::time::Instant;
    let epoch = Instant::now();
    let seconds = |seconds| epoch + Duration::from_secs(seconds);
    let timing = ProviderTiming::default();
    let mut turn = timing.begin(epoch);
    assert_eq!(turn.advance(seconds(15), false), CleanupAction::Wait);
    assert_eq!(turn.advance(seconds(599), false), CleanupAction::Wait);
    assert_eq!(turn.advance(seconds(600), false), CleanupAction::Interrupt);

    let mut turn = timing.begin(epoch);
    turn.verified(seconds(100));
    turn.verified(seconds(104)); // duplicate provider notification
    assert_eq!(turn.advance(seconds(104), false), CleanupAction::Wait);
    assert_eq!(turn.advance(seconds(105), false), CleanupAction::Interrupt);
    assert_eq!(turn.advance(seconds(105), true), CleanupAction::Wait);
    assert_eq!(turn.advance(seconds(109), false), CleanupAction::Wait);
    assert_eq!(turn.advance(seconds(110), false), CleanupAction::Shutdown);
    assert_eq!(turn.advance(seconds(114), false), CleanupAction::Wait);
    assert_eq!(
        turn.advance(seconds(115), false),
        CleanupAction::KillOwnedProcess
    );
    assert!(
        ProviderTiming::new(
            Duration::ZERO,
            Duration::from_secs(5),
            Duration::from_secs(5),
            Duration::from_secs(5)
        )
        .is_err()
    );
}

#[cfg(unix)]
#[test]
fn closing_project_cancels_all_queued_jobs_and_releases_ownership() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(
        root.path().join("valid.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Provider {
        root: root.path().into(),
        submissions: AtomicUsize::new(0),
    });
    for _ in 0..2 {
        jobs.start(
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
    }
    let deadline = Instant::now() + Duration::from_secs(5);
    while !jobs
        .list(&projects)
        .unwrap()
        .iter()
        .any(|job| job.slots[0].status() == SlotStatus::CandidateAwaitingTurn)
    {
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    let jobs = jobs.list(&projects).unwrap();
    assert_eq!(
        jobs.iter()
            .flat_map(|job| &job.slots)
            .filter(|slot| slot.status() == SlotStatus::CandidateTurnIncomplete)
            .count(),
        1
    );
    assert_eq!(
        jobs.iter()
            .flat_map(|job| &job.slots)
            .filter(|slot| slot.status() == SlotStatus::Cancelled)
            .count(),
        7
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
struct FailedProvider;
#[cfg(unix)]
impl GenerationProvider for FailedProvider {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        TerminalOutcome::Failed
    }
}

#[cfg(unix)]
#[test]
fn starting_a_job_racing_close_leaves_no_waiting_slots() {
    use gameartcraft_core::jobs::{JobError, ProjectJobs};
    use std::sync::mpsc;

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;

    for close_first in [true, false] {
        let (preparing, prepared) = mpsc::channel();
        let (resume, resumed) = mpsc::channel();
        let request_id = Uuid::new_v4();
        let project = jobs.prepare_project_jobs(&projects, project_id).unwrap();
        let listing = jobs.prepare_project_jobs(&projects, project_id).unwrap();
        let quit = jobs.lease_current_jobs(&projects);
        let started = thread::scope(|scope| {
            let resume = resume;
            let worker = scope.spawn(move || {
                project.start(
                    StartJob {
                        project_id,
                        request_id,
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
                    || {
                        preparing.send(()).unwrap();
                        resumed.recv().unwrap();
                        Ok(Arc::new(FailedProvider))
                    },
                )
            });
            let timeout = Duration::from_secs(5);
            prepared.recv_timeout(timeout).unwrap();
            if close_first {
                let closed = jobs.close_project(&mut projects, timeout);
                resume.send(()).unwrap();
                assert!(closed.unwrap());
            } else {
                resume.send(()).unwrap();
                assert!(jobs.close_project(&mut projects, timeout).unwrap());
            }
            worker.join().unwrap()
        });
        assert!(matches!(listing.list(), Err(JobError::ProjectRequired)));
        drop(listing);
        let impact = ProjectJobs::quit_impact(quit);
        assert_eq!(impact.project_name, None);
        assert_eq!(impact.active_job_ids, Some(vec![]));

        jobs.open_project(&mut projects, &folder).unwrap();
        let rows = jobs.list(&projects).unwrap();
        match started {
            Err(error) => {
                assert_eq!(error, JobError::ProjectRequired);
                assert!(rows.is_empty());
            }
            Ok(job) => {
                assert!(!close_first);
                assert_eq!(rows.len(), 1);
                assert_eq!(rows[0].id, job.id);
                assert_eq!(rows[0].request.request_id, request_id);
                assert!(!jobs.view(&rows[0]).can_cancel);
                assert!(
                    rows[0]
                        .slots
                        .iter()
                        .all(|slot| slot.status() != SlotStatus::Waiting)
                );
            }
        }
    }
}

#[cfg(unix)]
fn start_single_slot(
    jobs: &Jobs,
    projects: &Projects,
    provider: impl GenerationProvider + 'static,
) -> gameartcraft_core::jobs::GenerationJob {
    jobs.start(
        projects,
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
        Arc::new(provider),
    )
    .unwrap()
}

#[cfg(unix)]
#[test]
fn provider_interruption_can_be_retried_from_an_older_journal_record() {
    use gameartcraft_core::jobs::RetrySlot;

    struct InterruptedProvider;
    impl GenerationProvider for InterruptedProvider {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            assert!(!request.cancellation.is_cancelled());
            observe(ProviderEvent::Bound {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                artifact_root: PathBuf::new(),
                binary_version: "fixture".into(),
            });
            TerminalOutcome::Interrupted
        }
    }

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    let job = start_single_slot(&jobs, &projects, InterruptedProvider);
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(saved.slots[0].status(), SlotStatus::Failed);
    assert_eq!(saved.slots[0].attempts.len(), 1);
    assert_eq!(saved.slots[0].attempts[0].cleanup_reason, None);
    drop(jobs);

    let connection = rusqlite::Connection::open(&path).unwrap();
    assert_eq!(
        connection
            .execute(
                "UPDATE jobs SET snapshot = json_remove(snapshot, '$.slots[0].attempts[0].cleanupReason')",
                [],
            )
            .unwrap(),
        1
    );
    drop(connection);
    let reopened = Jobs::new(&path).unwrap();
    let saved = reopened.list(&projects).unwrap().remove(0);
    let slot = &saved.slots[0];
    let attempt = &slot.attempts[0];
    assert_eq!(slot.status(), SlotStatus::Failed);
    assert!(reopened.view(&saved).slots[0].retry_eligible);
    assert_eq!(attempt.terminal, Some(TerminalOutcome::Interrupted));
    reopened
        .retry(
            &projects,
            RetrySlot {
                project_id: project.id,
                job_id: job.id,
                slot_id: slot.id,
                attempt_id: attempt.id,
            },
            Arc::new(FailedProvider),
        )
        .unwrap();
    assert!(reopened.wait_for_project(project.id, Duration::from_secs(5)));
    let retried = reopened.list(&projects).unwrap().remove(0);
    assert_eq!(retried.id, job.id);
    assert_eq!(retried.slots[0].id, slot.id);
    let attempts = &retried.slots[0].attempts;
    assert_eq!(attempts.len(), 2);
    assert_eq!(&attempts[0], attempt);
    assert_ne!(attempts[1].id, attempt.id);
    assert_eq!(attempts[1].terminal, Some(TerminalOutcome::Failed));
}

#[cfg(unix)]
#[test]
fn user_cancellation_stays_cancelled_when_the_interrupt_times_out() {
    use gameartcraft_core::jobs::CleanupReason;
    use std::sync::mpsc;

    struct CancellingProvider {
        started: mpsc::Sender<()>,
        terminal: TerminalOutcome,
    }
    impl GenerationProvider for CancellingProvider {
        fn generate(
            &self,
            request: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            self.started.send(()).unwrap();
            let deadline = Instant::now() + Duration::from_secs(5);
            while !request.cancellation.is_cancelled() {
                assert!(Instant::now() < deadline);
                thread::sleep(Duration::from_millis(5));
            }
            observe(ProviderEvent::CleanupStarted(CleanupReason::Cancellation));
            self.terminal
        }
    }

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    for terminal in [TerminalOutcome::Interrupted, TerminalOutcome::Timeout] {
        let (started, running) = mpsc::channel();
        let job = start_single_slot(&jobs, &projects, CancellingProvider { started, terminal });
        running.recv_timeout(Duration::from_secs(5)).unwrap();
        jobs.cancel(&projects, project.id, job.id).unwrap();
        assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
        let saved = jobs
            .list(&projects)
            .unwrap()
            .into_iter()
            .find(|saved| saved.id == job.id)
            .unwrap();
        let slot = &saved.slots[0];
        assert_eq!(slot.status(), SlotStatus::Cancelled, "{terminal:?}");
        assert!(!jobs.view(&saved).slots[0].retry_eligible);
        assert_eq!(slot.attempts[0].terminal, Some(terminal));
        assert_eq!(
            slot.attempts[0].cleanup_reason,
            Some(CleanupReason::Cancellation)
        );
    }
}

#[cfg(unix)]
#[test]
fn cancellation_reaches_running_and_queued_retries_for_the_same_job() {
    use gameartcraft_core::jobs::RetrySlot;
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    std::fs::write(
        root.path().join("valid.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.start(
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
        Arc::new(FailedProvider),
    )
    .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    let job = loop {
        let job = jobs.list(&projects).unwrap().remove(0);
        if job
            .slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Failed)
        {
            break job;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    };
    let provider = Arc::new(Provider {
        root: root.path().into(),
        submissions: AtomicUsize::new(0),
    });
    for slot in &job.slots {
        jobs.retry(
            &projects,
            RetrySlot {
                project_id: project.id,
                job_id: job.id,
                slot_id: slot.id,
                attempt_id: slot.attempts[0].id,
            },
            provider.clone(),
        )
        .unwrap();
    }
    loop {
        let job = jobs.list(&projects).unwrap().remove(0);
        if job.slots[0].status() == SlotStatus::CandidateAwaitingTurn {
            break;
        }
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    let requested = jobs.cancel(&projects, project.id, job.id).unwrap();
    assert!(jobs.view(&requested).cancel_requested);
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert_eq!(saved.slots[0].status(), SlotStatus::CandidateTurnIncomplete);
    assert_eq!(saved.slots[1].attempts.len(), 1);
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
    assert!(!jobs.view(&saved).can_cancel);
}

#[cfg(unix)]
#[test]
fn fake_clock_timeout_preserves_only_verified_candidate_without_replay() {
    use gameartcraft_core::generation::providers::codex::{CleanupAction, ProviderTiming};
    struct TimedProvider {
        root: PathBuf,
        requests: AtomicUsize,
        interrupts: AtomicUsize,
        kills: AtomicUsize,
    }
    impl GenerationProvider for TimedProvider {
        fn generate(
            &self,
            _: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            self.requests.fetch_add(1, Ordering::SeqCst);
            observe(ProviderEvent::Bound {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                artifact_root: self.root.clone(),
                binary_version: "fixture".into(),
            });
            observe(ProviderEvent::ImageStarted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
            });
            let complete = || ProviderEvent::ImageCompleted {
                thread_id: "thread".into(),
                turn_id: "turn".into(),
                tool_id: "image".into(),
                observed_input_images: None,
                path: self.root.join("valid.png"),
            };
            assert!(observe(complete()));
            let now = tokio::time::Instant::now();
            let mut budget = ProviderTiming::default().begin(now);
            budget.verified(now);
            observe(complete()); // repeated notification cannot add a Candidate
            for seconds in 0..=15 {
                match budget.advance(now + Duration::from_secs(seconds), false) {
                    CleanupAction::Interrupt => {
                        self.interrupts.fetch_add(1, Ordering::SeqCst);
                    }
                    CleanupAction::KillOwnedProcess => {
                        self.kills.fetch_add(1, Ordering::SeqCst);
                    }
                    _ => {}
                }
            }
            TerminalOutcome::Timeout
        }
    }
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let original = include_bytes!("fixtures/populated-project/assets/knight/source.png");
    std::fs::write(root.path().join("valid.png"), original).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    let provider = Arc::new(TimedProvider {
        root: root.path().into(),
        requests: AtomicUsize::new(0),
        interrupts: AtomicUsize::new(0),
        kills: AtomicUsize::new(0),
    });
    let job = jobs
        .start(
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
            provider.clone(),
        )
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let recovered = projects.open(&folder).unwrap();
    assert_eq!(recovered.generation_records.len(), 1);
    let reopened = Jobs::new(&path).unwrap();
    let saved = reopened.list(&projects).unwrap().remove(0);
    assert_eq!(saved.slots[0].status(), SlotStatus::CandidateTurnIncomplete);
    assert_eq!(
        saved.slots[0].attempts[0].terminal,
        Some(TerminalOutcome::Timeout)
    );
    let candidate = saved.slots[0].attempts[0].candidate.as_ref().unwrap();
    assert_eq!(
        std::fs::read(folder.join(&candidate.image_path)).unwrap(),
        original
    );
    assert_eq!(
        reopened
            .start(&projects, job.request, provider.clone())
            .unwrap()
            .id,
        saved.id
    );
    assert_eq!(provider.requests.load(Ordering::SeqCst), 1);
    assert_eq!(provider.interrupts.load(Ordering::SeqCst), 1);
    assert_eq!(provider.kills.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
#[test]
fn paused_waiting_slots_cancel_and_cannot_resurrect_after_explicit_quota_resume() {
    use gameartcraft_core::jobs::{RateLimitReading, UsageLimitStatus};
    struct QuotaProvider {
        quota: std::sync::Mutex<RateLimitReading>,
        submissions: AtomicUsize,
    }
    impl GenerationProvider for QuotaProvider {
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            Some(*self.quota.lock().unwrap())
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            self.submissions.fetch_add(1, Ordering::SeqCst);
            TerminalOutcome::Failed
        }
    }
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(QuotaProvider {
        quota: std::sync::Mutex::new(RateLimitReading::Exhausted { resets_at: None }),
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
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(
        jobs.usage_limit().unwrap(),
        UsageLimitStatus::Blocked { resets_at: None }
    );
    let cancelled = jobs.cancel(&projects, project.id, job.id).unwrap();
    assert!(
        cancelled
            .slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled)
    );
    *provider.quota.lock().unwrap() = RateLimitReading::Available;
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()).unwrap(),
        UsageLimitStatus::AwaitingContinuation
    );
    jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    let saved = jobs.list(&projects).unwrap().remove(0);
    assert!(
        saved
            .slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled)
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
}

#[cfg(unix)]
#[test]
fn closing_during_quota_preflight_never_sends_the_delayed_generation() {
    use gameartcraft_core::jobs::RateLimitReading;
    struct PreflightProvider {
        entered: AtomicUsize,
        submissions: AtomicUsize,
    }
    impl GenerationProvider for PreflightProvider {
        fn read_rate_limits_with_cancellation(
            &self,
            cancellation: &tokio_util::sync::CancellationToken,
        ) -> Option<RateLimitReading> {
            self.entered.fetch_add(1, Ordering::SeqCst);
            while !cancellation.is_cancelled() {
                thread::sleep(Duration::from_millis(5));
            }
            Some(RateLimitReading::Available)
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            self.submissions.fetch_add(1, Ordering::SeqCst);
            TerminalOutcome::Failed
        }
    }
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(PreflightProvider {
        entered: AtomicUsize::new(0),
        submissions: AtomicUsize::new(0),
    });
    jobs.start(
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
    let deadline = Instant::now() + Duration::from_secs(5);
    while provider.entered.load(Ordering::SeqCst) == 0 {
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    projects.open(&folder).unwrap();
    assert!(
        jobs.list(&projects).unwrap()[0]
            .slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled)
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
}

#[cfg(unix)]
#[test]
fn normal_timeout_interruption_is_not_a_user_cancel_or_a_false_terminal_result() {
    use gameartcraft_core::jobs::CleanupReason;
    struct TimedInterrupted;
    impl GenerationProvider for TimedInterrupted {
        fn generate(
            &self,
            _: &AttemptRequest,
            observe: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            if !observe(ProviderEvent::BeforeSubmission) {
                return TerminalOutcome::UsageLimit;
            }
            observe(ProviderEvent::CleanupStarted(CleanupReason::Timeout));
            TerminalOutcome::Interrupted
        }
    }
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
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
        Arc::new(TimedInterrupted),
    )
    .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap();
    assert_eq!(saved[0].slots[0].status(), SlotStatus::Unknown);
    let attempt = &saved[0].slots[0].attempts[0];
    assert_eq!(attempt.terminal, Some(TerminalOutcome::Interrupted));
    assert_eq!(attempt.cleanup_reason, Some(CleanupReason::Timeout));
}

#[cfg(unix)]
#[test]
fn core_open_and_close_work_while_the_job_journal_is_missing() {
    use gameartcraft_core::jobs::{JobError, JournalFault, JournalStatus};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
    jobs.close_project_session(&mut projects, Duration::from_secs(5))
        .unwrap();
    let backup = root.path().join("backup.sqlite3");
    std::fs::rename(&path, &backup).unwrap();

    jobs.open_project(&mut projects, &folder).unwrap();
    assert_eq!(jobs.list(&projects), Err(JobError::JournalUnavailable));
    assert_eq!(
        jobs.journal_status(&projects, project.id),
        Ok(JournalStatus::Unavailable {
            reason: JournalFault::Inaccessible
        })
    );
    jobs.close_project_session(&mut projects, Duration::from_secs(5))
        .unwrap();
    assert!(projects.current().is_none());
    assert!(!path.exists(), "a missing journal must not be replaced");

    jobs.open_project(&mut projects, &folder).unwrap();
    std::fs::rename(backup, &path).unwrap();
    assert!(jobs.list(&projects).unwrap().is_empty());
}
