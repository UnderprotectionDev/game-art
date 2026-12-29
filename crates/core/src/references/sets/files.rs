use super::{MAX_ITEMS, ReferenceSetError, valid_name};
use crate::{
    projects::{OwnedProject, ProjectError},
    references::{PickedReference, ReferencePurpose, are_distinct},
    storage::project_files::{read_bounded, sync_directory},
};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    io::Write,
    path::{Path, PathBuf},
};
use uuid::Uuid;

// A version 1 set contains at most 64 small items and one 80-unit name.
const MAX_SET_BYTES: u64 = 64 * 1024;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct StoredItem {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    pub source_id: Uuid,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct StoredSet {
    pub id: Uuid,
    pub name: String,
    pub items: Vec<StoredItem>,
}

impl StoredSet {
    pub fn picks(&self) -> impl Iterator<Item = PickedReference> {
        self.items.iter().map(|item| PickedReference {
            result_id: item.result_id,
            purpose: item.purpose,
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

fn directory(folder: &Path, create: bool) -> io::Result<Option<PathBuf>> {
    let directory = folder.join("reference-sets");
    if create {
        match fs::create_dir(&directory) {
            Ok(()) => sync_directory(folder)?,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    match fs::symlink_metadata(&directory) {
        Ok(metadata) if metadata.is_dir() => Ok(Some(directory)),
        Ok(_) => Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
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
    let picks: Vec<_> = set.picks().collect();
    if record.schema_version != 1
        || set.id != id
        || id.is_nil()
        || !valid_name(&set.name)
        || set.items.len() > MAX_ITEMS
        || !are_distinct(&picks)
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

pub(super) fn get(
    folder: &Path,
    id: Uuid,
    editing: bool,
) -> Result<Option<StoredSet>, ReferenceSetError> {
    let Some(directory) = directory(folder, false).map_err(|_| {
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

pub(super) fn list(folder: &Path) -> Result<(Vec<StoredSet>, Vec<Uuid>), ReferenceSetError> {
    let mut sets = Vec::new();
    let mut damaged = Vec::new();
    let read_error = |_| ReferenceSetError::ReadFailed;
    let Some(directory) = directory(folder, false).map_err(read_error)? else {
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

fn publish(
    project: &OwnedProject,
    directory: &Path,
    id: Uuid,
    commit: impl FnOnce() -> io::Result<()>,
    io_error: impl FnOnce(io::Error) -> ReferenceSetError,
) -> Result<(), ReferenceSetError> {
    project
        .commit_publication(|| Ok(commit()))
        .map_err(|error| match error {
            ProjectError::RecordInvalid => ReferenceSetError::ProjectRequired,
            _ => ReferenceSetError::WriteFailed,
        })?
        .map_err(io_error)?;
    if let Err(error) = sync_directory(directory) {
        tracing::warn!(set_id = %id, kind = ?error.kind(), "Reference Set directory sync failed");
    }
    Ok(())
}

pub(super) fn save(
    project: &OwnedProject,
    set: &StoredSet,
    replace: bool,
) -> Result<(), ReferenceSetError> {
    let folder = &project.project.folder;
    let write_error = |_| ReferenceSetError::WriteFailed;
    let directory = directory(folder, true)
        .map_err(write_error)?
        .ok_or(ReferenceSetError::WriteFailed)?;
    let target = directory.join(format!("{}.json", set.id));
    let bytes = serde_json::to_vec_pretty(&WriteRecord {
        schema_version: 1,
        set,
    })
    .map_err(|_| ReferenceSetError::WriteFailed)?;
    if bytes.len() as u64 > MAX_SET_BYTES {
        return Err(ReferenceSetError::WriteFailed);
    }
    let stage = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&stage)
        .map_err(write_error)?;
    let result = (|| {
        file.write_all(&bytes).map_err(write_error)?;
        file.sync_all().map_err(write_error)?;
        if replace {
            match fs::symlink_metadata(&target) {
                Ok(metadata) if metadata.is_file() => {}
                Err(error) if error.kind() == io::ErrorKind::NotFound => {
                    return Err(ReferenceSetError::RecordNotFound);
                }
                _ => return Err(ReferenceSetError::WriteFailed),
            }
        }
        publish(
            project,
            &directory,
            set.id,
            || {
                if replace {
                    fs::rename(&stage, &target)
                } else {
                    fs::hard_link(&stage, &target)
                }
            },
            |error| {
                if !replace && error.kind() == io::ErrorKind::AlreadyExists {
                    ReferenceSetError::ActionConflict
                } else {
                    ReferenceSetError::WriteFailed
                }
            },
        )
    })();
    drop(file);
    if let Err(error) = fs::remove_file(stage)
        && error.kind() != io::ErrorKind::NotFound
    {
        tracing::warn!(kind = ?error.kind(), "Reference Set staging cleanup failed");
    }
    result
}

pub(super) fn delete(project: &OwnedProject, id: Uuid) -> Result<(), ReferenceSetError> {
    let directory = directory(&project.project.folder, false)
        .map_err(|_| ReferenceSetError::WriteFailed)?
        .ok_or(ReferenceSetError::RecordNotFound)?;
    let target = directory.join(format!("{id}.json"));
    if read(&target, id)
        .map_err(|_| ReferenceSetError::ReadFailed)?
        .is_none()
    {
        return Err(ReferenceSetError::RecordNotFound);
    }
    publish(
        project,
        &directory,
        id,
        || fs::remove_file(&target),
        |error| {
            if error.kind() == io::ErrorKind::NotFound {
                ReferenceSetError::RecordNotFound
            } else {
                ReferenceSetError::WriteFailed
            }
        },
    )
}
