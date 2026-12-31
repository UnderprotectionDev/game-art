//! The effects the AI drew.
use super::{
    MAX_PNG_BYTES, ProjectError, RecordLookup, png_hash, project_file, read_bounded, record_error,
};
use crate::{projects::OwnedProject, vfx::VfxIntent};
use serde::Deserialize;
use uuid::Uuid;

/// Where a request's effect intent is kept in the record's settings.
pub(super) const INTENT: &str = "vfx";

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

/// Stand-in: the request slice reads the generated effect.
pub(crate) struct VfxAnswer {
    pub intent: VfxIntent,
    pub size: u32,
    pub source: Vec<u8>,
}

pub(crate) fn vfx_answer(
    project: &OwnedProject,
    job_id: Uuid,
    result_id: Uuid,
) -> Result<VfxAnswer, ProjectError> {
    let folder = &project.project.folder;
    let record = RecordLookup::disk(folder)
        .index(Some(&project.cancellation))?
        .get(result_id)?;
    let ai = record
        .generation
        .as_ref()
        .filter(|ai| ai.job_id == job_id)
        .ok_or(ProjectError::RecordInvalid)?;
    let intent = ai
        .requested_settings
        .get(INTENT)
        .ok_or(ProjectError::RecordInvalid)?;
    let source = read_bounded(&project_file(folder, &record.source_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    if png_hash(&source) != record.source_sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(VfxAnswer {
        intent: VfxIntent::deserialize(intent).map_err(record_error)?,
        size: record.target_size.ok_or(ProjectError::RecordInvalid)?.width,
        source,
    })
}
