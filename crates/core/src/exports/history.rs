use super::write_png::{PngExportError, external_destination, external_folder};
use super::{ExportInspection, ExportInspectionError, InspectedPng, InspectedReceipt, WrittenPng};
use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files::{self, ExportReceipts, PublicationIdentity},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
    sync::Arc,
};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListExportsInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportReceiptInput {
    pub project_id: Uuid,
    pub export_id: Uuid,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportHistoryEntry {
    pub receipt: WrittenPng,
    pub replaced_by_export_id: Option<Uuid>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportReceiptDestination {
    path: PathBuf,
    verified_version: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSaveFolder {
    pub project_folder: PathBuf,
    pub save_folder: PathBuf,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ExportHistoryError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Could not read the Project's PNG export receipts")]
    HistoryUnavailable,
}

pub struct ExportHistory {
    project: Arc<OwnedProject>,
}

pub fn prepare_export_history(
    projects: &Projects,
    project_id: Uuid,
) -> Result<ExportHistory, ExportHistoryError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(|project| ExportHistory { project })
        .ok_or(ExportHistoryError::ProjectRequired)
}

pub fn list_exports(
    projects: &Projects,
    input: ListExportsInput,
) -> Result<Vec<ExportHistoryEntry>, ExportHistoryError> {
    prepare_export_history(projects, input.project_id)?.list(input.asset_id)
}

pub fn open_written_png(
    projects: &Projects,
    input: ExportReceiptInput,
) -> Result<(InspectedPng, bool), ExportInspectionError> {
    prepare_export_history(projects, input.project_id)
        .map_err(|_| ExportInspectionError::ProjectRequired)?
        .open(input.export_id)
}

pub(super) fn match_inspected_file(
    project: Arc<OwnedProject>,
    path: &Path,
    file: &InspectedPng,
) -> Option<InspectedReceipt> {
    let history = ExportHistory { project };
    let path =
        super::write_png::external_destination(path, &history.project.project.folder).ok()?;
    let hash = project_files::png_hash(&file.png);
    let receipt = history
        .access(ExportReceipts::list)
        .ok()?
        .into_iter()
        .map(|record| record.receipt)
        .find(|receipt| receipt.path == path && receipt.revision.sha256 == hash)?;
    Some(InspectedReceipt {
        export_id: receipt.export_id,
        revision: receipt.revision,
        source_size: receipt.source_size,
        target_size: receipt.target_size,
    })
}

impl ExportHistory {
    fn access<T>(
        &self,
        read: impl FnOnce(&ExportReceipts) -> io::Result<T>,
    ) -> Result<T, ExportHistoryError> {
        let run = || {
            let _gate = self
                .project
                .export_receipts
                .lock()
                .map_err(|_| io::Error::other("Export receipt lock unavailable"))?;
            if self.project.cancellation.is_cancelled() {
                return Err(io::ErrorKind::Interrupted.into());
            }
            let records = recover_receipts(&self.project)?;
            read(&records)
        };
        let result = run().map_err(|error| {
            if self.project.cancellation.is_cancelled() {
                ExportHistoryError::ProjectRequired
            } else {
                tracing::warn!(project_id = %self.project.project.id, kind = ?error.kind(), "PNG export history unavailable");
                ExportHistoryError::HistoryUnavailable
            }
        })?;
        if self.project.cancellation.is_cancelled() {
            return Err(ExportHistoryError::ProjectRequired);
        }
        Ok(result)
    }

    pub fn list(&self, asset_id: Uuid) -> Result<Vec<ExportHistoryEntry>, ExportHistoryError> {
        let records = self.access(ExportReceipts::list)?;
        let mut next_at_path = HashMap::new();
        let mut entries = Vec::new();
        for record in records {
            let receipt = record.receipt;
            let replaced_by_export_id =
                next_at_path.insert(receipt.path.clone(), receipt.export_id);
            if receipt.revision.asset_id == asset_id {
                entries.push(ExportHistoryEntry {
                    receipt,
                    replaced_by_export_id,
                });
            }
        }
        Ok(entries)
    }

    pub fn save_folder(
        &self,
        fallback_folders: &[PathBuf],
    ) -> Result<Option<ExportSaveFolder>, ExportHistoryError> {
        let latest = match self.access(ExportReceipts::list) {
            Ok(records) => records.into_iter().next().map(|record| record.receipt.path),
            Err(ExportHistoryError::HistoryUnavailable) => None,
            Err(error) => return Err(error),
        };
        let project_folder = &self.project.project.folder;
        let save_folder = latest
            .as_deref()
            .and_then(Path::parent)
            .into_iter()
            .chain(fallback_folders.iter().map(PathBuf::as_path))
            .chain(project_folder.parent())
            .find_map(|candidate| external_folder(candidate, project_folder).ok());
        Ok(save_folder.map(|save_folder| ExportSaveFolder {
            project_folder: project_folder.clone(),
            save_folder,
        }))
    }

    pub fn check_destination(&self, path: &Path) -> Result<(), PngExportError> {
        if self.project.cancellation.is_cancelled() {
            return Err(PngExportError::ProjectRequired);
        }
        external_destination(path, &self.project.project.folder).map(|_| ())
    }

    fn receipt(&self, export_id: Uuid) -> Result<Option<WrittenPng>, ExportHistoryError> {
        self.access(|records| Ok(records.get(export_id)?.map(|record| record.receipt)))
    }

    pub fn destination_receipt(
        &self,
        export_id: Uuid,
        verify_replacement: bool,
    ) -> Result<Option<ExportReceiptDestination>, ExportHistoryError> {
        let Some(record) = self.access(|records| records.get(export_id))? else {
            return Ok(None);
        };
        let Some(path) = self.external_path(&record.receipt.path) else {
            return Ok(None);
        };
        let verified_version = if verify_replacement {
            record.identity.and_then(|identity| {
                super::write_png::verified_destination_version(
                    &path,
                    identity,
                    &record.receipt.revision.sha256,
                )
            })
        } else {
            None
        };
        Ok(Some(ExportReceiptDestination {
            path,
            verified_version,
        }))
    }

    pub fn open(&self, export_id: Uuid) -> Result<(InspectedPng, bool), ExportInspectionError> {
        let receipt = self
            .receipt(export_id)
            .map_err(|error| match error {
                ExportHistoryError::ProjectRequired => ExportInspectionError::ProjectRequired,
                ExportHistoryError::HistoryUnavailable => ExportInspectionError::FileUnreadable,
            })?
            .ok_or(ExportInspectionError::FileRequired)?;
        let path = self
            .external_path(&receipt.path)
            .ok_or(ExportInspectionError::FileUnreadable)?;
        if !fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file()) {
            return Err(ExportInspectionError::FileUnreadable);
        }
        let file = ExportInspection {
            project: Arc::clone(&self.project),
        }
        .run(&path)?;
        let matches = file.matches_sha256(&receipt.revision.sha256);
        Ok((file, matches))
    }

    fn external_path(&self, path: &Path) -> Option<PathBuf> {
        super::write_png::external_destination(path, &self.project.project.folder)
            .ok()
            .filter(|external| external == path)
    }
}

/// Resolve interrupted recording under the Project's single export receipt lock.
/// A visible PNG is evidence only when both the staged file identity and bytes
/// match. An interruption can never cause another external write. An intent
/// whose destination folder is unreachable is kept aside and checked again.
pub(super) fn recover_receipts(project: &OwnedProject) -> io::Result<ExportReceipts> {
    let records = ExportReceipts::new(&project.project.folder, project.project.id);
    for deferred in records.deferred()? {
        let id = deferred.receipt.export_id;
        let identity = deferred.identity;
        match recovered_publication(project, &deferred.receipt, |current| {
            identity.is_some_and(|staged| staged.matches_after_remount(current))
        })? {
            Publication::Confirmed => {
                sync_parent(&deferred.receipt.path)?;
                records.commit_deferred(id)?;
                tracing::info!(export_id = %id, "Recovered PNG export receipt");
            }
            Publication::Absent => {
                records.discard_deferred(id)?;
                tracing::warn!(export_id = %id, "Interrupted PNG export has no confirmed publication");
            }
            Publication::Unreachable => {}
        }
    }
    let Some(pending) = records.pending()? else {
        return Ok(records);
    };
    let id = pending.receipt.export_id;
    if let Some(committed) = records.get(id)? {
        if committed != pending {
            return Err(io::ErrorKind::InvalidData.into());
        }
        records.clear_pending()?;
        return Ok(records);
    }
    match recovered_publication(project, &pending.receipt, |current| {
        pending.identity == Some(current)
    })? {
        Publication::Confirmed => {
            sync_parent(&pending.receipt.path)?;
            records.commit(id)?;
            tracing::info!(export_id = %id, "Recovered PNG export receipt");
        }
        Publication::Absent => {
            records.clear_pending()?;
            tracing::warn!(export_id = %id, "Interrupted PNG export has no confirmed publication");
        }
        Publication::Unreachable => {
            records.defer_pending(id)?;
            tracing::warn!(export_id = %id, "Interrupted PNG export destination is unreachable");
        }
    }
    Ok(records)
}

fn sync_parent(path: &Path) -> io::Result<()> {
    project_files::sync_directory(path.parent().ok_or(io::ErrorKind::InvalidData)?)
}

enum Publication {
    Confirmed,
    Absent,
    Unreachable,
}

fn recovered_publication(
    project: &OwnedProject,
    receipt: &WrittenPng,
    is_staged_file: impl Fn(PublicationIdentity) -> bool,
) -> io::Result<Publication> {
    let path = &receipt.path;
    if !path.parent().is_some_and(Path::is_dir) {
        return Ok(Publication::Unreachable);
    }
    if !super::write_png::external_destination(path, &project.project.folder)
        .is_ok_and(|external| external == *path)
    {
        return Ok(Publication::Absent);
    }
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Publication::Absent),
        Err(error) => return Err(error),
    };
    let staged =
        |metadata: &fs::Metadata| PublicationIdentity::of(metadata).is_some_and(&is_staged_file);
    if !metadata.is_file() || !staged(&metadata) {
        return Ok(Publication::Absent);
    }
    let file = File::open(path)?;
    if !staged(&file.metadata()?) {
        return Ok(Publication::Absent);
    }
    let mut bytes = Vec::new();
    file.take(project_files::MAX_PNG_BYTES + 1)
        .read_to_end(&mut bytes)?;
    Ok(
        if bytes.len() as u64 <= project_files::MAX_PNG_BYTES
            && project_files::png_hash(&bytes) == receipt.revision.sha256
        {
            Publication::Confirmed
        } else {
            Publication::Absent
        },
    )
}
