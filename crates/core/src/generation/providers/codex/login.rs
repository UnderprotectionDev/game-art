//! Codex owns browser authentication, callback handling and credential storage.
use super::{AppServer, DiagnosisStatus, discover, version};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex, mpsc},
    time::Duration,
};
use tokio::time::timeout;
use tokio_util::sync::CancellationToken;

const LOGIN_TIMEOUT: Duration = Duration::from_secs(10 * 60);

#[derive(Clone, Copy, Default, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum LoginStatus {
    #[default]
    Idle,
    Pending,
    Completed,
    Cancelled,
    Failed,
}

// The URL is private to the native/worker/main system boundary. Never pass it
// to the renderer or include it in diagnostics or Debug output.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginStart {
    pub status: LoginStatus,
    pub auth_url: Option<String>,
}

#[derive(Default)]
struct State {
    status: LoginStatus,
    cancellation: CancellationToken,
}

/// Single active login per core worker. The provider process survives the start
/// response, and terminal state is retained for reconnecting renderer clients.
#[derive(Default)]
pub struct Login {
    state: Arc<Mutex<State>>,
}

impl Login {
    pub fn status(&self) -> LoginStatus {
        self.state.lock().unwrap().status
    }

    pub fn start(&self, selected: Option<&Path>) -> LoginStart {
        let mut state = self.state.lock().unwrap();
        if state.status == LoginStatus::Pending {
            return LoginStart {
                status: state.status,
                auth_url: None,
            };
        }
        state.status = LoginStatus::Pending;
        state.cancellation = CancellationToken::new();
        let cancellation = state.cancellation.clone();
        drop(state);
        let selected = selected.map(Path::to_owned);
        let shared = Arc::clone(&self.state);
        let (ready, receiver) = mpsc::sync_channel(1);
        if std::thread::Builder::new()
            .name("codex-login".into())
            .spawn(move || {
                let login_attempt_id = uuid::Uuid::new_v4();
                let result = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .map(|runtime| {
                        runtime.block_on(run(
                            selected,
                            cancellation,
                            ready.clone(),
                            login_attempt_id,
                        ))
                    })
                    .unwrap_or(LoginStatus::Failed);
                tracing::info!(
                    %login_attempt_id,
                    status = ?result,
                    "Codex login finished"
                );
                shared.lock().unwrap().status = result;
            })
            .is_err()
        {
            self.state.lock().unwrap().status = LoginStatus::Failed;
        }
        match receiver.recv() {
            Ok(auth_url) => LoginStart {
                status: LoginStatus::Pending,
                auth_url: Some(auth_url),
            },
            Err(_) => LoginStart {
                status: self.status(),
                auth_url: None,
            },
        }
    }

    pub fn cancel(&self) -> LoginStatus {
        let state = self.state.lock().unwrap();
        if state.status == LoginStatus::Pending {
            state.cancellation.cancel();
        }
        state.status
    }
}

impl Drop for Login {
    fn drop(&mut self) {
        self.cancel();
    }
}

async fn run(
    selected: Option<PathBuf>,
    cancellation: CancellationToken,
    ready: mpsc::SyncSender<String>,
    login_attempt_id: uuid::Uuid,
) -> LoginStatus {
    let Some(path) = discover(selected.as_deref()) else {
        return LoginStatus::Failed;
    };
    if version(&path).await.is_err() {
        return LoginStatus::Failed;
    }
    let Ok(mut server) = AppServer::start(&path) else {
        return LoginStatus::Failed;
    };
    let result = lifecycle(&mut server, cancellation, ready).await;
    server.finish(login_attempt_id).await;
    result
}

async fn lifecycle(
    server: &mut AppServer,
    cancellation: CancellationToken,
    ready: mpsc::SyncSender<String>,
) -> LoginStatus {
    if server.initialize(false).await.is_err() {
        return LoginStatus::Failed;
    }
    match server.account().await {
        Ok(status) | Err(status) if status.can_sign_in() => {}
        _ => return LoginStatus::Failed,
    }
    if cancellation.is_cancelled() {
        return LoginStatus::Cancelled;
    }
    let Ok(response) = server
        .request("account/login/start", json!({"type":"chatgpt"}))
        .await
    else {
        return LoginStatus::Failed;
    };
    if response["type"] != "chatgpt" {
        return LoginStatus::Failed;
    }
    let Some(login_id) = response["loginId"]
        .as_str()
        .filter(|id| !id.is_empty() && id.len() <= 256)
    else {
        return LoginStatus::Failed;
    };
    let Some(url) = response["authUrl"].as_str().filter(|url| {
        url.starts_with("https://auth.openai.com/oauth/authorize?")
            && url.len() <= 8192
            && !url.chars().any(char::is_control)
    }) else {
        cancel_provider(server, login_id).await;
        return LoginStatus::Failed;
    };
    if cancellation.is_cancelled() {
        return cancel_provider(server, login_id).await;
    }
    if ready.send(url.to_owned()).is_err() {
        cancel_provider(server, login_id).await;
        return LoginStatus::Failed;
    }
    drop(ready);
    let completion = tokio::select! {
        biased;
        _ = cancellation.cancelled() => None,
        result = timeout(LOGIN_TIMEOUT, wait_completion(server, login_id)) => Some(result),
    };
    match completion {
        None => cancel_provider(server, login_id).await,
        Some(Ok(Ok(true))) => {
            if matches!(server.account().await, Ok(DiagnosisStatus::ChatgptSession)) {
                LoginStatus::Completed
            } else {
                LoginStatus::Failed
            }
        }
        Some(Err(_)) => {
            cancel_provider(server, login_id).await;
            LoginStatus::Failed
        }
        _ => LoginStatus::Failed,
    }
}

async fn cancel_provider(server: &mut AppServer, login_id: &str) -> LoginStatus {
    match server
        .request("account/login/cancel", json!({"loginId":login_id}))
        .await
    {
        Ok(response) if response["status"] == "canceled" => LoginStatus::Cancelled,
        _ => LoginStatus::Failed,
    }
}

async fn wait_completion(
    server: &mut AppServer,
    login_id: &str,
) -> Result<bool, super::RpcFailure> {
    loop {
        let notification = match server.login_notifications.pop_front() {
            Some(notification) => notification,
            None => server.read_message().await?,
        };
        if notification.get("id").is_some() || !notification["method"].is_string() {
            return Err(super::RpcFailure::Incompatible);
        }
        if notification["method"] == "account/login/completed"
            && notification["params"]["loginId"] == login_id
        {
            return notification["params"]["success"]
                .as_bool()
                .ok_or(super::RpcFailure::Incompatible);
        }
    }
}
