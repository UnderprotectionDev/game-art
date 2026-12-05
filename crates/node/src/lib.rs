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
