use crate::{
    ActionId,
    editing::valid_pixel_grid_target,
    generation::{ArtType, TargetSize},
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    sync::Arc,
};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
/// Portable image-result metadata, independent of approval state.
pub struct ResultMetadata {
    pub result_id: Uuid,
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub record_path: PathBuf,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub has_alpha: bool,
}

pub type Candidate = ResultMetadata;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectAssetsInput {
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
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Choose a PNG first")]
    FileRequired,
    #[error("Could not read the selected PNG")]
    FileUnreadable,
    #[error("The selected file is not a supported PNG")]
    InvalidPng,
    #[error("The selected PNG exceeds the image size limit")]
    PngTooLarge,
    #[error("This PNG is too large for Pixel art. Choose HD or use a smaller PNG.")]
    PixelArtSourceTooLarge,
    #[error("This PNG has no visible pixels.")]
    PngNoVisiblePixels,
    #[error("Selected PNG changed after preview")]
    FileChanged,
    #[error("Could not copy the PNG into the project")]
    CopyFailed,
    #[error("The saved imported candidate is unavailable")]
    ArtifactUnavailable,
    #[error("Choose a Target Size from 1 to 128 pixels for Pixel art")]
    InvalidTarget,
}

fn active(projects: &Projects, project_id: Uuid) -> Result<Arc<OwnedProject>, ImportError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .ok_or(ImportError::ProjectRequired)
}

/// A user-visible failure must have a matching log record. Only identities
/// and the error code are logged, never paths or image content.
fn log_failure(
    project_id: Uuid,
    result_id: Option<Uuid>,
    operation: &'static str,
    error: ImportError,
) {
    tracing::warn!(%project_id, ?result_id, operation, ?error, "Imported asset operation failed");
}

