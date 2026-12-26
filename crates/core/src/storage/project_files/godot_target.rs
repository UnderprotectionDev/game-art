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
    /// Roots chosen before, so receipts without a `res://` path stay known as
    /// deliveries after the Godot project moved.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    previous_roots: Vec<PathBuf>,
}

pub(crate) fn get_godot_root(folder: &Path) -> io::Result<Option<PathBuf>> {
    Ok(read_target(folder)?.map(|record| record.godot_root))
}

/// The current root and every root chosen before it.
pub(crate) fn get_chosen_godot_roots(folder: &Path) -> io::Result<Vec<PathBuf>> {
    Ok(read_target(folder)?.map_or_else(Vec::new, |record| {
        let mut roots = record.previous_roots;
        roots.push(record.godot_root);
        roots
    }))
}

fn read_target(folder: &Path) -> io::Result<Option<GodotTargetRecord>> {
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
    Ok(Some(record))
}

pub(crate) fn save_godot_root(project: &OwnedProject, root: &Path) -> io::Result<()> {
    let folder = &project.project.folder;
    // Choosing again also repairs an invalid record. One that cannot be read
    // right now still holds the earlier roots.
    let mut previous_roots = match get_chosen_godot_roots(folder) {
        Err(error)
            if matches!(
                error.kind(),
                io::ErrorKind::InvalidData | io::ErrorKind::UnexpectedEof
            ) =>
        {
            Vec::new()
        }
        roots => roots?,
    };
    previous_roots.retain(|previous| previous != root);
    let bytes = serde_json::to_vec_pretty(&GodotTargetRecord {
        schema_version: 1,
        godot_root: root.to_path_buf(),
        previous_roots,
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
        tracing::warn!(project_id = %project.project.id, kind = ?error.kind(), "Godot target directory sync failed");
    }
    Ok(())
}
