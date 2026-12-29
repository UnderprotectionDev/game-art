//! The reviewer's answers about a Candidate's Reference images, one file per
//! Source. Results and their records stay unchanged.
use super::{library_notes, sync_directory};
use crate::{
    projects::{OwnedProject, ProjectError},
    references::ReferenceCheck,
};
use serde::{Deserialize, Serialize};
use std::{io, path::Path};
use uuid::Uuid;

const DIRECTORY: &str = "reference-checks";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Record {
    schema_version: u32,
    source_id: Uuid,
    checks: Vec<ReferenceCheck>,
}

/// The saved answers of this Source, or none before the first one.
pub(crate) fn read_reference_checks(
    folder: &Path,
    source_id: Uuid,
) -> io::Result<Vec<ReferenceCheck>> {
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false)? else {
        return Ok(vec![]);
    };
    match library_notes::read_note::<Record>(
        &directory.join(format!("{source_id}.json")),
        library_notes::MAX_BYTES,
    )? {
        Some(record) if record.schema_version == 1 && record.source_id == source_id => {
            Ok(record.checks)
        }
        Some(_) => Err(io::ErrorKind::InvalidData.into()),
        None => Ok(vec![]),
    }
}

pub(crate) fn save_reference_checks(
    project: &OwnedProject,
    source_id: Uuid,
    checks: Vec<ReferenceCheck>,
) -> Result<(), ProjectError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|_| ProjectError::WriteFailed)?
        .ok_or(ProjectError::WriteFailed)?;
    library_notes::write_note(
        project,
        &directory,
        source_id,
        &Record {
            schema_version: 1,
            source_id,
            checks,
        },
    )?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(%source_id, kind = ?error.kind(), "Reference check directory sync failed");
    }
    Ok(())
}
