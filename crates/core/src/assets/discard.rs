use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::Arc};
use uuid::Uuid;

pub const MAX_DISCARDED_RESULTS: usize = 500;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiscardCandidatesInput {
    pub project_id: Uuid,
    /// The selected result and the earlier steps that go with it.
    pub result_ids: Vec<Uuid>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RestoreDiscardedInput {
    pub project_id: Uuid,
    pub discard_id: Uuid,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiscardedCandidates {
    pub discard_id: Uuid,
    pub removed: Vec<Uuid>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RestoredCandidates {
    pub restored: Vec<Uuid>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DiscardError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("A selected result is not saved in this project")]
    ArtifactUnavailable,
    #[error("An AI Candidate belongs to its Job")]
    JobResult,
    #[error("An approved Revision uses this result")]
    ApprovedUse,
    #[error("Another saved result was made from this one")]
    InUse,
    #[error("Could not move the result")]
    WriteFailed,
    #[error("The removed results cannot be restored")]
    RestoreUnavailable,
    #[error("An image is missing or damaged. Put the original file back and retry Undo.")]
    RestoreMediaUnavailable,
    #[error("Restore the result it was made from first")]
    RestoreBlocked,
}

pub struct DiscardOperation {
    project: Arc<OwnedProject>,
    result_ids: Vec<Uuid>,
}

fn active(projects: &Projects, project_id: Uuid) -> Result<Arc<OwnedProject>, DiscardError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .ok_or(DiscardError::ProjectRequired)
}

pub fn prepare_discard(
    projects: &Projects,
    input: DiscardCandidatesInput,
) -> Result<DiscardOperation, DiscardError> {
    let project = active(projects, input.project_id)?;
    let distinct: HashSet<_> = input.result_ids.iter().collect();
    if distinct.is_empty()
        || distinct.len() != input.result_ids.len()
        || distinct.len() > MAX_DISCARDED_RESULTS
    {
        return Err(DiscardError::ArtifactUnavailable);
    }
    Ok(DiscardOperation {
        project,
        result_ids: input.result_ids,
    })
}

/// Take unapproved imports and local results out of the Project. Their files
/// stay in the project's `trash` folder until they are restored.
pub fn discard_candidates(
    projects: &Projects,
    input: DiscardCandidatesInput,
) -> Result<DiscardedCandidates, DiscardError> {
    prepare_discard(projects, input)?.run()
}

impl DiscardOperation {
    pub fn run(self) -> Result<DiscardedCandidates, DiscardError> {
        // An approval reads its Candidate and publishes later. Hold it off so
        // it cannot lose that Candidate in between.
        let _guard = self
            .project
            .approval
            .lock()
            .map_err(|_| DiscardError::WriteFailed)?;
        let project_id = self.project.project.id;
        if self.project.cancellation.is_cancelled() {
            return Err(DiscardError::ProjectRequired);
        }
        let results = self.result_ids.len();
        match project_files::discard_results(&self.project, &self.result_ids) {
            Ok(discard_id) => {
                tracing::info!(%project_id, %discard_id, results, "Candidates removed");
                Ok(DiscardedCandidates {
                    discard_id,
                    removed: self.result_ids,
                })
            }
            Err(error) => {
                tracing::warn!(%project_id, results, ?error, "Candidate removal failed");
                Err(error)
            }
        }
    }
}

pub struct RestoreOperation {
    project: Arc<OwnedProject>,
    discard_id: Uuid,
}

pub fn prepare_restore(
    projects: &Projects,
    input: RestoreDiscardedInput,
) -> Result<RestoreOperation, DiscardError> {
    Ok(RestoreOperation {
        project: active(projects, input.project_id)?,
        discard_id: input.discard_id,
    })
}

/// Undo one removal.
pub fn restore_discarded(
    projects: &Projects,
    input: RestoreDiscardedInput,
) -> Result<RestoredCandidates, DiscardError> {
    prepare_restore(projects, input)?.run()
}

impl RestoreOperation {
    pub fn run(self) -> Result<RestoredCandidates, DiscardError> {
        let _guard = self
            .project
            .approval
            .lock()
            .map_err(|_| DiscardError::WriteFailed)?;
        let project_id = self.project.project.id;
        let discard_id = self.discard_id;
        if self.project.cancellation.is_cancelled() {
            return Err(DiscardError::ProjectRequired);
        }
        project_files::restore_discarded(&self.project, discard_id)
            .map(|restored| RestoredCandidates { restored })
            .inspect(|output| {
                tracing::info!(%project_id, %discard_id, results = output.restored.len(), "Candidates restored");
            })
            .inspect_err(|error| {
                tracing::warn!(%project_id, %discard_id, ?error, "Candidate restore failed");
            })
    }
}
