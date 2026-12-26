use super::{MAX_JSON_BYTES, read_bounded, sync_directory};
use crate::projects::OwnedProject;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

const FILE_NAME: &str = "godot-target.json";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct GodotTargetRecord {
    schema_version: u32,
    godot_root: PathBuf,
}

/// The chosen Godot project root, before it is checked against the disk.
pub(crate) fn get_godot_root(folder: &Path) -> io::Result<Option<PathBuf>> {
    let path = folder.join(FILE_NAME);
    match fs::symlink_metadata(&path) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    }
    let record: GodotTargetRecord = serde_json::from_slice(&read_bounded(&path, MAX_JSON_BYTES)?)?;
    if record.schema_version != 1 || !record.godot_root.is_absolute() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(Some(record.godot_root))
}

pub(crate) fn save_godot_root(project: &OwnedProject, root: &Path) -> io::Result<()> {
    let folder = &project.project.folder;
    let bytes = serde_json::to_vec_pretty(&GodotTargetRecord {
        schema_version: 1,
        godot_root: root.to_path_buf(),
    })?;
    let stage = folder.join(format!(".godot-target-{}.tmp", Uuid::new_v4()));
    let mut file = fs::File::create_new(&stage)?;
    let result = file
        .write_all(&bytes)
        .and_then(|()| file.sync_all())
        .and_then(|()| {
            project
                .commit_publication(|| Ok(fs::rename(&stage, folder.join(FILE_NAME))))
                .map_err(io::Error::other)?
        });
    drop(file);
    if result.is_err() {
        let _ = fs::remove_file(stage);
        return result;
    }
    if let Err(error) = sync_directory(folder) {
        tracing::warn!(kind = ?error.kind(), "Godot target directory sync failed");
    }
    Ok(())
}
