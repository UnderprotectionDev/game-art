//! One owned App-server session/turn per Generation Attempt. The tool event
//! supplies only a file path; the job owner independently verifies the PNG.
use super::{
    AppServer, Diagnosis, DiagnosisStatus, ImageToolStatus, ImageToolTurnOutcome,
    diagnose_blocking, rate_limits, version,
};
use crate::jobs::{
    AccountScope, AttemptRequest, CleanupReason, GenerationProvider, JobError, ObservedInputImage,
    ProviderEvent, RateLimitReading, TerminalOutcome,
};
use crate::references::REFERENCE_LIMIT;
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, HashSet, VecDeque},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
};
use tokio::{
    sync::Notify,
    time::{Instant, timeout_at},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

/// The active diagnosis snapshot, never persisted account information.
#[derive(Default, Clone)]
pub struct Connection {
    state: Arc<Mutex<ConnectionState>>,
    diagnosis_changed: Arc<Notify>,
}

#[derive(Default)]
struct ConnectionState {
    epoch: u64,
    diagnosing: bool,
    disabled: bool,
    /// Counts switch-offs, so work queued before one stays withdrawn.
    disables: u64,
    diagnosis: Option<Diagnosis>,
    image_limit_ids: BTreeMap<Option<AccountScope>, String>,
}

impl Connection {
    /// App-session availability, independent of the user's Codex credentials.
    pub fn enabled(&self) -> bool {
        !self.state.lock().unwrap().disabled
    }

    pub fn set_enabled(&self, enabled: bool) -> bool {
        let mut state = self.state.lock().unwrap();
        if state.disabled == enabled {
            state.disabled = !enabled;
            state.epoch = state.epoch.wrapping_add(1);
            state.diagnosing = false;
            self.diagnosis_changed.notify_waiters();
            // Preserve evidence for attempts already running while disabled, but
            // never reuse an old diagnosis on enable.
            if enabled {
                state.diagnosis = None;
            } else {
                state.disables = state.disables.wrapping_add(1);
            }
        }
        !state.disabled
    }

    pub fn clear(&self) {
        let mut state = self.state.lock().unwrap();
        state.epoch = state.epoch.wrapping_add(1);
        state.diagnosis = None;
        state.diagnosing = false;
        self.diagnosis_changed.notify_waiters();
    }

    pub fn diagnose(&self, selected: Option<&Path>) -> std::io::Result<Diagnosis> {
        self.diagnose_with_jobs(selected, None)
    }

    pub fn diagnose_with_jobs(
        &self,
        selected: Option<&Path>,
        jobs: Option<&crate::jobs::Jobs>,
    ) -> std::io::Result<Diagnosis> {
        let epoch = {
            let mut state = self.state.lock().unwrap();
            if state.disabled {
                return Err(std::io::Error::other("Codex connection disabled"));
            }
            state.epoch = state.epoch.wrapping_add(1);
            state.diagnosis = None;
            state.diagnosing = true;
            state.epoch
        };
        let diagnosis = diagnose_blocking(selected);
        let mut state = self.state.lock().unwrap();
        if state.epoch != epoch {
            return diagnosis;
        }
        state.diagnosing = false;
        self.diagnosis_changed.notify_waiters();
        let diagnosis = diagnosis?;
        if diagnosis.status == DiagnosisStatus::ChatgptSession
            && let Some(jobs) = jobs
            && let Err(error) = jobs
                .diagnose_usage_limit(diagnosis.quota_account.as_ref(), diagnosis.observed_limit)
        {
            tracing::warn!(%error, "Diagnostic usage limit not saved");
        }
        state.diagnosis = Some(diagnosis.clone());
        Ok(diagnosis)
    }

    pub fn current(&self) -> Option<Diagnosis> {
        let state = self.state.lock().unwrap();
        if state.disabled {
            None
        } else {
            state.diagnosis.clone()
        }
    }

    fn clear_if(&self, id: Uuid) {
        let mut state = self.state.lock().unwrap();
        if state
            .diagnosis
            .as_ref()
            .is_some_and(|diagnosis| diagnosis.diagnostic_id == id)
        {
            state.epoch = state.epoch.wrapping_add(1);
            state.diagnosis = None;
        }
    }

    fn observe(&self, id: Uuid, outcome: ImageToolTurnOutcome) {
        if let Some(diagnosis) = self
            .state
            .lock()
            .unwrap()
            .diagnosis
            .as_mut()
            .filter(|diagnosis| diagnosis.diagnostic_id == id)
        {
            diagnosis.observe_image_tool_turn(outcome);
        }
    }

    fn observe_reference_limit(&self, id: Uuid, used: usize) {
        if let Some(diagnosis) = self
            .state
            .lock()
            .unwrap()
            .diagnosis
            .as_mut()
            .filter(|diagnosis| diagnosis.diagnostic_id == id)
        {
            let limit = diagnosis.reference_limit.get_or_insert(used);
            *limit = used.min(*limit);
        }
    }

    pub fn provider(&self) -> Result<Arc<dyn GenerationProvider>, JobError> {
        self.provider_with_timing(ProviderTiming::default())
    }

    pub fn provider_with_timing(
        &self,
        timing: ProviderTiming,
    ) -> Result<Arc<dyn GenerationProvider>, JobError> {
        let state = self.state.lock().unwrap();
        let diagnosis = state
            .diagnosis
            .as_ref()
            .filter(|diagnosis| !state.disabled && allows_generation(diagnosis))
            .ok_or(JobError::ProviderUnavailable)?;
        let executable = diagnosis
            .executable
            .clone()
            .ok_or(JobError::ProviderUnavailable)?;
        Ok(Arc::new(CodexProvider {
            connection: self.clone(),
            disables: state.disables,
            diagnostic_id: diagnosis.diagnostic_id,
            account_identity: diagnosis.account_identity,
            quota_account: diagnosis.quota_account.clone(),
            executable,
            timing,
        }))
    }
}

fn allows_generation(diagnosis: &Diagnosis) -> bool {
    diagnosis.status == DiagnosisStatus::ChatgptSession
        && diagnosis.image_generation_capability == Some(true)
        && diagnosis.image_tool_status != ImageToolStatus::Unavailable
}

use super::timing::{CleanupAction, ProviderTiming};

struct CodexProvider {
    connection: Connection,
    disables: u64,
    diagnostic_id: Uuid,
    account_identity: Option<[u8; 32]>,
    quota_account: Option<AccountScope>,
    executable: PathBuf,
    timing: ProviderTiming,
}

// One runtime drives all generation and quota I/O, including concurrent rechecks.
fn generation_runtime() -> Option<&'static tokio::runtime::Runtime> {
    static RUNTIME: OnceLock<Option<tokio::runtime::Runtime>> = OnceLock::new();
    RUNTIME
        .get_or_init(|| {
            tokio::runtime::Builder::new_multi_thread()
                .worker_threads(2)
                .enable_all()
                .build()
                .ok()
        })
        .as_ref()
}

