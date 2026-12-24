use super::{PngExportError, write_png::write_error};
use crate::storage::project_files::{ExportReceipts, PublicationIdentity};
use std::{
    fs::{self, File, TryLockError},
    io,
    path::{Path, PathBuf},
};
use uuid::Uuid;

pub(super) fn temp_path(parent: &Path, export_id: Uuid) -> PathBuf {
    parent.join(format!(".gac-export-{export_id}.tmp"))
}

pub(super) struct StagedPng {
    pub(super) path: PathBuf,
    pub(super) file: File,
    trace: PathBuf,
}

impl StagedPng {
    pub(super) fn begin(
        parent: &Path,
        export_id: Uuid,
        trace: PathBuf,
    ) -> Result<Self, PngExportError> {
        let path = temp_path(parent, export_id);
        let file = match File::create_new(&path) {
            Ok(file) => file,
            Err(error) => {
                discard_trace(&trace);
                return Err(write_error(error));
            }
        };
        match file.try_lock() {
            Ok(()) => {}
            Err(TryLockError::Error(error)) if error.kind() == io::ErrorKind::Unsupported => {}
            // Another process may have opened a copied Project during creation.
            Err(TryLockError::WouldBlock) => return Err(PngExportError::WriteFailed),
            Err(TryLockError::Error(error)) => return Err(write_error(error)),
        }
        Ok(Self { path, file, trace })
    }
}

impl Drop for StagedPng {
    fn drop(&mut self) {
        match remove_opened(&self.path, &self.file) {
            Ok(()) => discard_trace(&self.trace),
            Err(error) => warn(error),
        }
    }
}

fn discard_trace(trace: &Path) {
    if let Err(error) = ExportReceipts::discard_trace(trace)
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
        .is_some_and(|(path, opened)| path == opened)
}
