//! Deliveries of several files to a Godot project: one record for each, and the
//! bytes of every file a delivery writes or replaces.
use super::{
    MAX_JSON_BYTES, MAX_PNG_BYTES,
    clip_edits::{ClipWriteError, commit},
    library_notes::{directory, write_note_by},
    png_hash, read_bounded, sync_directory,
};
use crate::{
    animations::clip_editor::WriteFailure,
    exports::{
        GodotCheck, GodotDeliveryFile, GodotDeliveryStatus, GodotFileFailure, GodotFileState,
        GodotTargetError,
    },
    projects::OwnedProject,
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{
    fmt::Debug,
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use time::OffsetDateTime;
use uuid::Uuid;

const FILES: &str = "files";
pub(crate) const GODOT_RECORD_VERSION: u32 = 1;

/// The hashes of one file's bytes before and after its delivery.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct GodotFileBytes {
    pub(crate) before: Option<String>,
    pub(crate) after: String,
    /// We put a file there that did not read back as `after`.
    pub(crate) unconfirmed: bool,
}

/// The paths a delivery keeps for itself: the pictures, then the resource or
/// manifest that names them. It may write only some of the pictures.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct GodotFileNames {
    /// Inside the delivery folder. Empty for the delivery folder itself.
    pub(crate) folder: String,
    pub(crate) pictures: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) theme: Option<String>,
    pub(crate) resource: String,
}

impl GodotFileNames {
    /// One picture and its resource, straight in the delivery folder.
    pub(crate) fn pair(picture: &str, resource: &str) -> Self {
        Self {
            folder: String::new(),
            pictures: vec![picture.to_owned()],
            theme: None,
            resource: resource.to_owned(),
        }
    }

    pub(crate) fn iter(&self) -> impl Iterator<Item = &String> {
        self.pictures
            .iter()
            .chain(&self.theme)
            .chain([&self.resource])
    }

    /// Their paths inside the delivery folder.
    pub(crate) fn paths(&self) -> impl Iterator<Item = String> {
        self.iter().map(|name| format!("{}/{name}", self.folder))
    }

    /// The names become paths that are written and removed.
    fn valid(&self, resource_extension: &str) -> bool {
        let plain = |stem: &str| {
            stem.bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
        };
        let named = |name: &str, extension: &str| {
            name.strip_suffix(extension)
                .is_some_and(|stem| !stem.is_empty() && plain(stem))
        };
        plain(&self.folder)
            && self.pictures.iter().all(|name| named(name, ".png"))
            && self
                .theme
                .as_ref()
                .is_none_or(|name| named(name, ".tres") && *name != self.resource)
            && named(&self.resource, resource_extension)
    }
}

/// The record of one delivery as it is saved. Each kind keeps its own form on
/// the disk; the two views give the shared steps the fields they work on.
///
/// `schemaVersion` and `projectId` must stay the first two fields: they
/// identify interrupted staging.
pub(crate) trait GodotRecord: Clone + Serialize + DeserializeOwned {
    const DIRECTORY: &'static str;
    /// Of the file that names the pictures.
    const RESOURCE_EXTENSION: &'static str = ".tres";
    type Delivery;
    type Error: From<GodotTargetError> + From<GodotFileFailure> + Copy + Debug;

    fn names(&self) -> GodotFileNames;
    fn view(&self) -> GodotRecordView<'_>;
    fn change(&mut self) -> GodotRecordChange<'_, Self::Error>;
    fn into_delivery(self) -> Self::Delivery;
}

/// A record that also keeps what the user saw in Godot.
pub(crate) trait GodotCheckedRecord: GodotRecord {
    type CheckResults;

    fn check(&mut self) -> &mut Option<GodotCheck<Self::CheckResults>>;
}

pub(crate) struct GodotRecordView<'a> {
    pub(crate) schema_version: u32,
    pub(crate) project_id: Uuid,
    pub(crate) sequence: u64,
    pub(crate) asset_id: Uuid,
    /// The Godot project the files belong to.
    pub(crate) root: &'a Path,
    pub(crate) delivery_id: Uuid,
    pub(crate) replaces: Option<Uuid>,
    pub(crate) status: GodotDeliveryStatus,
    /// Whether the delivery made the folder that `names` puts its files in.
    pub(crate) made_folder: bool,
    /// The files it writes, in that order: pictures first, the resource last,
    /// so the resource never names a picture that is not there yet.
    pub(crate) files: Vec<GodotRecordFile<'a>>,
}

pub(crate) struct GodotRecordFile<'a> {
    pub(crate) name: &'a str,
    pub(crate) state: GodotFileState,
    pub(crate) bytes: &'a GodotFileBytes,
}

impl<'a> GodotRecordFile<'a> {
    pub(crate) fn of(file: &'a GodotDeliveryFile, bytes: &'a GodotFileBytes) -> Self {
        Self {
            name: &file.name,
            state: file.state,
            bytes,
        }
    }
}

