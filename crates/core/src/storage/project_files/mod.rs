mod records;

pub(crate) use records::recover;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Write},
    path::Path,
};
use uuid::Uuid;

pub(crate) const MANIFEST_NAME: &str = "gameartcraft.json";

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Manifest {
    pub schema_version: u32,
    pub id: Uuid,
    pub name: String,
}

/// Publish a complete manifest without replacing any existing directory entry.
/// A failed write never leaves a partially written manifest at its final path.
pub(crate) fn create(folder: &Path, manifest: &Manifest) -> io::Result<()> {
    let target = folder.join(MANIFEST_NAME);
    match fs::symlink_metadata(&target) {
        Ok(_) => return Err(io::ErrorKind::AlreadyExists.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {}
        Err(error) => return Err(error),
    }
    let bytes = serde_json::to_vec_pretty(manifest)?;
    let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&staging)?;
    let result = (|| {
        file.write_all(&bytes)?;
        file.sync_all()?;
        fs::hard_link(&staging, target)
    })();
    drop(file);
    if let Err(error) = fs::remove_file(&staging) {
        tracing::warn!(kind = ?error.kind(), "Project manifest staging cleanup failed");
    }
    result
}

pub(crate) fn read_manifest(folder: &Path) -> Result<Manifest, crate::projects::ProjectError> {
    use crate::projects::ProjectError;
    let path = folder.join(MANIFEST_NAME);
    let metadata = fs::symlink_metadata(&path).map_err(|error| {
        if error.kind() == io::ErrorKind::NotFound {
            ProjectError::ManifestMissing
        } else {
            ProjectError::ManifestInvalid
        }
    })?;
    if !metadata.is_file() {
        return Err(ProjectError::ManifestInvalid);
    }
    let bytes = fs::read(path).map_err(|_| ProjectError::ManifestInvalid)?;
    let value: serde_json::Value =
        serde_json::from_slice(&bytes).map_err(|_| ProjectError::ManifestInvalid)?;
    match value
        .get("schemaVersion")
        .and_then(serde_json::Value::as_u64)
    {
        Some(1) => {}
        Some(_) => return Err(ProjectError::UnsupportedVersion),
        None => return Err(ProjectError::ManifestInvalid),
    }
    let manifest: Manifest =
        serde_json::from_slice(&bytes).map_err(|_| ProjectError::ManifestInvalid)?;
    if manifest.name.trim().is_empty() || manifest.id.is_nil() {
        return Err(ProjectError::ManifestInvalid);
    }
    Ok(manifest)
}
