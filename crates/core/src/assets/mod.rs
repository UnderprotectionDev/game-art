use crate::{
    projects::{Project, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Candidate {
    pub result_id: Uuid,
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub record_path: PathBuf,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub has_alpha: bool,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ImportPngInput {
    pub project_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ImportedSourceInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ImportError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Choose a PNG first")]
    FileRequired,
    #[error("Could not read the selected PNG")]
    FileUnreadable,
    #[error("The selected file is not a supported PNG")]
    InvalidPng,
    #[error("Could not copy the PNG into the project")]
    CopyFailed,
    #[error("The saved imported candidate is unavailable")]
    ArtifactUnavailable,
}

fn active(projects: &Projects, project_id: Uuid) -> Result<&Project, ImportError> {
    projects
        .current()
        .filter(|project| project.id == project_id)
        .ok_or(ImportError::ProjectRequired)
}

/// Import a single native-selected file into the actively owned Project.
pub fn import_png(
    projects: &Projects,
    input: ImportPngInput,
    path: &Path,
) -> Result<Candidate, ImportError> {
    let project = active(projects, input.project_id)?;
    let candidate = project_files::import_png(&project.folder, path)?;
    tracing::info!(project_id = %project.id, result_id = %candidate.result_id, source_id = %candidate.source_id, "PNG imported");
    Ok(candidate)
}

/// Imports are derived from portable project records, not the AI job journal.
pub fn list_imports(
    projects: &Projects,
    input: ImportPngInput,
) -> Result<Vec<Candidate>, ImportError> {
    let project = active(projects, input.project_id)?;
    project_files::list_imports(&project.folder).map_err(|_| ImportError::ArtifactUnavailable)
}

pub fn read_imported_source(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, ImportError> {
    let project = active(projects, input.project_id)?;
    project_files::read_imported_source(&project.folder, input.result_id)
        .map_err(|_| ImportError::ArtifactUnavailable)
}

pub fn imported_source_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, ImportError> {
    let project = active(projects, input.project_id)?;
    project_files::imported_source_preview(&project.folder, input.result_id)
        .map_err(|_| ImportError::ArtifactUnavailable)
}
