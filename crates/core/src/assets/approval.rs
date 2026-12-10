use super::Candidate;
use crate::{
    editing::{self, ApplyPixelGridInput, GridPreviewMetadata, PixelGridError, PixelGridOperation},
    jobs::Preparation,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PreparedApproval {
    pub request: ApplyPixelGridInput,
    pub metadata: GridPreviewMetadata,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApprovalInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub expected_sha256: String,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub prepared: Option<PreparedApproval>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Approval {
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    pub candidate_result_id: Uuid,
    pub revision: Candidate,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ApprovalError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The selected Candidate is unavailable or invalid")]
    ArtifactUnavailable,
    #[error("The prepared preview changed; review it again")]
    StalePreview,
    #[error("A target-size preview is required")]
    PreparationRequired,
    #[error("The Candidate has already been approved")]
    AlreadyApproved,
    #[error("Could not save the approved Revision")]
    WriteFailed,
}

pub struct ApprovalOperation {
    project: Arc<OwnedProject>,
    input: ApprovalInput,
    grid: Option<PixelGridOperation>,
}

pub fn prepare_approval(
    projects: &Projects,
    input: ApprovalInput,
) -> Result<ApprovalOperation, ApprovalError> {
    let project = projects
        .lease()
        .filter(|p| p.project.id == input.project_id)
        .ok_or(ApprovalError::ProjectRequired)?;
    let grid = input
        .prepared
        .as_ref()
        .map(|prepared| {
            if prepared.request.project_id != input.project_id
                || prepared.request.result_id != input.result_id
            {
                return Err(ApprovalError::StalePreview);
            }
            editing::prepare_pixel_grid(projects, prepared.request).map_err(grid_error)
        })
        .transpose()?;
    Ok(ApprovalOperation {
        project,
        input,
        grid,
    })
}

fn grid_error(error: PixelGridError) -> ApprovalError {
    match error {
        PixelGridError::ProjectRequired => ApprovalError::ProjectRequired,
        PixelGridError::ArtifactUnavailable => ApprovalError::ArtifactUnavailable,
        _ => ApprovalError::StalePreview,
    }
}

pub fn approve(projects: &Projects, input: ApprovalInput) -> Result<Approval, ApprovalError> {
    prepare_approval(projects, input)?.run()
}

impl ApprovalOperation {
    pub fn run(self) -> Result<Approval, ApprovalError> {
        let project_id = self.input.project_id;
        let result_id = self.input.result_id;
        let result = self.save();
        match &result {
            Ok(approval) => {
                tracing::info!(%project_id, %result_id, asset_id = %approval.asset_id, revision_id = %approval.revision_id, "Candidate approved")
            }
            Err(error) => {
                tracing::warn!(%project_id, %result_id, ?error, "Candidate approval failed")
            }
        }
        result
    }

    fn save(self) -> Result<Approval, ApprovalError> {
        // Single project owner can have concurrent native tasks. Serialize
        // approval check + commit so repeat requests cannot create duplicates.
        let _guard = self
            .project
            .approval
            .lock()
            .map_err(|_| ApprovalError::WriteFailed)?;
        if self.project.cancellation.is_cancelled() {
            return Err(ApprovalError::ProjectRequired);
        }
        let preview = self
            .grid
            .map(PixelGridOperation::preview)
            .transpose()
            .map_err(grid_error)?;
        if let Some(preview) = &preview
            && self.input.prepared.as_ref().map(|p| &p.metadata) != Some(&preview.metadata)
        {
            return Err(ApprovalError::StalePreview);
        }
        let folder = &self.project.project.folder;
        let selected = project_files::load_approval_candidate(
            folder,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| ApprovalError::ArtifactUnavailable)?;
        if selected.approved()
            || selected.identity().sha256 != self.input.expected_sha256
            || selected.preparation().is_some_and(Preparation::incomplete)
        {
            return Err(ApprovalError::ArtifactUnavailable);
        }
        if preview.is_none() && selected.is_generated_pixel_art() {
            return Err(ApprovalError::PreparationRequired);
        }
        let content = project_files::prepare_approval_content(folder, selected, preview)?;
        // Repeated confirmation or a lost response returns the previous
        // identity only for the same exact reviewed content and recipe.
        if let Some(existing) = project_files::existing_approval(folder, &content)
            .map_err(|_| ApprovalError::ArtifactUnavailable)?
        {
            return if existing.same_content {
                Ok(existing.approval)
            } else {
                Err(ApprovalError::AlreadyApproved)
            };
        }
        if self.project.cancellation.is_cancelled() {
            return Err(ApprovalError::ProjectRequired);
        }
        project_files::publish_approved_revision(folder, content, Uuid::new_v4(), Uuid::new_v4())
            .map_err(|_| ApprovalError::WriteFailed)
    }
}
