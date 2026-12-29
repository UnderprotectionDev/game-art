// Project-backed usage-limit tests require Unix directory ownership.
use gameartcraft_core::jobs::{JobError, UsageLimitStatus};
#[cfg(unix)]
use gameartcraft_core::{
    jobs::{
        AttemptRequest, GenerationProvider, Jobs, ProviderEvent, RateLimitReading, SlotStatus,
        StartJob, TerminalOutcome,
    },
    projects::Projects,
};
#[cfg(unix)]
use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
#[cfg(unix)]
use uuid::Uuid;

#[cfg(unix)]
struct Provider {
    quota: Mutex<Option<RateLimitReading>>,
    submissions: AtomicUsize,
}

#[cfg(unix)]
impl GenerationProvider for Provider {
    fn read_rate_limits(&self) -> Option<RateLimitReading> {
        *self.quota.lock().unwrap()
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

#[cfg(unix)]
fn input(projects: &Projects, count: u32) -> StartJob {
    StartJob {
        project_id: projects.current().unwrap().id,
        request_id: Uuid::new_v4(),
        prompt: "Knight".into(),
        candidate_count: count,
        settings: Some(Default::default()),
        reference_revision_id: None,
        edit_revision_id: None,
        tileset: None,
        view: None,
        motion: None,
        style_profile_id: None,
        palette_id: None,
        palette_lock: false,
    }
}

#[cfg(unix)]
fn wait_for(predicate: impl Fn() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(5);
    while !predicate() {
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(10));
    }
}

#[cfg(unix)]
struct Withdrawn(AtomicUsize);

#[cfg(unix)]
impl GenerationProvider for Withdrawn {
    fn accepts_submissions(&self) -> bool {
        false
    }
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

#[cfg(unix)]
#[test]
fn withdrawn_connection_cancels_unsent_slots_instead_of_failing_them() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Withdrawn(AtomicUsize::new(0)));
    jobs.start(&projects, input(&projects, 3), provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(projects.current().unwrap().id, Duration::from_secs(5)));
    let job = jobs.list(&projects).unwrap().remove(0);
    assert!(
        job.slots
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled && slot.attempts.is_empty())
    );
    assert_eq!(provider.0.load(Ordering::SeqCst), 0);
}

#[cfg(unix)]
#[derive(Default)]
struct DisconnectsAfterFirstSubmission {
    restored: AtomicBool,
    preparing: AtomicBool,
    hold_until_cancelled: bool,
    submissions: AtomicUsize,
}

#[cfg(unix)]
impl GenerationProvider for DisconnectsAfterFirstSubmission {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        let sent = self.submissions.load(Ordering::SeqCst);
        if sent > 0 && !self.restored.load(Ordering::SeqCst) {
            self.preparing.store(true, Ordering::SeqCst);
            while self.hold_until_cancelled && !request.cancellation.is_cancelled() {
                thread::sleep(Duration::from_millis(5));
            }
            return TerminalOutcome::Failed;
        }
        assert!(observe(ProviderEvent::BeforeSubmission));
        self.submissions.fetch_add(1, Ordering::SeqCst);
        TerminalOutcome::Unknown
    }
}

#[cfg(unix)]
#[test]
fn continue_never_resends_an_unknown_slot() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(DisconnectsAfterFirstSubmission::default());
    jobs.start(&projects, input(&projects, 3), provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let paused_job = jobs.list(&projects).unwrap().remove(0);
    assert!(jobs.view(&paused_job).paused);
    let before = paused_job.slots;
    assert_eq!(
        before.iter().map(|slot| slot.status()).collect::<Vec<_>>(),
        [
            SlotStatus::Unknown,
            SlotStatus::Waiting,
            SlotStatus::Waiting
        ]
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);

    provider.restored.store(true, Ordering::SeqCst);
    jobs.continue_after_limit(&projects, project.id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let finished = jobs.list(&projects).unwrap().remove(0);
    assert!(!jobs.view(&finished).paused);
    assert_eq!(finished.slots[0], before[0]);
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 3);
}

