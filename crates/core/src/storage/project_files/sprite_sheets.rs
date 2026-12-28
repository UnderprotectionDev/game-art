use super::{
    clip_edits::{ClipWriteError, commit, writable_directory},
    read_bounded, sync_directory,
};
use crate::projects::OwnedProject;
use std::{
    fs,
    io::{self, Write},
    path::Path,
};
use uuid::Uuid;

pub(super) const DIRECTORY: &str = "sprite-sheets";

pub(crate) fn sprite_sheet_path(asset_id: Uuid, revision_id: Uuid, name: &str) -> String {
    format!("{DIRECTORY}/{asset_id}.{revision_id}/{name}")
}

pub(crate) fn write_sprite_sheet(
    project: &OwnedProject,
    asset_id: Uuid,
    revision_id: Uuid,
    name: &str,
    png: &[u8],
) -> Result<Vec<u8>, ClipWriteError> {
    let sheets = writable_directory(&project.project.folder, DIRECTORY)?;
    let directory = writable_directory(&sheets, &format!("{asset_id}.{revision_id}"))?;
    let target = directory.join(name);
    let read = |path: &Path| read_bounded(path, png.len() as u64);
    let regular_file = |path: &Path| match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => Ok(true),
        Ok(_) => Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    };
    let same = |bytes: Vec<u8>| {
        if bytes == png {
            Ok(bytes)
        } else {
            Err(io::Error::from(io::ErrorKind::InvalidData))
        }
    };
    if regular_file(&target)?
        && let Ok(existing) = read(&target)
        && existing == png
    {
        return Ok(existing);
    }

    let staging = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut file = fs::File::create_new(&staging)?;
    let written = file.write_all(png).and_then(|()| file.sync_all());
    drop(file);
    // A sheet that is already there gives way only to a complete one.
    let prepared = written.and_then(|()| same(read(&staging)?));
    let published = prepared.map_err(ClipWriteError::Io).and_then(|_| {
        commit(project, || {
            regular_file(&target)?;
            fs::rename(&staging, &target)
        })
    });
    if published.is_err() {
        let _ = fs::remove_file(&staging);
    }
    published?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(%asset_id, %revision_id, kind = ?error.kind(), "Sprite sheet directory sync failed");
    }
    if !regular_file(&target)? {
        return Err(io::Error::from(io::ErrorKind::NotFound).into());
    }
    Ok(same(read(&target)?)?)
}
