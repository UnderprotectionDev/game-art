use super::{library_notes, sync_directory};
use crate::{
    animations::{ClipRendering, ClipReviewState},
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

/// The saved review, or none while nobody has edited the clip yet.
pub(crate) fn read_clip_review(
    folder: &Path,
    result_id: Uuid,
) -> io::Result<(Option<ClipReviewState>, ClipRendering)> {
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false)? else {
        return Ok((None, ClipRendering::SolidPixels));
    };
    match library_notes::read_note::<Record>(
        &directory.join(format!("{result_id}.json")),
        library_notes::MAX_BYTES,
    )? {
        Some(record) if record.result_id == result_id => {
            // Saved reviews pin the rendering used for both the sheet and approvals.
            let rendering = match record.schema_version {
                1 => ClipRendering::BaselineOnly,
                2 => ClipRendering::FixedRoot,
                3 => ClipRendering::SolidPixels,
                _ => return Err(io::ErrorKind::InvalidData.into()),
            };
            Ok((Some(record.state), rendering))
        }
        Some(_) => Err(io::ErrorKind::InvalidData.into()),
        None => Ok((None, ClipRendering::SolidPixels)),
    }
}

pub(crate) fn save_clip_review(
    project: &OwnedProject,
    result_id: Uuid,
    state: ClipReviewState,
    rendering: ClipRendering,
) -> Result<(), ProjectError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|_| ProjectError::WriteFailed)?
        .ok_or(ProjectError::WriteFailed)?;
    library_notes::write_note(
        project,
        &directory,
        result_id,
        &Record {
            schema_version: match rendering {
                ClipRendering::BaselineOnly => 1,
                ClipRendering::FixedRoot => 2,
                ClipRendering::SolidPixels => 3,
            },
            result_id,
            state,
        },
    )?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(%result_id, kind = ?error.kind(), "Clip review directory sync failed");
    }
    Ok(())
}