#[cfg(unix)]
#[test]
fn cancelling_while_a_slot_is_prepared_never_returns_it_to_waiting() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(DisconnectsAfterFirstSubmission {
        hold_until_cancelled: true,
        ..Default::default()
    });
    let job = jobs
        .start(&projects, input(&projects, 4), provider.clone())
        .unwrap();
    wait_for(|| provider.preparing.load(Ordering::SeqCst));
    assert!(!jobs.view(&jobs.list(&projects).unwrap()[0]).paused);
    jobs.cancel(&projects, project.id, job.id).unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));

    provider.restored.store(true, Ordering::SeqCst);
    jobs.continue_after_limit(&projects, project.id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    let cancelled = jobs.list(&projects).unwrap().remove(0);
    assert!(!jobs.view(&cancelled).paused);
    let slots = cancelled.slots;
    assert_eq!(slots[0].status(), SlotStatus::Unknown);
    assert!(
        slots[1..]
            .iter()
            .all(|slot| slot.status() == SlotStatus::Cancelled && slot.attempts.is_empty())
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
#[test]
fn confirmed_limit_prevents_submissions_until_verified_recheck_and_explicit_continue() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Provider {
        quota: Mutex::new(Some(RateLimitReading::Exhausted {
            resets_at: Some(1_900_000_000),
        })),
        submissions: AtomicUsize::new(0),
    });
    jobs.start(&projects, input(&projects, 4), provider.clone())
        .unwrap();
    wait_for(|| {
        jobs.usage_limit().unwrap()
            == UsageLimitStatus::Blocked {
                resets_at: Some(1_900_000_000),
            }
    });
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
    assert_eq!(
        jobs.start(&projects, input(&projects, 1), provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    assert_eq!(
        jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    assert!(jobs.wait_for_project(projects.current().unwrap().id, Duration::from_secs(5)));
    drop(jobs);
    projects.close();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.open_project(&mut projects, &folder).unwrap();
    assert_eq!(
        jobs.usage_limit().unwrap(),
        UsageLimitStatus::Blocked {
            resets_at: Some(1_900_000_000)
        }
    );
    *provider.quota.lock().unwrap() = None;
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()),
        Err(JobError::RateLimitUnavailable)
    );
    assert_eq!(
        jobs.usage_limit().unwrap(),
        UsageLimitStatus::Blocked {
            resets_at: Some(1_900_000_000)
        }
    );
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    assert_eq!(
        jobs.start(&projects, input(&projects, 1), provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
    drop(jobs);
    projects.close();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    jobs.open_project(&mut projects, &folder).unwrap();
    assert_eq!(
        jobs.usage_limit().unwrap(),
        UsageLimitStatus::AwaitingContinuation
    );
    jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone())
        .unwrap();
    wait_for(|| provider.submissions.load(Ordering::SeqCst) == 4);
    assert_eq!(jobs.usage_limit().unwrap(), UsageLimitStatus::Available);
}

#[cfg(unix)]
mod protocol {
    use super::*;
    use gameartcraft_core::generation::providers::codex::{Connection, DiagnosisStatus};
    use std::{
        fs,
        os::unix::fs::symlink,
        path::{Path, PathBuf},
    };

    const SERVER: &str = r#"
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
home=$(dirname "$0")
while read -r line; do
  id=$(printf '%s' "$line" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
  case "$line" in
    *'"method":"initialize"'*) printf '{"id":%s,"result":{"codexHome":"%s","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\n' "$id" "$home";;
    *'"method":"account/read"'*)
      account='{"type":"chatgpt","email":"a@example.invalid","planType":"pro"}'
      if [ -f "$home/account" ]; then account=$(cat "$home/account"); fi
      printf '{"id":%s,"result":{"requiresOpenaiAuth":true,"account":%s}}\n' "$id" "$account";;
    *'"method":"modelProvider/capabilities/read"'*)
      if [ -f "$home/account-update" ]; then
        printf '{"method":"account/updated","params":%s}\n' "$(cat "$home/account-update")"
      fi
      printf '{"id":%s,"result":{"imageGeneration":true,"webSearch":true}}\n' "$id";;
    *'"method":"account/rateLimits/read"'*)
      if [ -f "$home/read-response" ]; then
        printf '{"id":%s,"result":%s}\n' "$id" "$(cat "$home/read-response")"
        continue
      fi
      if [ -f "$home/read-quota" ]; then
        quota=$(cat "$home/read-quota")
      else
        quota='{"limitId":"codex","primary":{"usedPercent":0}}'
      fi
      printf '{"id":%s,"result":{"rateLimits":%s}}\n' "$id" "$quota";;
    *'"method":"config/read"'*)
      printf '{"id":%s,"result":{"config":{}}}\n' "$id";;
    *'"method":"thread/start"'*)
      printf '%s\n' "$line" > "$home/thread-request.json"
      printf '{"id":%s,"result":{"thread":{"id":"thread","environments":[]}}}\n' "$id";;
    *'"method":"mcpServerStatus/list"'*)
      printf '{"id":%s,"result":{"data":[],"nextCursor":null}}\n' "$id";;
    *'"method":"turn/start"'*)
      printf '%s\n' turn >> "$home/submissions"
      if [ -f "$home/rejection" ]; then
        code=$(cat "$home/rejection")
        if [ "$code" = "exit" ]; then exit; fi
        printf '{"id":%s,"error":{"code":%s,"message":"fixture rejection"}}\n' "$id" "$code"
        continue
      fi
      printf '{"id":%s,"result":{"turn":{"id":"turn","status":"inProgress"}}}\n' "$id"
      while [ -f "$home/hold-turn" ]; do sleep 0.02; done
      if [ -f "$home/image-limit" ]; then
        echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"in_progress"}}}'
        echo '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"failed","failure":{"type":"usageLimitExceeded","limitId":"image-bucket","resetsAt":1900000000}}}}'
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Quota exhausted","codexErrorInfo":"usageLimitExceeded"}}}}'
        rm "$home/image-limit"
        continue
      fi
      mkdir -p "$home/generated_images/thread"
      cp "$home/source.png" "$home/generated_images/thread/image.png"
      echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"in_progress"}}}'
      method=item/completed
      if [ -f "$home/started-only" ]; then method=item/started; fi
      printf '{"method":"%s","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"completed","savedPath":"%s/generated_images/thread/image.png"}}}\n' "$method" "$home"
      if [ -f "$home/update-quota" ]; then
        quota=$(cat "$home/update-quota")
        printf '{"method":"account/rateLimits/updated","params":{"rateLimits":%s}}\n' "$quota"
        rm "$home/update-quota"
      fi
      if [ -f "$home/terminal-limit" ]; then
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Quota exhausted","codexErrorInfo":"usageLimitExceeded"}}}}'
        rm "$home/terminal-limit"
      else
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"completed","error":null}}}'
      fi;;
  esac
