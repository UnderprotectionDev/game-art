use super::staging::{remove_opened, same_open_file, temp_path};
use super::write_png::{PngExportError, external_destination, external_folder, read_unchanged};
use super::{ExportInspection, ExportInspectionError, InspectedPng, InspectedReceipt, WrittenPng};
use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files::{
        self, ExportReceiptScan, ExportReceipts, ExportRecord, ExportStaging, PublicationIdentity,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs::{self, File, TryLockError},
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
    pub(super) project: Arc<OwnedProject>,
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
    pub(super) fn access<T>(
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
            let (_, mut view) = recover_receipts(&self.project, None)?;
            super::godot::name_earlier_deliveries(&self.project, &mut view);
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
            Ok(records) => records
                .into_iter()
                .map(|record| record.receipt)
                .find(|receipt| receipt.res_path.is_none())
                .map(|receipt| receipt.path),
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
    active: Option<Uuid>,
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
        if let Err(error) = clean_intent_temp(project, &record.receipt, record.identity) {
            tracing::warn!(kind = ?error.kind(), "PNG export intent staging cleanup failed");
        }
        let existing = committed.get(&id).map(|&index| &view.receipts[index]);
        if unreadable_ids.contains(&id) || existing.is_some_and(|existing| existing != record) {
            view.unreadable.push(intent.file);
            continue;
        }
        let result = if existing.is_some() {
            store.discard(&intent.file)
        } else {
            match recover_publication(project, record, &view.receipts)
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
    if let Err(error) =
        store.recover_staging(active, |id, trace| clean_trace_temp(project, id, trace))
    {
        tracing::warn!(kind = ?error.kind(), "PNG export staging recovery unavailable");
    }
    view.sort_receipts();
    view.unreadable.sort_unstable();
    Ok((store, view))
}

fn reachable_parent(project: &OwnedProject, folder: &Path) -> io::Result<bool> {
    if !folder.is_absolute() || folder.starts_with(&project.project.folder) {
        return Ok(false);
    }
    match fs::symlink_metadata(folder) {
        Ok(metadata) if metadata.is_dir() => Ok(folder.canonicalize()? == folder),
        Ok(_) => Ok(false),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

fn clean_intent_temp(
    project: &OwnedProject,
    receipt: &WrittenPng,
    identity: Option<PublicationIdentity>,
) -> io::Result<()> {
    let (Some(parent), Some(identity)) = (receipt.path.parent(), identity) else {
        return Ok(());
    };
    if !reachable_parent(project, parent)? {
        return Ok(());
    }
    let path = temp_path(parent, receipt.export_id);
    let Some(metadata) = temp_metadata(&path)? else {
        return Ok(());
    };
    if metadata.is_file()
        && PublicationIdentity::of(&metadata)
            .is_some_and(|found| identity.matches_after_remount(found))
        && let Some(file) = open_locked_temp(&path, &metadata)?
    {
        remove_opened(&path, &file)?;
    }
    Ok(())
}

fn clean_trace_temp(project: &OwnedProject, id: Uuid, trace: &ExportStaging) -> io::Result<bool> {
    let parent = &trace.destination_folder;
    if !reachable_parent(project, parent)? {
        return Ok(false);
    }
    let path = temp_path(parent, id);
    let Some(metadata) = temp_metadata(&path)? else {
        return Ok(true);
    };
    if !metadata.is_file() {
        return Ok(false);
    }
    let Some(file) = open_locked_temp(&path, &metadata)? else {
        return Ok(false);
    };
    let png =
        project_files::staged_export_source(&project.project.folder, &trace.revision_image_path)?;
    if read_prefix(&file, &png)? {
        remove_opened(&path, &file)?;
    } else if !same_open_file(&fs::symlink_metadata(&path)?, &metadata) {
        return Ok(false);
    }
    Ok(true)
}

fn read_prefix(mut file: &File, mut png: &[u8]) -> io::Result<bool> {
    let mut buffer = [0; 8192];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            return Ok(true);
        }
        let Some(rest) = png.strip_prefix(&buffer[..read]) else {
            return Ok(false);
        };
        png = rest;
    }
}

fn temp_metadata(path: &Path) -> io::Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn open_locked_temp(path: &Path, metadata: &fs::Metadata) -> io::Result<Option<File>> {
    let file = File::open(path)?;
    match file.try_lock() {
        Ok(()) if same_open_file(metadata, &file.metadata()?) => Ok(Some(file)),
        Ok(()) | Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(error)) => Err(error),
    }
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
    record: &ExportRecord,
    committed: &[ExportRecord],
) -> io::Result<Publication> {
    use Publication::{Confirmed, Disproved, Unconfirmed};

    let receipt = &record.receipt;
    let identity = record.identity;
    let path = &receipt.path;
    if !path.parent().is_some_and(Path::is_dir) {
        return Ok(Unconfirmed);
    }
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Disproved),
        Err(error) => return Err(error),
    };
    if metadata.is_file() && identity.is_none() && receipt.res_path.is_some() {
        return Ok(recover_godot_delivery(project, record, committed));
    }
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

