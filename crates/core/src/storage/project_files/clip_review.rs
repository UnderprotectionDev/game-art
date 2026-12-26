use super::{library_notes, sync_directory};
use crate::{
    animations::ClipReviewState,
    projects::{OwnedProject, ProjectError},
};
use serde::{Deserialize, Serialize};
use std::{io, path::Path};
use uuid::Uuid;

const DIRECTORY: &str = "clip-reviews";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Record {
    schema_version: u32,
    result_id: Uuid,
    state: ClipReviewState,
}

pub(crate) fn read_clip_review(folder: &Path, result_id: Uuid) -> io::Result<ClipReviewState> {
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false)? else {
        return Ok(ClipReviewState::default());
    };
    match library_notes::read_note::<Record>(&directory.join(format!("{result_id}.json")))? {
        Some(record) if record.schema_version == 1 && record.result_id == result_id => {
            Ok(record.state)
        }
        Some(_) => Err(io::ErrorKind::InvalidData.into()),
        None => Ok(ClipReviewState::default()),
    }
}

pub(crate) fn save_clip_review(
    project: &OwnedProject,
    result_id: Uuid,
    state: ClipReviewState,
) -> Result<(), ProjectError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|_| ProjectError::WriteFailed)?
        .ok_or(ProjectError::WriteFailed)?;
    library_notes::write_note(
        project,
        &directory,
        result_id,
        &Record {
            schema_version: 1,
            result_id,
            state,
        },
    )?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(%result_id, kind = ?error.kind(), "Clip review directory sync failed");
    }
    Ok(())
}
