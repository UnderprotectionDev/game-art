//! Deliveries of clips to a Godot project: one record for each, and the bytes
//! of every file a delivery writes or replaces.
use super::{
    MAX_JSON_BYTES, MAX_PNG_BYTES,
    clip_edits::{ClipWriteError, commit},
    library_notes::{directory, write_note_by},
    png_hash, read_bounded, sync_directory,
};
use crate::{
    animations::clip_editor::{Point, WriteFailure},
    exports::{GodotClipDelivery, GodotClipFailure, GodotClipFrame},
    projects::OwnedProject,
};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

const DIRECTORY: &str = "godot-clips";
const FILES: &str = "files";
const SCHEMA_VERSION: u32 = 1;

/// The hashes of one file's bytes before and after its delivery.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct GodotClipBytes {
    pub(crate) before: Option<String>,
    pub(crate) after: String,
    /// We put a file there that did not read back as `after`.
    pub(crate) unconfirmed: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct GodotClipRecord {
    // The first two fields identify interrupted staging; keep their order.
    schema_version: u32,
    project_id: Uuid,
    pub(crate) sequence: u64,
    pub(crate) asset_id: Uuid,
    /// The Godot project the files belong to.
    pub(crate) root: PathBuf,
    /// Twice the pivot less the cell size, so a redelivery with another cell
    /// size keeps the feet where the scene has them.
    pub(crate) anchor: Point,
    pub(crate) picture: GodotClipBytes,
    pub(crate) animation: GodotClipBytes,
    /// The delivered frames with the durations of their Revision. The delivery
    /// may hold others that were kept from Godot.
    pub(crate) approved: Vec<GodotClipFrame>,
    pub(crate) delivery: GodotClipDelivery,
}

/// Whether closing the Project may still refuse a record.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum RecordOf {
    /// Nothing in the Godot project changed, so a closed Project refuses it.
    Plan,
    /// A file was published. Its record follows under the lease still held.
    Publication,
}

impl GodotClipRecord {
    pub(crate) fn new(
        project_id: Uuid,
        asset_id: Uuid,
        root: PathBuf,
        anchor: Point,
        [picture, animation]: [GodotClipBytes; 2],
        approved: Vec<GodotClipFrame>,
        delivery: GodotClipDelivery,
    ) -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            project_id,
            sequence: 0,
            asset_id,
            root,
            anchor,
            picture,
            animation,
            approved,
            delivery,
        }
    }

    fn valid(&self, project_id: Uuid, id: Uuid) -> bool {
        let hash = |hash: &String| hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit());
        let bytes =
            |bytes: &GodotClipBytes| hash(&bytes.after) && bytes.before.as_ref().is_none_or(hash);
        // The names become paths that are written and removed.
        let names = |name: &str, extension: &str| {
            name.strip_suffix(extension).is_some_and(|stem| {
                !stem.is_empty()
                    && stem
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
            })
        };
        self.schema_version == SCHEMA_VERSION
            && self.project_id == project_id
            && self.delivery.delivery_id == id
            && self.root.is_absolute()
            && bytes(&self.picture)
            && bytes(&self.animation)
            && names(&self.delivery.picture.name, ".png")
            && names(&self.delivery.animation.name, ".tres")
    }
}

fn unreadable(error: io::Error) -> GodotClipFailure {
    tracing::warn!(kind = ?error.kind(), "Godot clip record unavailable");
    GodotClipFailure::HistoryUnreadable
}

fn unwritable(error: impl Into<ClipWriteError>) -> GodotClipFailure {
    match error.into() {
        ClipWriteError::Io(error) if WriteFailure::from(&error) == WriteFailure::DiskFull => {
            tracing::warn!("No space for the Godot clip record");
            GodotClipFailure::DiskFull
        }
        ClipWriteError::Io(error) => unreadable(error),
        ClipWriteError::Closed => GodotClipFailure::HistoryUnreadable,
    }
}