pub(crate) struct GodotRecordChange<'a, Error> {
    pub(crate) sequence: &'a mut u64,
    pub(crate) root: &'a mut PathBuf,
    pub(crate) status: &'a mut GodotDeliveryStatus,
    pub(crate) updated_at: &'a mut OffsetDateTime,
    pub(crate) failure: &'a mut Option<Error>,
    /// None where the files go straight in the delivery folder.
    pub(crate) made_folder: Option<&'a mut bool>,
    /// In the order of `GodotRecordView::files`.
    pub(crate) files: Vec<(&'a mut GodotFileState, &'a mut GodotFileBytes)>,
}

/// Whether closing the Project may still refuse a record.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum RecordOf {
    /// Nothing in the Godot project changed, so a closed Project refuses it.
    Plan,
    /// A file was published. Its record follows under the lease still held.
    Publication,
}

fn valid<R: GodotRecord>(record: &R, project_id: Uuid, id: Uuid) -> bool {
    let names = record.names();
    let record = record.view();
    let hash = |hash: &String| hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit());
    record.schema_version == GODOT_RECORD_VERSION
        && record.project_id == project_id
        && record.delivery_id == id
        && record.root.is_absolute()
        && names.valid(R::RESOURCE_EXTENSION)
        && record
            .files
            .split_last()
            .is_some_and(|(resource, pictures)| {
                let pictures = match pictures.split_last() {
                    Some((theme, pictures)) if names.theme.as_deref() == Some(theme.name) => {
                        pictures
                    }
                    _ => pictures,
                };
                resource.name == names.resource
                    && pictures
                        .iter()
                        .all(|file| names.pictures.iter().any(|name| name == file.name))
            })
        && record
            .files
            .iter()
            .all(|file| hash(&file.bytes.after) && file.bytes.before.as_ref().is_none_or(hash))
}

fn unreadable(error: io::Error) -> GodotFileFailure {
    tracing::warn!(kind = ?error.kind(), "Godot delivery record unavailable");
    GodotFileFailure::HistoryUnreadable
}

fn unwritable(error: impl Into<ClipWriteError>) -> GodotFileFailure {
    match error.into() {
        ClipWriteError::Io(error) if WriteFailure::from(&error) == WriteFailure::DiskFull => {
            tracing::warn!("No space for the Godot delivery record");
            GodotFileFailure::DiskFull
        }
        ClipWriteError::Io(error) => unreadable(error),
        ClipWriteError::Closed => GodotFileFailure::HistoryUnreadable,
    }
}

/// Every delivery, newest first. One that cannot be read might still be open,
/// so it stops the others too.
pub(crate) fn read_godot_records<R: GodotRecord>(
    project: &OwnedProject,
) -> Result<Vec<R>, GodotFileFailure> {
    let read = || -> io::Result<Vec<R>> {
        let mut records = Vec::new();
        let Some(directory) = directory(&project.project.folder, R::DIRECTORY, false)? else {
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
            let record: R = serde_json::from_slice(&read_bounded(&path, MAX_JSON_BYTES)?)?;
            if !valid(&record, project.project.id, id) {
                return Err(io::ErrorKind::InvalidData.into());
            }
            records.push(record);
        }
        records.sort_unstable_by_key(|record: &R| std::cmp::Reverse(record.view().sequence));
        Ok(records)
    };
    read().map_err(unreadable)
}

pub(crate) fn save_godot_record<R: GodotRecord>(
    project: &OwnedProject,
    record: &R,
    of: RecordOf,
) -> Result<(), GodotFileFailure> {
    let directory = directory(&project.project.folder, R::DIRECTORY, true)
        .and_then(|directory| directory.ok_or_else(|| io::ErrorKind::NotFound.into()))
        .map_err(unwritable)?;
    let id = record.view().delivery_id;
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
pub(crate) fn keep_godot_file<R: GodotRecord>(
    project: &OwnedProject,
    bytes: &[u8],
    extension: &str,
) -> Result<String, GodotFileFailure> {
    keep_file(project, R::DIRECTORY, bytes, extension).map_err(unwritable)
}

fn keep_file(
    project: &OwnedProject,
    records: &str,
    bytes: &[u8],
    extension: &str,
) -> io::Result<String> {
    let missing = || io::Error::from(io::ErrorKind::NotFound);
    let records = directory(&project.project.folder, records, true)?.ok_or_else(missing)?;
    let files = directory(&records, FILES, true)?.ok_or_else(missing)?;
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

pub(crate) fn kept_godot_file<R: GodotRecord>(
    project: &OwnedProject,
    sha256: &str,
    extension: &str,
) -> Result<Vec<u8>, GodotFileFailure> {
    let files = project.project.folder.join(R::DIRECTORY).join(FILES);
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
            Err(GodotFileFailure::DiskFull)
        );
        assert_eq!(
            save(io::ErrorKind::PermissionDenied),
            Err(GodotFileFailure::HistoryUnreadable)
        );
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 0);
    }
}