impl GenerationProvider for CodexProvider {
    fn rate_limit_account(&self) -> Option<AccountScope> {
        self.quota_account.clone()
    }

    fn rate_limit_scope(&self) -> Option<String> {
        self.connection
            .state
            .lock()
            .unwrap()
            .image_limit_ids
            .get(&self.quota_account)
            .cloned()
    }

    fn restore_rate_limit_scope(&self, scope: Option<&str>) {
        let mut state = self.connection.state.lock().unwrap();
        if let Some(scope) = scope {
            state
                .image_limit_ids
                .insert(self.quota_account.clone(), scope.to_owned());
        } else {
            state.image_limit_ids.remove(&self.quota_account);
        }
    }

    fn read_rate_limits(&self) -> Option<RateLimitReading> {
        self.read_rate_limits_with_cancellation(&CancellationToken::new())
    }

    fn read_rate_limits_with_cancellation(
        &self,
        cancellation: &CancellationToken,
    ) -> Option<RateLimitReading> {
        if cancellation.is_cancelled() {
            return None;
        }
        let runtime = generation_runtime()?;
        runtime.block_on(async {
            let provider = self.for_submission(cancellation).await?;
            let mut server = AppServer::start(&provider.executable).ok()?;
            server.generation_notifications = Some(VecDeque::new());
            let checked = tokio::select! {
                biased;
                () = cancellation.cancelled() => None,
                checked = server.check(false) => Some(checked),
            };
            let reading = if matches!(
                checked,
                Some(Ok((DiagnosisStatus::ChatgptSession, _)))
            ) && server.account_identity == self.account_identity
                && server.quota_account == self.quota_account
            {
                let response = tokio::select! {
                    biased;
                    () = cancellation.cancelled() => None,
                    response = server.request("account/rateLimits/read", json!({})) => response.ok(),
                };
                let mut state = self.connection.state.lock().unwrap();
                if !state
                    .diagnosis
                    .as_ref()
                    .is_some_and(|diagnosis| diagnosis.diagnostic_id == provider.diagnostic_id)
                {
                    None
                } else {
                    let queue = server.generation_notifications.as_ref().unwrap();
                    if queue
                        .iter()
                        .any(|message| account_changed(message, server.account_plan.as_deref()))
                    {
                        state.epoch = state.epoch.wrapping_add(1);
                        state.diagnosis = None;
                        None
                    } else {
                        let image_limit_id = state.image_limit_ids.get(&self.quota_account).map(String::as_str);
                        // A sparse exhausted update received during the read
                        // is positive evidence, even if the response omits it.
                        let observed = queue
                            .iter()
                            .rev()
                            .filter(|message| message["method"] == "account/rateLimits/updated")
                            .find_map(|message| {
                                rate_limits::update(
                                    &message["params"],
                                    image_limit_id,
                                )
                            });
                        let reading = observed.or_else(|| {
                            response.as_ref().and_then(|value| {
                                rate_limits::read(value, image_limit_id)
                            })
                        });
                        if let Some(diagnosis) = state.diagnosis.as_mut() {
                            diagnosis.usage = response.as_ref().and_then(rate_limits::windows);
                            for message in queue {
                                rate_limits::merge_update(&mut diagnosis.usage, &message["params"]);
                            }
                        }
                        reading
                    }
                }
            } else {
                None
            };
            server.finish(provider.diagnostic_id).await;
            reading
        })
    }