/// Import a single native-selected file into the actively owned Project.
pub fn import_png(
    projects: &Projects,
    input: ProjectAssetsInput,
    path: &Path,
) -> Result<Candidate, ImportError> {
    prepare_import(
        projects,
        ConfirmImportInput {
            project_id: input.project_id,
            art_type: None,
            target_size: None,
        },
        path.to_path_buf(),
        None,
    )?
    .run(ActionId::new())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportMetadata {
    pub width: u32,
    pub height: u32,
    pub byte_length: u64,
    pub pixel_art_eligible: bool,
    pub sha256: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sprite_size: Option<TargetSize>,
    /// The newest import of these exact bytes, if this Project has one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub existing: Option<ExistingImport>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExistingImport {
    pub result: Candidate,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
}

#[derive(Debug)]
pub struct ImportInspection {
    pub metadata: ImportMetadata,
    pub preview: Vec<u8>,
}

pub fn inspect_import_png(
    projects: &Projects,
    input: ProjectAssetsInput,
    path: &Path,
) -> Result<ImportInspection, ImportError> {
    prepare_import_inspection(projects, input)?.run(path)
}

pub struct ImportInspectionOperation(Arc<OwnedProject>);

pub fn prepare_import_inspection(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<ImportInspectionOperation, ImportError> {
    active(projects, input.project_id)
        .map(ImportInspectionOperation)
        .inspect_err(|&error| log_failure(input.project_id, None, "inspect", error))
}

impl ImportInspectionOperation {
    pub fn run(self, path: &Path) -> Result<ImportInspection, ImportError> {
        let project = &self.0.project;
        project_files::inspect_import_png(&project.folder, path)
            .inspect_err(|&error| log_failure(project.id, None, "inspect", error))
    }
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConfirmImportInput {
    pub project_id: Uuid,
    #[serde(default)]
    pub art_type: Option<ArtType>,
    /// A Pixel art sprite size other than the source's own size.
    #[serde(default)]
    pub target_size: Option<TargetSize>,
}

pub fn import_confirmed_png(
    projects: &Projects,
    input: ConfirmImportInput,
    path: &Path,
    expected_hash: &str,
) -> Result<Candidate, ImportError> {
    prepare_import(
        projects,
        input,
        path.to_path_buf(),
        Some(expected_hash.to_owned()),
    )?
    .run(ActionId::new())
}

pub struct ImportOperation {
    project: Arc<OwnedProject>,
    path: PathBuf,
    expected_hash: Option<String>,
    art_type: Option<ArtType>,
    target_size: Option<TargetSize>,
}

pub fn prepare_import(
    projects: &Projects,
    input: ConfirmImportInput,
    path: PathBuf,
    expected_hash: Option<String>,
) -> Result<ImportOperation, ImportError> {
    let project = active(projects, input.project_id)
        .inspect_err(|&error| log_failure(input.project_id, None, "import", error))?;
    if input.target_size.is_some_and(|target| {
        input.art_type != Some(ArtType::PixelArt) || !valid_pixel_grid_target(target)
    }) {
        log_failure(input.project_id, None, "import", ImportError::InvalidTarget);
        return Err(ImportError::InvalidTarget);
    }
    Ok(ImportOperation {
        project,
        path,
        expected_hash,
        art_type: input.art_type,
        target_size: input.target_size,
    })
}

impl ImportOperation {
    pub fn run(self, action_id: ActionId) -> Result<Candidate, ImportError> {
        let project_id = self.project.project.id;
        let candidate = if self.project.cancellation.is_cancelled() {
            Err(ImportError::ProjectRequired)
        } else {
            project_files::import_png(
                &self.project,
                &self.path,
                self.expected_hash.as_deref(),
                self.art_type,
                self.target_size,
                action_id,
            )
        }
        .inspect_err(|&error| log_failure(project_id, None, "import", error))?;
        tracing::info!(%project_id, result_id = %candidate.result_id, source_id = %candidate.source_id, "PNG imported");
        Ok(candidate)
    }
}

pub struct ImportList {
    project: Arc<OwnedProject>,
}

pub fn prepare_import_list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<ImportList, ImportError> {
    let project = active(projects, input.project_id)
        .inspect_err(|&error| log_failure(input.project_id, None, "list", error))?;
    Ok(ImportList { project })
}

/// Imports are derived from portable project records, not the AI job journal.
pub fn list_imports(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<Candidate>, ImportError> {
    prepare_import_list(projects, input)?.run()
}

impl ImportList {
    pub fn run(self) -> Result<Vec<Candidate>, ImportError> {
        let project = &self.project.project;
        let cancellation = &self.project.cancellation;
        let result = if cancellation.is_cancelled() {
            Err(ImportError::ProjectRequired)
        } else {
            let result = project_files::list_imports(&project.folder);
            if cancellation.is_cancelled() {
                Err(ImportError::ProjectRequired)
            } else {
                result.map_err(|_| ImportError::ArtifactUnavailable)
            }
        };
        result.inspect_err(|&error| log_failure(project.id, None, "list", error))
    }
}

pub fn imported_source_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, ImportError> {
    prepare_imported_source_preview(projects, input)?.run()
}

pub struct ImportedSourcePreviewOperation {
    project: Arc<OwnedProject>,
    result_id: Uuid,
}

pub fn prepare_imported_source_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<ImportedSourcePreviewOperation, ImportError> {
    active(projects, input.project_id)
        .map(|project| ImportedSourcePreviewOperation {
            project,
            result_id: input.result_id,
        })
        .inspect_err(|&error| {
            log_failure(input.project_id, Some(input.result_id), "preview", error)
        })
}

impl ImportedSourcePreviewOperation {
    pub fn run(self) -> Result<Vec<u8>, ImportError> {
        let project = &self.project.project;
        project_files::imported_source_preview(&project.folder, self.result_id)
            .map_err(|_| ImportError::ArtifactUnavailable)
            .inspect_err(|&error| log_failure(project.id, Some(self.result_id), "preview", error))
    }
}

mod approval;
pub use approval::*;

mod discard;
pub use discard::*;

mod lifecycle;
pub(crate) use approval::{
    ApprovalCommitError, LocalInput, LocalInputStep, LocalOperation, PreparationFacts,
    RevisionContent, commit_approval,
};
pub(crate) use lifecycle::{
    KnownApprovals, ResultLineage, UsableApprovals, consumed_candidates, mark_active_revisions,
    untrusted_assets, usable_approvals,
};
