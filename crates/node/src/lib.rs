use napi_derive::napi;

#[napi]
pub fn core_version() -> String {
    gameartcraft_core::version().to_owned()
}

use gameartcraft_core::generation::providers::codex::{Diagnosis, diagnose_blocking};
use napi::{Env, Error, Result, Task, bindgen_prelude::AsyncTask};
use std::path::PathBuf;

pub struct DiagnoseCodex {
    executable: Option<PathBuf>,
}

impl Task for DiagnoseCodex {
    type Output = Diagnosis;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        diagnose_blocking(self.executable.as_deref())
            .map_err(|_| Error::from_reason("Codex diagnostic runtime unavailable"))
    }

    fn resolve(&mut self, _env: Env, output: Diagnosis) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Codex diagnostic encoding failed"))
    }
}

#[napi]
pub fn diagnose_codex(executable: Option<String>) -> AsyncTask<DiagnoseCodex> {
    AsyncTask::new(DiagnoseCodex {
        executable: executable.map(PathBuf::from),
    })
}

use gameartcraft_core::generation::providers::codex::login::{Login, LoginStart};
use std::sync::OnceLock;

fn login() -> &'static Login {
    static LOGIN: OnceLock<Login> = OnceLock::new();
    LOGIN.get_or_init(Login::default)
}

pub struct StartCodexLogin {
    executable: Option<PathBuf>,
}

impl Task for StartCodexLogin {
    type Output = LoginStart;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(login().start(self.executable.as_deref()))
    }

    fn resolve(&mut self, _env: Env, output: LoginStart) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Codex sign-in encoding failed"))
    }
}

#[napi]
pub fn start_codex_login(executable: Option<String>) -> AsyncTask<StartCodexLogin> {
    AsyncTask::new(StartCodexLogin {
        executable: executable.map(PathBuf::from),
    })
}

#[napi]
pub fn codex_login_status() -> Result<String> {
    serde_json::to_string(&login().status())
        .map_err(|_| Error::from_reason("Codex sign-in status unavailable"))
}

#[napi]
pub fn cancel_codex_login() -> Result<String> {
    serde_json::to_string(&login().cancel())
        .map_err(|_| Error::from_reason("Codex sign-in cancellation unavailable"))
}

/// The trusted Main process supplies the OS application log directory.
#[napi]
pub fn initialize_logging(directory: String) -> Result<()> {
    gameartcraft_core::diagnostics::initialize(std::path::Path::new(&directory))
        .map_err(|_| Error::from_reason("Core logging unavailable"))
}
