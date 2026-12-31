//! A damaged job row or job journal closes only the generation it affects.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput},
    exports::{self, WritePngInput},
    jobs::{
        AttemptRequest, GenerationJob, GenerationProvider, JobError, Jobs, JournalFault,
        JournalStatus, ProviderEvent, SlotStatus, StartJob, TerminalOutcome,
    },
    projects::{ProjectError, Projects},
    styles::{self, SavePaletteInput},
};
use std::{
    fs,
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const KNIGHT: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");
const CLOSE: Duration = Duration::from_secs(5);

/// Completes with one image, or waits inside the turn while `held`.
struct Artist {
    root: PathBuf,
    held: AtomicBool,
    submissions: AtomicUsize,
}

impl GenerationProvider for Artist {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let (thread_id, turn_id, tool_id) = ("thread", "turn", "image");
        observe(ProviderEvent::Bound {
            thread_id: thread_id.into(),
            turn_id: turn_id.into(),
            artifact_root: self.root.clone(),
            binary_version: "fixture".into(),
        });
        self.submissions.fetch_add(1, Ordering::SeqCst);
        if self.held.load(Ordering::SeqCst) {
            while !request.cancellation.is_cancelled() {
                thread::sleep(Duration::from_millis(5));
            }
            return TerminalOutcome::Interrupted;
        }
        observe(ProviderEvent::ImageStarted {
            thread_id: thread_id.into(),
            turn_id: turn_id.into(),
            tool_id: tool_id.into(),
        });
        observe(ProviderEvent::ImageCompleted {
            thread_id: thread_id.into(),
            turn_id: turn_id.into(),
            tool_id: tool_id.into(),
            path: self.root.join("knight.png"),
            observed_input_images: None,
        });
        TerminalOutcome::Completed
    }
}

struct Desk {
    root: tempfile::TempDir,
    projects: Projects,
    project_id: Uuid,
    jobs: Jobs,
    artist: Arc<Artist>,
}

impl Desk {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("project")).unwrap();
        fs::write(root.path().join("knight.png"), KNIGHT).unwrap();
        let mut projects = Projects::default();
        let project = projects
            .create(&root.path().join("project"), "Forest")
            .unwrap();
        Self {
            projects,
            project_id: project.id,
            jobs: Jobs::new(&root.path().join("jobs.sqlite3")).unwrap(),
            artist: Arc::new(Artist {
                root: root.path().into(),
                held: AtomicBool::new(false),
                submissions: AtomicUsize::new(0),
            }),
            root,
        }
    }

    fn folder(&self) -> PathBuf {
        self.root.path().join("project")
    }

    fn journal(&self) -> PathBuf {
        self.root.path().join("jobs.sqlite3")
    }

    fn sql(&self) -> rusqlite::Connection {
        rusqlite::Connection::open(self.journal()).unwrap()
    }

    fn start(&self, input: StartJob) -> Result<GenerationJob, JobError> {
        self.jobs.start(&self.projects, input, self.artist.clone())
    }

    fn finished(&self, input: StartJob) -> GenerationJob {
        let id = self.start(input).unwrap().id;
        assert!(self.jobs.wait_for_project(self.project_id, CLOSE));
        let jobs = self.jobs.list(&self.projects).unwrap();
        jobs.into_iter().find(|job| job.id == id).unwrap()
    }

    fn request(&self, candidate_count: u32) -> StartJob {
        StartJob {
            project_id: self.project_id,
            request_id: Uuid::new_v4(),
            prompt: "Knight".into(),
            candidate_count,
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
        }
    }

    fn close(&mut self) -> Result<(), ProjectError> {
        self.jobs.close_project_session(&mut self.projects, CLOSE)
    }

    /// Open as a new app process does: nothing about the journal is known yet.
    fn restart(&mut self) {
        self.jobs = Jobs::new(&self.journal()).unwrap();
        self.jobs
            .open_project(&mut self.projects, &self.root.path().join("project"))
            .unwrap();
    }

    fn status(&self) -> JournalStatus {
        self.jobs
            .journal_status(&self.projects, self.project_id)
            .unwrap()
    }

    fn submissions(&self) -> usize {
        self.artist.submissions.load(Ordering::SeqCst)
    }

    fn set_aside(&self) -> Result<Option<String>, JobError> {
        self.jobs
            .set_journal_aside(&self.projects, self.project_id)
            .map(|done| done.kept_file)
    }
}

