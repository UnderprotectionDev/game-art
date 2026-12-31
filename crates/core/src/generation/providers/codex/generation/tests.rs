use super::*;
use crate::{
    jobs::{Jobs, SlotStatus, StartJob},
    projects::Projects,
};
use std::{
    cell::Cell,
    fs,
    os::unix::fs::symlink,
    panic::{AssertUnwindSafe, catch_unwind, resume_unwind},
    process::Command,
    sync::mpsc,
    thread,
    time::{Duration, Instant as WallClock},
};

const PNG: &[u8] = include_bytes!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/tests/fixtures/target-review/sword-tip-kept.png"
));

struct PausedProvider {
    provider: CodexProvider,
    emit_image: bool,
    checked: mpsc::Sender<thread::Result<()>>,
}

impl GenerationProvider for PausedProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        let checked = catch_unwind(AssertUnwindSafe(|| {
            let runtime = tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .start_paused(true)
                .build()
                .unwrap();
            runtime.block_on(async {
                // A blocking task keeps idle time from advancing Tokio's clock.
                let (gate, held) = mpsc::channel::<()>();
                let blocker = tokio::task::spawn_blocking(move || held.recv());
                let bound = Cell::new(false);
                let verified = Cell::new(false);
                let finished = Cell::new(false);
                let mut observe = |event| {
                    let is_bound = matches!(event, ProviderEvent::Bound { .. });
                    let is_image = matches!(event, ProviderEvent::ImageCompleted { .. });
                    let accepted = observe(event);
                    if is_bound {
                        bound.set(true);
                    }
                    if is_image && accepted {
                        verified.set(true);
                    }
                    accepted
                };
                let run = async {
                    let provider = self
                        .provider
                        .for_submission(&request.cancellation)
                        .await
                        .expect("fixture diagnosis must allow submission");
                    let outcome = provider.run(request, &mut observe).await;
                    finished.set(true);
                    outcome
                };
                let controller = drive_clock(
                    self.provider.executable.parent().unwrap(),
                    self.emit_image,
                    &bound,
                    &verified,
                    &finished,
                );
                let (outcome, ()) = tokio::join!(run, controller);
                drop(gate);
                let _ = blocker.await.unwrap();
                outcome
            })
        }));
        match checked {
            Ok(outcome) => {
                self.checked.send(Ok(())).unwrap();
                outcome
            }
            Err(panic) => {
                self.checked.send(Err(panic)).unwrap();
                TerminalOutcome::Failed
            }
        }
    }
}

async fn let_child_run() {
    tokio::task::spawn_blocking(|| thread::sleep(Duration::from_millis(10)))
        .await
        .unwrap();
}

async fn wait_for(deadline: WallClock, condition: impl Fn() -> bool, phase: &str) {
    while !condition() {
        assert!(WallClock::now() < deadline, "{phase}");
        let_child_run().await;
    }
}

fn requests(root: &Path, method: &str) -> Vec<Value> {
    fs::read_to_string(root.join("requests"))
        .unwrap()
        .split_inclusive('\n')
        .filter(|line| line.ends_with('\n'))
        .map(|line| serde_json::from_str::<Value>(line).unwrap())
        .filter(|message| message["method"] == method)
        .collect()
}

fn child_is_alive(pid: &str) -> bool {
    Command::new("/bin/kill")
        .args(["-0", pid])
        .output()
        .unwrap()
        .status
        .success()
}

async fn drive_clock(
    root: &Path,
    emit_image: bool,
    bound: &Cell<bool>,
    verified: &Cell<bool>,
    finished: &Cell<bool>,
) {
    use tokio::time::advance;

    let guard = WallClock::now() + Duration::from_secs(10);
    wait_for(guard, || bound.get(), "turn was never bound").await;
    let pid = fs::read_to_string(root.join("pid")).unwrap();
    let pid = pid.trim();
    if emit_image {
        advance(Duration::from_secs(10)).await;
        fs::write(root.join("emit-image"), "").unwrap();
        wait_for(guard, || verified.get(), "image was never verified").await;
    }

    let turn_wait = Duration::from_secs(if emit_image { 5 } else { 600 });
    let margin = Duration::from_millis(1);
    let eof = root.join("eof");
    advance(turn_wait - margin).await;
    let_child_run().await;
    assert!(
        !finished.get(),
        "provider finished before the turn deadline"
    );
    assert!(
        requests(root, "turn/interrupt").is_empty(),
        "early interrupt"
    );
    assert!(!eof.exists(), "early shutdown");

    advance(margin).await;
    wait_for(
        guard,
        || !requests(root, "turn/interrupt").is_empty(),
        "no turn/interrupt at the turn deadline",
    )
    .await;

    advance(Duration::from_secs(5) - margin).await;
    let_child_run().await;
    assert!(
        !finished.get(),
        "provider finished during the interrupt wait"
    );
    assert!(
        !eof.exists(),
        "shutdown started before the interrupt wait expired"
    );

    advance(margin).await;
    wait_for(guard, || eof.exists(), "shutdown did not close stdin").await;
    advance(Duration::from_secs(5) - margin).await;
    let_child_run().await;
    assert!(!finished.get(), "provider finished before shutdown expired");
    assert!(
        child_is_alive(pid),
        "owned child died before shutdown expired"
    );

    advance(margin).await;
    wait_for(
        guard,
        || finished.get(),
        "provider did not finish after shutdown",
    )
    .await;
    assert!(!child_is_alive(pid), "owned child survived shutdown");
}