/// Windows records no file identity, so only the bytes can settle whether an
/// interrupted delivery reached its path. Anything else stays unconfirmed.
fn recover_godot_delivery(
    project: &OwnedProject,
    record: &ExportRecord,
    committed: &[ExportRecord],
) -> Publication {
    let receipt = &record.receipt;
    let path = &receipt.path;
    let hash = |path: &Path| {
        let metadata = fs::symlink_metadata(path).ok()?;
        let (_, bytes) = read_unchanged(path, &metadata)?;
        Some(project_files::png_hash(&bytes))
    };
    let found = hash(path).filter(|_| {
        external_destination(path, &project.project.folder).is_ok_and(|external| external == *path)
    });
    let Some(found) = found else {
        return Publication::Unconfirmed;
    };
    let mut earlier = committed
        .iter()
        .filter(|earlier| earlier.receipt.revision.sha256 == found);
    let delivered_before = earlier.clone().any(|earlier| earlier.receipt.path == *path);
    let same_asset =
        |earlier: &ExportRecord| earlier.receipt.revision.asset_id == receipt.revision.asset_id;
    let intended = &receipt.revision.sha256;
    let staged = path
        .parent()
        .map(|parent| temp_path(parent, receipt.export_id));
    // Replacing a delivery renames the staged file away.
    let still_staged = || {
        staged
            .as_deref()
            .and_then(hash)
            .is_some_and(|staged| staged == *intended)
    };
    if found == *intended {
        // A moved Godot project can bring these bytes along from its old path.
        let mut chosen_roots = None;
        let may_have_moved = record.replaces_export_id.is_some()
            && earlier.any(|earlier| {
                same_asset(earlier)
                    && (earlier.receipt.res_path == receipt.res_path
                        || super::godot::earlier_res_path(
                            project,
                            &earlier.receipt,
                            &mut chosen_roots,
                        ) == receipt.res_path)
            });
        if !delivered_before && !may_have_moved {
            return Publication::Confirmed;
        }
        // The path did not hold these bytes when the delivery started, so the
        // staged file tells whether it is the delivery that brought them.
        let replaced_other_bytes = record.replaces_export_id.is_none_or(|replaced| {
            committed.iter().any(|earlier| {
                earlier.receipt.export_id == replaced
                    && earlier.receipt.revision.sha256 != *intended
            })
        });
        let staged_gone = staged.as_deref().is_some_and(|staged| {
            fs::symlink_metadata(staged).is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        });
        return if replaced_other_bytes && staged_gone {
            Publication::Confirmed
        } else if replaced_other_bytes && record.replaces_export_id.is_some() && still_staged() {
            Publication::Disproved
        } else {
            Publication::Unconfirmed
        };
    }
    let still_replaceable = delivered_before
        || earlier.any(|earlier| {
            same_asset(earlier) && record.replaces_export_id == Some(earlier.receipt.export_id)
        });
    if still_replaceable && still_staged() {
        Publication::Disproved
    } else {
        Publication::Unconfirmed
    }
}
