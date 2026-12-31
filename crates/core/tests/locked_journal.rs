//! A journal that cannot be written after a paid request must not cost the PNG.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationJob, GenerationJobView, GenerationProvider, JobError, Jobs,
        ProviderEvent, RateLimitReading, RetrySlot, SlotStatus, StartJob, TerminalOutcome,
        UsageLimitStatus,
    },
    projects::{ProjectError, Projects},
};
use std::{
    fs,
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");
const CLOSE: Duration = Duration::from_secs(18);
// Longer than SQLite's five second busy timeout.
const EVENTUALLY: Duration = Duration::from_secs(30);

/// Reports each paid submission, then draws only when the test lets it.
struct Artist {
    root: PathBuf,
    submissions: AtomicUsize,
    submitted: mpsc::Sender<()>,
    draw: Mutex<mpsc::Receiver<()>>,
    exhaust_after_submission: bool,
}

impl GenerationProvider for Artist {
    fn generate(
        &self,
        _: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let turn = self.submissions.fetch_add(1, Ordering::SeqCst);
        self.submitted.send(()).unwrap();
        self.draw.lock().unwrap().recv().unwrap();
        let (thread_id, turn_id, tool_id) = (
            format!("thread-{turn}"),
            format!("turn-{turn}"),
            format!("image-{turn}"),
        );
        observe(ProviderEvent::Bound {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            artifact_root: self.root.clone(),
            binary_version: "fixture".into(),
        });
        if self.exhaust_after_submission {
            assert!(!observe(ProviderEvent::RateLimits(
                RateLimitReading::Exhausted { resets_at: None }
            )));
        }
        observe(ProviderEvent::ImageStarted {
            thread_id: thread_id.clone(),
            turn_id: turn_id.clone(),
            tool_id: tool_id.clone(),
        });
        let verified = observe(ProviderEvent::ImageCompleted {
            thread_id,
            turn_id,
            tool_id,
            path: self.root.join("knight.png"),
            observed_input_images: None,
        });
        if self.exhaust_after_submission {
            assert!(verified);
        }
        TerminalOutcome::Completed
    }
}

struct Desk {
    root: tempfile::TempDir,
    projects: Projects,
    project_id: Uuid,
    jobs: Jobs,
    artist: Arc<Artist>,
    submitted: mpsc::Receiver<()>,
    draw: mpsc::Sender<()>,
}

impl Desk {
    fn new() -> Self {
        Self::with_rate_limit_event(false)
    }

    fn with_rate_limit_event(exhaust_after_submission: bool) -> Self {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("project")).unwrap();
        fs::write(root.path().join("knight.png"), KNIGHT).unwrap();
        let mut projects = Projects::default();
        let project = projects
            .create(&root.path().join("project"), "Forest")
            .unwrap();
        let (sent, submitted) = mpsc::channel();
        let (draw, drawing) = mpsc::channel();
        Self {
            projects,
            project_id: project.id,
            jobs: Jobs::new(&root.path().join("jobs.sqlite3")).unwrap(),
            artist: Arc::new(Artist {
                root: root.path().into(),
                submissions: AtomicUsize::new(0),
                submitted: sent,
                draw: Mutex::new(drawing),
                exhaust_after_submission,
            }),
            submitted,
            draw,
            root,
        }
    }

    /// Starts two Candidates and returns once the first request was sent.
    fn start_and_submit(&self) -> GenerationJob {
        let job = self
            .jobs
            .start(
                &self.projects,
                StartJob {
                    project_id: self.project_id,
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
                self.artist.clone(),
            )
            .unwrap();
        self.submitted.recv_timeout(EVENTUALLY).unwrap();
        job
    }

    fn lock(&self, mode: &str) -> rusqlite::Connection {
        let connection = rusqlite::Connection::open(self.root.path().join("jobs.sqlite3")).unwrap();
        connection.busy_timeout(EVENTUALLY).unwrap();
        connection.execute_batch(&format!("BEGIN {mode}")).unwrap();
        connection
    }

    fn view(&self) -> Option<GenerationJobView> {
        let jobs = self.jobs.list(&self.projects).ok()?;
        Some(self.jobs.view(jobs.first()?))
    }

    fn wait_for(
        &self,
        what: &str,
        ready: impl Fn(&GenerationJobView) -> bool,
    ) -> GenerationJobView {
        let deadline = Instant::now() + EVENTUALLY;
        loop {
            let view = self.view();
            if let Some(view) = view.as_ref().filter(|view| ready(view)) {
                return view.clone();
            }
            assert!(Instant::now() < deadline, "{what}: {view:#?}");
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn submissions(&self) -> usize {
        self.artist.submissions.load(Ordering::SeqCst)
    }
}

#[test]
fn a_png_that_arrives_while_the_journal_is_locked_is_a_candidate_and_joins_its_attempt() {
    // IMMEDIATE blocks writes; EXCLUSIVE also blocks reads.
    for mode in ["IMMEDIATE", "EXCLUSIVE"] {
        let desk = Desk::new();
        let job = desk.start_and_submit();
        let lock = desk.lock(mode);
        desk.draw.send(()).unwrap();

        let locked = desk.wait_for("Candidate while locked", |view| {
            view.slots[0].status == SlotStatus::Succeeded
        });
        let attempt = &locked.slots[0].attempts[0];
        let candidate = attempt.candidate.clone().unwrap();
        assert_eq!(
            fs::read(desk.root.path().join("project").join(&candidate.image_path)).unwrap(),
            KNIGHT
        );
        assert_eq!(
            desk.jobs
                .preview(
                    &desk.projects,
                    &desk.project_id.to_string(),
                    &job.id.to_string(),
                    &candidate.result_id.to_string(),
                )
                .unwrap(),
            KNIGHT
        );
        assert_eq!(locked.verified_count, 1);
        let failure = locked.persistence_failure.unwrap();
        assert_eq!(failure.error, JobError::JournalUnavailable);
        assert_eq!(failure.slot_id, Some(job.slots[0].id));
        assert_eq!(failure.attempt_id, Some(attempt.id));
        assert!(failure.retrying);
        assert!(locked.slots.iter().all(|slot| !slot.retry_eligible));
        assert_eq!(
            desk.jobs.retry(
                &desk.projects,
                RetrySlot {
                    project_id: desk.project_id,
                    job_id: job.id,
                    slot_id: job.slots[0].id,
                    attempt_id: attempt.id,
                },
                desk.artist.clone(),
            ),
            Err(JobError::JournalUnavailable)
        );
        // The next slot waits for the journal instead of spending the quota.
        assert!(desk.submitted.recv_timeout(Duration::from_secs(1)).is_err());
        assert_eq!(desk.submissions(), 1);

        drop(lock);
        desk.submitted.recv_timeout(EVENTUALLY).unwrap();
        desk.draw.send(()).unwrap();
        let saved = desk.wait_for("both slots saved", |view| {
            view.succeeded_count == 2 && !view.can_cancel
        });
        assert!(saved.persistence_failure.is_none());
        assert_eq!(saved.slots[0].attempts, locked.slots[0].attempts);
        assert_eq!(saved.slots[1].attempts.len(), 1);
        assert_eq!(desk.submissions(), 2);
        let reread = Jobs::new(&desk.root.path().join("jobs.sqlite3"))
            .unwrap()
            .list(&desk.projects)
            .unwrap();
        assert_eq!(reread[0].slots[0].attempts, locked.slots[0].attempts);
    }
}

#[test]
fn a_provider_frame_with_a_truncated_iend_crc_is_not_published() {
    let desk = Desk::new();
    desk.start_and_submit();
    fs::write(
        desk.root.path().join("knight.png"),
        &KNIGHT[..KNIGHT.len() - 1],
    )
    .unwrap();
    desk.draw.send(()).unwrap();
    desk.draw.send(()).unwrap();
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
    let view = desk.view().unwrap();
    assert_eq!(view.verified_count, 0);
    assert!(view.slots[0].attempts[0].candidate.is_none());
    assert!(!desk.root.path().join("project/assets").exists());
}

#[test]
fn closing_a_copy_does_not_wait_for_the_original_folders_worker() {
    let mut desk = Desk::new();
    desk.start_and_submit();
    assert_eq!(
        desk.jobs
            .close_project_session(&mut desk.projects, Duration::ZERO),
        Err(ProjectError::JobDrainTimeout)
    );
    let copy = desk.root.path().join("copy");
    fs::create_dir(&copy).unwrap();
    fs::copy(
        desk.root.path().join("project/gameartcraft.json"),
        copy.join("gameartcraft.json"),
    )
    .unwrap();
    assert_eq!(
        desk.jobs
            .open_project(&mut desk.projects, &copy)
            .unwrap()
            .id,
        desk.project_id
    );
    assert_eq!(
        desk.jobs
            .close_project_session(&mut desk.projects, Duration::ZERO),
        Ok(())
    );
    desk.draw.send(()).unwrap();
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
    assert_eq!(desk.submissions(), 1);
}

#[test]
fn late_shutdown_does_not_block_submission_in_the_next_project() {
    let mut desk = Desk::new();
    desk.start_and_submit();
    let lock = desk.lock("IMMEDIATE");
    assert_eq!(
        desk.jobs
            .close_project_session(&mut desk.projects, Duration::ZERO),
        Err(ProjectError::JobDrainTimeout)
    );
    desk.draw.send(()).unwrap();
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
    drop(lock);

    let second = desk.root.path().join("second");
    fs::create_dir(&second).unwrap();
    desk.project_id = desk.projects.create(&second, "Second").unwrap().id;
    desk.start_and_submit();
    assert_eq!(desk.submissions(), 2);
    desk.draw.send(()).unwrap();
    desk.draw.send(()).unwrap();
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
}

#[test]
fn reopening_joins_the_png_to_its_attempt_when_the_journal_stayed_locked() {
    let mut desk = Desk::new();
    desk.start_and_submit();
    let lock = desk.lock("IMMEDIATE");
    desk.draw.send(()).unwrap();
    let locked = desk.wait_for("Candidate while locked", |view| {
        view.slots[0].status == SlotStatus::Succeeded
    });
    assert_eq!(
        desk.jobs.close_project_session(&mut desk.projects, CLOSE),
        Err(ProjectError::JobCloseFailed)
    );
    drop(lock);

    desk.jobs = Jobs::new(&desk.root.path().join("jobs.sqlite3")).unwrap();
    desk.jobs
        .open_project(&mut desk.projects, &desk.root.path().join("project"))
        .unwrap();
    let reopened = desk.view().unwrap();
    assert_eq!(reopened.slots[0].status, SlotStatus::Succeeded);
    assert!(!reopened.slots[0].retry_eligible);
    assert_eq!(reopened.slots[0].attempts, locked.slots[0].attempts);
    assert_eq!(reopened.slots[1].status, SlotStatus::Waiting);
    assert!(reopened.paused);
    assert!(reopened.slots[1].attempts.is_empty());
    assert!(reopened.persistence_failure.is_none());
    assert_eq!(desk.submissions(), 1);
}

#[test]
fn an_unwritable_png_is_reported_apart_from_the_locked_journal() {
    let desk = Desk::new();
    let job = desk.start_and_submit();
    fs::write(desk.root.path().join("project/assets"), b"not a folder").unwrap();
    let lock = desk.lock("IMMEDIATE");
    desk.draw.send(()).unwrap();
    let failed = desk.wait_for("artifact failure", |view| {
        view.persistence_failure
            .is_some_and(|failure| failure.error == JobError::ArtifactUnavailable)
    });
    assert_eq!(
        failed.persistence_failure.unwrap().slot_id,
        Some(job.slots[0].id)
    );
    assert!(!failed.persistence_failure.unwrap().retrying);
    assert!(failed.slots[0].attempts[0].candidate.is_none());
    assert!(failed.slots.iter().all(|slot| !slot.retry_eligible));
    drop(lock);
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
    let view = desk.view().unwrap();
    assert_eq!(
        view.persistence_failure.unwrap().error,
        JobError::ArtifactUnavailable
    );
    assert_eq!(desk.submissions(), 1);
}

#[test]
fn a_rate_limit_event_during_the_lock_keeps_the_candidate_and_blocks_the_next_submission() {
    let desk = Desk::with_rate_limit_event(true);
    desk.start_and_submit();
    let lock = desk.lock("IMMEDIATE");
    desk.draw.send(()).unwrap();
    let locked = desk.wait_for("Candidate after the rate limit event", |view| {
        view.slots[0].status == SlotStatus::Succeeded
    });
    assert!(locked.persistence_failure.unwrap().retrying);
    assert!(locked.slots[0].attempts[0].candidate.is_some());
    assert_eq!(desk.submissions(), 1);

    drop(lock);
    assert!(desk.jobs.wait_for_project(desk.project_id, EVENTUALLY));
    let saved = desk.view().unwrap();
    assert!(saved.persistence_failure.is_none());
    assert_eq!(saved.slots[0].attempts, locked.slots[0].attempts);
    assert_eq!(saved.slots[1].status, SlotStatus::Waiting);
    assert!(saved.slots[1].attempts.is_empty());
    assert_eq!(
        desk.jobs.usage_limit(),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
    assert_eq!(desk.submissions(), 1);
}
