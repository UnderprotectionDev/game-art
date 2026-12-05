use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
    },
    projects::Projects,
};
use std::{
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

struct Provider {
    root: PathBuf,
    submissions: AtomicUsize,
}
impl GenerationProvider for Provider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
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
            path: self.root.join("valid.png")
        }));
        while !request.cancellation.is_cancelled() {
            thread::sleep(Duration::from_millis(5));
        }
        TerminalOutcome::Interrupted
    }
}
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
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
                candidate_count: 4,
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
                path: self.root.join("valid.png")
            }));
            if self.mode == "completed" {
                return TerminalOutcome::Completed;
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
        let jobs = Jobs::new(&root.join("jobs.sqlite3")).unwrap();
        jobs.start(
            &projects,
            StartJob {
                request_id: Uuid::new_v4(),
                prompt: "private prompt fixture".into(),
                candidate_count: 1,
            },
            Arc::new(CrashProvider {
                root: root.clone(),
                mode: mode.clone(),
            }),
        )
        .unwrap();
        if mode == "completed" {
            wait_for(|| {
                jobs.list(&projects).unwrap()[0].slots[0].status() == SlotStatus::Succeeded
            });
            fs::write(root.join("done"), b"completed").unwrap();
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
            let mut projects = Projects::default();
            projects.open(&root.path().join("project")).unwrap();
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
    fn recorded_success_survives_forced_shutdown_and_logs_correlate_without_prompt() {
        let root = tempfile::tempdir().unwrap();
        let worker = launch(root.path(), "completed");
        fs::write(root.path().join("publish"), b"publish").unwrap();
        wait_for(|| root.path().join("done").exists());
        drop(worker);
        let mut projects = Projects::default();
        projects.open(&root.path().join("project")).unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        let saved = jobs.list(&projects).unwrap();
        assert_eq!(saved[0].slots[0].status(), SlotStatus::Succeeded);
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
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
                candidate_count: 4,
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