done
"#;

    fn executable(folder: &Path) -> PathBuf {
        let path = folder.join("codex");
        fs::write(path.with_extension("body"), SERVER).unwrap();
        // Reuse the immutable diagnostic launcher so concurrent fork/exec
        // cannot inherit a writable descriptor to the executable on Linux.
        symlink(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/codex-script"),
            &path,
        )
        .unwrap();
        path
    }

    #[test]
    fn reference_attempt_removes_its_scratch_directory() {
        use gameartcraft_core::{
            generation::{ResolvedReference, RevisionReference},
            tilesets::{PlatformSet, TilesetContent, TilesetIntent},
        };
        use sha2::{Digest, Sha256};
        use std::{env, process::Command};

        if env::var_os("GAC_CODEX_SCRATCH_TEST_CHILD").is_none() {
            let temp = tempfile::tempdir().unwrap();
            let test = Command::new(env::current_exe().unwrap())
                .args([
                    "--exact",
                    "protocol::reference_attempt_removes_its_scratch_directory",
                ])
                .env("TMPDIR", temp.path())
                .env("GAC_CODEX_SCRATCH_TEST_CHILD", "1")
                .output()
                .unwrap();
            assert!(
                test.status.success(),
                "{}{}",
                String::from_utf8_lossy(&test.stdout),
                String::from_utf8_lossy(&test.stderr)
            );
            return;
        }

        // A layout guide takes the place of the Reference picture.
        for guided in [false, true] {
            let home = tempfile::tempdir().unwrap();
            let reference = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
            let generated = include_bytes!("fixtures/populated-project/assets/knight/source.png");
            fs::write(home.path().join("source.png"), generated).unwrap();
            let connection = Connection::default();
            connection.diagnose(Some(&executable(home.path()))).unwrap();
            let request = AttemptRequest {
                view: None,
                tileset: guided.then(|| gameartcraft_core::jobs::TilesetAttempt {
                    intent: TilesetIntent {
                        name: "Cave".into(),
                        content: TilesetContent::Platform {
                            surface: "Moss".into(),
                            inside: "Stone".into(),
                            set: PlatformSet::Hills,
                        },
                        replaces: None,
                    },
                    ordinal: 1,
                    guide: Some(generated.to_vec()),
                }),
                motion: None,
                job_id: Uuid::new_v4(),
                slot_id: Uuid::new_v4(),
                attempt_id: Uuid::new_v4(),
                prompt: "Raise the knight's sword".into(),
                candidate_count: 1,
                settings: Some(Default::default()),
                reference: (!guided).then(|| ResolvedReference {
                    identity: RevisionReference {
                        asset_id: Uuid::new_v4(),
                        revision_id: Uuid::new_v4(),
                        source_id: Uuid::new_v4(),
                        sha256: Sha256::digest(reference)
                            .iter()
                            .map(|byte| format!("{byte:02x}"))
                            .collect(),
                    },
                    bytes: reference.to_vec(),
                }),
                art_direction: None,
                edit: false,
                cancellation: Default::default(),
            };
            let scratch = env::temp_dir().join(format!("gameartcraft-turn-{}", request.attempt_id));
            let provider = connection.provider().unwrap();
            let attached = if guided {
                &generated[..]
            } else {
                &reference[..]
            };
            let outcome = provider.generate(&request, &mut |event| {
                if let ProviderEvent::Bound { .. } = event {
                    assert_eq!(fs::read(scratch.join("reference.png")).unwrap(), attached);
                }
                true
            });
            assert_eq!(outcome, TerminalOutcome::Completed);
            let thread: serde_json::Value =
                serde_json::from_slice(&fs::read(home.path().join("thread-request.json")).unwrap())
                    .unwrap();
            assert_eq!(thread["params"]["environments"], serde_json::json!([]));
            assert!(
                thread["params"]["developerInstructions"]
                    .as_str()
                    .unwrap()
                    .contains("num_last_images_to_include to 1")
            );
            assert_eq!(
                fs::read(home.path().join("generated_images/thread/image.png")).unwrap(),
                generated
            );
            assert!(
                !scratch.try_exists().unwrap(),
                "attempt scratch directory still exists: {}",
                scratch.display()
            );
        }
    }

    #[test]
    fn routing_ready_notification_does_not_invalidate_the_authenticated_owner() {
        use gameartcraft_core::jobs::SlotStatus;
        for (update, expected) in [
            (
                serde_json::json!({"authMode":"chatgpt","planType":"pro","reason":"workspaceRoutingReady"}),
                SlotStatus::Succeeded,
            ),
            (
                serde_json::json!({"authMode":"chatgpt","planType":"pro","reason":"unknown"}),
                SlotStatus::Waiting,
            ),
            (
                serde_json::json!({"authMode":"chatgpt","planType":"plus","reason":"workspaceRoutingReady"}),
                SlotStatus::Waiting,
            ),
            (
                serde_json::json!({"authMode":"apikey","planType":null,"reason":"workspaceRoutingReady"}),
                SlotStatus::Waiting,
            ),
        ] {
            let root = tempfile::tempdir().unwrap();
            let folder = root.path().join("project");
            fs::create_dir(&folder).unwrap();
            let executable = executable(root.path());
            fs::write(
                root.path().join("source.png"),
                include_bytes!("fixtures/populated-project/assets/knight/source.png"),
            )
            .unwrap();
            let connection = Connection::default();
            let diagnosis = connection.diagnose(Some(&executable)).unwrap();
            assert_eq!(diagnosis.status, DiagnosisStatus::ChatgptSession);
            assert_eq!(diagnosis.image_generation_capability, Some(true));
            // Simulate an account change after a successful diagnosis so the
            // real job preflight and turn still exercise their fail-closed path.
            fs::write(root.path().join("account-update"), update.to_string()).unwrap();
            let mut projects = Projects::default();
            let project = projects.create(&folder, "Project").unwrap();
            let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
            jobs.start(
                &projects,
                input(&projects, 4),
                connection.provider().unwrap(),
            )
            .unwrap();
            assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
            let saved = jobs.list(&projects).unwrap();
            assert!(
                saved[0].slots.iter().all(|slot| slot.status() == expected),
                "{update}: {:?}",
                saved[0]
                    .slots
                    .iter()
                    .map(|slot| slot.status())
                    .collect::<Vec<_>>()
            );
            let submission_count = fs::read_to_string(root.path().join("submissions"))
                .unwrap_or_default()
                .lines()
                .count();
            assert_eq!(
                submission_count,
                if expected == SlotStatus::Succeeded {
                    4
                } else {
                    0
                }
            );
            if expected == SlotStatus::Waiting {
                assert!(saved[0].slots.iter().all(|slot| slot.attempts.is_empty()));
            }
            assert_eq!(
                connection.current().is_some(),
                expected == SlotStatus::Succeeded
            );
            // Diagnostics now also observe post-account/read notifications.
            // A later recheck must not expose metadata for a changed account.
            let refreshed = connection.diagnose(Some(&executable)).unwrap();
            if expected == SlotStatus::Succeeded {
                assert_eq!(refreshed.status, DiagnosisStatus::ChatgptSession);
            } else {
                assert_eq!(refreshed.status, DiagnosisStatus::AccountCheckFailed);
                assert!(refreshed.usage.is_none());
                assert!(refreshed.runtime.unwrap().account_plan.is_none());
                assert!(connection.provider().is_err());
            }
        }
    }

    #[test]
    fn completed_status_requires_completed_method_and_rpc_rejection_is_distinct_from_uncertainty() {
        use gameartcraft_core::jobs::SlotStatus;
        for (file, value, expected) in [
            ("started-only", "", SlotStatus::Failed),
            ("rejection", "-32602", SlotStatus::Failed),
            ("rejection", "-32603", SlotStatus::Unknown),
            ("rejection", "exit", SlotStatus::Unknown),
        ] {
            let root = tempfile::tempdir().unwrap();
            let folder = root.path().join("project");
            fs::create_dir(&folder).unwrap();
            let executable = executable(root.path());
            fs::write(
                root.path().join("source.png"),
                include_bytes!("fixtures/populated-project/assets/knight/source.png"),
            )
            .unwrap();
            fs::write(root.path().join(file), value).unwrap();
            let connection = Connection::default();
            connection.diagnose(Some(&executable)).unwrap();
            let mut projects = Projects::default();
            let project = projects.create(&folder, "Project").unwrap();
            let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
            jobs.start(
                &projects,
                input(&projects, 1),
                connection.provider().unwrap(),
            )
            .unwrap();
            assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
            let saved = jobs.list(&projects).unwrap();
            assert_eq!(saved[0].slots[0].status(), expected, "{file}: {value}");
            assert!(saved[0].slots[0].attempts[0].candidate.is_none());
            assert_eq!(
                fs::read_to_string(root.path().join("submissions"))
                    .unwrap()
                    .lines()
                    .count(),
                1
            );
        }
    }

    #[test]
    fn restart_retains_the_relevant_image_bucket_and_requires_its_verified_reopening() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let executable = executable(root.path());
        fs::write(
            root.path().join("source.png"),
            include_bytes!("fixtures/populated-project/assets/knight/source.png"),
        )
        .unwrap();
        fs::write(root.path().join("image-limit"), "").unwrap();
        let mut projects = Projects::default();
        let project = projects.create(&folder, "Project").unwrap();
        let connection = Connection::default();
        connection.diagnose(Some(&executable)).unwrap();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        jobs.start(
            &projects,
            input(&projects, 2),
            connection.provider().unwrap(),
        )
        .unwrap();
        assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
        assert_eq!(
            jobs.usage_limit().unwrap(),
            UsageLimitStatus::Blocked {
                resets_at: Some(1_900_000_000)
            }
        );
        drop(jobs);
        drop(connection);
        projects.close();
        let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
        jobs.open_project(&mut projects, &folder).unwrap();
        let connection = Connection::default();
        connection.diagnose(Some(&executable)).unwrap();
        let provider = connection.provider().unwrap();
        provider.restore_rate_limit_scope(Some("previous-image-bucket"));
        assert_eq!(
            provider.rate_limit_scope().as_deref(),
            Some("previous-image-bucket")
        );
        fs::write(root.path().join("read-response"), r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"previous-image-bucket":{"primary":{"usedPercent":0}}}}"#).unwrap();
        assert_eq!(
            jobs.recheck_usage_limit(provider.as_ref()),
            Err(JobError::RateLimitUnavailable)
        );
        assert_eq!(
            jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone()),
            Err(JobError::UsageLimitReached)
        );
        fs::write(root.path().join("read-response"), r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"image-bucket":{"primary":{"usedPercent":0}}}}"#).unwrap();
        assert_eq!(
            jobs.recheck_usage_limit(provider.as_ref()),
            Ok(UsageLimitStatus::AwaitingContinuation)
        );
        assert_eq!(
            fs::read_to_string(root.path().join("submissions"))
                .unwrap()
                .lines()
                .count(),
            1
        );
        jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider)
            .unwrap();
        assert!(jobs.wait_for_project(project.id, Duration::from_secs(10)));
        assert_eq!(
            fs::read_to_string(root.path().join("submissions"))
                .unwrap()
                .lines()
                .count(),
            2
        );
    }

    #[test]
    fn app_server_reads_updates_and_errors_stop_turns_with_or_without_reset() {
        for mode in [
            "read-known",
            "read-unknown",
            "update-known",
            "update-unknown",
            "terminal",
        ] {
            let root = tempfile::tempdir().unwrap();
            let folder = root.path().join("project");
            fs::create_dir(&folder).unwrap();
            let executable = executable(root.path());
            let png = include_bytes!("fixtures/populated-project/assets/knight/source.png");
            fs::write(root.path().join("source.png"), png).unwrap();
            fs::write(
                root.path().join("account-update"),
                r#"{"authMode":"chatgpt","planType":"pro","reason":"workspaceRoutingReady"}"#,
            )
            .unwrap();

            let resets_at = mode.ends_with("-known").then_some(1_900_000_000);
            if mode == "terminal" {
                fs::write(root.path().join("terminal-limit"), b"").unwrap();
            } else {
                let quota = serde_json::json!({"limitId":"codex","primary":{"usedPercent":100,"resetsAt":resets_at}});
                fs::write(
                    root.path().join(if mode.starts_with("read") {
                        "read-quota"
                    } else {
                        "update-quota"
                    }),
                    quota.to_string(),
                )
                .unwrap();
            }
            let connection = Connection::default();
            connection.diagnose(Some(&executable)).unwrap();
            let mut projects = Projects::default();
            projects.create(&folder, "Project").unwrap();
            let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
            let provider = connection.provider().unwrap();
            let job = jobs
                .start(&projects, input(&projects, 4), provider.clone())
                .unwrap();
            wait_for(|| jobs.usage_limit().unwrap() == UsageLimitStatus::Blocked { resets_at });
            let submitted = if mode.starts_with("read") { 0 } else { 1 };
            let count = || {
                fs::read_to_string(root.path().join("submissions"))
                    .unwrap_or_default()
                    .lines()
                    .count()
            };
            if submitted == 1 {
                wait_for(|| {
                    jobs.list(&projects).unwrap()[0].slots[0].attempts[0]
                        .terminal
                        .is_some()
                });
                let saved = jobs.list(&projects).unwrap();
                let candidate = saved[0].slots[0].attempts[0].candidate.as_ref().unwrap();
                assert_eq!(
                    jobs.preview(
                        &projects,
                        &projects.current().unwrap().id.to_string(),
                        &job.id.to_string(),
                        &candidate.result_id.to_string()
                    )
                    .unwrap(),
                    png
                );
            }
            assert_eq!(count(), submitted, "{mode}");
            assert_eq!(
                jobs.start(&projects, input(&projects, 1), provider.clone()),
                Err(JobError::UsageLimitReached)
            );
            let _ = fs::remove_file(root.path().join("read-quota"));
            assert_eq!(
                jobs.recheck_usage_limit(provider.as_ref()).unwrap(),
                UsageLimitStatus::AwaitingContinuation
            );
            assert_eq!(count(), submitted);
            jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone())
                .unwrap();
            wait_for(|| {
                jobs.list(&projects).unwrap()[0].slots.iter().all(|slot| {
                    slot.attempts
                        .last()
                        .is_some_and(|attempt| attempt.terminal.is_some())
                })
            });
            assert_eq!(count(), 4, "{mode}");
            assert_eq!(jobs.list(&projects).unwrap()[0].view().verified_count, 4);
        }
    }

    const ACCOUNT_A: &str = r#"{"type":"chatgpt","email":"a@example.invalid","planType":"pro"}"#;
    const ACCOUNT_B: &str = r#"{"type":"chatgpt","email":"b@example.invalid","planType":"pro"}"#;
    const CODEX_ONLY: &str = r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}}}}"#;
    const BLOCKED: UsageLimitStatus = UsageLimitStatus::Blocked {
        resets_at: Some(1_900_000_000),
    };

    /// One device with a signed-in fake Codex account and an open Project.
    struct Desk {
        root: tempfile::TempDir,
        executable: PathBuf,
        connection: Connection,
        jobs: Jobs,
        projects: Projects,
    }

    impl Desk {
        fn new() -> Self {
            let root = tempfile::tempdir().unwrap();
            let folder = root.path().join("project");
            fs::create_dir(&folder).unwrap();
            fs::write(
                root.path().join("source.png"),
                include_bytes!("fixtures/populated-project/assets/knight/source.png"),
            )
            .unwrap();
            let mut projects = Projects::default();
            projects.create(&folder, "Project").unwrap();
            Self {
                executable: executable(root.path()),
                connection: Connection::default(),
                jobs: Jobs::new(&root.path().join("jobs.sqlite3")).unwrap(),
                projects,
                root,
            }
        }

        fn write(&self, name: &str, content: &str) {
            fs::write(self.root.path().join(name), content).unwrap();
        }

        /// The user signs in elsewhere and rechecks the AI Connection.
        fn sign_in(&self, account: &str) {
            self.write("account", account);
            self.connection
                .diagnose_with_jobs(Some(&self.executable), Some(&self.jobs))
                .unwrap();
        }

        fn restart(&mut self) {
            self.projects.close();
            self.jobs = Jobs::new(&self.root.path().join("jobs.sqlite3")).unwrap();
            self.connection = Connection::default();
            self.jobs
                .open_project(&mut self.projects, &self.root.path().join("project"))
                .unwrap();
        }

        fn provider(&self) -> Arc<dyn GenerationProvider> {
            self.connection.provider().unwrap()
        }

        fn recheck(&self) -> Result<UsageLimitStatus, JobError> {
            self.jobs.recheck_usage_limit(self.provider().as_ref())
        }

        fn generate(&self, count: u32) {
            self.jobs
                .start(
                    &self.projects,
                    input(&self.projects, count),
                    self.provider(),
                )
                .unwrap();
            self.settle();
        }

        fn resume(&self) {
            let project = self.projects.current().unwrap().id;
            self.jobs
                .continue_after_limit(&self.projects, project, self.provider())
                .unwrap();
            self.settle();
        }

        fn settle(&self) {
            assert!(
                self.jobs
                    .wait_for_project(self.projects.current().unwrap().id, Duration::from_secs(10))
            );
        }

        fn submissions(&self) -> usize {
            fs::read_to_string(self.root.path().join("submissions"))
                .unwrap_or_default()
                .lines()
                .count()
        }
    }

    #[test]
    fn a_connection_lost_before_submission_keeps_unsent_slots_waiting_for_one_continue() {
        let desk = Desk::new();
        desk.sign_in(ACCOUNT_A);
        desk.write("hold-turn", "");
        desk.jobs
            .start(&desk.projects, input(&desk.projects, 4), desk.provider())
            .unwrap();
        wait_for(|| desk.submissions() == 1);
        desk.write("account", ACCOUNT_B);
        fs::remove_file(desk.root.path().join("hold-turn")).unwrap();
        desk.settle();

        let paused_job = desk.jobs.list(&desk.projects).unwrap().remove(0);
        assert!(desk.jobs.view(&paused_job).paused);
        let slots = paused_job.slots;
        assert_eq!(slots[0].status(), SlotStatus::Succeeded);
        for slot in &slots[1..] {
            assert_eq!(slot.status(), SlotStatus::Waiting);
            assert!(slot.attempts.is_empty());
        }
        assert_eq!(desk.submissions(), 1);

        desk.sign_in(ACCOUNT_A);
        assert_eq!(desk.submissions(), 1);
        desk.resume();
        assert_eq!(desk.submissions(), 4);
        let finished = desk.jobs.list(&desk.projects).unwrap().remove(0);
        assert!(!desk.jobs.view(&finished).paused);
        let slots = finished.slots;
        assert!(
            slots
                .iter()
                .all(|slot| slot.status() == SlotStatus::Succeeded && slot.attempts.len() == 1)
        );
    }

    #[test]
    fn waiting_slots_continue_after_another_process_already_continued() {
        for restart in [false, true] {
            let mut desk = Desk::new();
            desk.sign_in(ACCOUNT_A);
            desk.write("image-limit", "");
            desk.generate(3);
            assert_eq!(desk.submissions(), 1);
            desk.write("read-response", r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"image-bucket":{"primary":{"usedPercent":0}}}}"#);

            let peer = Jobs::new(&desk.root.path().join("jobs.sqlite3")).unwrap();
            let folder = desk.root.path().join("peer");
            fs::create_dir(&folder).unwrap();
            let mut peer_projects = Projects::default();
            let project = peer_projects.create(&folder, "Peer").unwrap();
            peer.recheck_usage_limit(desk.provider().as_ref()).unwrap();
            peer.continue_after_limit(&peer_projects, project.id, desk.provider())
                .unwrap();
            assert_eq!(desk.jobs.usage_limit(), Ok(UsageLimitStatus::Available));

            if restart {
                desk.restart();
                desk.sign_in(ACCOUNT_A);
            }
            let paused_job = desk.jobs.list(&desk.projects).unwrap().remove(0);
            assert!(desk.jobs.view(&paused_job).paused);
            assert!(
                paused_job.slots[1..]
                    .iter()
                    .all(|slot| slot.status() == SlotStatus::Waiting)
            );
            assert_eq!(desk.submissions(), 1);
            desk.resume();
            assert_eq!(desk.submissions(), 3);
            let finished = desk.jobs.list(&desk.projects).unwrap().remove(0);
            assert!(!desk.jobs.view(&finished).paused);
        }
    }

    #[test]
    fn an_exhausted_account_does_not_block_another_account_and_keeps_its_own_limit() {
        for restart in [false, true] {
            let mut desk = Desk::new();
            desk.sign_in(ACCOUNT_A);
            desk.write("image-limit", "");
            desk.generate(2);
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            assert_eq!(desk.submissions(), 1);
            // The same account must still prove that its image bucket reopened.
            desk.write("read-response", CODEX_ONLY);
            assert_eq!(desk.recheck(), Err(JobError::RateLimitUnavailable));

            if restart {
                desk.restart();
            }
            desk.sign_in(ACCOUNT_B);
            // An unverified account never inherits an open gate or A's reset.
            assert_eq!(
                desk.jobs.usage_limit(),
                Ok(UsageLimitStatus::Blocked { resets_at: None })
            );
            assert_eq!(desk.recheck(), Ok(UsageLimitStatus::AwaitingContinuation));
            assert_eq!(desk.submissions(), 1);
            if restart {
                desk.restart();
                desk.sign_in(ACCOUNT_B);
            }
            assert_eq!(
                desk.jobs.usage_limit(),
                Ok(UsageLimitStatus::AwaitingContinuation)
            );
            let project = desk.projects.current().unwrap().id;
            desk.jobs
                .continue_after_limit(&desk.projects, project, desk.provider())
                .unwrap();
            desk.settle();
            desk.generate(1);
            assert_eq!(desk.submissions(), 3);

            if restart {
                desk.restart();
            }
            desk.sign_in(ACCOUNT_A);
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            assert_eq!(desk.recheck(), Err(JobError::RateLimitUnavailable));
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            assert_eq!(
                desk.jobs.ensure_submission_allowed(),
                Err(JobError::UsageLimitReached)
            );
            desk.write("read-response", r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"image-bucket":{"primary":{"usedPercent":0}}}}"#);
            assert_eq!(desk.recheck(), Ok(UsageLimitStatus::AwaitingContinuation));
            assert_eq!(desk.submissions(), 3);

            for file in ["jobs.sqlite3", "jobs.sqlite3.usage-limit"] {
                let bytes = fs::read(desk.root.path().join(file)).unwrap();
                assert!(
                    !bytes.windows(15).any(|part| part == b"example.invalid"),
                    "{file}"
                );
            }
        }
    }

    #[test]
    fn a_late_turn_limit_is_saved_for_its_account_without_blocking_the_new_account() {
        let desk = Desk::new();
        desk.sign_in(ACCOUNT_A);
        desk.write("hold-turn", "");
        desk.write("image-limit", "");
        desk.jobs
            .start(&desk.projects, input(&desk.projects, 1), desk.provider())
            .unwrap();
        wait_for(|| desk.submissions() == 1);

        let another_workspace = ACCOUNT_A.replace('}', r#","workspaceName":"Team"}"#);
        desk.sign_in(&another_workspace);
        fs::remove_file(desk.root.path().join("hold-turn")).unwrap();
        desk.settle();

        assert_eq!(desk.jobs.usage_limit(), Ok(UsageLimitStatus::Available));
        desk.generate(1);
        assert_eq!(desk.submissions(), 2);

        desk.sign_in(ACCOUNT_A);
        assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
        assert_eq!(desk.recheck(), Err(JobError::RateLimitUnavailable));
    }

    #[test]
    fn a_plan_upgrade_keeps_the_limit_of_the_same_account() {
        let desk = Desk::new();
        desk.sign_in(ACCOUNT_A);
        desk.write("image-limit", "");
        desk.generate(1);
        desk.sign_in(&ACCOUNT_A.replace("pro", "promax"));
        assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
        desk.write("read-response", r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"image-bucket":{"primary":{"usedPercent":100,"resetsAt":1900000000}}}}"#);
        assert_eq!(desk.recheck(), Ok(BLOCKED));
    }

    #[test]
    fn a_plan_without_windows_reopens_only_on_an_explicit_answer() {
        for explicit in [
            r#"{"rateLimits":{"limitId":"codex","spendControlReached":false}}"#,
            r#"{"ordinaryUsageAllowed":true,"rateLimits":{"limitId":"codex"}}"#,
        ] {
            let desk = Desk::new();
            desk.write(
                "read-response",
                r#"{"rateLimits":{"limitId":"codex","spendControlReached":true,"individualLimit":{"limit":"10","used":"10","remainingPercent":0,"resetsAt":1900000000}}}"#,
            );
            desk.sign_in(ACCOUNT_A);
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            for partial in [
                r#"{}"#,
                r#"{"rateLimits":{"limitId":"codex"}}"#,
                r#"{"ordinaryUsageAllowed":null,"rateLimits":{"limitId":"codex","spendControlReached":null,"individualLimit":{"limit":"20","used":"10","remainingPercent":50,"resetsAt":1900000000}}}"#,
                r#"{"rateLimits":{"limitId":"codex","spendControlReached":false,"primary":{"usedPercent":"?"}}}"#,
            ] {
                desk.write("read-response", partial);
                assert_eq!(
                    desk.recheck(),
                    Err(JobError::RateLimitUnavailable),
                    "{partial}"
                );
            }
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            desk.write("read-response", explicit);
            assert_eq!(
                desk.recheck(),
                Ok(UsageLimitStatus::AwaitingContinuation),
                "{explicit}"
            );
            assert_eq!(
                desk.jobs.ensure_submission_allowed(),
                Err(JobError::UsageLimitReached)
            );
        }
    }

    #[test]
    fn a_record_without_an_owner_cannot_block_forever() {
        for account in [
            ACCOUNT_B,
            r#"{"type":"chatgpt","email":null,"planType":"pro"}"#,
        ] {
            let mut desk = Desk::new();
            let db = rusqlite::Connection::open(desk.root.path().join("jobs.sqlite3")).unwrap();
            db.execute_batch(r#"
                CREATE TABLE jobs (project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL,
                    job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL, UNIQUE(project_id, folder, request_id));
                CREATE TABLE usage_limit (id INTEGER PRIMARY KEY CHECK(id = 1), status TEXT NOT NULL,
                    image_limit_id TEXT, epoch INTEGER NOT NULL DEFAULT 0);
                INSERT INTO usage_limit VALUES (1, '{"state":"blocked","resetsAt":1900000000}', 'image-bucket', 1);
                PRAGMA user_version = 3;
            "#).unwrap();
            drop(db);
            desk.sign_in(account);
            assert_eq!(desk.jobs.usage_limit(), Ok(BLOCKED));
            // A bucket this account does have still counts.
            desk.write("read-response", r#"{"rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":0}},"image-bucket":{"primary":{"usedPercent":100,"resetsAt":1900000000}}}}"#);
            assert_eq!(desk.recheck(), Ok(BLOCKED));
            desk.write("read-response", CODEX_ONLY);
            assert_eq!(desk.recheck(), Ok(UsageLimitStatus::AwaitingContinuation));
            desk.restart();
            assert_eq!(
                desk.jobs.usage_limit(),
                Ok(UsageLimitStatus::AwaitingContinuation)
            );
        }
    }

    #[test]
    fn an_interrupted_write_of_one_account_does_not_block_another_forever() {
        let mut desk = Desk::new();
        desk.sign_in(ACCOUNT_A);
        desk.write("image-limit", "");
        desk.jobs.usage_limit().unwrap();
        let db = rusqlite::Connection::open(desk.root.path().join("jobs.sqlite3")).unwrap();
        db.execute_batch("CREATE TRIGGER deny_write BEFORE INSERT ON usage_limit WHEN NEW.status LIKE '%blocked%' BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
        desk.generate(1);
        db.execute_batch("DROP TRIGGER deny_write;").unwrap();
        desk.restart();
        desk.write("read-response", CODEX_ONLY);
        desk.sign_in(ACCOUNT_B);
        assert_eq!(
            desk.jobs.usage_limit(),
            Ok(UsageLimitStatus::Blocked { resets_at: None })
        );
        assert_eq!(desk.recheck(), Ok(UsageLimitStatus::AwaitingContinuation));
        desk.sign_in(ACCOUNT_A);
        assert_eq!(
            desk.jobs.usage_limit(),
            Ok(UsageLimitStatus::Blocked { resets_at: None })
        );
        assert_eq!(desk.recheck(), Err(JobError::RateLimitUnavailable));
    }
}

#[test]
fn usage_limit_status_and_errors_match_shared_contract() {
    let examples: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/usage-limits.json"
    ))
    .unwrap();
    for status in examples["statuses"].as_array().unwrap() {
        let decoded: UsageLimitStatus = serde_json::from_value(status.clone()).unwrap();
        assert_eq!(serde_json::to_value(decoded).unwrap(), *status);
    }
    for code in examples["errors"].as_array().unwrap() {
        let decoded: JobError = serde_json::from_value(code.clone()).unwrap();
        assert_eq!(serde_json::to_value(decoded).unwrap(), *code);
    }
}

