use super::{library_notes, sync_directory};
use crate::{
    projects::{OwnedProject, ProjectError},
    ui_kits::NineSliceSettings,
};
use serde::{Deserialize, Serialize};
use std::{io, path::Path};
use uuid::Uuid;

pub(super) const DIRECTORY: &str = "nine-slice";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Record {
    schema_version: u32,
    revision_id: Uuid,
    settings: NineSliceSettings,
}

pub(crate) fn read_nine_slice(
    folder: &Path,
    revision_id: Uuid,
) -> io::Result<Option<NineSliceSettings>> {
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false)? else {
        return Ok(None);
    };
    match library_notes::read_note::<Record>(
        &directory.join(format!("{revision_id}.json")),
        library_notes::MAX_BYTES,
    )? {
        Some(record) if record.schema_version == 1 && record.revision_id == revision_id => {
            Ok(Some(record.settings))
        }
        Some(_) => Err(io::ErrorKind::InvalidData.into()),
        None => Ok(None),
    }
}

pub(crate) fn save_nine_slice(
    project: &OwnedProject,
    revisions: impl IntoIterator<Item = Uuid>,
    settings: NineSliceSettings,
) -> Result<(), ProjectError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|_| ProjectError::WriteFailed)?
        .ok_or(ProjectError::WriteFailed)?;
    let result = revisions.into_iter().try_for_each(|revision_id| {
        library_notes::write_note(
            project,
            &directory,
            revision_id,
            &Record {
                schema_version: 1,
                revision_id,
                settings,
            },
        )
    });
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(kind = ?error.kind(), "Nine-slice directory sync failed");
    }
    result
}