    fn reference_limit(&self) -> usize {
        self.connection
            .current()
            .and_then(|diagnosis| diagnosis.reference_limit)
            .unwrap_or(REFERENCE_LIMIT)
    }

    fn accepts_submissions(&self) -> bool {
        let state = self.connection.state.lock().unwrap();
        !state.disabled && state.disables == self.disables
    }

    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if request.cancellation.is_cancelled() {
            return TerminalOutcome::Cancelled;
        }
        let Some(runtime) = generation_runtime() else {
            return TerminalOutcome::Failed;
        };
        runtime.block_on(async {
            match self.for_submission(&request.cancellation).await {
                Some(provider) => provider.run(request, observe).await,
                None if request.cancellation.is_cancelled() => TerminalOutcome::Cancelled,
                None => TerminalOutcome::Failed,
            }
        })
    }
}

impl AppServer {
    async fn start_image_thread(&mut self, scratch: &Path, attached: usize) -> Option<String> {
        let response = self
            .request("config/read", json!({"cwd": scratch}))
            .await
            .ok()?;
        // Codex merges tables, so an empty map leaves inherited MCP servers enabled.
        let mut mcp_servers = serde_json::Map::new();
        if let Some(servers) = response["config"].as_object()?.get("mcp_servers") {
            for name in servers.as_object()?.keys() {
                mcp_servers.insert(name.clone(), json!({"enabled": false}));
            }
        }
        let mut params = json!({
            "cwd": scratch,
            "sandbox": "read-only",
            "approvalPolicy": "never",
            "ephemeral": true,
            "environments": [],
            "config": {
                "web_search": "disabled",
                "agents": {"enabled": false},
                "mcp_servers": mcp_servers,
                "features": {
                    "image_generation": true,
                    "defer_image_generation": false,
                    "shell_tool": false,
                    "view_image": false,
                    "code_mode": false,
                    "code_mode_only": false,
                    "multi_env_copy_file": false,
                    "multi_agent_v2": false,
                    "apps": false,
                    "plugins": false,
                    "browser_use": false,
                    "computer_use": false,
                    "request_permissions_tool": false,
                    "hooks": false,
                    "skill_mcp_dependency_install": false
                }
            }
        });
        if attached > 0 {
            let images = if attached == 1 {
                "the one attached image".to_owned()
            } else {
                format!("all {attached} attached images")
            };
            params["developerInstructions"] = json!(format!(
                "Use {images} from this turn's conversation input. Set num_last_images_to_include to {attached} in the built-in image generation tool and omit referenced_image_paths. This thread has no local filesystem environment."
            ));
        }
        let thread = self.request("thread/start", params).await.ok()?;
        // An older server may ignore the experimental request field. Require
        // the returned selection to confirm the thread has no environment.
        if !thread["thread"]["environments"].as_array()?.is_empty() {
            return None;
        }
        let thread_id = thread["thread"]["id"].as_str().filter(|id| valid_id(id))?;
        let status = self
            .request(
                "mcpServerStatus/list",
                json!({"threadId": thread_id, "detail": "toolsAndAuthOnly"}),
            )
            .await
            .ok()?;
        // Only submit project input when the server confirms there are no
        // usable MCP registrations, including any added since config/read.
        (status.get("nextCursor") == Some(&Value::Null)
            && status["data"]
                .as_array()?
                .iter()
                .all(|server| server["runtimeStatus"] == "disabled"))
        .then(|| thread_id.to_owned())
    }
}