#[cfg(unix)]
#[test]
fn retry_is_blocked_until_explicit_continuation_without_replaying_failed_attempt() {
    use gameartcraft_core::jobs::{RetrySlot, SlotStatus};
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    let provider = Arc::new(Provider {
        quota: Mutex::new(Some(RateLimitReading::Available)),
        submissions: AtomicUsize::new(0),
    });
    let first = jobs
        .start(&projects, input(&projects, 1), provider.clone())
        .unwrap();
    wait_for(|| jobs.list(&projects).unwrap()[0].slots[0].status() == SlotStatus::Failed);
    let saved = jobs.list(&projects).unwrap();
    let retry = RetrySlot {
        project_id: project.id,
        job_id: first.id,
        slot_id: saved[0].slots[0].id,
        attempt_id: saved[0].slots[0].attempts[0].id,
    };
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Exhausted { resets_at: None });
    // Accepted while the cached gate is open; worker preflight sees the
    // freshly exhausted quota before another provider request is made.
    jobs.retry(&projects, retry, provider.clone()).unwrap();
    wait_for(|| jobs.usage_limit().unwrap() == UsageLimitStatus::Blocked { resets_at: None });
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
    assert_eq!(
        jobs.retry(&projects, retry, provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    jobs.recheck_usage_limit(provider.as_ref()).unwrap();
    assert_eq!(
        jobs.retry(&projects, retry, provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone())
        .unwrap();
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
    jobs.retry(&projects, retry, provider.clone()).unwrap();
    wait_for(|| provider.submissions.load(Ordering::SeqCst) == 2);
}

#[cfg(unix)]
#[test]
fn quota_survives_handoff_to_an_already_running_process() {
    let provider = Arc::new(Provider {
        quota: Mutex::new(None),
        submissions: AtomicUsize::new(0),
    });
    let mut projects = Projects::default();
    let blocked = UsageLimitStatus::Blocked { resets_at: None };
    if let Some(root) = std::env::var_os("GAC_QUOTA_HANDOFF") {
        let root = std::path::PathBuf::from(root);
        let jobs = Jobs::new(&root.join("jobs.sqlite3")).unwrap();
        let project = projects.create(&root.join("project"), "Project").unwrap();
        *provider.quota.lock().unwrap() = Some(RateLimitReading::Exhausted { resets_at: None });
        jobs.start(&projects, input(&projects, 1), provider.clone())
            .unwrap();
        assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
        assert_eq!(jobs.usage_limit().unwrap(), blocked);
        assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
        jobs.close_project_session(&mut projects, Duration::from_secs(5))
            .unwrap();
        return;
    }

    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let jobs = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    assert!(
        std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "quota_survives_handoff_to_an_already_running_process"
            ])
            .env("GAC_QUOTA_HANDOFF", root.path())
            .status()
            .unwrap()
            .success()
    );
    let project = jobs.open_project(&mut projects, &folder).unwrap();
    let result = jobs.start(&projects, input(&projects, 1), provider.clone());
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
    assert_eq!(result, Err(JobError::UsageLimitReached));
    assert_eq!(jobs.usage_limit().unwrap(), blocked);
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    assert_eq!(
        jobs.start(&projects, input(&projects, 1), provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    let other = Jobs::new(&root.path().join("jobs.sqlite3")).unwrap();
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Exhausted { resets_at: None });
    assert_eq!(other.recheck_usage_limit(provider.as_ref()), Ok(blocked));
    assert_eq!(
        jobs.continue_after_limit(&projects, project.id, provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    jobs.continue_after_limit(&projects, project.id, provider.clone())
        .unwrap();
    jobs.start(&projects, input(&projects, 1), provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
#[test]
fn stale_recheck_cannot_override_a_new_exhaustion_with_the_same_reset() {
    struct StaleRecheck(Jobs, Provider);
    impl GenerationProvider for StaleRecheck {
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            self.0.recheck_usage_limit(&self.1).unwrap();
            Some(RateLimitReading::Available)
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            panic!("Rechecks cannot generate");
        }
    }
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    let stale = StaleRecheck(
        Jobs::new(&path).unwrap(),
        Provider {
            quota: Mutex::new(Some(RateLimitReading::Exhausted { resets_at: None })),
            submissions: AtomicUsize::new(0),
        },
    );
    let blocked = UsageLimitStatus::Blocked { resets_at: None };
    assert_eq!(jobs.recheck_usage_limit(&stale.1), Ok(blocked));
    assert_eq!(jobs.recheck_usage_limit(&stale), Ok(blocked));
    assert_eq!(Jobs::new(&path).unwrap().usage_limit().unwrap(), blocked);
}

#[cfg(unix)]
#[test]
fn version_two_journal_retains_the_block_and_its_image_bucket() {
    struct ImageQuota;
    impl GenerationProvider for ImageQuota {
        fn restore_rate_limit_scope(&self, scope: Option<&str>) {
            assert_eq!(scope, Some("image"));
        }
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            Some(RateLimitReading::Available)
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            panic!("Rechecks cannot generate");
        }
    }
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch(r#"
        CREATE TABLE jobs (project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL,
            job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL, UNIQUE(project_id, folder, request_id));
        CREATE TABLE usage_limit (id INTEGER PRIMARY KEY CHECK(id = 1), status TEXT NOT NULL, image_limit_id TEXT);
        INSERT INTO usage_limit VALUES (1, '{"state":"blocked","resetsAt":1900000000}', 'image');
        PRAGMA user_version = 2;
        BEGIN IMMEDIATE;
    "#).unwrap();
    let start = Arc::new(std::sync::Barrier::new(5));
    let engines: Vec<_> = (0..4)
        .map(|_| {
            let start = start.clone();
            let path = path.clone();
            std::thread::spawn(move || {
                start.wait();
                let jobs = Jobs::new(&path).unwrap();
                jobs.usage_limit().unwrap();
                jobs
            })
        })
        .collect();
    start.wait();
    std::thread::sleep(Duration::from_millis(250));
    db.execute_batch("COMMIT").unwrap();
    let engines: Vec<_> = engines
        .into_iter()
        .map(|engine| engine.join().unwrap())
        .collect();
    let version: i64 = db
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .unwrap();
    assert_eq!(version, 4);
    for jobs in &engines {
        assert_eq!(
            jobs.usage_limit().unwrap(),
            UsageLimitStatus::Blocked {
                resets_at: Some(1_900_000_000)
            }
        );
    }
    assert_eq!(
        engines[0].recheck_usage_limit(&ImageQuota),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    assert_eq!(
        Jobs::new(&path).unwrap().ensure_submission_allowed(),
        Err(JobError::UsageLimitReached)
    );
}

#[cfg(unix)]
#[test]
fn a_failed_quota_write_requires_reverification_before_submission() {
    struct ReadDuringFailedWrite {
        owner: Jobs,
        provider: Arc<Provider>,
        journal_path: std::path::PathBuf,
    }
    impl GenerationProvider for ReadDuringFailedWrite {
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            let db = rusqlite::Connection::open(&self.journal_path).unwrap();
            db.execute_batch("CREATE TRIGGER deny_write BEFORE INSERT ON usage_limit BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
            assert_eq!(
                self.owner.recheck_usage_limit(self.provider.as_ref()),
                Err(JobError::JournalUnavailable)
            );
            db.execute_batch("DROP TRIGGER deny_write;").unwrap();
            Some(RateLimitReading::Available)
        }

        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            panic!("Rechecks cannot generate");
        }
    }

    if let Some(root) = std::env::var_os("GAC_QUOTA_WRITE_FAILURE_ROOT") {
        let path = std::path::PathBuf::from(root).join("jobs.sqlite3");
        let restarted = Jobs::new(&path).unwrap();
        assert_eq!(
            restarted.usage_limit().unwrap(),
            UsageLimitStatus::Blocked { resets_at: None }
        );
        assert_eq!(
            restarted.ensure_submission_allowed(),
            Err(JobError::JournalUnavailable)
        );
        return;
    }

    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    let peer = Jobs::new(&path).unwrap();
    let provider = Arc::new(Provider {
        quota: Mutex::new(Some(RateLimitReading::Exhausted { resets_at: None })),
        submissions: AtomicUsize::new(0),
    });
    assert_eq!(
        peer.recheck_usage_limit(&ReadDuringFailedWrite {
            owner: jobs,
            provider: provider.clone(),
            journal_path: path.clone(),
        }),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
    assert_eq!(
        peer.ensure_submission_allowed(),
        Err(JobError::JournalUnavailable)
    );
    assert!(
        std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "a_failed_quota_write_requires_reverification_before_submission",
            ])
            .env("GAC_QUOTA_WRITE_FAILURE_ROOT", root.path())
            .status()
            .unwrap()
            .success()
    );
    let mut projects = Projects::default();
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let project = projects.create(&folder, "Project").unwrap();
    assert_eq!(
        peer.continue_after_limit(&projects, project.id, provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    *provider.quota.lock().unwrap() = None;
    assert_eq!(
        peer.recheck_usage_limit(provider.as_ref()),
        Err(JobError::RateLimitUnavailable)
    );
    assert_eq!(
        peer.start(&projects, input(&projects, 1), provider.clone()),
        Err(JobError::JournalUnavailable)
    );
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    let restarted = Jobs::new(&path).unwrap();
    assert_eq!(
        restarted.recheck_usage_limit(provider.as_ref()),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    assert_eq!(
        peer.start(&projects, input(&projects, 1), provider.clone()),
        Err(JobError::UsageLimitReached)
    );
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
    peer.continue_after_limit(&projects, project.id, provider.clone())
        .unwrap();
    restarted
        .start(&projects, input(&projects, 1), provider.clone())
        .unwrap();
    assert!(restarted.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 1);
}

#[cfg(unix)]
#[test]
fn rejected_preflight_preserves_both_unsent_jobs_for_explicit_continue() {
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Project").unwrap();
    let jobs = Jobs::new(&path).unwrap();
    jobs.usage_limit().unwrap();
    let provider = Arc::new(Provider {
        quota: Mutex::new(Some(RateLimitReading::Exhausted { resets_at: None })),
        submissions: AtomicUsize::new(0),
    });
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch("CREATE TRIGGER deny_write BEFORE INSERT ON usage_limit BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
    let paused = provider.quota.lock().unwrap();
    for _ in 0..2 {
        jobs.start(&projects, input(&projects, 1), provider.clone())
            .unwrap();
    }
    drop(paused);
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 0);
    db.execute_batch("DROP TRIGGER deny_write").unwrap();
    *provider.quota.lock().unwrap() = Some(RateLimitReading::Available);
    assert_eq!(
        jobs.recheck_usage_limit(provider.as_ref()),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    jobs.continue_after_limit(&projects, project.id, provider.clone())
        .unwrap();
    assert!(jobs.wait_for_project(project.id, Duration::from_secs(5)));
    assert_eq!(provider.submissions.load(Ordering::SeqCst), 2);
    assert!(
        jobs.list(&projects)
            .unwrap()
            .iter()
            .all(|job| job.slots[0].attempts.len() == 1)
    );
}

#[cfg(unix)]
#[test]
fn unwritable_recovery_file_still_records_exhaustion_in_sqlite() {
    use std::os::unix::fs::PermissionsExt;
    struct Exhausted(std::path::PathBuf);
    impl GenerationProvider for Exhausted {
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            std::fs::set_permissions(&self.0, std::fs::Permissions::from_mode(0o400)).unwrap();
            Some(RateLimitReading::Exhausted { resets_at: None })
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            unreachable!()
        }
    }
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let guard = path.with_added_extension("usage-limit");
    let jobs = Jobs::new(&path).unwrap();
    jobs.usage_limit().unwrap();
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch("CREATE TRIGGER deny_write BEFORE INSERT ON usage_limit BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
    assert_eq!(
        jobs.recheck_usage_limit(&Exhausted(guard.clone())),
        Err(JobError::JournalUnavailable)
    );
    std::fs::set_permissions(&guard, std::fs::Permissions::from_mode(0o600)).unwrap();
    assert_eq!(
        jobs.ensure_submission_allowed(),
        Err(JobError::JournalUnavailable)
    );
    db.execute_batch("DROP TRIGGER deny_write").unwrap();
    let available = Provider {
        quota: Mutex::new(Some(RateLimitReading::Available)),
        submissions: AtomicUsize::new(0),
    };
    assert_eq!(
        jobs.recheck_usage_limit(&available),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    assert_eq!(
        jobs.recheck_usage_limit(&Exhausted(guard.clone())),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
    std::fs::set_permissions(&guard, std::fs::Permissions::from_mode(0o600)).unwrap();
    for engine in [jobs, Jobs::new(&path).unwrap()] {
        assert_eq!(
            engine.ensure_submission_allowed(),
            Err(JobError::UsageLimitReached)
        );
    }
}

#[cfg(unix)]
#[test]
fn readonly_stale_marker_allows_local_open_and_cannot_mask_a_newer_bucket() {
    use std::os::unix::fs::PermissionsExt;
    struct Bucket;
    impl GenerationProvider for Bucket {
        fn restore_rate_limit_scope(&self, scope: Option<&str>) {
            assert_eq!(scope, Some("new-bucket"));
        }
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            Some(RateLimitReading::Exhausted { resets_at: None })
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            unreachable!()
        }
    }
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let folder = root.path().join("project");
    std::fs::create_dir(&folder).unwrap();
    let mut projects = Projects::default();
    projects.create(&folder, "Offline").unwrap();
    projects.close();
    Jobs::new(&path).unwrap().usage_limit().unwrap();
    let marker = path.with_added_extension("usage-limit");
    std::fs::write(
        &marker,
        serde_json::json!({"id":Uuid::new_v4(),"image_limit_id":"old-bucket","base_epoch":0})
            .to_string(),
    )
    .unwrap();
    std::fs::set_permissions(&marker, std::fs::Permissions::from_mode(0o400)).unwrap();
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch(
        r#"INSERT INTO usage_limit (id, status, image_limit_id, epoch) VALUES(1,'{"state":"blocked","resetsAt":null}','new-bucket',1)"#,
    )
    .unwrap();
    let jobs = Jobs::new(&path).unwrap();
    jobs.open_project(&mut projects, &folder).unwrap();
    assert!(jobs.ensure_submission_allowed().is_err());
    assert_eq!(
        jobs.recheck_usage_limit(&Bucket),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
    std::fs::set_permissions(&marker, std::fs::Permissions::from_mode(0o600)).unwrap();
    assert_eq!(
        jobs.recheck_usage_limit(&Bucket),
        Ok(UsageLimitStatus::Blocked { resets_at: None })
    );
}

#[cfg(unix)]
#[test]
fn unversioned_recovery_requires_both_possible_quota_scopes() {
    #[derive(Default)]
    struct Quotas {
        scope: Mutex<String>,
        busy: Mutex<String>,
    }
    impl GenerationProvider for Quotas {
        fn restore_rate_limit_scope(&self, scope: Option<&str>) {
            *self.scope.lock().unwrap() = scope.unwrap().to_owned();
        }
        fn read_rate_limits(&self) -> Option<RateLimitReading> {
            Some(
                if *self.scope.lock().unwrap() == *self.busy.lock().unwrap() {
                    RateLimitReading::Exhausted { resets_at: None }
                } else {
                    RateLimitReading::Available
                },
            )
        }
        fn generate(
            &self,
            _: &AttemptRequest,
            _: &mut dyn FnMut(ProviderEvent) -> bool,
        ) -> TerminalOutcome {
            unreachable!()
        }
    }
    let root = tempfile::tempdir().unwrap();
    let path = root.path().join("jobs.sqlite3");
    let jobs = Jobs::new(&path).unwrap();
    jobs.usage_limit().unwrap();
    let marker = path.with_added_extension("usage-limit");
    std::fs::write(
        &marker,
        serde_json::json!({"id":Uuid::new_v4(),"image_limit_id":"A","base_epoch":null}).to_string(),
    )
    .unwrap();
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch(
        r#"INSERT INTO usage_limit (id, status, image_limit_id, epoch) VALUES(1,'{"state":"blocked","resetsAt":null}','B',1)"#,
    )
    .unwrap();
    let provider = Quotas::default();
    for bucket in ["B", "A"] {
        *provider.busy.lock().unwrap() = bucket.to_owned();
        assert_eq!(
            jobs.recheck_usage_limit(&provider),
            Ok(UsageLimitStatus::Blocked { resets_at: None })
        );
        assert!(jobs.ensure_submission_allowed().is_err());
    }
    provider.busy.lock().unwrap().clear();
    assert_eq!(
        jobs.recheck_usage_limit(&provider),
        Ok(UsageLimitStatus::AwaitingContinuation)
    );
    assert_eq!(
        jobs.ensure_submission_allowed(),
        Err(JobError::UsageLimitReached)
    );
}