fn unavailable(reason: JournalFault) -> JournalStatus {
    JournalStatus::Unavailable { reason }
}

#[test]
fn damaged_rows_close_only_their_own_jobs_and_stay_untouched() {
    let mut desk = Desk::new();
    let healthy = desk.finished(desk.request(1));
    let unknown_field = desk.finished(desk.request(1));
    let newer_healthy = desk.finished(desk.request(1));
    let unreadable = desk.finished(desk.request(1));
    desk.close().unwrap();
    let sql = desk.sql();
    sql.execute(
        "UPDATE jobs SET snapshot = json_set(snapshot, '$.fromTheFuture', 1) WHERE job_id = ?1",
        [unknown_field.id.to_string()],
    )
    .unwrap();
    sql.execute(
        "UPDATE jobs SET snapshot = x'7bff00' WHERE job_id = ?1",
        [unreadable.id.to_string()],
    )
    .unwrap();
    let rows = || -> Vec<(String, Vec<u8>)> {
        let mut rows = sql
            .prepare("SELECT job_id, CAST(snapshot AS BLOB) FROM jobs ORDER BY rowid")
            .unwrap();
        rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap()
    };
    let before = rows();

    desk.restart();
    assert_eq!(
        desk.jobs.list(&desk.projects).unwrap(),
        [newer_healthy, healthy]
    );
    assert_eq!(
        desk.status(),
        JournalStatus::Available {
            damaged_job_ids: vec![unreadable.id.to_string(), unknown_field.id.to_string()]
        }
    );
    // Repeating a damaged job's request must not submit it a second time.
    assert_eq!(
        desk.start(unreadable.request),
        Err(JobError::JournalUnavailable)
    );
    assert_eq!(desk.set_aside(), Ok(None));
    desk.close().unwrap();
    assert_eq!(rows(), before);
    assert_eq!(desk.submissions(), 4);
}