impl CodexProvider {
    async fn for_submission(&self, cancellation: &CancellationToken) -> Option<Self> {
        loop {
            let changed = self.connection.diagnosis_changed.notified();
            {
                let state = self.connection.state.lock().unwrap();
                if state.disabled || state.disables != self.disables {
                    return None;
                }
                if !state.diagnosing {
                    let diagnosis = state.diagnosis.as_ref().filter(|diagnosis| {
                        allows_generation(diagnosis)
                            && diagnosis.account_identity == self.account_identity
                            && diagnosis.quota_account == self.quota_account
                    })?;
                    return Some(Self {
                        connection: self.connection.clone(),
                        disables: self.disables,
                        diagnostic_id: diagnosis.diagnostic_id,
                        account_identity: self.account_identity,
                        quota_account: self.quota_account.clone(),
                        executable: diagnosis.executable.clone()?,
                        timing: self.timing,
                    });
                }
            }
            tokio::select! {
                biased;
                () = cancellation.cancelled() => return None,
                () = changed => {}
            }
        }
    }

    fn quota_update(&self, params: &Value) -> Option<RateLimitReading> {
        let mut state = self.connection.state.lock().unwrap();
        if let Some(diagnosis) = state
            .diagnosis
            .as_mut()
            .filter(|diagnosis| diagnosis.diagnostic_id == self.diagnostic_id)
        {
            rate_limits::merge_update(&mut diagnosis.usage, params);
        }
        let image_limit_id = state
            .image_limit_ids
            .get(&self.quota_account)
            .map(String::as_str);
        rate_limits::update(params, image_limit_id)
    }

    async fn run(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        let version = tokio::select! {
            biased;
            () = request.cancellation.cancelled() => return TerminalOutcome::Cancelled,
            version = version(&self.executable) => version,
        };
        let Ok(binary_version) = version else {
            return TerminalOutcome::Failed;
        };
        let Ok(mut server) = AppServer::start(&self.executable) else {
            return TerminalOutcome::Failed;
        };
        let outcome = self
            .turn(
                &mut server,
                request,
                observe,
                binary_version.unwrap_or_else(|| "unknown".into()),
            )
            .await;
        // Close only our owned subprocess, never a user-managed Codex process.
        server
            .finish_gracefully(
                request.attempt_id,
                self.timing.begin_shutdown(Instant::now()),
            )
            .await;
        if outcome == TerminalOutcome::ToolUnavailable {
            self.connection
                .observe(self.diagnostic_id, ImageToolTurnOutcome::ToolUnavailable);
        }
        outcome
    }

