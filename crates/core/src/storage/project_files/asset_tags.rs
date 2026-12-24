use super::read_bounded;
use crate::{
    library::normalize_tags,
    projects::{OwnedProject, ProjectError},
};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    io::Write,
    path::{Path, PathBuf},
};
use uuid::Uuid;

const MAX_BYTES: u64 = 8 * 1024;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct TagRecord {
    schema_version: u32,
    asset_id: Uuid,
    tags: Vec<String>,
}

fn directory(folder: &Path, create: bool) -> io::Result<Option<PathBuf>> {
    let directory = folder.join("asset-tags");
    if create {
        match fs::create_dir(&directory) {
            Ok(()) => fs::File::open(folder)?.sync_all()?,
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

fn read_record(path: &Path, asset_id: Uuid) -> io::Result<Vec<String>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(vec![]),
        Err(error) => return Err(error),
    }
    let record: TagRecord = serde_json::from_slice(&read_bounded(path, MAX_BYTES)?)?;
    if record.schema_version != 1
        || record.asset_id != asset_id
        || !normalize_tags(&record.tags).is_ok_and(|tags| tags == record.tags)
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(record.tags)
}

pub(crate) fn read_asset_tags(folder: &Path, asset_id: Uuid) -> io::Result<Vec<String>> {
    match directory(folder, false)? {
        Some(directory) => read_record(&directory.join(format!("{asset_id}.json")), asset_id),
        None => Ok(vec![]),
    }
}

pub(super) fn tag_record_paths(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let Some(directory) = directory(folder, false)? else {
        return Ok(vec![]);
    };
    let mut paths = Vec::new();
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        if entry
            .path()
            .extension()
            .is_some_and(|extension| extension == "json")
        {
            paths.push(entry.path());
        }
    }
    Ok(paths)
}

pub(crate) fn save_asset_tags(
    project: &OwnedProject,
    asset_id: Uuid,
    tags: &[String],
) -> Result<(), ProjectError> {
    let write_error = |_| ProjectError::WriteFailed;
    let directory = directory(&project.project.folder, true)
        .map_err(write_error)?
        .ok_or(ProjectError::WriteFailed)?;
    let target = directory.join(format!("{asset_id}.json"));
    // Keep unsupported or damaged metadata intact.
    read_record(&target, asset_id).map_err(write_error)?;
    let bytes = serde_json::to_vec_pretty(&TagRecord {
        schema_version: 1,
        asset_id,
        tags: tags.to_vec(),
    })
    .map_err(|_| ProjectError::WriteFailed)?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(ProjectError::WriteFailed);
    }

    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&staging)
        .map_err(write_error)?;
    let written = file.write_all(&bytes).and_then(|()| file.sync_all());
    drop(file);
    let result = written.map_err(write_error).and_then(|()| {
        project.commit_publication(|| fs::rename(&staging, &target).map_err(write_error))
    });
    if result.is_err() {
        let _ = fs::remove_file(staging);
    }
    result?;
    if let Err(error) = fs::File::open(directory).and_then(|dir| dir.sync_all()) {
        tracing::warn!(%asset_id, kind = ?error.kind(), "Asset tags directory sync failed");
    }
    Ok(())
}

/// Remove the tags of an Asset whose first Revision was not published.
pub(crate) fn discard_asset_tags(folder: &Path, asset_id: Uuid) {
    let path = folder.join("asset-tags").join(format!("{asset_id}.json"));
    if let Err(error) = fs::remove_file(path) {
        tracing::warn!(%asset_id, kind = ?error.kind(), "Unreferenced Asset tags remain");
    }
}
