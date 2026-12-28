use crate::storage::project_files::{ExportReceipts, PublicationIdentity};
use std::{
    fs::{self, File, TryLockError},
    io::{self, Read},
    path::{Path, PathBuf},
};
use uuid::Uuid;

pub(super) fn temp_path(parent: &Path, export_id: Uuid) -> PathBuf {
    parent.join(format!(".gac-export-{export_id}.tmp"))
}

pub(super) struct StagedFile {
    pub(super) path: PathBuf,
    pub(super) file: File,
    trace: Option<PathBuf>,
}

impl StagedFile {
    pub(super) fn begin(
        parent: &Path,
        export_id: Uuid,
        trace: Option<PathBuf>,
    ) -> io::Result<Self> {
        let path = temp_path(parent, export_id);
        let file = match File::create_new(&path) {
            Ok(file) => file,
            Err(error) => {
                discard_trace(trace.as_deref());
                return Err(error);
            }
        };
        // A copied Project may be recovering this file in another process. A
        // destination without lock support still exports; recovery then keeps
        // its temp because it cannot prove that the writer is gone.
        if let Err(TryLockError::WouldBlock) = file.try_lock() {
            return Err(io::ErrorKind::WouldBlock.into());
        }
        Ok(Self { path, file, trace })
    }
}

impl Drop for StagedFile {
    fn drop(&mut self) {
        match remove_opened(&self.path, &self.file) {
            Ok(()) => discard_trace(self.trace.as_deref()),
            Err(error) => warn(error),
        }
        // Closing alone can leave the lock on an inherited descriptor. Release
        // it after cleanup, tolerating destinations without lock support.
        let _ = self.file.unlock();
    }
}

fn discard_trace(trace: Option<&Path>) {
    if let Some(trace) = trace
        && let Err(error) = ExportReceipts::discard_trace(trace)
        && error.kind() != io::ErrorKind::NotFound
    {
        warn(error);
    }
}

fn warn(error: io::Error) {
    tracing::warn!(kind = ?error.kind(), "PNG export staging cleanup failed");
}

pub(super) fn remove_opened(path: &Path, file: &File) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Ok(metadata) if metadata.is_file() && same_open_file(&metadata, &file.metadata()?) => {
            fs::remove_file(path)?;
            let parent = path.parent().ok_or(io::ErrorKind::InvalidData)?;
            crate::storage::project_files::sync_directory(parent)
        }
        Ok(_) => Err(io::ErrorKind::InvalidData.into()),
        Err(error) => Err(error),
    }
}

pub(super) fn same_open_file(path: &fs::Metadata, opened: &fs::Metadata) -> bool {
    PublicationIdentity::of(path)
        .zip(PublicationIdentity::of(opened))
        .is_none_or(|(path, opened)| path == opened)
}

/// Whether an open staging file holds nothing but the beginning of `bytes`.
pub(super) fn read_prefix(mut file: &File, mut bytes: &[u8]) -> io::Result<bool> {
    let mut buffer = [0; 8192];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            return Ok(true);
        }
        let Some(rest) = bytes.strip_prefix(&buffer[..read]) else {
            return Ok(false);
        };
        bytes = rest;
    }
}

pub(super) fn temp_metadata(path: &Path) -> io::Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Opens a staging file whose writer is gone. A live one keeps its lock.
pub(super) fn open_locked_temp(path: &Path, metadata: &fs::Metadata) -> io::Result<Option<File>> {
    let file = File::open(path)?;
    match file.try_lock() {
        Ok(()) if same_open_file(metadata, &file.metadata()?) => Ok(Some(file)),
        Ok(()) | Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(error)) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_live_export_holds_its_temp_lock_until_temp_and_trace_are_gone() {
        let root = tempfile::tempdir().unwrap();
        let trace = root.path().join("trace");
        fs::write(&trace, []).unwrap();
        let staged = StagedFile::begin(root.path(), Uuid::new_v4(), Some(trace.clone())).unwrap();
        // Model a descriptor inherited during a concurrent fork/exec.
        let inherited = staged.file.try_clone().unwrap();
        let contender = File::open(&staged.path).unwrap();
        assert!(matches!(
            contender.try_lock(),
            Err(TryLockError::WouldBlock)
        ));
        let path = staged.path.clone();
        drop(staged);
        assert!(!path.exists() && !trace.exists());
        contender.try_lock().unwrap();
        drop(inherited);
    }
}