    async fn turn(
        &self,
        server: &mut AppServer,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
        binary_version: String,
    ) -> TerminalOutcome {
        server.generation_notifications = Some(VecDeque::new());
        let checked = tokio::select! {
            biased;
            () = request.cancellation.cancelled() => return TerminalOutcome::Cancelled,
            checked = server.check(true) => checked,
        };
        if !matches!(checked, Ok((DiagnosisStatus::ChatgptSession, Some(true))))
            || server.account_identity != self.account_identity
            || server.quota_account != self.quota_account
        {
            self.connection.clear_if(self.diagnostic_id);
            return TerminalOutcome::Failed;
        }
        let Some(home) = server.codex_home.clone() else {
            return TerminalOutcome::Failed;
        };
        let scratch =
            std::env::temp_dir().join(format!("gameartcraft-turn-{}", request.attempt_id));
        if std::fs::create_dir(&scratch).is_err() {
            return TerminalOutcome::Failed;
        }
        let _cleanup = Scratch(scratch.clone());
        let mut input =
            vec![json!({"type":"text","text":request.provider_prompt(),"text_elements":[]})];
        let mut attached_paths = Vec::new();
        for (index, png) in request.attached_pngs().into_iter().enumerate() {
            let path = scratch.join(if index == 0 {
                "reference.png".to_owned()
            } else {
                format!("reference-{}.png", index + 1)
            });
            if std::fs::write(&path, png).is_err() {
                return TerminalOutcome::Failed;
            }
            // The local input is a verified copy, never an approved project PNG.
            // Canonicalize because macOS aliases /var and /private/var.
            let Ok(path) = std::fs::canonicalize(path) else {
                return TerminalOutcome::Failed;
            };
            input.push(json!({"type":"localImage","path":path}));
            attached_paths.push(path);
        }
        let sent_images: Vec<_> = attached_paths
            .iter()
            .map(PathBuf::as_path)
            .zip(request.sent_hashes())
            .collect();
        let thread_id = tokio::select! {
            biased;
            () = request.cancellation.cancelled() => return TerminalOutcome::Cancelled,
            thread = server.start_image_thread(&scratch, attached_paths.len()) => thread,
        };
        let Some(thread_id) = thread_id.as_deref() else {
            return TerminalOutcome::Failed;
        };
        // The provider may inline a full image in the wire item. Keep the
        // diagnostic limit separate; the generation stream is still bounded.
        server.max_rpc_line = 64 * 1024 * 1024;
        // Request-time notifications can arrive before the turn is submitted.
        // The core gate decides if the observed account evidence permits it.
        if let Some(queue) = &mut server.generation_notifications {
            for message in queue.drain(..) {
                if account_changed(&message, server.account_plan.as_deref()) {
                    self.connection.clear_if(self.diagnostic_id);
                    return TerminalOutcome::Failed;
                }
                if message["method"] == "account/rateLimits/updated"
                    && let Some(reading) = self.quota_update(&message["params"])
                    && !observe(ProviderEvent::RateLimits(reading))
                {
                    return TerminalOutcome::UsageLimit;
                }
            }
        }
        // One final image request. The arbitrary user prompt is input text,
        // never interpreted as a local file path or a command by GameArtCraft.
        if request.cancellation.is_cancelled() {
            return TerminalOutcome::Cancelled;
        }
        if !observe(ProviderEvent::BeforeSubmission) {
            return TerminalOutcome::UsageLimit;
        }
        let turn = tokio::select! {
            biased;
            // The send may already have happened; cancellation without a
            // correlated acknowledgement is an unknown delivery, not a retry.
            () = request.cancellation.cancelled() => {
                observe(ProviderEvent::CleanupStarted(CleanupReason::Cancellation));
                return TerminalOutcome::Unknown;
            },
            turn = server.request(
                "turn/start",
                json!({
                    "threadId":thread_id,
                    "input":input
                }),
            ) => turn,
        };
        let turn = match turn {
            Ok(turn) => turn,
            Err(super::RpcFailure::Rejected {
                usage_limit: true, ..
            }) => return TerminalOutcome::UsageLimit,
            Err(super::RpcFailure::Rejected {
                code: -32602..=-32600,
                ..
            }) => return TerminalOutcome::Failed,
            Err(_) => return TerminalOutcome::Unknown,
        };
        let Some(turn_id) = turn["turn"]["id"].as_str().filter(|id| valid_id(id)) else {
            return TerminalOutcome::Unknown;
        };
        let artifact_root = home.join("generated_images").join(sanitize(thread_id));
        observe(ProviderEvent::Bound {
            thread_id: thread_id.into(),
            turn_id: turn_id.into(),
            artifact_root: artifact_root.clone(),
            binary_version,
        });
        let mut budget = self.timing.begin(Instant::now());
        let mut verified = false;
        let mut used_images = None;
        loop {
            let next = if Instant::now() >= budget.deadline() {
                None
            } else {
                tokio::select! {
                    biased;
                    () = request.cancellation.cancelled(), if !budget.interrupt_sent() => None,
                    next = timeout_at(budget.deadline(), next_notification(server)) => Some(next),
                }
            };
            let message = match next {
                Some(Ok(Ok(message))) => message,
                Some(Ok(Err(_))) => return TerminalOutcome::Unknown,
                _ if budget.advance(Instant::now(), request.cancellation.is_cancelled())
                    == CleanupAction::Interrupt =>
                {
                    observe(ProviderEvent::CleanupStarted(
                        if request.cancellation.is_cancelled() {
                            CleanupReason::Cancellation
                        } else {
                            CleanupReason::Timeout
                        },
                    ));
                    let _ = timeout_at(
                        budget.deadline(),
                        server.request(
                            "turn/interrupt",
                            json!({"threadId":thread_id,"turnId":turn_id}),
                        ),
                    )
                    .await;
                    continue;
                }
                _ => return TerminalOutcome::Timeout,
            };
            if account_changed(&message, server.account_plan.as_deref()) {
                // Never publish old-turn evidence to another account.
                self.connection.clear_if(self.diagnostic_id);
                return TerminalOutcome::Unknown;
            }
            let params = &message["params"];
            if message["method"] == "account/rateLimits/updated" {
                if let Some(reading) = self.quota_update(params) {
                    observe(ProviderEvent::RateLimits(reading));
                }
                continue;
            }
            if params["threadId"] != thread_id {
                continue;
            }
            match message["method"].as_str() {
                Some("item/started" | "item/completed") if params["turnId"] == turn_id => {
                    let item = &params["item"];
                    if item["type"] != "imageGeneration" {
                        continue;
                    }
                    let Some(tool_id) = item["id"].as_str().filter(|id| valid_id(id)) else {
                        continue;
                    };
                    if message["method"] == "item/completed"
                        && item["failure"]["type"] == "usageLimitExceeded"
                    {
                        if let Some(limit_id) = item["failure"]["limitId"]
                            .as_str()
                            .filter(|id| !id.is_empty())
                        {
                            self.restore_rate_limit_scope(Some(limit_id));
                        }
                        observe(ProviderEvent::RateLimits(RateLimitReading::Exhausted {
                            resets_at: rate_limits::reset(&item["failure"]),
                        }));
                    }
                    if message["method"] == "item/started" && item["status"] == "in_progress" {
                        observe(ProviderEvent::ImageStarted {
                            thread_id: thread_id.into(),
                            turn_id: turn_id.into(),
                            tool_id: tool_id.into(),
                        });
                    } else if message["method"] == "item/completed"
                        && item["status"] == "completed"
                        && std::fs::symlink_metadata(home.join("generated_images"))
                            .is_ok_and(|metadata| metadata.is_dir())
                        && let Some(path) =
                            item["savedPath"]
                                .as_str()
                                .map(PathBuf::from)
                                .filter(|path| {
                                    path == &artifact_root
                                        .join(format!("{}.png", sanitize(tool_id)))
                                })
                        && observe(ProviderEvent::ImageCompleted {
                            thread_id: thread_id.into(),
                            turn_id: turn_id.into(),
                            tool_id: tool_id.into(),
                            path,
                            observed_input_images: observed_images(item, &sent_images),
                        })
                        && !verified
                    {
                        verified = true;
                        used_images = observed_images(item, &sent_images)
                            .as_deref()
                            .and_then(confirmed_images);
                        budget.verified(Instant::now());
                        self.connection.observe(
                            self.diagnostic_id,
                            ImageToolTurnOutcome::VerifiedImageOutput,
                        );
                    }
                }
                Some("error")
                    if params["turnId"] == turn_id
                        && params["error"]["codexErrorInfo"] == "usageLimitExceeded" =>
                {
                    observe(ProviderEvent::RateLimits(RateLimitReading::Exhausted {
                        resets_at: None,
                    }));
                }
                Some("turn/completed") if params["turn"]["id"] == turn_id => {
                    let turn = &params["turn"];
                    return match turn["status"].as_str() {
                        Some("completed") => {
                            // An empty report names no image, so it proves nothing.
                            if let Some(used) = used_images
                                && (1..sent_images.len()).contains(&used)
                            {
                                self.connection
                                    .observe_reference_limit(self.diagnostic_id, used);
                            }
                            TerminalOutcome::Completed
                        }
                        Some("interrupted") => TerminalOutcome::Interrupted,
                        Some("failed")
                            if turn["error"]["message"]
                                == "Image generation tool is unavailable." =>
                        {
                            TerminalOutcome::ToolUnavailable
                        }
                        Some("failed")
                            if turn["error"]["codexErrorInfo"] == "usageLimitExceeded" =>
                        {
                            TerminalOutcome::UsageLimit
                        }
                        Some("failed") => TerminalOutcome::Failed,
                        _ => TerminalOutcome::Unknown,
                    };
                }
                _ => {}
            }
        }
    }
}

