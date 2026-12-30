//! Local Codex connection diagnostics and shared App-server transport.
mod generation;
pub use generation::Connection;
mod rate_limits;
mod timing;
use crate::{jobs::AccountScope, references::REFERENCE_LIMIT};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::VecDeque,
    env, fs,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};
pub use timing::{CleanupAction, ProviderTiming, TurnBudget};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
    task::JoinHandle,
    time::timeout,
};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DiagnosisStatus {
    MissingExecutable,
    IncompatibleProtocol,
    LaunchFailed,
    InitializeFailed,
    ProcessExited,
    NoSession,
    ApiKeySession,
    UnsupportedAccount,
    SessionExpired,
    AccountCheckFailed,
    ChatgptSession,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ImageToolStatus {
    Unknown,
    Unavailable,
    Verified,
}

impl DiagnosisStatus {
    fn can_sign_in(self) -> bool {
        matches!(
            self,
            Self::NoSession | Self::ApiKeySession | Self::SessionExpired
        )
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnosis {
    pub diagnostic_id: uuid::Uuid,
    pub can_sign_in: bool,
    pub capability_check_failed: bool,
    pub status: DiagnosisStatus,
    pub executable: Option<PathBuf>,
    pub version: Option<String>,
    /// General provider capability, not evidence of a working image tool in a turn.
    pub image_generation_capability: Option<bool>,
    pub image_tool_status: ImageToolStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime: Option<RuntimeDetails>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub usage: Option<rate_limits::UsageWindows>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_tool_observed_at: Option<u64>,
    /// An explicit session limit, capped at the number of verified inputs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_limit: Option<usize>,
    #[serde(skip)]
    observed_limit: Option<crate::jobs::RateLimitReading>,
    #[serde(skip)]
    account_identity: Option<[u8; 32]>,
    #[serde(skip)]
    quota_account: Option<AccountScope>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeDetails {
    pub selected_executable: bool,
    pub codex_home: Option<PathBuf>,
    pub account_email: Option<String>,
    pub account_plan: Option<String>,
}

fn unix_now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// Evidence from a correlated Generation Attempt. The job owner validates the
/// artifact and interprets the turn's terminal outcome independently.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ImageToolTurnOutcome {
    VerifiedImageOutput,
    ToolUnavailable,
    /// E.g. a limit, transient failure, cancellation or missing/invalid PNG
    /// without explicit evidence that the tool is unavailable.
    Inconclusive,
}

impl Diagnosis {
    /// Apply observed evidence to this connection snapshot, only for the same
    /// ChatGPT session. The generation job owner must correlate the originating
    /// turn/session and publish the updated diagnosis; never reuse evidence
    /// across a new diagnosis or account change.
    pub fn observe_image_tool_turn(&mut self, outcome: ImageToolTurnOutcome) {
        if self.status != DiagnosisStatus::ChatgptSession
            || self.image_generation_capability != Some(true)
        {
            return;
        }
        match outcome {
            ImageToolTurnOutcome::VerifiedImageOutput => {
                self.image_tool_status = ImageToolStatus::Verified;
                self.image_tool_observed_at = Some(unix_now());
            }
            ImageToolTurnOutcome::ToolUnavailable => {
                self.image_tool_status = ImageToolStatus::Unavailable;
                self.image_tool_observed_at = Some(unix_now());
            }
            ImageToolTurnOutcome::Inconclusive => {}
        }
    }
}

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const VERSION_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_RPC_LINE: u64 = 1024 * 1024;

fn executable(path: &Path) -> bool {
    if !path.is_absolute() {
        return false;
    }
    fs::metadata(path).is_ok_and(|metadata| {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            metadata.is_file() && metadata.permissions().mode() & 0o111 != 0
        }
        #[cfg(not(unix))]
        metadata.is_file()
    })
}

fn search_directories() -> Vec<PathBuf> {
    let mut directories: Vec<_> = env::var_os("PATH")
        .map(|path| env::split_paths(&path).collect())
        .unwrap_or_default();
    directories.extend(
        [
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "/Applications/Codex.app/Contents/Resources",
        ]
        .map(PathBuf::from),
    );
    if let Some(home) = env::var_os("HOME").map(PathBuf::from) {
        directories.extend(
            [
                ".local/bin",
                ".bun/bin",
                ".npm-global/bin",
                "Applications/Codex.app/Contents/Resources",
            ]
            .map(|path| home.join(path)),
        );
    }
    directories.retain(|directory| directory.is_absolute());
    directories
}

fn discover(selected: Option<&Path>) -> Option<PathBuf> {
    if let Some(path) = selected {
        return executable(path).then(|| path.to_owned());
    }
    search_directories()
        .into_iter()
        .map(|path| path.join(if cfg!(windows) { "codex.exe" } else { "codex" }))
        .find(|path| executable(path))
}

// An allowlist avoids inheriting API keys, endpoint overrides, host credentials,
// and Electron-specific environment flags. Codex owns its own persisted auth.
fn command(path: &Path) -> Command {
    let mut cmd = Command::new(path);
    #[cfg(windows)]
    {
        // Electron has no parent console. Keep both version checks and the
        // stdio app-server from allocating a terminal on each attempt.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.env_clear().kill_on_drop(true).stderr(Stdio::null());
    for name in [
        "HOME",
        "USERPROFILE",
        "USER",
        "LOGNAME",
        "TMPDIR",
        "TMP",
        "TEMP",
        "LANG",
        "LC_ALL",
        "SYSTEMROOT",
        "CODEX_HOME",
    ] {
        if let Some(value) = env::var_os(name) {
            cmd.env(name, value);
        }
    }
    // Finder's PATH can omit Homebrew and the node interpreter required by
    // npm-installed Codex shims. Include the chosen binary's directory.
    let mut directories = search_directories();
    if let Some(parent) = path.parent() {
        directories.insert(0, parent.to_owned());
    }
    if let Ok(path) = env::join_paths(directories) {
        cmd.env("PATH", path);
    }
    // Never inherit a project directory as an implicit Codex input.
    if let Some(home) = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }) {
        cmd.current_dir(home);
    }
    cmd
}

// The version is diagnostic metadata only. A failed launch is reported, but an
// unrecognized version string never decides compatibility: initialize and the
// schema contract do.
async fn version(path: &Path) -> Result<Option<String>, DiagnosisStatus> {
    let output = timeout(VERSION_TIMEOUT, command(path).arg("--version").output())
        .await
        .map_err(|_| DiagnosisStatus::LaunchFailed)?
        .map_err(|_| DiagnosisStatus::LaunchFailed)?;
    if !output.status.success() {
        return Err(DiagnosisStatus::LaunchFailed);
    }
    Ok(std::str::from_utf8(&output.stdout)
        .ok()
        .and_then(|line| line.trim().strip_prefix("codex-cli "))
        .filter(|value| {
            let numeric = value.split(['-', '+']).next().unwrap_or_default();
            let parts: Vec<_> = numeric.split('.').collect();
            parts.len() == 3
                && parts
                    .iter()
                    .all(|part| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit()))
                && value.len() <= 64
                && value
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b".-+".contains(&b))
        })
        .map(str::to_owned))
}

