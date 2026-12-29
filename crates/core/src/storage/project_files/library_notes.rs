//! Small portable notes about results: a changed Asset name and the
//! Candidates the user set aside. Saved results and Revisions stay unchanged.
use super::{
    clip_edits::{ClipWriteError, commit},
    read_bounded, sync_directory,
};
use crate::{
    assets::valid_asset_name,
    characters::ViewRejection,
    projects::{OwnedProject, ProjectError},
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{
    collections::HashMap,
    fs, io,
    io::Write,
    path::{Path, PathBuf},
};
use uuid::Uuid;

const ASSET_NAMES: &str = "asset-names";
const SET_ASIDE: &str = "set-aside";
pub(super) const MAX_BYTES: u64 = 8 * 1024;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct NameRecord {
    schema_version: u32,
    asset_id: Uuid,
    name: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SetAsideRecord {
    schema_version: u32,
    result_id: Uuid,
    /// Why a character view was rejected.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    rejection: Option<ViewRejection>,
}

pub(super) fn directory(folder: &Path, name: &str, create: bool) -> io::Result<Option<PathBuf>> {
    let directory = folder.join(name);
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

/// A missing note is `None`. A damaged or newer note is an error, so a save
/// never replaces it.
pub(super) fn read_note<T: DeserializeOwned>(path: &Path, max_bytes: u64) -> io::Result<Option<T>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    }
    Ok(Some(serde_json::from_slice(&read_bounded(
        path, max_bytes,
    )?)?))
}

pub(super) fn write_note(
    project: &OwnedProject,
    directory: &Path,
    id: Uuid,
    note: &impl Serialize,
) -> Result<(), ProjectError> {
    write_note_by(directory, id, note, |rename| commit(project, rename)).map_err(
        |error| match error {
            ClipWriteError::Closed => ProjectError::RecordInvalid,
            ClipWriteError::Io(_) => ProjectError::WriteFailed,
        },
    )
}

/// Writes a note whose rename `publish` orders against closing the Project.
pub(super) fn write_note_by(
    directory: &Path,
    id: Uuid,
    note: &impl Serialize,
    publish: impl FnOnce(&dyn Fn() -> io::Result<()>) -> Result<(), ClipWriteError>,
) -> Result<(), ClipWriteError> {
    let bytes = serde_json::to_vec_pretty(note).map_err(io::Error::from)?;
    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let written = fs::File::create_new(&staging)
        .and_then(|mut file| file.write_all(&bytes).and_then(|()| file.sync_all()))
        .map_err(ClipWriteError::Io);
    let target = directory.join(format!("{id}.json"));
    let result = written.and_then(|()| publish(&|| fs::rename(&staging, &target)));
    if result.is_err() {
        let _ = fs::remove_file(staging);
    }
    result
}

fn synced(directory: &Path) {
    if let Err(error) = sync_directory(directory) {
        tracing::warn!(kind = ?error.kind(), "Library notes directory sync failed");
    }
}

fn read_name(directory: &Path, asset_id: Uuid) -> io::Result<Option<String>> {
    let Some(record) =
        read_note::<NameRecord>(&directory.join(format!("{asset_id}.json")), MAX_BYTES)?
    else {
        return Ok(None);
    };
    if record.schema_version != 1
        || record.asset_id != asset_id
        || valid_asset_name(Some(&record.name)).ok().as_ref() != Some(&record.name)
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(Some(record.name))
}

/// The name given after approval. A note that cannot be read falls back to
/// the approved name.
pub(super) fn changed_asset_name(folder: &Path, asset_id: Uuid) -> Option<String> {
    directory(folder, ASSET_NAMES, false)
        .and_then(|directory| {
            directory.map_or(Ok(None), |directory| read_name(&directory, asset_id))
        })
        .unwrap_or_else(|error| {
            tracing::warn!(%asset_id, kind = ?error.kind(), "Asset name note unavailable");
            None
        })
}

pub(super) fn name_paths(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let Some(directory) = directory(folder, ASSET_NAMES, false)? else {
        return Ok(vec![]);
    };
    let mut paths = Vec::new();
    for entry in fs::read_dir(directory)? {
        let path = entry?.path();
        if path
            .extension()
            .is_some_and(|extension| extension == "json")
        {
            paths.push(path);
        }
    }
    Ok(paths)
}

pub(crate) fn save_asset_name(
    project: &OwnedProject,
    asset_id: Uuid,
    name: &str,
) -> Result<(), ProjectError> {
    let write_error = |_| ProjectError::WriteFailed;
    let directory = directory(&project.project.folder, ASSET_NAMES, true)
        .map_err(write_error)?
        .ok_or(ProjectError::WriteFailed)?;
    read_name(&directory, asset_id).map_err(write_error)?;
    write_note(
        project,
        &directory,
        asset_id,
        &NameRecord {
            schema_version: 1,
            asset_id,
            name: name.to_owned(),
        },
    )?;
    synced(&directory);
    Ok(())
}

fn read_set_aside(path: &Path, result_id: Uuid) -> io::Result<Option<SetAsideRecord>> {
    let record = read_note::<SetAsideRecord>(path, MAX_BYTES)?;
    if record
        .as_ref()
        .is_some_and(|record| record.schema_version != 1 || record.result_id != result_id)
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(record)
}

/// Notes that cannot be read count as not set aside, so a Candidate is never
/// hidden by a damaged file.
pub(crate) fn set_aside_notes(folder: &Path) -> io::Result<HashMap<Uuid, Option<ViewRejection>>> {
    let Some(directory) = directory(folder, SET_ASIDE, false)? else {
        return Ok(HashMap::new());
    };
    let mut notes = HashMap::new();
    for entry in fs::read_dir(directory)? {
        let path = entry?.path();
        let id = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_suffix(".json"))
            .and_then(|name| Uuid::parse_str(name).ok());
        let Some(id) = id else { continue };
        match read_set_aside(&path, id) {
            Ok(Some(record)) => {
                notes.insert(id, record.rejection);
            }
            Ok(None) => {}
            Err(error) => {
                tracing::warn!(result_id = %id, kind = ?error.kind(), "Set aside note unavailable");
            }
        }
    }
    Ok(notes)
}