/// The images Codex reports for a tool call, or None for a missing or
/// malformed report.
fn observed_images(item: &Value, sent: &[(&Path, &str)]) -> Option<Vec<ObservedInputImage>> {
    item["inputImages"]
        .as_array()?
        .iter()
        .map(|image| {
            let hash = image["sha256"].as_str()?;
            let path = Path::new(image["path"].as_str()?);
            if hash.len() != 64
                || !hash
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
                || !path.is_absolute()
            {
                return None;
            }
            Some(ObservedInputImage {
                sha256: hash.to_owned(),
                matches_sent_reference: sent.iter().any(|(sent_path, sent_hash)| {
                    *sent_hash == hash && sent_path.as_os_str() == path.as_os_str()
                }),
            })
        })
        .collect()
}

/// How many sent images a report names. An unknown or repeated image leaves
/// the report unexplained.
fn confirmed_images(report: &[ObservedInputImage]) -> Option<usize> {
    let hashes: HashSet<_> = report
        .iter()
        .filter(|image| image.matches_sent_reference)
        .map(|image| &image.sha256)
        .collect();
    (hashes.len() == report.len()).then_some(hashes.len())
}

struct Scratch(PathBuf);
impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 256
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}
fn sanitize(id: &str) -> String {
    id.chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '_'
            }
        })
        .collect()
}