/// Every delivery, newest first. One that cannot be read might still be open,
/// so it stops the others too.
pub(crate) fn read_godot_clips(
    project: &OwnedProject,
) -> Result<Vec<GodotClipRecord>, GodotClipFailure> {
    let read = || -> io::Result<Vec<GodotClipRecord>> {
        let mut records = Vec::new();
        let Some(directory) = directory(&project.project.folder, DIRECTORY, false)? else {
            return Ok(records);
        };
        for entry in fs::read_dir(directory)? {
            let path = entry?.path();
            let id = path
                .extension()
                .filter(|extension| *extension == "json")
                .and_then(|_| path.file_stem()?.to_str()?.parse().ok());
            let Some(id) = id else { continue };
            if !fs::symlink_metadata(&path)?.is_file() {
                return Err(io::ErrorKind::InvalidData.into());
            }
            let record: GodotClipRecord =
                serde_json::from_slice(&read_bounded(&path, MAX_JSON_BYTES)?)?;
            if !record.valid(project.project.id, id) {
                return Err(io::ErrorKind::InvalidData.into());
            }
            records.push(record);
        }
        records.sort_unstable_by_key(|record| std::cmp::Reverse(record.sequence));
        Ok(records)
    };
    read().map_err(unreadable)
}

pub(crate) fn save_godot_clip(
    project: &OwnedProject,
    record: &GodotClipRecord,
    of: RecordOf,
) -> Result<(), GodotClipFailure> {
    let directory = directory(&project.project.folder, DIRECTORY, true)
        .and_then(|directory| directory.ok_or_else(|| io::ErrorKind::NotFound.into()))
        .map_err(unwritable)?;
    let id = record.delivery.delivery_id;
    write_note_by(&directory, id, record, |rename| match of {
        RecordOf::Plan => commit(project, rename),
        RecordOf::Publication => Ok(rename()?),
    })
    .map_err(unwritable)?;
    sync_directory(&directory).map_err(unwritable)
}

fn file_path(files: &Path, sha256: &str, extension: &str) -> PathBuf {
    files.join(format!("{sha256}.{extension}"))
}

fn read_file(path: &Path, sha256: &str) -> io::Result<Vec<u8>> {
    if !fs::symlink_metadata(path)?.is_file() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let bytes = read_bounded(path, MAX_PNG_BYTES)?;
    if png_hash(&bytes) == sha256 {
        Ok(bytes)
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

/// Keeps these bytes under their hash and never removes them. A write that
/// was cut short fails the hash check and is written again.
pub(crate) fn keep_godot_file(
    project: &OwnedProject,
    bytes: &[u8],
    extension: &str,
) -> Result<String, GodotClipFailure> {
    keep_file(project, bytes, extension).map_err(unwritable)
}

fn keep_file(project: &OwnedProject, bytes: &[u8], extension: &str) -> io::Result<String> {
    let missing = || io::Error::from(io::ErrorKind::NotFound);
    let clips = directory(&project.project.folder, DIRECTORY, true)?.ok_or_else(missing)?;
    let files = directory(&clips, FILES, true)?.ok_or_else(missing)?;
    let sha256 = png_hash(bytes);
    let path = file_path(&files, &sha256, extension);
    if read_file(&path, &sha256).is_err() {
        if fs::symlink_metadata(&path).is_ok_and(|metadata| !metadata.is_file()) {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let mut file = fs::File::create(&path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        sync_directory(&files)?;
        read_file(&path, &sha256)?;
    }
    Ok(sha256)
}

pub(crate) fn kept_godot_file(
    project: &OwnedProject,
    sha256: &str,
    extension: &str,
) -> Result<Vec<u8>, GodotClipFailure> {
    let files = project.project.folder.join(DIRECTORY).join(FILES);
    read_file(&file_path(&files, sha256, extension), sha256).map_err(unreadable)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_full_disk_is_told_apart_from_a_record_that_cannot_be_written() {
        let folder = tempfile::tempdir().unwrap();
        let save = |kind: io::ErrorKind| {
            write_note_by(folder.path(), Uuid::nil(), &"record", |_| {
                Err(io::Error::from(kind).into())
            })
            .map_err(unwritable)
        };
        assert_eq!(
            save(io::ErrorKind::StorageFull),
            Err(GodotClipFailure::DiskFull)
        );
        assert_eq!(
            save(io::ErrorKind::PermissionDenied),
            Err(GodotClipFailure::HistoryUnreadable)
        );
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 0);
    }
}
