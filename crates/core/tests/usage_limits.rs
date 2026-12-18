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
        atomic::{AtomicUsize, Ordering},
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
        _: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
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
        _: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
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
        jobs.usage_limit()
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
        jobs.usage_limit(),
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
        jobs.usage_limit(),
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
    assert_eq!(jobs.usage_limit(), UsageLimitStatus::AwaitingContinuation);
    jobs.continue_after_limit(&projects, projects.current().unwrap().id, provider.clone())
        .unwrap();
    wait_for(|| provider.submissions.load(Ordering::SeqCst) == 4);
    assert_eq!(jobs.usage_limit(), UsageLimitStatus::Available);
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
    *'"method":"account/read"'*) printf '{"id":%s,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}\n' "$id";;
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
        use gameartcraft_core::generation::{ResolvedReference, RevisionReference};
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

        let home = tempfile::tempdir().unwrap();
        let reference = include_bytes!("fixtures/approved-knight/assets/knight/revision.png");
        let generated = include_bytes!("fixtures/populated-project/assets/knight/source.png");
        fs::write(home.path().join("source.png"), generated).unwrap();
        let connection = Connection::default();
        connection.diagnose(Some(&executable(home.path()))).unwrap();
        let request = AttemptRequest {
            job_id: Uuid::new_v4(),
            slot_id: Uuid::new_v4(),
            attempt_id: Uuid::new_v4(),
            prompt: "Raise the knight's sword".into(),
            candidate_count: 1,
            settings: Some(Default::default()),
            reference: Some(ResolvedReference {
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
        let outcome = provider.generate(&request, &mut |event| {
            if let ProviderEvent::Bound { .. } = event {
                assert_eq!(fs::read(scratch.join("reference.png")).unwrap(), reference);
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
                SlotStatus::Failed,
            ),
            (
                serde_json::json!({"authMode":"chatgpt","planType":"plus","reason":"workspaceRoutingReady"}),
                SlotStatus::Failed,
            ),
            (
                serde_json::json!({"authMode":"apikey","planType":null,"reason":"workspaceRoutingReady"}),
                SlotStatus::Failed,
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
            jobs.usage_limit(),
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
        // The new process only receives a generic Codex bucket; this is not
        // evidence that the known image bucket has reopened.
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
            wait_for(|| jobs.usage_limit() == UsageLimitStatus::Blocked { resets_at });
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
    wait_for(|| jobs.usage_limit() == UsageLimitStatus::Blocked { resets_at: None });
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