pub(crate) fn set_aside_results(folder: &Path) -> io::Result<Vec<Uuid>> {
    let mut results: Vec<_> = set_aside_notes(folder)?.into_keys().collect();
    results.sort_unstable();
    Ok(results)
}

/// Set a view aside with the reason. Restoring it removes both, and another
/// rejection replaces the reason.
pub(crate) fn save_view_rejection(
    project: &OwnedProject,
    result_id: Uuid,
    rejection: &ViewRejection,
) -> Result<(), ProjectError> {
    let write_error = |_| ProjectError::WriteFailed;
    let directory = directory(&project.project.folder, SET_ASIDE, true)
        .map_err(write_error)?
        .ok_or(ProjectError::WriteFailed)?;
    read_set_aside(&directory.join(format!("{result_id}.json")), result_id).map_err(write_error)?;
    write_note(
        project,
        &directory,
        result_id,
        &SetAsideRecord {
            schema_version: 1,
            result_id,
            rejection: Some(rejection.clone()),
        },
    )?;
    synced(&directory);
    Ok(())
}

pub(crate) fn save_set_aside(
    project: &OwnedProject,
    results: &[Uuid],
    set_aside: bool,
) -> Result<(), ProjectError> {
    let write_error = |_| ProjectError::WriteFailed;
    let Some(directory) =
        directory(&project.project.folder, SET_ASIDE, set_aside).map_err(write_error)?
    else {
        return Ok(());
    };
    // An unreadable note stops the whole change before anything is written.
    let mut changes = Vec::new();
    for &result_id in results {
        let target = directory.join(format!("{result_id}.json"));
        let saved = read_set_aside(&target, result_id).map_err(write_error)?;
        if saved.is_some() != set_aside {
            let record = saved.unwrap_or(SetAsideRecord {
                schema_version: 1,
                result_id,
                rejection: None,
            });
            changes.push((record, target));
        }
    }
    let write = |record: &SetAsideRecord| write_note(project, &directory, record.result_id, record);
    let remove =
        |target: &Path| project.commit_publication(|| fs::remove_file(target).map_err(write_error));
    for (index, (record, target)) in changes.iter().enumerate() {
        let changed = if set_aside {
            write(record)
        } else {
            remove(target)
        };
        if let Err(error) = changed {
            // The change is reported as failed, so put the earlier notes back.
            for (record, target) in &changes[..index] {
                let restored = if set_aside {
                    remove(target)
                } else {
                    write(record)
                };
                if restored.is_err() {
                    tracing::warn!(result_id = %record.result_id, "Set aside change could not be undone");
                }
            }
            synced(&directory);
            return Err(error);
        }
    }
    synced(&directory);
    Ok(())
}
