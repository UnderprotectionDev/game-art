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

use gameartcraft_core::projects::{CreateProjectInput, Project, ProjectError, Projects};
use std::sync::Mutex;

fn projects() -> &'static Mutex<Projects> {
    static PROJECTS: OnceLock<Mutex<Projects>> = OnceLock::new();
    PROJECTS.get_or_init(|| Mutex::new(Projects::default()))
}

pub struct CreateProject {
    folder: PathBuf,
    input: CreateProjectInput,
}

impl Task for CreateProject {
    type Output = std::result::Result<Project, ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(projects()
            .lock()
            .map_err(|_| Error::from_reason("Project state unavailable"))?
            .create(&self.folder, &self.input.name))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Project result encoding failed"))
    }
}

#[napi]
pub fn create_project(folder: String, name: String) -> AsyncTask<CreateProject> {
    AsyncTask::new(CreateProject {
        folder: PathBuf::from(folder),
        input: CreateProjectInput { name },
    })
}

#[napi]
pub fn current_project() -> Result<String> {
    let projects = projects()
        .lock()
        .map_err(|_| Error::from_reason("Project state unavailable"))?;
    serde_json::to_string(&projects.current())
        .map_err(|_| Error::from_reason("Project state encoding failed"))
}

pub struct OpenProject {
    folder: PathBuf,
}

impl Task for OpenProject {
    type Output = std::result::Result<Project, ProjectError>;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(projects()
            .lock()
            .map_err(|_| Error::from_reason("Project state unavailable"))?
            .open(&self.folder))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<String> {
        serde_json::to_string(&output)
            .map_err(|_| Error::from_reason("Project result encoding failed"))
    }
}

#[napi]
pub fn open_project(folder: String) -> AsyncTask<OpenProject> {
    AsyncTask::new(OpenProject {
        folder: PathBuf::from(folder),
    })
}

#[napi]
pub fn close_project() -> Result<()> {
    projects()
        .lock()
        .map_err(|_| Error::from_reason("Project state unavailable"))?
        .close();
    Ok(())
}