async fn next_notification(server: &mut AppServer) -> Result<Value, super::RpcFailure> {
    loop {
        if let Some(message) = server
            .generation_notifications
            .as_mut()
            .and_then(VecDeque::pop_front)
        {
            return Ok(message);
        }
        let message = server.read_message().await?;
        if message.get("id").is_some() || !message["method"].is_string() {
            return Err(super::RpcFailure::Incompatible);
        }
        if let Some(message) = compact_notification(message) {
            return Ok(message);
        }
    }
}

/// Every account update is invalidation evidence, except routing discovery
/// for the plan that account/read reported on this App-server.
pub(super) fn account_changed(message: &Value, plan: Option<&str>) -> bool {
    message["method"] == "account/updated"
        && (plan.is_none() || message["routingPlan"].as_str() != plan)
}

/// Retain only bounded event correlation and status, not inline images,
/// provider error text or agent messages.
pub(super) fn compact_notification(message: Value) -> Option<Value> {
    fn bounded(value: &Value, max: usize) -> Option<&str> {
        value.as_str().filter(|text| text.len() <= max)
    }
    let params = &message["params"];
    let method = message["method"].as_str()?;
    match method {
        "item/started" | "item/completed" if params["item"]["type"] == "imageGeneration" => {
            let item = &params["item"];
            let failure = &item["failure"];
            let limit = (failure["type"] == "usageLimitExceeded").then(|| {
                json!({
                    "type":"usageLimitExceeded",
                    "limitId":bounded(&failure["limitId"], 256),
                    "resetsAt":failure["resetsAt"].as_i64()
                })
            });
            // Experimental inputImages metadata is path + pre-normalization
            // SHA-256. Keep only a bounded projection, never inline image data.
            let input_images = item["inputImages"].as_array().and_then(|images| {
                if images.len() > 16 {
                    return None;
                }
                images
                    .iter()
                    .map(|image| {
                        Some(json!({
                            "path": bounded(&image["path"], 4096)?,
                            "sha256": bounded(&image["sha256"], 64)?
                        }))
                    })
                    .collect::<Option<Vec<_>>>()
            });
            Some(json!({"method":method,"params":{
                "threadId":bounded(&params["threadId"], 256)?,
                "turnId":bounded(&params["turnId"], 256)?,
                "item":{"id":bounded(&item["id"], 256)?,"type":"imageGeneration",
                    "status":bounded(&item["status"], 32)?,"savedPath":bounded(&item["savedPath"], 4096),
                    "failure":limit,
                    "inputImages":input_images}
            }}))
        }
        "turn/completed" => {
            let turn = &params["turn"];
            let error = &turn["error"];
            Some(json!({"method":method,"params":{
                "threadId":bounded(&params["threadId"], 256)?,
                "turn":{"id":bounded(&turn["id"], 256)?,"status":bounded(&turn["status"], 32)?,"error": {
                    // The fixture uses explicit provider error evidence, never
                    // an assistant message. The actual tool-error mapping is
                    // subject to real-provider acceptance in 06.02.
                    "message": if error["message"] == "Image generation tool is unavailable." { "Image generation tool is unavailable." } else { "" },
                    "codexErrorInfo":bounded(&error["codexErrorInfo"], 128)
                }}
            }}))
        }
        "error" if params["error"]["codexErrorInfo"] == "usageLimitExceeded" => {
            Some(json!({"method":method,"params":{
                "threadId":bounded(&params["threadId"],256)?,
                "turnId":bounded(&params["turnId"],256)?,
                "error":{"codexErrorInfo":"usageLimitExceeded"}
            }}))
        }
        "account/rateLimits/updated" => {
            let quota = &params["rateLimits"];
            let window = |field| {
                let value = &quota[field];
                value["usedPercent"].as_i64().map(|percent| {
                    json!({
                        "usedPercent":percent,"resetsAt":rate_limits::reset(value), "windowDurationMins":value["windowDurationMins"].as_u64()
                    })
                })
            };
            Some(json!({"method":method,"params":{"rateLimits":{
                "limitId":bounded(&quota["limitId"],256),
                "primary":window("primary"),"secondary":window("secondary"),
                "rateLimitReachedType":bounded(&quota["rateLimitReachedType"],128),
                "spendControlReached":quota["spendControlReached"].as_bool(),
                "individualLimit":{"resetsAt":rate_limits::reset(&quota["individualLimit"])}
            }}}))
        }
        // The pinned AccountUpdatedNotification schema defines this reason
        // as initial routing discovery for the same authenticated owner.
        // It can arrive before account/read answers, so retain its plan and
        // let `account_changed` compare it once the account is known.
        "account/updated" => {
            let routing_plan = (params["reason"] == "workspaceRoutingReady"
                && params["authMode"] == "chatgpt")
                .then(|| bounded(&params["planType"], 64))
                .flatten();
            Some(json!({"method":method,"routingPlan":routing_plan}))
        }
        _ => None,
    }
}

#[cfg(all(test, unix))]
mod tests;
