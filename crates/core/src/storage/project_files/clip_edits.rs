//! The working edit of each clip: everything the user changed since the last
//! approval, with its undo history. One file per clip, replaced as a whole.
use super::{MAX_JSON_BYTES, library_notes, read_bounded, sync_directory};
use crate::{
    animations::clip_editor::{WorkingEdit, WriteFailure},
    projects::OwnedProject,
};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

const DIRECTORY: &str = "clip-edits";
const SCHEMA_VERSION: u32 = 1;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Record<Edit> {
    schema_version: u32,
    clip_id: Uuid,
    edit: Edit,
}

#[derive(Debug)]
pub(crate) enum ClipWriteError {
    /// The Project was closed before the write became visible.
    Closed,
    Io(io::Error),
}

impl From<io::Error> for ClipWriteError {
    fn from(error: io::Error) -> Self {
        Self::Io(error)
    }
}

impl From<&io::Error> for WriteFailure {
    fn from(error: &io::Error) -> Self {
        if super::is_storage_full(error) {
            Self::DiskFull
        } else {
            Self::WriteFailed
        }
    }
}

/// The folder clips of this kind are saved in. Anything else under its name
/// holds no clips, and only blocks writing.
pub(super) fn existing_directory(folder: &Path, name: &str) -> io::Result<Option<PathBuf>> {
    match library_notes::directory(folder, name, false) {
        Err(error) if error.kind() == io::ErrorKind::InvalidData => {
            tracing::warn!(name, "Clip folder is blocked by a file");
            Ok(None)
        }
        directory => directory,
    }
}

/// The folder of one saved result, when it has one.
pub(super) fn result_directory(
    folder: &Path,
    name: &str,
    result_id: Uuid,
) -> io::Result<Option<PathBuf>> {
    Ok(existing_directory(folder, name)?
        .map(|directory| directory.join(result_id.to_string()))
        .filter(|directory| fs::symlink_metadata(directory).is_ok_and(|entry| entry.is_dir())))
}

pub(super) fn writable_directory(folder: &Path, name: &str) -> io::Result<PathBuf> {
    library_notes::directory(folder, name, true)?.ok_or_else(|| io::ErrorKind::NotFound.into())
}

/// Runs the write that makes a clip file visible, unless the Project closed.
pub(super) fn commit<T>(
    project: &OwnedProject,
    write: impl FnOnce() -> io::Result<T>,
) -> Result<T, ClipWriteError> {
    project
        .commit_publication(|| Ok(write()))
        .map_err(|_| ClipWriteError::Closed)?
        .map_err(ClipWriteError::Io)
}

fn read_record(path: &Path, clip_id: Uuid) -> io::Result<Option<WorkingEdit>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    }
    let record: Record<WorkingEdit> = serde_json::from_slice(&read_bounded(path, MAX_JSON_BYTES)?)?;
    if record.schema_version != SCHEMA_VERSION || record.clip_id != clip_id {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(Some(record.edit))
}

/// The saved working edit. A damaged or newer file is an error.
pub(crate) fn read_clip_edit(folder: &Path, clip_id: Uuid) -> io::Result<Option<WorkingEdit>> {
    existing_directory(folder, DIRECTORY)?.map_or(Ok(None), |directory| {
        read_record(&directory.join(format!("{clip_id}.json")), clip_id)
    })
}

pub(crate) fn save_clip_edit(
    project: &OwnedProject,
    clip_id: Uuid,
    edit: &WorkingEdit,
) -> Result<(), ClipWriteError> {
    let bytes = serde_json::to_vec(&Record {
        schema_version: SCHEMA_VERSION,
        clip_id,
        edit,
    })
    .map_err(io::Error::from)?;
    if bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(io::Error::from(io::ErrorKind::InvalidData).into());
    }
    let directory = writable_directory(&project.project.folder, DIRECTORY)?;
    let target = directory.join(format!("{clip_id}.json"));
    // A file that cannot be read is never replaced.
    read_record(&target, clip_id)?;
    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let written = fs::File::create_new(&staging)
        .and_then(|mut file| file.write_all(&bytes).and_then(|()| file.sync_all()))
        .map_err(ClipWriteError::Io)
        .and_then(|()| commit(project, || fs::rename(&staging, &target)));
    if written.is_err() {
        let _ = fs::remove_file(staging);
    }
    written?;
    synced(&directory, clip_id);
    Ok(())
}

/// Removes the working edit an approval has just published.
pub(crate) fn clear_clip_edit(project: &OwnedProject, clip_id: Uuid) -> Result<(), ClipWriteError> {
    let Some(directory) = existing_directory(&project.project.folder, DIRECTORY)? else {
        return Ok(());
    };
    let path = directory.join(format!("{clip_id}.json"));
    if read_record(&path, clip_id)?.is_some() {
        commit(project, || fs::remove_file(path))?;
        synced(&directory, clip_id);
    }
    Ok(())
}

fn synced(directory: &Path, clip_id: Uuid) {
    if let Err(error) = sync_directory(directory) {
        tracing::warn!(%clip_id, kind = ?error.kind(), "Clip edit directory sync failed");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_full_disk_is_told_apart_from_other_write_failures() {
        let full = [
            io::Error::from(io::ErrorKind::StorageFull),
            io::Error::from(io::ErrorKind::QuotaExceeded),
            #[cfg(windows)]
            io::Error::from_raw_os_error(112),
            #[cfg(windows)]
            io::Error::from_raw_os_error(39),
        ];
        for error in &full {
            assert_eq!(WriteFailure::from(error), WriteFailure::DiskFull);
        }
        let denied = io::Error::from(io::ErrorKind::PermissionDenied);
        assert_eq!(WriteFailure::from(&denied), WriteFailure::WriteFailed);
    }
}
