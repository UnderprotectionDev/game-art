//! What was never sent outlives the session. Closing ends the running request
//! only, and a job the user cancelled stays cancelled.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    jobs::{
        AttemptRequest, CleanupReason, GenerationProvider, Jobs, ProviderEvent, SlotStatus,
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

const TIMEOUT: Duration = Duration::from_secs(10);

/// Holds the first request until it is stopped, then fails every other one.
#[derive(Default)]
struct Held(AtomicUsize);

impl GenerationProvider for Held {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        if self.0.fetch_add(1, Ordering::SeqCst) > 0 {
            return TerminalOutcome::Failed;
        }
        while !request.cancellation.is_cancelled() {
            thread::sleep(Duration::from_millis(5));
        }
        observe(ProviderEvent::CleanupStarted(CleanupReason::Cancellation));
        TerminalOutcome::Cancelled
    }
}

fn start(jobs: &Jobs, projects: &Projects, provider: &Arc<Held>) -> Uuid {
    let input = StartJob {
        project_id: projects.current().unwrap().id,
        request_id: Uuid::new_v4(),
        prompt: "Knight".into(),
        candidate_count: 3,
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
    jobs.start(projects, input, provider.clone()).unwrap().id
}

#[test]
fn unsent_slots_wait_for_continue_after_a_close() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Held::default());
    let held = start(&jobs, &projects, &provider);
    let queued = start(&jobs, &projects, &provider);
    let unwanted = start(&jobs, &projects, &provider);
    let deadline = Instant::now() + TIMEOUT;
    while provider.0.load(Ordering::SeqCst) == 0 {
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    jobs.cancel(&projects, project_id, unwanted).unwrap();
    assert!(jobs.close_project(&mut projects, TIMEOUT).unwrap());

    let statuses = |jobs: &Jobs, projects: &Projects, id| {
        let listed = jobs.list(projects).unwrap();
        let job = listed.into_iter().find(|job| job.id == id).unwrap();
        let slots = job
            .slots
            .iter()
            .map(|slot| slot.status())
            .collect::<Vec<_>>();
        (slots, jobs.view(&job).paused)
    };
    use SlotStatus::{Cancelled, Failed, Waiting};
    // Reopening and closing again sends and loses nothing.
    for _ in 0..2 {
        jobs.open_project(&mut projects, &folder).unwrap();
        assert_eq!(
            statuses(&jobs, &projects, held),
            (vec![Cancelled, Waiting, Waiting], true)
        );
        assert_eq!(statuses(&jobs, &projects, queued), (vec![Waiting; 3], true));
        assert_eq!(
            statuses(&jobs, &projects, unwanted),
            (vec![Cancelled; 3], false)
        );
        // They stop nothing, so quitting need not ask.
        assert_eq!(jobs.quit_impact(&projects).active_job_ids, Some(vec![]));
        assert!(jobs.close_project(&mut projects, TIMEOUT).unwrap());
    }
    assert_eq!(provider.0.load(Ordering::SeqCst), 1);

    jobs.open_project(&mut projects, &folder).unwrap();
    jobs.continue_after_limit(&projects, project_id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project_id, TIMEOUT));
    assert_eq!(
        statuses(&jobs, &projects, held),
        (vec![Cancelled, Failed, Failed], false)
    );
    assert_eq!(provider.0.load(Ordering::SeqCst), 6);
}

#[test]
fn disabling_codex_cancels_paused_jobs_after_reopening() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project_id = projects.create(&folder, "Project").unwrap().id;
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Held::default());
    start(&jobs, &projects, &provider);
    let queued = start(&jobs, &projects, &provider);
    let deadline = Instant::now() + TIMEOUT;
    while provider.0.load(Ordering::SeqCst) == 0 {
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(5));
    }
    assert!(jobs.close_project(&mut projects, TIMEOUT).unwrap());
    jobs.open_project(&mut projects, &folder).unwrap();
    let session = jobs.lease_current_jobs(&projects).unwrap();
    assert!(
        session
            .list()
            .unwrap()
            .iter()
            .any(|job| job.id == queued && jobs.view(job).paused)
    );
    session.cancel_for_disabled_provider().unwrap();
    assert!(session.list().unwrap().iter().all(|job| {
        job.slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled)
    }));
    drop(session);
    jobs.continue_after_limit(&projects, project_id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project_id, TIMEOUT));
    assert_eq!(provider.0.load(Ordering::SeqCst), 1);
}
