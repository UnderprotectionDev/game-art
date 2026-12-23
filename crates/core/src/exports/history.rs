use super::write_png::{PngExportError, external_destination, external_folder};
use super::{ExportInspection, ExportInspectionError, InspectedPng, InspectedReceipt, WrittenPng};
use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files::{self, ExportReceiptScan, ExportReceipts, PublicationIdentity},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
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
    pub order_unknown: bool,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportHistoryList {
    pub entries: Vec<ExportHistoryEntry>,
    pub issues: Vec<ExportHistoryIssue>,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportHistoryIssue {
    pub reason: ExportHistoryIssueReason,
    pub file: String,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ExportHistoryIssueReason {
    ReceiptUnreadable,
    PendingUnreadable,
    DestinationUnconfirmed,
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
) -> Result<ExportHistoryList, ExportHistoryError> {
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
        .access(|view| view.receipts)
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
        read: impl FnOnce(ExportReceiptScan) -> T,
    ) -> Result<T, ExportHistoryError> {
        let run = || -> io::Result<T> {
            let _gate = self
                .project
                .export_receipts
                .lock()
                .map_err(|_| io::Error::other("Export receipt lock unavailable"))?;
            if self.project.cancellation.is_cancelled() {
                return Err(io::ErrorKind::Interrupted.into());
            }
            let (_, view) = recover_receipts(&self.project)?;
            Ok(read(view))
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

    pub fn list(&self, asset_id: Uuid) -> Result<ExportHistoryList, ExportHistoryError> {
        self.access(|view| {
            let mut next_at_path = HashMap::new();
            let mut entries = Vec::new();
            for group in view.receipts.chunk_by(|a, b| a.sequence == b.sequence) {
                let mut at_path = HashMap::new();
                let mut for_asset = 0;
                for record in group {
                    let receipt = &record.receipt;
                    let (count, _) = at_path
                        .entry(&receipt.path)
                        .or_insert((0, receipt.export_id));
                    *count += 1;
                    for_asset += usize::from(receipt.revision.asset_id == asset_id);
                }
                for record in group
                    .iter()
                    .filter(|r| r.receipt.revision.asset_id == asset_id)
                {
                    let receipt = &record.receipt;
                    entries.push(ExportHistoryEntry {
                        replaced_by_export_id: next_at_path.get(&receipt.path).copied(),
                        order_unknown: for_asset > 1 || at_path[&receipt.path].0 > 1,
                        receipt: receipt.clone(),
                    });
                }
                next_at_path.extend(at_path.into_iter().map(|(path, (_, first))| (path, first)));
            }
            let issues = view
                .unreadable
                .iter()
                .map(|path| ExportHistoryIssue {
                    reason: if ExportReceipts::is_intent(path) {
                        ExportHistoryIssueReason::PendingUnreadable
                    } else {
                        ExportHistoryIssueReason::ReceiptUnreadable
                    },
                    file: format!(
                        "png-exports/{}",
                        path.file_name().unwrap_or_default().to_string_lossy()
                    ),
                })
                .chain(view.intents.iter().filter_map(|intent| {
                    let receipt = &intent.record.receipt;
                    (receipt.revision.asset_id == asset_id).then(|| ExportHistoryIssue {
                        reason: ExportHistoryIssueReason::DestinationUnconfirmed,
                        file: receipt.path.to_string_lossy().into_owned(),
                    })
                }))
                .collect();
            ExportHistoryList { entries, issues }
        })
    }

    pub fn save_folder(
        &self,
        fallback_folders: &[PathBuf],
    ) -> Result<Option<ExportSaveFolder>, ExportHistoryError> {
        let latest = match self.access(|view| view.receipts) {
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
        self.access(|view| {
            view.receipts
                .into_iter()
                .find(|record| record.receipt.export_id == export_id)
                .map(|record| record.receipt)
        })
    }

    pub fn destination_receipt(
        &self,
        export_id: Uuid,
        verify_replacement: bool,
    ) -> Result<Option<ExportReceiptDestination>, ExportHistoryError> {
        let Some(record) = self.access(|view| {
            view.receipts
                .into_iter()
                .find(|record| record.receipt.export_id == export_id)
        })?
        else {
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
pub(super) fn recover_receipts(
    project: &OwnedProject,
) -> io::Result<(ExportReceipts, ExportReceiptScan)> {
    let store = ExportReceipts::new(&project.project.folder, project.project.id);
    let mut view = store.scan()?;
    let mut committed: HashMap<_, _> = view
        .receipts
        .iter()
        .enumerate()
        .map(|(index, record)| (record.receipt.export_id, index))
        .collect();
    let unreadable_ids: HashSet<_> = view
        .unreadable
        .iter()
        .filter(|file| !ExportReceipts::is_intent(file))
        .filter_map(|file| ExportReceipts::file_id(file))
        .collect();

    for intent in std::mem::take(&mut view.intents) {
        let record = &intent.record;
        let id = record.receipt.export_id;
        let existing = committed.get(&id).map(|&index| &view.receipts[index]);
        if unreadable_ids.contains(&id) || existing.is_some_and(|existing| existing != record) {
            view.unreadable.push(intent.file);
            continue;
        }
        let result = if existing.is_some() {
            store.discard(&intent.file)
        } else {
            match recover_publication(project, &record.receipt, record.identity)
                .unwrap_or(Publication::Unconfirmed)
            {
                Publication::Confirmed => {
                    match sync_parent(&record.receipt.path)
                        .and_then(|_| store.commit(&intent.file, id))
                    {
                        Ok(()) => {
                            committed.insert(id, view.receipts.len());
                            view.receipts.push(intent.record);
                            tracing::info!(export_id = %id, "Recovered PNG export receipt");
                            continue;
                        }
                        Err(error) => Err(error),
                    }
                }
                Publication::Disproved => store.discard(&intent.file),
                Publication::Unconfirmed => {
                    view.intents.push(intent);
                    continue;
                }
            }
        };
        if let Err(error) = result {
            tracing::warn!(export_id = %id, kind = ?error.kind(), "Could not resolve PNG export intent");
            view.intents.push(intent);
        }
    }
    view.sort_receipts();
    view.unreadable.sort_unstable();
    Ok((store, view))
}

fn sync_parent(path: &Path) -> io::Result<()> {
    project_files::sync_directory(path.parent().ok_or(io::ErrorKind::InvalidData)?)
}

enum Publication {
    Confirmed,
    Disproved,
    Unconfirmed,
}

fn recover_publication(
    project: &OwnedProject,
    receipt: &WrittenPng,
    identity: Option<PublicationIdentity>,
) -> io::Result<Publication> {
    use Publication::{Confirmed, Disproved, Unconfirmed};

    let path = &receipt.path;
    if !path.parent().is_some_and(Path::is_dir) {
        return Ok(Unconfirmed);
    }
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Disproved),
        Err(error) => return Err(error),
    };
    let check = |metadata: &fs::Metadata| {
        if !metadata.is_file() {
            return Some(Disproved);
        }
        match identity.zip(PublicationIdentity::of(metadata)) {
            Some((staged, current)) if staged.matches_after_remount(current) => None,
            Some(_) => Some(Disproved),
            None => Some(Unconfirmed),
        }
    };
    if let Some(result) = check(&metadata) {
        return Ok(result);
    }
    let file = File::open(path)?;
    if let Some(result) = check(&file.metadata()?) {
        return Ok(result);
    }
    let mut bytes = Vec::new();
    (&file)
        .take(project_files::MAX_PNG_BYTES + 1)
        .read_to_end(&mut bytes)?;
    if let Some(result) = check(&file.metadata()?) {
        return Ok(result);
    }
    if bytes.len() as u64 > project_files::MAX_PNG_BYTES
        || project_files::png_hash(&bytes) != receipt.revision.sha256
    {
        return Ok(Disproved);
    }
    if !external_destination(path, &project.project.folder).is_ok_and(|external| external == *path)
    {
        return Ok(Unconfirmed);
    }
    Ok(check(&fs::symlink_metadata(path)?).unwrap_or(Confirmed))
}