#[test]
fn an_unusable_journal_leaves_every_local_step_working() {
    for reason in [JournalFault::Damaged, JournalFault::NewerVersion] {
        let mut desk = Desk::new();
        desk.projects.close();
        fs::remove_dir_all(desk.folder()).unwrap();
        fs::create_dir(desk.folder()).unwrap();
        if reason == JournalFault::Damaged {
            fs::write(desk.journal(), b"not a job journal").unwrap();
        } else {
            desk.sql()
                .execute_batch("CREATE TABLE later (id INTEGER); PRAGMA user_version = 99;")
                .unwrap();
        }
        let bytes = fs::read(desk.journal()).unwrap();
        let project = desk.projects.create(&desk.folder(), "Offline").unwrap();
        desk.project_id = project.id;
        desk.close().unwrap();
        desk.restart();
        assert_eq!(desk.status(), unavailable(reason));

        let scope = ProjectAssetsInput {
            project_id: project.id,
        };
        let candidate =
            assets::import_png(&desk.projects, scope, &desk.root.path().join("knight.png"))
                .unwrap();
        let approval = assets::approve(
            &desk.projects,
            ApprovalInput {
                project_id: project.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                name: Some("Knight".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap();
        let exported = desk.root.path().join("exported.png");
        exports::prepare_png_export(
            &desk.projects,
            WritePngInput {
                project_id: project.id,
                revision_id: approval.revision_id,
            },
        )
        .unwrap()
        .run(&exported, None)
        .unwrap();
        assert!(exported.is_file());

        assert_eq!(
            desk.start(desk.request(1)),
            Err(JobError::JournalUnavailable)
        );
        assert_eq!(desk.jobs.usage_limit(), Err(JobError::JournalUnavailable));
        assert_eq!(
            desk.jobs.quit_impact(&desk.projects).active_job_ids,
            Some(vec![])
        );
        desk.close().unwrap();
        assert_eq!(desk.submissions(), 0);
        assert_eq!(fs::read(desk.journal()).unwrap(), bytes);
    }
}

#[test]
fn an_unreadable_recovered_record_closes_only_its_own_attempt() {
    let mut desk = Desk::new();
    let palette = styles::save_palette(
        &desk.projects,
        SavePaletteInput {
            editing_id: None,
            project_id: desk.project_id,
            name: "Ember".into(),
            colors: vec!["#000000".into(), "#FF0000".into()],
        },
    )
    .unwrap();
    let mut request = desk.request(2);
    request.palette_id = Some(palette.id);
    request.palette_lock = true;
    let locked = desk.finished(request);
    let other = desk.finished(desk.request(1));
    desk.close().unwrap();
    // The app stopped after publishing the locked Candidate and before saving
    // the job, and the published record was damaged later.
    desk.sql()
        .execute(
            "UPDATE jobs SET snapshot = json_set(snapshot,
                '$.slots[0].attempts[0].candidate', NULL,
                '$.slots[0].attempts[0].terminal', NULL) WHERE job_id = ?1",
            [locked.id.to_string()],
        )
        .unwrap();
    let candidate = locked.slots[0].attempts[0].candidate.clone().unwrap();
    assert!(candidate.record_path.ends_with("result.generation.json"));
    let record = desk.folder().join(&candidate.record_path);
    let valid = fs::read(&record).unwrap();
    fs::write(&record, b"{").unwrap();

    desk.restart();
    let jobs = desk.jobs.list(&desk.projects).unwrap();
    assert_eq!(jobs[0], other);
    assert_eq!(jobs[1].slots[1], locked.slots[1]);
    let closed = &jobs[1].slots[0];
    assert_eq!(closed.status(), SlotStatus::Unknown);
    assert!(closed.attempts[0].artifact_invalid);
    desk.close().unwrap();
    assert_eq!(fs::read(&record).unwrap(), b"{");

    fs::write(&record, valid).unwrap();
    desk.restart();
    assert_eq!(desk.jobs.list(&desk.projects).unwrap(), [other, locked]);
    desk.close().unwrap();
    assert_eq!(desk.submissions(), 3);
}

#[test]
fn a_damaged_journal_is_kept_under_a_new_name_before_generation_continues() {
    let mut desk = Desk::new();
    desk.close().unwrap();
    fs::write(desk.journal(), b"damaged journal").unwrap();
    let sidecar = desk.root.path().join("jobs.sqlite3-journal");
    // SQLite replays and removes a journal unless its first byte is zero.
    fs::write(&sidecar, b"\0damaged sidecar").unwrap();
    desk.restart();
    let kept = desk.set_aside().unwrap().unwrap();
    assert!(kept.starts_with("jobs.sqlite3.damaged-"), "{kept}");
    let kept = desk.root.path().join(kept);
    assert_eq!(fs::read(&kept).unwrap(), b"damaged journal");
    assert_eq!(
        fs::read(format!("{}-journal", kept.display())).unwrap(),
        b"\0damaged sidecar"
    );
    assert!(!sidecar.exists());

    let job = desk.finished(desk.request(1));
    assert_eq!(job.slots[0].status(), SlotStatus::Succeeded);
    assert_eq!(desk.set_aside(), Ok(None));
    assert_eq!(desk.jobs.list(&desk.projects).unwrap(), [job]);
    desk.close().unwrap();

    desk.sql().pragma_update(None, "user_version", 99).unwrap();
    let newer = fs::read(desk.journal()).unwrap();
    desk.restart();
    assert_eq!(desk.set_aside(), Err(JobError::JournalUnavailable));
    assert_eq!(desk.status(), unavailable(JournalFault::NewerVersion));
    assert_eq!(fs::read(desk.journal()).unwrap(), newer);
}

#[test]
fn an_attempt_running_when_the_journal_breaks_is_reported_and_never_resubmitted() {
    for set_aside_while_running in [false, true] {
        let mut desk = Desk::new();
        desk.artist.held.store(true, Ordering::SeqCst);
        let job = desk.start(desk.request(4)).unwrap();
        let deadline = Instant::now() + CLOSE;
        while desk.submissions() == 0 {
            assert!(Instant::now() < deadline);
            thread::sleep(Duration::from_millis(5));
        }
        fs::write(desk.journal(), b"damaged journal").unwrap();
        assert_eq!(desk.status(), unavailable(JournalFault::Damaged));
        if set_aside_while_running {
            assert!(desk.set_aside().unwrap().is_some());
            assert!(desk.jobs.list(&desk.projects).unwrap().is_empty());
        }
        assert_eq!(
            desk.jobs.quit_impact(&desk.projects).active_job_ids,
            Some(vec![job.id])
        );
        assert_eq!(desk.close(), Err(ProjectError::JobCloseFailed));
        assert!(desk.projects.current().is_none());

        desk.restart();
        assert_eq!(desk.set_aside().unwrap().is_none(), set_aside_while_running);
        assert!(desk.jobs.list(&desk.projects).unwrap().is_empty());
        desk.close().unwrap();
        assert_eq!(desk.submissions(), 1);
    }
}
