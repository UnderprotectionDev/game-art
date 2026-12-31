//! The effects the AI drew.
use super::{ProjectError, RecordLookup};
use crate::{projects::OwnedProject, vfx::INTENT};
use uuid::Uuid;

/// What a Job drew so far, oldest first.
pub(crate) fn vfx_result_ids(
    project: &OwnedProject,
    job_id: Uuid,
) -> Result<Vec<Uuid>, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let mut drawn: Vec<_> = records
        .all(&project.cancellation)?
        .iter()
        .filter(|record| {
            record.asset_id.is_none()
                && record.generation.as_ref().is_some_and(|ai| {
                    ai.job_id == job_id && ai.requested_settings.contains_key(INTENT)
                })
        })
        .map(|record| (record.created_at, record.result_id))
        .collect();
    drawn.sort_unstable();
    Ok(drawn.into_iter().map(|(_, result_id)| result_id).collect())
}
