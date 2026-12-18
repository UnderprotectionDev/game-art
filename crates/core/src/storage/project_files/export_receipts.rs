use super::{MAX_JSON_BYTES, read_bounded};
use crate::exports::WrittenPng;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, Metadata},
    io::{self, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PublicationIdentity {
    device: u64,
    inode: u64,
    length: u64,
    modified_seconds: i64,
    modified_nanoseconds: i64,
}

impl PublicationIdentity {
    pub(crate) fn matches_file(self, current: Self) -> bool {
        (self.device, self.inode, self.length) == (current.device, current.inode, current.length)
    }

    /// A removable volume can get another device number when it is remounted.
    pub(crate) fn matches_after_remount(self, current: Self) -> bool {
        Self {
            device: current.device,
            ..self
        } == current
    }

    #[cfg(unix)]
    pub(crate) fn of(metadata: &Metadata) -> Option<Self> {
        use std::os::unix::fs::MetadataExt;
        Some(Self {
            device: metadata.dev(),
            inode: metadata.ino(),
            length: metadata.len(),
            modified_seconds: metadata.mtime(),
            modified_nanoseconds: metadata.mtime_nsec(),
        })
    }

    #[cfg(not(unix))]
    pub(crate) fn of(_: &Metadata) -> Option<Self> {
        None
    }
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ExportRecord {
    schema_version: u32,
    project_id: Uuid,
    pub(crate) sequence: u64,
    pub(crate) receipt: WrittenPng,
    pub(crate) identity: Option<PublicationIdentity>,
}

pub(crate) struct ExportReceipts {
    directory: PathBuf,
    project_id: Uuid,
}

impl ExportReceipts {
    pub(crate) fn new(folder: &Path, project_id: Uuid) -> Self {
        Self {
            directory: folder.join("png-exports"),
            project_id,
        }
    }

    fn directory_exists(&self) -> io::Result<bool> {
        match fs::symlink_metadata(&self.directory) {
            Ok(metadata) if metadata.is_dir() => Ok(true),
            Ok(_) => Err(io::ErrorKind::InvalidData.into()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }

    fn read(&self, path: &Path) -> io::Result<Option<ExportRecord>> {
        match fs::symlink_metadata(path) {
            Ok(metadata) if metadata.is_file() => {}
            Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error),
        }
        let record: ExportRecord = serde_json::from_slice(&read_bounded(path, MAX_JSON_BYTES)?)?;
        if record.schema_version != 1
            || record.project_id != self.project_id
            || record.sequence == 0
            || record.receipt.export_id.is_nil()
            || !record.receipt.path.is_absolute()
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(Some(record))
    }

    fn receipt_path(&self, export_id: Uuid) -> PathBuf {
        self.directory.join(format!("{export_id}.json"))
    }

    fn pending_path(&self) -> PathBuf {
        self.directory.join("pending.json")
    }

    pub(crate) fn pending(&self) -> io::Result<Option<ExportRecord>> {
        if !self.directory_exists()? {
            return Ok(None);
        }
        self.read(&self.pending_path())
    }

    fn deferred_path(&self, export_id: Uuid) -> PathBuf {
        self.directory.join(format!("{export_id}.deferred"))
    }

    /// Intents whose destination could not be checked yet.
    pub(crate) fn deferred(&self) -> io::Result<Vec<ExportRecord>> {
        if !self.directory_exists()? {
            return Ok(Vec::new());
        }
        let mut records = Vec::new();
        for entry in fs::read_dir(&self.directory)? {
            let path = entry?.path();
            if path.extension().is_some_and(|value| value == "deferred") {
                records.push(self.read(&path)?.ok_or(io::ErrorKind::InvalidData)?);
            }
        }
        Ok(records)
    }

    /// Deferred intents keep their place in the write order.
    pub(crate) fn next_sequence(&self) -> io::Result<u64> {
        self.list()?
            .iter()
            .chain(&self.deferred()?)
            .map(|record| record.sequence)
            .max()
            .unwrap_or(0)
            .checked_add(1)
            .ok_or_else(|| io::ErrorKind::InvalidData.into())
    }

    pub(crate) fn defer_pending(&self, export_id: Uuid) -> io::Result<()> {
        fs::rename(self.pending_path(), self.deferred_path(export_id))?;
        sync_directory(&self.directory)
    }

    pub(crate) fn commit_deferred(&self, export_id: Uuid) -> io::Result<()> {
        fs::rename(self.deferred_path(export_id), self.receipt_path(export_id))?;
        sync_directory(&self.directory)
    }

    pub(crate) fn discard_deferred(&self, export_id: Uuid) -> io::Result<()> {
        fs::remove_file(self.deferred_path(export_id))?;
        sync_directory(&self.directory)
    }

    pub(crate) fn get(&self, export_id: Uuid) -> io::Result<Option<ExportRecord>> {
        if !self.directory_exists()? {
            return Ok(None);
        }
        let record = self.read(&self.receipt_path(export_id))?;
        if record
            .as_ref()
            .is_some_and(|record| record.receipt.export_id != export_id)
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(record)
    }

    pub(crate) fn list(&self) -> io::Result<Vec<ExportRecord>> {
        if !self.directory_exists()? {
            return Ok(Vec::new());
        }
        let mut records = Vec::new();
        for entry in fs::read_dir(&self.directory)? {
            let entry = entry?;
            let name = entry.file_name();
            let Some(id) = name
                .to_str()
                .and_then(|name| name.strip_suffix(".json"))
                .and_then(|name| Uuid::parse_str(name).ok())
            else {
                continue;
            };
            records.push(self.get(id)?.ok_or(io::ErrorKind::InvalidData)?);
        }
        records.sort_unstable_by_key(|record| std::cmp::Reverse(record.sequence));
        if records
            .windows(2)
            .any(|pair| pair[0].sequence == pair[1].sequence)
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(records)
    }

    pub(crate) fn stage(
        &self,
        receipt: &WrittenPng,
        sequence: u64,
        identity: Option<PublicationIdentity>,
    ) -> io::Result<()> {
        if !self.directory_exists()? {
            fs::create_dir(&self.directory)?;
        }
        // Persist the directory entry before taking an external side effect.
        sync_directory(self.directory.parent().ok_or(io::ErrorKind::InvalidData)?)?;
        let bytes = serde_json::to_vec(&ExportRecord {
            schema_version: 1,
            project_id: self.project_id,
            sequence,
            receipt: receipt.clone(),
            identity,
        })?;
        let stage = self.directory.join(format!(".{}.tmp", receipt.export_id));
        let mut file = File::create_new(&stage)?;
        let result = file
            .write_all(&bytes)
            .and_then(|_| file.sync_all())
            .and_then(|_| fs::hard_link(&stage, self.pending_path()));
        drop(file);
        let _ = fs::remove_file(stage);
        result?;
        sync_directory(&self.directory)
    }

    pub(crate) fn commit(&self, export_id: Uuid) -> io::Result<()> {
        fs::hard_link(self.pending_path(), self.receipt_path(export_id))?;
        sync_directory(&self.directory)?;
        self.clear_pending()
    }

    pub(crate) fn clear_pending(&self) -> io::Result<()> {
        // Also covers recovery after the final link was made but before it was synced.
        sync_directory(&self.directory)?;
        fs::remove_file(self.pending_path())?;
        sync_directory(&self.directory)
    }
}

#[cfg(unix)]
pub(crate) fn sync_directory(path: &Path) -> io::Result<()> {
    File::open(path)?.sync_all()
}

#[cfg(not(unix))]
pub(crate) fn sync_directory(_: &Path) -> io::Result<()> {
    Ok(())
}
