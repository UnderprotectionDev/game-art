use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, Jobs, ProviderEvent, SlotStatus, StartJob,
        TerminalOutcome,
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

struct Provider(AtomicUsize);
impl GenerationProvider for Provider {
    fn generate(
        &self,
        _: &AttemptRequest,
        _: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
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
        request_id: Uuid::new_v4(),
        prompt: "A knight".into(),
        candidate_count: 4,
    };
    let first = jobs
        .start(&projects, input.clone(), provider.clone())
        .unwrap();
    let duplicate = jobs.start(&projects, input, provider.clone()).unwrap();
    assert_eq!(first.id, duplicate.id);
    assert_eq!(first.slots.len(), 4);
    let deadline = Instant::now() + Duration::from_secs(5);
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
            request_id: Uuid::new_v4(),
            prompt: "Knight".into(),
            candidate_count: 1,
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
    assert_eq!(record["generation"]["turnStatus"], "pending");
    assert_eq!(record["generation"]["approval"], "pending");
    resume.send(()).unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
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
    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    let recovered = projects.open(&folder).unwrap();
    assert_eq!(recovered.generation_records.len(), 1);
    let record: serde_json::Value =
        serde_json::from_slice(&std::fs::read(folder.join(&candidate.record_path)).unwrap())
            .unwrap();
    assert_eq!(record["generation"]["turnStatus"], "failed");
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
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
                candidate_count: 4,
            },
            provider.clone(),
        )
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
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
}

#[cfg(unix)]
mod ownership {
    use super::*;
    use gameartcraft_core::{jobs::JobError, projects::ProjectError};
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
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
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
                request_id: Uuid::new_v4(),
                prompt: "Contender".into(),
                candidate_count: 1,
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
                request_id: Uuid::new_v4(),
                prompt: "Knight".into(),
                candidate_count: 1,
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
