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