#[test]
fn real_turn_times_out_without_an_image() {
    check_turn_timeout(false);
}

#[test]
fn real_turn_times_out_after_verified_image() {
    check_turn_timeout(true);
}

fn check_turn_timeout(emit_image: bool) {
    let root = tempfile::tempdir().unwrap();
    let executable = root.path().join("codex");
    symlink(
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
        &executable,
    )
    .unwrap();
    fs::write(
        executable.with_extension("body"),
        include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/tests/fixtures/codex-timeout.sh"
        )),
    )
    .unwrap();
    if emit_image {
        let images = root.path().join("generated_images/thread");
        fs::create_dir_all(&images).unwrap();
        fs::write(images.join("image.png"), PNG).unwrap();
    }

    let connection = Connection::default();
    let diagnosis = connection.diagnose(Some(&executable)).unwrap();
    assert_eq!(diagnosis.status, DiagnosisStatus::ChatgptSession);
    let (checked, result) = mpsc::channel();
    let provider = Arc::new(PausedProvider {
        provider: CodexProvider {
            connection,
            disables: 0,
            diagnostic_id: diagnosis.diagnostic_id,
            account_identity: diagnosis.account_identity,
            quota_account: diagnosis.quota_account,
            executable,
            timing: ProviderTiming::default(),
        },
        emit_image,
        checked,
    });

    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let journal = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&journal).unwrap();
    let started = jobs
        .start(
            &projects,
            StartJob {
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
            },
            provider.clone(),
        )
        .unwrap();
    if let Err(panic) = result
        .recv_timeout(Duration::from_secs(12))
        .expect("clock controller stalled")
    {
        resume_unwind(panic);
    }
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let saved = jobs.list(&projects).unwrap().remove(0);
    let slot = &saved.slots[0];
    assert_eq!(slot.attempts.len(), 1);
    let attempt = &slot.attempts[0];
    assert_eq!(attempt.terminal, Some(TerminalOutcome::Timeout));
    assert_eq!(attempt.cleanup_reason, Some(CleanupReason::Timeout));
    if emit_image {
        assert_eq!(slot.status(), SlotStatus::CandidateTurnIncomplete);
        let candidate = attempt.candidate.as_ref().unwrap();
        assert_eq!(fs::read(folder.join(&candidate.image_path)).unwrap(), PNG);
    } else {
        assert!(attempt.candidate.is_none());
    }

    let interrupts = requests(root.path(), "turn/interrupt");
    assert_eq!(interrupts.len(), 1);
    assert_eq!(
        interrupts[0]["params"],
        json!({"threadId":"thread","turnId":"turn"})
    );
    assert_eq!(requests(root.path(), "turn/start").len(), 1);

    assert!(
        jobs.close_project(&mut projects, Duration::from_secs(5))
            .unwrap()
    );
    drop(jobs);
    let reopened = Jobs::new(&journal).unwrap();
    let project = projects.open(&folder).unwrap();
    assert_eq!(
        reopened.list(&projects).unwrap(),
        std::slice::from_ref(&saved)
    );
    assert_eq!(
        reopened
            .start(&projects, started.request, provider)
            .unwrap()
            .id,
        saved.id
    );
    assert!(reopened.wait_for_project(project.id, Duration::from_secs(12)));
    assert_eq!(requests(root.path(), "turn/start").len(), 1);
    assert_eq!(reopened.list(&projects).unwrap(), [saved]);
}
