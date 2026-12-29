//! What a reviewer answers before a Candidate made from pictures with a
//! purpose can be approved.
use super::{JobReferences, ReferencePurpose};
use crate::{
    projects::{OwnedProject, ProjectError, Projects},
    storage::project_files::{self, RecordLookup},
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CheckAnswer {
    Yes,
    No,
}

/// One question: does the Candidate match this Reference for its purpose?
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReferenceCheck {
    pub purpose: ReferencePurpose,
    pub result_id: Uuid,
    pub answer: Option<CheckAnswer>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListChecksInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AnswerCheckInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    pub reference_result_id: Uuid,
    pub answer: CheckAnswer,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CheckError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The Candidate is missing, damaged or has no such question")]
    PictureUnavailable,
    #[error("Could not save the answer")]
    WriteFailed,
    #[error("Could not read the saved answers")]
    ReadFailed,
}

/// Compare each sent Character or Pose. If none was sent for a role,
/// compare the first picture kept for that role.
fn questions(references: &JobReferences) -> impl Iterator<Item = ReferenceCheck> {
    [ReferencePurpose::Character, ReferencePurpose::Pose]
        .into_iter()
        .flat_map(|purpose| {
            let sent = references
                .sent
                .iter()
                .filter(move |item| item.purpose == purpose);
            let kept = references.kept.iter().find(|item| item.purpose == purpose);
            let use_kept = sent.clone().next().is_none();
            sent.chain(kept.filter(|_| use_kept))
                .map(move |item| ReferenceCheck {
                    purpose,
                    result_id: item.result_id,
                    answer: None,
                })
        })
}

/// The questions of a result with the answers saved for its Source.
fn source_checks(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    result_id: Uuid,
) -> Result<(Uuid, Vec<ReferenceCheck>), CheckError> {
    let picked = project_files::picked_for_source(records, result_id, &project.cancellation)
        .map_err(|_| CheckError::PictureUnavailable)?;
    let mut checks: Vec<_> = picked.references.iter().flat_map(questions).collect();
    if !checks.is_empty() {
        let saved =
            project_files::read_reference_checks(&project.project.folder, picked.source_id)
                .map_err(|error| {
                    tracing::warn!(source_id = %picked.source_id, kind = ?error.kind(), "Reference answers unavailable");
                    CheckError::ReadFailed
                })?;
        for check in &mut checks {
            check.answer = saved
                .iter()
                .find(|saved| saved.purpose == check.purpose && saved.result_id == check.result_id)
                .and_then(|saved| saved.answer);
        }
    }
    Ok((picked.source_id, checks))
}

pub(crate) fn answered_checks(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    result_id: Uuid,
) -> Result<Vec<ReferenceCheck>, CheckError> {
    source_checks(project, records, result_id).map(|(_, checks)| checks)
}

pub(crate) fn checks_passed(checks: &[ReferenceCheck]) -> bool {
    checks
        .iter()
        .all(|check| check.answer == Some(CheckAnswer::Yes))
}

/// Leases the Project, so answers are read and saved without holding the lock
/// around `Projects`.
pub struct ProjectChecks(Arc<OwnedProject>);

pub fn prepare_checks(projects: &Projects, project_id: Uuid) -> Result<ProjectChecks, CheckError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(ProjectChecks)
        .ok_or(CheckError::ProjectRequired)
}

impl ProjectChecks {
    fn while_open<T>(&self, work: impl FnOnce() -> Result<T, CheckError>) -> Result<T, CheckError> {
        let result = work();
        if self.0.cancellation.is_cancelled() {
            return Err(CheckError::ProjectRequired);
        }
        result
    }

    pub fn list(&self, result_id: Uuid) -> Result<Vec<ReferenceCheck>, CheckError> {
        self.while_open(|| {
            let records = RecordLookup::disk(&self.0.project.folder);
            answered_checks(&self.0, &records, result_id)
        })
    }

    pub fn answer(&self, input: AnswerCheckInput) -> Result<Vec<ReferenceCheck>, CheckError> {
        self.while_open(|| {
            // An approval in progress reads the answers it was given.
            let _guard = self
                .0
                .approval
                .lock()
                .map_err(|_| CheckError::WriteFailed)?;
            let records = RecordLookup::disk(&self.0.project.folder);
            let (source_id, mut checks) = source_checks(&self.0, &records, input.result_id)?;
            let check = checks
                .iter_mut()
                .find(|check| check.purpose == input.purpose && check.result_id == input.reference_result_id)
                .ok_or(CheckError::PictureUnavailable)?;
            check.answer = Some(input.answer);
            project_files::save_reference_checks(&self.0, source_id, checks.clone()).map_err(
                |error| match error {
                    ProjectError::RecordInvalid => CheckError::ProjectRequired,
                    _ => CheckError::WriteFailed,
                },
            )?;
            tracing::info!(project_id = %input.project_id, result_id = %input.result_id, purpose = ?input.purpose, answer = ?input.answer, "Reference check answered");
            Ok(checks)
        })
    }
}
