//! One owned App-server session/turn per Generation Attempt. The tool event
//! supplies only a file path; the job owner independently verifies the PNG.
use super::{
    AppServer, Diagnosis, DiagnosisStatus, ImageToolStatus, ImageToolTurnOutcome,
    diagnose_blocking, version,
};
use crate::jobs::{AttemptRequest, GenerationProvider, JobError, ProviderEvent, TerminalOutcome};
use serde_json::{Value, json};
use std::{
    collections::VecDeque,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tokio::time::{Instant, timeout_at};
use uuid::Uuid;

/// The active diagnosis snapshot, never persisted account information.
#[derive(Default, Clone)]
pub struct Connection {
    state: Arc<Mutex<ConnectionState>>,
}

#[derive(Default)]
struct ConnectionState {
    epoch: u64,
    diagnosis: Option<Diagnosis>,
}

impl Connection {
    pub fn clear(&self) {
        let mut state = self.state.lock().unwrap();
        state.epoch = state.epoch.wrapping_add(1);
        state.diagnosis = None;
    }

    pub fn diagnose(&self, selected: Option<&Path>) -> std::io::Result<Diagnosis> {
        let epoch = {
            let mut state = self.state.lock().unwrap();
            state.epoch = state.epoch.wrapping_add(1);
            state.diagnosis = None;
            state.epoch
        };
        let diagnosis = diagnose_blocking(selected)?;
        let mut state = self.state.lock().unwrap();
        if state.epoch == epoch {
            state.diagnosis = Some(diagnosis.clone());
        }
        Ok(diagnosis)
    }

    pub fn current(&self) -> Option<Diagnosis> {
        self.state.lock().unwrap().diagnosis.clone()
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

    pub fn provider(&self) -> Result<Arc<dyn GenerationProvider>, JobError> {
        self.provider_with_timing(ProviderTiming::default())
    }

    pub fn provider_with_timing(
        &self,
        timing: ProviderTiming,
    ) -> Result<Arc<dyn GenerationProvider>, JobError> {
        let diagnosis = self
            .current()
            .filter(|diagnosis| {
                diagnosis.status == DiagnosisStatus::ChatgptSession
                    && diagnosis.image_generation_capability == Some(true)
                    && diagnosis.image_tool_status != ImageToolStatus::Unavailable
            })
            .ok_or(JobError::ProviderUnavailable)?;
        let executable = diagnosis.executable.ok_or(JobError::ProviderUnavailable)?;
        Ok(Arc::new(CodexProvider {
            connection: self.clone(),
            diagnostic_id: diagnosis.diagnostic_id,
            account_identity: diagnosis.account_identity,
            executable,
            timing,
        }))
    }
}

use super::timing::{CleanupAction, ProviderTiming};

struct CodexProvider {
    connection: Connection,
    diagnostic_id: Uuid,
    account_identity: Option<[u8; 32]>,
    executable: PathBuf,
    timing: ProviderTiming,
}

impl GenerationProvider for CodexProvider {
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome {
        if request.cancellation.is_cancelled() {
            return TerminalOutcome::Cancelled;
        }
        if !self.connection.current().is_some_and(|diagnosis| {
            diagnosis.diagnostic_id == self.diagnostic_id
                && diagnosis.image_tool_status != ImageToolStatus::Unavailable
        }) {
            return TerminalOutcome::Failed;
        }
        let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
        else {
            return TerminalOutcome::Failed;
        };
        runtime.block_on(self.run(request, observe))
    }
}

impl CodexProvider {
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
        let checked = tokio::select! {
            biased;
            () = request.cancellation.cancelled() => return TerminalOutcome::Cancelled,
            checked = server.check() => checked,
        };
        if !matches!(checked, Ok((DiagnosisStatus::ChatgptSession, Some(true))))
            || server.account_identity != self.account_identity
        {
            self.connection.clear_if(self.diagnostic_id);
            return TerminalOutcome::Failed;
        }
        let Some(home) = server.codex_home.clone() else {
            return TerminalOutcome::Failed;
        };
        server.generation_notifications = Some(VecDeque::new());
        // The provider may inline a full image in the wire item. Keep the
        // diagnostic limit separate; the generation stream is still bounded.
        server.max_rpc_line = 64 * 1024 * 1024;
        let scratch =
            std::env::temp_dir().join(format!("gameartcraft-turn-{}", request.attempt_id));
        if std::fs::create_dir(&scratch).is_err() {
            return TerminalOutcome::Failed;
        }
        let _cleanup = Scratch(scratch.clone());
        let thread = tokio::select! {
            biased;
            () = request.cancellation.cancelled() => return TerminalOutcome::Cancelled,
            thread = server.request("thread/start", json!({"cwd":scratch, "sandbox":"read-only", "approvalPolicy":"never", "ephemeral":true})) => thread,
        };
        let Ok(thread) = thread else {
            return TerminalOutcome::Failed;
        };
        let Some(thread_id) = thread["thread"]["id"].as_str().filter(|id| valid_id(id)) else {
            return TerminalOutcome::Failed;
        };
        // One final image request. The arbitrary user prompt is input text,
        // never interpreted as a local file path or a command by GameArtCraft.
        if request.cancellation.is_cancelled() {
            return TerminalOutcome::Cancelled;
        }
        let turn = tokio::select! {
            biased;
            // The send may already have happened; cancellation without a
            // correlated acknowledgement is an unknown delivery, not a retry.
            () = request.cancellation.cancelled() => return TerminalOutcome::Unknown,
            turn = server.request(
                "turn/start",
                json!({
                    "threadId":thread_id,
                    "input":[{"type":"text","text":request.provider_prompt(),"text_elements":[]}]
                }),
            ) => turn,
        };
        let Ok(turn) = turn else {
            return TerminalOutcome::Unknown;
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
            if message["method"] == "account/updated" {
                // Never publish old-turn evidence to another account.
                self.connection.clear_if(self.diagnostic_id);
                return TerminalOutcome::Unknown;
            }
            let params = &message["params"];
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
                    if message["method"] == "item/started" && item["status"] == "in_progress" {
                        observe(ProviderEvent::ImageStarted {
                            thread_id: thread_id.into(),
                            turn_id: turn_id.into(),
                            tool_id: tool_id.into(),
                        });
                    } else if item["status"] == "completed"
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
                        })
                        && !verified
                    {
                        verified = true;
                        budget.verified(Instant::now());
                        self.connection.observe(
                            self.diagnostic_id,
                            ImageToolTurnOutcome::VerifiedImageOutput,
                        );
                    }
                }
                Some("turn/completed") if params["turn"]["id"] == turn_id => {
                    let turn = &params["turn"];
                    return match turn["status"].as_str() {
                        Some("completed") => TerminalOutcome::Completed,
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

struct Scratch(PathBuf);
impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir(&self.0);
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
            Some(json!({"method":method,"params":{
                "threadId":bounded(&params["threadId"], 256)?,
                "turnId":bounded(&params["turnId"], 256)?,
                "item":{"id":bounded(&item["id"], 256)?,"type":"imageGeneration",
                    "status":bounded(&item["status"], 32)?,"savedPath":bounded(&item["savedPath"], 4096),
                    "failure":limit}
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
        "account/updated" => Some(json!({"method":method})),
        _ => None,
    }
}