// Owns one stdio connection. Follow-up auth/capability tickets should extend
// this transport, not open their own JSON-RPC process or forward raw events.
struct AppServer {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
    next_id: u64,
    line: Vec<u8>,
    generation_notifications: Option<VecDeque<Value>>,
    max_rpc_line: u64,
    codex_home: Option<PathBuf>,
    account_identity: Option<[u8; 32]>,
    quota_account: Option<AccountScope>,
    account_plan: Option<String>,
    account_email: Option<String>,
    reference_limit: Option<usize>,
    stderr: JoinHandle<(u64, bool)>,
}

#[derive(Debug)]
enum RpcFailure {
    Exited,
    Timeout,
    Incompatible,
    Rejected {
        code: i64,
        expired: bool,
        usage_limit: bool,
    },
}

impl AppServer {
    fn start(path: &Path) -> Result<Self, DiagnosisStatus> {
        let mut child = command(path)
            .args(["app-server", "--listen", "stdio://"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| DiagnosisStatus::LaunchFailed)?;
        let stdin = child.stdin.take().ok_or(DiagnosisStatus::LaunchFailed)?;
        let stdout = BufReader::new(child.stdout.take().ok_or(DiagnosisStatus::LaunchFailed)?);
        let mut stderr = child.stderr.take().ok_or(DiagnosisStatus::LaunchFailed)?;
        // Drain concurrently to avoid blocking JSON-RPC. Never retain, decode,
        // or emit provider bytes; memory is fixed even for an endless line.
        let stderr = tokio::spawn(async move {
            let mut buffer = [0_u8; 8192];
            let mut bytes = 0_u64;
            loop {
                match stderr.read(&mut buffer).await {
                    Ok(0) => return (bytes, true),
                    Ok(read) => bytes = bytes.saturating_add(read as u64),
                    Err(_) => return (bytes, false),
                }
            }
        });
        Ok(Self {
            child,
            stdin,
            stdout,
            next_id: 1,
            line: Vec::new(),
            generation_notifications: None,
            max_rpc_line: MAX_RPC_LINE,
            codex_home: None,
            account_identity: None,
            quota_account: None,
            account_plan: None,
            account_email: None,
            reference_limit: None,
            stderr,
        })
    }

    async fn finish(mut self, correlation_id: uuid::Uuid) {
        // Reap only our own child. A killed worker cannot run this cleanup;
        // the OS closes the stdio pipe and an EOF-cooperative provider exits.
        let _ = self.child.kill().await;
        Self::drained(self.stderr, correlation_id).await;
    }

    async fn finish_gracefully(mut self, correlation_id: uuid::Uuid, mut budget: TurnBudget) {
        let deadline = budget.deadline();
        drop(self.stdin);
        match tokio::time::timeout_at(deadline, self.child.wait()).await {
            Ok(Ok(_)) => {}
            Ok(Err(_)) => {
                let _ = self.child.start_kill();
                // After the graceful budget expires, reap the signalled owned child.
                let _ = timeout(Duration::from_secs(1), self.child.wait()).await;
            }
            Err(_) => {
                if budget.advance(tokio::time::Instant::now(), false)
                    == CleanupAction::KillOwnedProcess
                {
                    let _ = self.child.start_kill();
                    // After the graceful budget expires, reap the signalled owned child.
                    let _ = timeout(Duration::from_secs(1), self.child.wait()).await;
                }
            }
        }
        // This wait shares the graceful shutdown budget.
        if let Ok(Ok((stderr_bytes, drained))) =
            tokio::time::timeout_at(deadline, &mut self.stderr).await
        {
            tracing::info!(%correlation_id, stderr_bytes, drained, "Codex provider stderr drained");
        } else {
            self.stderr.abort();
            tracing::info!(%correlation_id, drained = false, "Codex provider stderr drain incomplete");
        }
    }

    async fn drained(mut stderr: JoinHandle<(u64, bool)>, correlation_id: uuid::Uuid) {
        match timeout(Duration::from_secs(1), &mut stderr).await {
            Ok(Ok((stderr_bytes, drained))) => tracing::info!(
                %correlation_id, stderr_bytes, drained, "Codex provider stderr drained"
            ),
            _ => {
                stderr.abort();
                tracing::info!(%correlation_id, drained = false, "Codex provider stderr drain incomplete");
            }
        }
    }

    async fn send(&mut self, message: Value) -> Result<(), RpcFailure> {
        let mut bytes = serde_json::to_vec(&message).map_err(|_| RpcFailure::Incompatible)?;
        bytes.push(b'\n');
        self.stdin
            .write_all(&bytes)
            .await
            .map_err(|_| RpcFailure::Exited)
    }

    // Keep partial reads across cancellation of a notification wait.
    async fn read_message(&mut self) -> Result<Value, RpcFailure> {
        let remaining = self.max_rpc_line.saturating_sub(self.line.len() as u64);
        let read = (&mut self.stdout)
            .take(remaining)
            .read_until(b'\n', &mut self.line)
            .await
            .map_err(|_| RpcFailure::Exited)?;
        if read == 0 {
            return Err(RpcFailure::Exited);
        }
        if !self.line.ends_with(b"\n") || self.line.len() as u64 == self.max_rpc_line {
            return Err(RpcFailure::Incompatible);
        }
        let message: Value =
            serde_json::from_slice(&self.line).map_err(|_| RpcFailure::Incompatible)?;
        self.line.clear();
        if !message.is_object()
            || message.get("protocolVersion").is_some()
            || message.get("jsonrpc").is_some_and(|value| value != "2.0")
        {
            return Err(RpcFailure::Incompatible);
        }
        Ok(message)
    }

    async fn request(&mut self, method: &str, params: Value) -> Result<Value, RpcFailure> {
        let id = self.next_id;
        self.next_id += 1;
        timeout(REQUEST_TIMEOUT, async {
            self.send(json!({"id":id,"method":method,"params":params})).await?;
            loop {
                let message = self.read_message().await?;
                if message.get("method").is_some() {
                    // Notifications are not responses. Server requests are not
                    // supported in this read-only connection; fail closed.
                    if message.get("id").is_some() || !message["method"].is_string() {
                        return Err(RpcFailure::Incompatible);
                    }
                    if let Some(queue) = &mut self.generation_notifications
                        && let Some(event) = generation::compact_notification(message) {
                            if queue.len() >= 128 {
                                return Err(RpcFailure::Incompatible);
                            }
                            queue.push_back(event);
                        }
                    continue;
                }
                if message["id"] != id || message.get("result").is_some() == message.get("error").is_some() {
                    return Err(RpcFailure::Incompatible);
                }
                if let Some(error) = message.get("error") {
                    let code = error["code"].as_i64().ok_or(RpcFailure::Incompatible)?;
                    let msg = error["message"].as_str().ok_or(RpcFailure::Incompatible)?;
                    return Err(RpcFailure::Rejected { code, usage_limit: error["data"]["codexErrorInfo"] == "usageLimitExceeded", expired: method == "account/read" && code == -32603 && matches!(msg,
                        "workspace routing discovery unauthorized (401)"
                        | "Your access token could not be refreshed because your refresh token has expired. Please log out and sign in again."
                        | "Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again."
                        | "Your access token could not be refreshed because your refresh token was revoked. Please log out and sign in again."
                        | "Your access token could not be refreshed. Please log out and sign in again."
                    ) });
                }
                return Ok(message["result"].clone());
            }
        }).await.map_err(|_| RpcFailure::Timeout)?
    }

    async fn initialize(&mut self, experimental_api: bool) -> Result<(), DiagnosisStatus> {
        let response = self.request("initialize", json!({
            "clientInfo":{"name":"gameartcraft","title":"GameArtCraft","version":env!("CARGO_PKG_VERSION")},
            "capabilities":{"experimentalApi":experimental_api}
        })).await.map_err(|error| failure_status(error, DiagnosisStatus::InitializeFailed))?;
        if response.get("protocolVersion").is_some()
            || !response["codexHome"]
                .as_str()
                .is_some_and(|value| Path::new(value).is_absolute())
            || !["platformFamily", "platformOs", "userAgent"]
                .iter()
                .all(|field| {
                    response[field]
                        .as_str()
                        .is_some_and(|value| !value.is_empty())
                })
        {
            return Err(DiagnosisStatus::IncompatibleProtocol);
        }
        self.codex_home = response["codexHome"].as_str().map(PathBuf::from);
        timeout(
            REQUEST_TIMEOUT,
            self.send(json!({"method":"initialized","params":{}})),
        )
        .await
        .map_err(|_| DiagnosisStatus::InitializeFailed)?
        .map_err(|error| failure_status(error, DiagnosisStatus::InitializeFailed))?;
        Ok(())
    }

    async fn account(&mut self) -> Result<DiagnosisStatus, DiagnosisStatus> {
        let response = self
            .request("account/read", json!({"refreshToken":false}))
            .await
            .map_err(|error| failure_status(error, DiagnosisStatus::AccountCheckFailed))?;
        let requires_auth = response["requiresOpenaiAuth"]
            .as_bool()
            .ok_or(DiagnosisStatus::IncompatibleProtocol)?;
        let status = match response.get("account") {
            None | Some(Value::Null) => DiagnosisStatus::NoSession,
            Some(account) => match account["type"].as_str() {
                Some("apiKey") => DiagnosisStatus::ApiKeySession,
                Some("chatgpt")
                    if requires_auth
                        && account["planType"].as_str().is_some_and(valid_plan_type)
                        && account
                            .get("email")
                            .is_some_and(|value| value.is_string() || value.is_null()) =>
                {
                    DiagnosisStatus::ChatgptSession
                }
                Some("chatgpt") if !requires_auth => DiagnosisStatus::UnsupportedAccount,
                Some("amazonBedrock" | "gcp") => DiagnosisStatus::UnsupportedAccount,
                _ => return Err(DiagnosisStatus::IncompatibleProtocol),
            },
        };
        self.account_identity = if status == DiagnosisStatus::ChatgptSession {
            let account = &response["account"];
            Some(
                Sha256::digest(
                    serde_json::to_vec(
                        &json!({"email":account["email"], "planType":account["planType"]}),
                    )
                    .map_err(|_| DiagnosisStatus::IncompatibleProtocol)?,
                )
                .into(),
            )
        } else {
            None
        };
        self.quota_account = None;
        if status == DiagnosisStatus::ChatgptSession {
            let account = &response["account"];
            let identity_field = |key| account[key].as_str().filter(|value| !value.is_empty());
            let email = identity_field("email");
            let workspace = identity_field("workspaceName");
            if email.is_some() || workspace.is_some() {
                let identity = json!({"email": email, "workspaceName": workspace});
                let mut digest = Sha256::new();
                digest.update(b"gameartcraft/quota-account/v1\0");
                digest.update(identity.to_string());
                self.quota_account = Some(AccountScope::from_digest(digest.finalize().into()));
            }
        }
        self.account_plan = (status == DiagnosisStatus::ChatgptSession)
            .then(|| response["account"]["planType"].as_str().map(str::to_owned))
            .flatten();
        self.account_email = (status == DiagnosisStatus::ChatgptSession)
            .then(|| {
                response["account"]["email"]
                    .as_str()
                    .filter(|email| {
                        !email.is_empty()
                            && email.len() <= 320
                            && !email.chars().any(char::is_control)
                    })
                    .map(str::to_owned)
            })
            .flatten();
        Ok(if !requires_auth && status == DiagnosisStatus::NoSession {
            DiagnosisStatus::UnsupportedAccount
        } else {
            status
        })
    }

    async fn check(
        &mut self,
        experimental_api: bool,
    ) -> Result<(DiagnosisStatus, Option<bool>), DiagnosisStatus> {
        self.check_connection(false, experimental_api).await
    }

    async fn check_connection(
        &mut self,
        diagnostic: bool,
        experimental_api: bool,
    ) -> Result<(DiagnosisStatus, Option<bool>), DiagnosisStatus> {
        self.initialize(experimental_api).await?;
        let account = self.account().await?;
        if diagnostic {
            // Notifications preceding the correlated account/read response do
            // not invalidate that newer account snapshot. Observe changes after it.
            self.generation_notifications = Some(VecDeque::new());
        }
        let image_generation = match self
            .request("modelProvider/capabilities/read", json!({}))
            .await
        {
            Ok(capabilities) => {
                let image_generation = capabilities["imageGeneration"]
                    .as_bool()
                    .ok_or(DiagnosisStatus::IncompatibleProtocol)?;
                if !capabilities["webSearch"].is_boolean() {
                    return Err(DiagnosisStatus::IncompatibleProtocol);
                }
                // Older providers omit this optional hint. Its presence can
                // lower the verified limit, never open an unverified capacity.
                if let Some(limit) = capabilities.get("referenceLimit") {
                    let limit = limit
                        .as_u64()
                        .filter(|limit| *limit > 0)
                        .ok_or(DiagnosisStatus::IncompatibleProtocol)?;
                    self.reference_limit = Some(limit.min(REFERENCE_LIMIT as u64) as usize);
                }
                Some(image_generation)
            }
            Err(error) => match failure_status(error, DiagnosisStatus::AccountCheckFailed) {
                // The account read already succeeded. A transient capability
                // error is not evidence that account recovery is unavailable.
                DiagnosisStatus::AccountCheckFailed => None,
                status => return Err(status),
            },
        };
        if self
            .child
            .try_wait()
            .map_err(|_| DiagnosisStatus::ProcessExited)?
            .is_some()
        {
            return Err(DiagnosisStatus::ProcessExited);
        }
        Ok((account, image_generation))
    }
}

fn valid_plan_type(plan: &str) -> bool {
    matches!(
        plan,
        "free"
            | "go"
            | "plus"
            | "pro"
            | "prolite"
            | "promax"
            | "team"
            | "self_serve_business_prolite"
            | "self_serve_business_usage_based"
            | "business"
            | "ent26"
            | "hc_consumption"
            | "law"
            | "finserv"
            | "enterprise_cbp_automation"
            | "enterprise_cbp_usage_based"
            | "enterprise"
            | "edu"
            | "edu_plus"
            | "edu_pro"
            | "sci"
            | "sci_plus"
            | "unknown"
    )
}

fn failure_status(error: RpcFailure, fallback: DiagnosisStatus) -> DiagnosisStatus {
    match error {
        RpcFailure::Exited => DiagnosisStatus::ProcessExited,
        RpcFailure::Incompatible
        | RpcFailure::Rejected {
            code: -32601 | -32602,
            ..
        } => DiagnosisStatus::IncompatibleProtocol,
        RpcFailure::Rejected { expired: true, .. }
            if fallback == DiagnosisStatus::AccountCheckFailed =>
        {
            DiagnosisStatus::SessionExpired
        }
        _ => fallback,
    }
}

/// Diagnose the selected executable, or discover it without an interactive shell.
/// A successful result is a snapshot, never permission to submit a generation.
pub async fn diagnose(selected: Option<&Path>) -> Diagnosis {
    let mut result = Diagnosis {
        diagnostic_id: uuid::Uuid::new_v4(),
        can_sign_in: false,
        capability_check_failed: false,
        status: DiagnosisStatus::MissingExecutable,
        executable: discover(selected),
        version: None,
        image_generation_capability: None,
        image_tool_status: ImageToolStatus::Unknown,
        account_identity: None,
        quota_account: None,
        runtime: Some(RuntimeDetails {
            selected_executable: selected.is_some(),
            codex_home: None,
            account_email: None,
            account_plan: None,
        }),
        usage: None,
        observed_limit: None,
        image_tool_observed_at: None,
        reference_limit: None,
    };
    if let Some(path) = &result.executable {
        result.status = match version(path).await {
            Ok(version) => {
                result.version = version;
                match AppServer::start(path) {
                    Ok(mut server) => {
                        let mut status = match server.check_connection(true, false).await {
                            Ok((status, image_generation)) => {
                                result.account_identity = server.account_identity;
                                result.quota_account = server.quota_account.clone();
                                result.image_generation_capability = image_generation;
                                result.reference_limit = server.reference_limit;
                                result.capability_check_failed = image_generation.is_none();
                                if image_generation == Some(false) {
                                    result.image_tool_status = ImageToolStatus::Unavailable;
                                }
                                status
                            }
                            Err(status) => status,
                        };
                        let runtime = result.runtime.as_mut().unwrap();
                        runtime.codex_home = server.codex_home.clone();
                        if status == DiagnosisStatus::ChatgptSession {
                            runtime.account_email = server.account_email.clone();
                            runtime.account_plan = server.account_plan.clone();
                            // Optional read-only display metadata; a quota failure
                            // neither invalidates the session nor opens the job gate.
                            let response = timeout(
                                Duration::from_secs(3),
                                server.request("account/rateLimits/read", json!({})),
                            )
                            .await;
                            {
                                let notifications =
                                    server.generation_notifications.as_ref().unwrap();
                                if !notifications.iter().any(|message| {
                                    generation::account_changed(
                                        message,
                                        server.account_plan.as_deref(),
                                    )
                                }) {
                                    if let Ok(Ok(response)) = response {
                                        result.usage = rate_limits::windows(&response);
                                        result.observed_limit = rate_limits::read(&response, None);
                                    }
                                    for message in notifications {
                                        rate_limits::merge_update(
                                            &mut result.usage,
                                            &message["params"],
                                        );
                                        if let Some(
                                            reading @ crate::jobs::RateLimitReading::Exhausted {
                                                ..
                                            },
                                        ) = rate_limits::update(&message["params"], None)
                                        {
                                            result.observed_limit = Some(reading);
                                        }
                                    }
                                } else {
                                    runtime.account_email = None;
                                    runtime.account_plan = None;
                                    result.account_identity = None;
                                    result.quota_account = None;
                                    result.image_generation_capability = None;
                                    result.reference_limit = None;
                                    result.image_tool_status = ImageToolStatus::Unknown;
                                    status = DiagnosisStatus::AccountCheckFailed;
                                }
                            }
                        }
                        // Reap the short-lived diagnostic child before returning;
                        // kill_on_drop also covers a cancelled caller.
                        server.finish(result.diagnostic_id).await;
                        status
                    }
                    Err(status) => status,
                }
            }
            Err(status) => status,
        };
    }
    result.can_sign_in = result.status.can_sign_in();
    tracing::info!(
        diagnostic_id = %result.diagnostic_id,
        capability_check_failed = result.capability_check_failed,
        status = ?result.status,
        "Codex diagnostic finished"
    );
    result
}

/// Synchronous adapter for native worker-pool callers. All process I/O remains
/// in the core; neither Electron nor the binding owns an app-server process.
pub fn diagnose_blocking(selected: Option<&Path>) -> std::io::Result<Diagnosis> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?;
    Ok(runtime.block_on(diagnose(selected)))
}
