use super::{Recovery, leftovers, read_bounded, sync_directory};
use crate::{
    library::normalize_tags,
    projects::{DamagedRecordKind, OwnedProject, ProjectError},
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
    let bytes = tag_bytes(asset_id, tags).map_err(write_error)?;
    let staging = stage_tags(&directory, &bytes).map_err(write_error)?;
    let result = project.commit_publication(|| fs::rename(&staging, &target).map_err(write_error));
    if result.is_err() {
        let _ = fs::remove_file(staging);
    }
    result?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(%asset_id, kind = ?error.kind(), "Asset tags directory sync failed");
    }
    Ok(())
}

fn tag_bytes(asset_id: Uuid, tags: &[String]) -> io::Result<Vec<u8>> {
    let bytes = serde_json::to_vec_pretty(&TagRecord {
        schema_version: 1,
        asset_id,
        tags: tags.to_vec(),
    })?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(bytes)
}

fn stage_tags(directory: &Path, bytes: &[u8]) -> io::Result<PathBuf> {
    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut file = fs::File::create_new(&staging)?;
    let written = file.write_all(bytes).and_then(|()| file.sync_all());
    drop(file);
    if written.is_err() {
        let _ = fs::remove_file(&staging);
    }
    written.map(|()| staging)
}

pub(crate) struct FirstApprovalTags {
    marker: PathBuf,
    target: PathBuf,
    bytes: Vec<u8>,
}

impl FirstApprovalTags {
    pub(crate) fn publish(
        project: &OwnedProject,
        asset_id: Uuid,
        tags: &[String],
    ) -> io::Result<Self> {
        let directory = directory(&project.project.folder, true)?.ok_or(io::ErrorKind::NotFound)?;
        let pending = Self {
            marker: directory.join(format!("{asset_id}.first-approval")),
            target: directory.join(format!("{asset_id}.json")),
            bytes: tag_bytes(asset_id, tags)?,
        };

        let mut marker = fs::File::create_new(&pending.marker)?;
        let durable = marker
            .write_all(&pending.bytes)
            .and_then(|()| marker.sync_all());
        drop(marker);
        let staging = durable
            .and_then(|()| sync_directory(&directory))
            .and_then(|()| stage_tags(&directory, &pending.bytes));
        let staging = match staging {
            Ok(staging) => staging,
            Err(error) => {
                pending.finish(true);
                return Err(error);
            }
        };
        let published = project.commit_publication(|| {
            fs::rename(&staging, &pending.target).map_err(|_| ProjectError::WriteFailed)
        });
        if let Err(error) = published {
            let _ = fs::remove_file(&staging);
            pending.finish(true);
            return Err(io::Error::other(error));
        }
        if let Err(error) = sync_directory(&directory) {
            pending.finish(false);
            return Err(error);
        }
        Ok(pending)
    }

    pub(crate) fn finish(self, published: bool) {
        if let Err(error) = self.clean(published) {
            leftovers::warn(error);
        }
    }

    fn clean(&self, published: bool) -> io::Result<()> {
        let parent = self.marker.parent().ok_or(io::ErrorKind::InvalidData)?;
        if !published {
            match fs::symlink_metadata(&self.target) {
                Ok(metadata) if metadata.is_file() && metadata.len() == self.bytes.len() as u64 => {
                    if read_bounded(&self.target, MAX_BYTES)? == self.bytes {
                        fs::remove_file(&self.target)?;
                        sync_directory(parent)?;
                    }
                }
                Ok(_) => {}
                Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                Err(error) => return Err(error),
            }
        }
        fs::remove_file(&self.marker)?;
        sync_directory(parent)
    }
}

pub(super) fn recover_first_approval(path: &Path, recovery: &Recovery) -> io::Result<()> {
    let Some(asset_id) = path
        .file_name()
        .and_then(|name| name.to_str())
        .and_then(|name| leftovers::named_id(name, "", ".first-approval"))
    else {
        return Ok(());
    };
    if !fs::symlink_metadata(path)?.is_file() {
        return Ok(());
    }
    let bytes = read_bounded(path, MAX_BYTES)?;
    match serde_json::from_slice::<TagRecord>(&bytes) {
        Ok(record)
            if record.schema_version == 1
                && record.asset_id == asset_id
                && !record.tags.is_empty()
                && normalize_tags(&record.tags).is_ok_and(|tags| tags == record.tags) =>
        {
            if recovery
                .damaged
                .iter()
                .any(|record| record.kind == DamagedRecordKind::Revision)
            {
                return Ok(());
            }
            let published = recovery.entries.iter().any(|record| {
                record
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.asset_id == asset_id)
            });
            FirstApprovalTags {
                marker: path.to_path_buf(),
                target: path.with_extension("json"),
                bytes,
            }
            .clean(published)
        }
        Err(error) if error.is_eof() => {
            let head = format!(
                "{{\n  \"schemaVersion\": 1,\n  \"assetId\": \"{asset_id}\",\n  \"tags\": [\n    \""
            );
            if leftovers::agrees_with_head(&bytes, head.as_bytes()) {
                fs::remove_file(path)?;
            }
            Ok(())
        }
        _ => Ok(()),
    }
}
