//! One portable file per Reference Set. It names saved pictures, never copies
//! them.
use super::{library_notes, read_bounded, sync_directory};
use crate::{
    projects::{OwnedProject, ProjectError},
    references::{
        MAX_ITEMS, ReferencePurpose, ReferenceSetError, SetPicture, distinct_pictures, valid_name,
    },
    vfx::VfxPartRole,
};
use serde::{Deserialize, Serialize};
use std::{fs, io, path::Path};
use uuid::Uuid;

const DIRECTORY: &str = "reference-sets";
// A version 1 set contains at most 64 small items and one 80-unit name.
const MAX_SET_BYTES: u64 = 64 * 1024;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct StoredItem {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<VfxPartRole>,
    pub source_id: Uuid,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct StoredSet {
    pub id: Uuid,
    pub name: String,
    pub items: Vec<StoredItem>,
}

impl StoredSet {
    pub fn picks(&self) -> impl Iterator<Item = SetPicture> {
        self.items.iter().map(|item| SetPicture {
            result_id: item.result_id,
            purpose: item.purpose,
            expected_sha256: None,
            part: item.part,
        })
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WriteRecord<'a> {
    schema_version: u32,
    set: &'a StoredSet,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ReadRecord {
    schema_version: u32,
    set: StoredSet,
}

fn read(path: &Path, id: Uuid) -> io::Result<Option<StoredSet>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    }
    let bytes = read_bounded(path, MAX_SET_BYTES)?;
    let record: ReadRecord = serde_json::from_slice(&bytes)?;
    let set = record.set;
    if record.schema_version != 1
        || set.id != id
        || id.is_nil()
        || !valid_name(&set.name)
        || set.items.len() > MAX_ITEMS
        || !distinct_pictures(set.items.iter().map(|item| item.result_id))
        || set.items.iter().any(|item| {
            item.result_id.is_nil()
                || item.source_id.is_nil()
                || item.width == 0
                || item.height == 0
                || item.sha256.len() != 64
                || !item
                    .sha256
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
        })
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(Some(set))
}

pub(crate) fn get_reference_set(
    folder: &Path,
    id: Uuid,
    editing: bool,
) -> Result<Option<StoredSet>, ReferenceSetError> {
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false).map_err(|_| {
        if editing {
            ReferenceSetError::ReadFailed
        } else {
            ReferenceSetError::WriteFailed
        }
    })?
    else {
        return Ok(None);
    };
    read(&directory.join(format!("{id}.json")), id).map_err(|_| {
        if editing {
            ReferenceSetError::ReadFailed
        } else {
            ReferenceSetError::ActionConflict
        }
    })
}

pub(crate) fn list_reference_sets(
    folder: &Path,
) -> Result<(Vec<StoredSet>, Vec<Uuid>), ReferenceSetError> {
    let mut sets = Vec::new();
    let mut damaged = Vec::new();
    let read_error = |_| ReferenceSetError::ReadFailed;
    let Some(directory) = library_notes::directory(folder, DIRECTORY, false).map_err(read_error)?
    else {
        return Ok((sets, damaged));
    };
    for entry in fs::read_dir(directory).map_err(read_error)? {
        let path = entry.map_err(read_error)?.path();
        let Some(id) = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .and_then(|stem| Uuid::parse_str(stem).ok())
        else {
            continue;
        };
        if path.file_name().and_then(|name| name.to_str()) != Some(&format!("{id}.json")) {
            continue;
        }
        match read(&path, id) {
            Ok(Some(set)) => sets.push(set),
            Ok(None) => {}
            Err(error) => {
                tracing::warn!(set_id = %id, kind = ?error.kind(), "Reference Set unavailable");
                damaged.push(id);
            }
        }
    }
    sets.sort_by(|a, b| a.name.cmp(&b.name).then(a.id.cmp(&b.id)));
    damaged.sort_unstable();
    Ok((sets, damaged))
}

fn closed_or_failed(error: ProjectError) -> ReferenceSetError {
    match error {
        ProjectError::RecordInvalid => ReferenceSetError::ProjectRequired,
        _ => ReferenceSetError::WriteFailed,
    }
}

fn synced(directory: &Path, id: Uuid) {
    if let Err(error) = sync_directory(directory) {
        tracing::warn!(set_id = %id, kind = ?error.kind(), "Reference Set directory sync failed");
    }
}

pub(crate) fn save_reference_set(
    project: &OwnedProject,
    set: &StoredSet,
) -> Result<(), ReferenceSetError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|_| ReferenceSetError::WriteFailed)?
        .ok_or(ReferenceSetError::WriteFailed)?;
    library_notes::write_note(
        project,
        &directory,
        set.id,
        &WriteRecord {
            schema_version: 1,
            set,
        },
    )
    .map_err(closed_or_failed)?;
    synced(&directory, set.id);
    Ok(())
}

pub(crate) fn delete_reference_set(
    project: &OwnedProject,
    id: Uuid,
) -> Result<(), ReferenceSetError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, false)
        .map_err(|_| ReferenceSetError::WriteFailed)?
        .ok_or(ReferenceSetError::RecordNotFound)?;
    let target = directory.join(format!("{id}.json"));
    if read(&target, id)
        .map_err(|_| ReferenceSetError::ReadFailed)?
        .is_none()
    {
        return Err(ReferenceSetError::RecordNotFound);
    }
    project
        .commit_publication(|| Ok(fs::remove_file(&target)))
        .map_err(closed_or_failed)?
        .map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                ReferenceSetError::RecordNotFound
            } else {
                ReferenceSetError::WriteFailed
            }
        })?;
    synced(&directory, id);
    Ok(())
}
