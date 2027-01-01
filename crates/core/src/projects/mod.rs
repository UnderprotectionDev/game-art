use crate::assets::{UsableApprovals, usable_approvals};
use crate::storage::project_files::{self, Manifest};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs::{self, File, TryLockError},
    path::{Path, PathBuf},
    sync::{Arc, Condvar, Mutex, PoisonError},
    time::Duration,
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

const PROJECT_LOCK_NAME: &str = ".gameartcraft.lock";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Project {
    pub id: Uuid,
    pub name: String,
    pub folder: PathBuf,
    pub generation_records: Vec<GenerationRecordEntry>,
    /// Records found damaged at open or since. They and everything that depends on
    /// them stay out of the usable set; their files are never changed.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub damaged_records: Vec<DamagedRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectIdentity {
    pub id: Uuid,
    pub folder: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DamagedRecord {
    /// Absent when the record is too damaged to name its result.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result_id: Option<Uuid>,
    pub kind: DamagedRecordKind,
    pub record_path: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_path: Option<PathBuf>,
    pub reason: DamageReason,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DamagedRecordKind {
    Source,
    Candidate,
    Revision,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DamageReason {
    /// The record's own PNG is missing.
    MissingImage,
    /// The PNG exists but its bytes, size or pixels differ from the record.
    ImageMismatch,
    /// The record file is missing, unreadable or fails validation.
    InvalidRecord,
    /// Its Source or a parent result is missing or damaged.
    BrokenLineage,
    /// Its Asset's Revision chain is incomplete or inconsistent.
    InvalidApproval,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationRecordEntry {
    pub result_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ui_kit: Option<crate::ui_kits::UiKitIntent>,
    /// Set on an approved direction view of a character.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view: Option<crate::characters::SavedView>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clip: Option<crate::animations::SavedClip>,
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub record_path: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub approved_revision: Option<crate::generation::RevisionReference>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub approved_candidate_result_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub correction_parent: Option<crate::generation::RevisionReference>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_revision: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revision_result: Option<crate::assets::ResultMetadata>,
    /// The Asset's display name, repeated on every Revision of the Asset.
    /// Absent on Assets approved before names existed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asset_name: Option<String>,
    /// A Revision of a tileset, which only the tileset approval can follow.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub tileset: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ProjectError {
    #[error("Enter a valid project name")]
    InvalidName,
    #[error("Choose an accessible project folder")]
    InvalidFolder,
    #[error("Choose a writable project folder")]
    FolderNotWritable,
    #[error("Another process owns this project folder")]
    OwnershipBlocked,
    #[error("A project already exists in this folder")]
    ProjectExists,
    #[error("A project is already active")]
    ProjectActive,
    #[error("Could not write the project manifest")]
    WriteFailed,
    #[error("Choose a project folder first")]
    FolderRequired,
    #[error("No project manifest was found")]
    ManifestMissing,
    #[error("The project manifest is invalid")]
    ManifestInvalid,
    #[error("The project file schema version is unsupported")]
    UnsupportedVersion,
    #[error("A saved generation record or image is invalid")]
    RecordInvalid,
    #[error("Generation job shutdown persistence failed")]
    JobCloseFailed,
    #[error("Generation jobs did not drain before the deadline")]
    JobDrainTimeout,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateProjectInput {
    pub name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderInspection {
    pub folder: PathBuf,
    pub existing_entries: u64,
    pub project_name: Option<String>,
}

/// Read-only metadata for the native-selected folder. Opening/creation still
/// validates the manifest and acquires the OS lock in the existing owner.
pub fn inspect_folder(path: &Path) -> Result<FolderInspection, ProjectError> {
    let folder = path
        .canonicalize()
        .map_err(|_| ProjectError::InvalidFolder)?;
    let existing_entries = fs::read_dir(&folder)
        .map_err(|_| ProjectError::InvalidFolder)?
        .try_fold(0_u64, |count, entry| {
            let entry = entry?;
            if cfg!(windows)
                && entry.file_name().eq_ignore_ascii_case(PROJECT_LOCK_NAME)
                && entry.file_type()?.is_file()
                && entry.metadata()?.len() == 0
            {
                return Ok(count);
            }
            Ok::<_, std::io::Error>(count + 1)
        })
        .map_err(|_| ProjectError::InvalidFolder)?;
    let project_name = project_files::read_manifest(&folder)
        .ok()
        .map(|manifest| manifest.name);
    Ok(FolderInspection {
        folder,
        existing_entries,
        project_name,
    })
}

pub(crate) struct OwnedProject {
    pub(crate) project: Project,
    // Declared before ownership so it is released while the lock is held.
    _quarantine: project_files::Quarantine,
    _ownership: ProjectOwnership,
    pub(crate) cancellation: CancellationToken,
    // A token check alone cannot order cancellation against the publishing rename.
    publication: Mutex<u64>,
    pub(crate) approval: std::sync::Mutex<()>,
    pub(crate) clip_review: std::sync::Mutex<()>,
    pub(crate) clip_edits: std::sync::Mutex<crate::animations::clip_editor::ClipSessions>,
    pub(crate) reference_set_writes: std::sync::Mutex<()>,
    pub(crate) style_writes: std::sync::Mutex<()>,
    pub(crate) export_receipts: std::sync::Mutex<()>,
    pub(crate) godot_deliveries: std::sync::Mutex<()>,
    pub(crate) known_approvals: crate::assets::KnownApprovals,
    pub(crate) recovered_jobs: std::sync::Mutex<bool>,
    /// Results reserved by the project's trash journal.
    discarded: std::sync::Mutex<HashSet<Uuid>>,
    // Signal drain only after the ownership lock has been released.
    _lease: ProjectLease,
}

impl OwnedProject {
    /// Order closing the session against the visibility point of a local
    /// result. No image calculation, staging IO or fsync runs under this gate.
    pub(crate) fn commit_publication<T>(
        &self,
        commit: impl FnOnce() -> Result<T, ProjectError>,
    ) -> Result<T, ProjectError> {
        self.commit_publication_at(None, commit)?
            .ok_or(ProjectError::WriteFailed)
    }

    /// Whether a publication failed because the Project closed first.
    pub(crate) fn refused_by_close(&self, error: ProjectError) -> bool {
        error == ProjectError::RecordInvalid && self.cancellation.is_cancelled()
    }

    pub(crate) fn publication_version(&self) -> Result<u64, ProjectError> {
        self.publication
            .lock()
            .map(|version| *version)
            .map_err(|_| ProjectError::WriteFailed)
    }

    /// Close and concurrent publications are ordered before a validated move.
    /// A changed version requires the caller to recheck its disk snapshot.
    pub(crate) fn commit_publication_at<T>(
        &self,
        expected: Option<u64>,
        commit: impl FnOnce() -> Result<T, ProjectError>,
    ) -> Result<Option<T>, ProjectError> {
        let mut version = self
            .publication
            .lock()
            .map_err(|_| ProjectError::WriteFailed)?;
        if self.cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        if expected.is_some_and(|expected| expected != *version) {
            return Ok(None);
        }
        *version = version.wrapping_add(1);
        commit().map(Some)
    }

    /// Roll back a move that became visible before a later I/O failure.
    pub(crate) fn rollback_publication(&self, rollback: impl FnOnce()) {
        let mut version = self
            .publication
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        *version = version.wrapping_add(1);
        rollback();
    }

    pub(crate) fn mark_discarded(&self, ids: &[Uuid], discarded: bool) {
        let mut set = self
            .discarded
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        for id in ids {
            if discarded {
                set.insert(*id);
            } else {
                set.remove(id);
            }
        }
    }

    pub(crate) fn discarded(&self) -> HashSet<Uuid> {
        self.discarded
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    pub(crate) fn any_discarded(&self, ids: &[Uuid]) -> bool {
        let set = self
            .discarded
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        ids.iter().any(|id| set.contains(id))
    }

    pub(crate) fn cancel(&self) {
        let _gate = self
            .publication
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.cancellation.cancel();
    }
}

/// The execution owner's active project. Keep this owner alive for the
/// entire duration that project operations may modify files.
#[derive(Default)]
pub struct Projects {
    active: Option<Arc<OwnedProject>>,
    live: ClosedProjectsWaiter,
}

#[derive(Default)]
struct LiveProjects {
    count: Mutex<usize>,
    released: Condvar,
}

#[derive(Clone, Default)]
pub struct ClosedProjectsWaiter(Arc<LiveProjects>);

impl ClosedProjectsWaiter {
    fn track(&self) -> ProjectLease {
        *self.0.count.lock().unwrap_or_else(PoisonError::into_inner) += 1;
        ProjectLease(self.0.clone())
    }

    pub fn wait(&self, timeout: Duration) -> bool {
        let count = self.0.count.lock().unwrap_or_else(PoisonError::into_inner);
        let (count, _) = self
            .0
            .released
            .wait_timeout_while(count, timeout, |count| *count != 0)
            .unwrap_or_else(PoisonError::into_inner);
        *count == 0
    }
}

struct ProjectLease(Arc<LiveProjects>);

impl Drop for ProjectLease {
    fn drop(&mut self) {
        let mut count = self.0.count.lock().unwrap_or_else(PoisonError::into_inner);
        *count -= 1;
        if *count == 0 {
            self.0.released.notify_all();
        }
    }
}

struct ProjectOwnership(File);

impl Drop for ProjectOwnership {
    fn drop(&mut self) {
        // Release on the last lease, even if a concurrent fork/exec briefly
        // inherited the descriptor. Closing alone waits for every duplicate.
        // Process crashes still release ownership through the OS.
        if let Err(error) = self.0.unlock() {
            tracing::warn!(%error, "Project ownership unlock failed");
        }
    }
}

#[cfg(not(windows))]
fn open_ownership_file(folder: &Path) -> Result<File, ProjectError> {
    File::open(folder).map_err(|_| ProjectError::InvalidFolder)
}

#[cfg(windows)]
fn open_ownership_file(folder: &Path) -> Result<File, ProjectError> {
    use std::os::windows::fs::{MetadataExt, OpenOptionsExt};

    const FILE_SHARE_READ: u32 = 0x0000_0001;
    const FILE_SHARE_WRITE: u32 = 0x0000_0002;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
    const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;

    // Windows cannot byte-lock a directory handle. Keep the lock file at a
    // stable path and deny deletion while an owner or contender has it open.
    let file = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
        .open(folder.join(PROJECT_LOCK_NAME))
        .map_err(|error| {
            tracing::warn!(kind = ?error.kind(), "Project lock file open failed");
            ProjectError::FolderNotWritable
        })?;
    let metadata = file.metadata().map_err(|_| ProjectError::WriteFailed)?;
    if !metadata.is_file()
        || metadata.len() != 0
        || metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
    {
        return Err(ProjectError::WriteFailed);
    }
    Ok(file)
}

fn acquire(folder: &Path) -> Result<ProjectOwnership, ProjectError> {
    let file = open_ownership_file(folder)?;
    match file.try_lock() {
        Ok(()) => {
            let ownership = ProjectOwnership(file);
            // Test effective filesystem permissions (including ACLs and
            // read-only volumes), not just the directory's mode bits.
            // Never open, truncate or replace a user's existing file.
            let probe = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
            let probe_file = File::options()
                .write(true)
                .create_new(true)
                .open(&probe)
                .map_err(|_| ProjectError::FolderNotWritable)?;
            drop(probe_file);
            fs::remove_file(probe).map_err(|_| ProjectError::FolderNotWritable)?;
            Ok(ownership)
        }
        Err(TryLockError::WouldBlock) => Err(ProjectError::OwnershipBlocked),
        Err(TryLockError::Error(_)) => Err(ProjectError::WriteFailed),
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReferencePreviewError {
    ProjectRequired,
    ArtifactUnavailable,
}

pub struct ReferencePreviewOperation {
    project: Arc<OwnedProject>,
    revision_id: Uuid,
}

impl ReferencePreviewOperation {
    pub fn run(self) -> Result<Vec<u8>, ReferencePreviewError> {
        self.read(project_files::reference_preview)
    }

    pub fn run_at_actual_size(self) -> Result<Vec<u8>, ReferencePreviewError> {
        self.read(|project, revision_id| {
            project_files::resolve_reference(project, revision_id).map(|reference| reference.bytes)
        })
    }

    fn read(
        self,
        preview: impl FnOnce(&Project, Uuid) -> Result<Vec<u8>, ProjectError>,
    ) -> Result<Vec<u8>, ReferencePreviewError> {
        let preview = preview(&self.project.project, self.revision_id);
        // The Project may have been closed while the PNG was read.
        if self.project.cancellation.is_cancelled() {
            return Err(ReferencePreviewError::ProjectRequired);
        }
        preview.map_err(|_| ReferencePreviewError::ArtifactUnavailable)
    }
}

pub struct ProjectSnapshot(Option<Arc<OwnedProject>>);

impl ProjectSnapshot {
    /// Approved entries are committed asynchronously; read their portable
    /// records rather than treating the open-time snapshot as current. What was
    /// damaged since joins what the opening found.
    pub fn read(self) -> Result<Option<Project>, ProjectError> {
        let Some(owned) = self.0 else {
            return Ok(None);
        };
        let usable = usable_approvals(&owned);
        // The Project may have been closed while its records were read.
        if owned.cancellation.is_cancelled() {
            return Ok(None);
        }
        let UsableApprovals {
            entries, damaged, ..
        } = usable?;
        let mut project = owned.project.clone();
        project.generation_records.retain(|entry| {
            entry.approved_revision.is_none()
                && !owned.any_discarded(&[entry.result_id])
                && !damaged
                    .iter()
                    .any(|record| record.result_id == Some(entry.result_id))
        });
        project.generation_records.extend(entries);
        project.damaged_records.extend(damaged);
        Ok(Some(project))
    }
}

impl Projects {
    pub fn current(&self) -> Option<&Project> {
        self.active.as_ref().map(|owned| &owned.project)
    }

    pub fn identity(&self) -> Option<ProjectIdentity> {
        self.current().map(|project| ProjectIdentity {
            id: project.id,
            folder: project.folder.clone(),
        })
    }

    pub fn current_snapshot(&self) -> Result<Option<Project>, ProjectError> {
        self.snapshot().read()
    }

    /// Leases the active Project so callers can read its PNGs without holding
    /// the lock around `Projects`.
    pub fn snapshot(&self) -> ProjectSnapshot {
        ProjectSnapshot(self.lease())
    }

    pub fn reference_preview(
        &self,
        project_id: Uuid,
        revision_id: Uuid,
    ) -> Result<Vec<u8>, ProjectError> {
        self.prepare_reference_preview(project_id, revision_id)
            .and_then(ReferencePreviewOperation::run)
            .map_err(|_| ProjectError::RecordInvalid)
    }

    /// Like `snapshot`, reads PNGs without holding the lock around `Projects`.
    pub fn prepare_reference_preview(
        &self,
        project_id: Uuid,
        revision_id: Uuid,
    ) -> Result<ReferencePreviewOperation, ReferencePreviewError> {
        let project = self
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .ok_or(ReferencePreviewError::ProjectRequired)?;
        Ok(ReferencePreviewOperation {
            project,
            revision_id,
        })
    }

    /// Background operations retain the same OS ownership handle.
    pub(crate) fn lease(&self) -> Option<Arc<OwnedProject>> {
        self.active.clone()
    }

    pub fn closed_projects_waiter(&self) -> ClosedProjectsWaiter {
        self.live.clone()
    }

    pub fn close(&mut self) {
        if let Some(owned) = self.active.take() {
            owned.cancel();
            tracing::info!(project_id = %owned.project.id, "Project closed");
        }
    }

    fn acquire_folder(&self, folder: &Path) -> Result<(PathBuf, ProjectOwnership), ProjectError> {
        if self.active.is_some() {
            return Err(ProjectError::ProjectActive);
        }
        let folder = fs::canonicalize(folder).map_err(|_| ProjectError::InvalidFolder)?;
        if !folder.is_dir() || folder.to_str().is_none() {
            return Err(ProjectError::InvalidFolder);
        }
        let ownership = acquire(&folder)?;
        Ok((folder, ownership))
    }

    pub fn open(&mut self, folder: &Path) -> Result<Project, ProjectError> {
        let (folder, ownership) = self.acquire_folder(folder)?;
        let manifest = project_files::read_manifest(&folder)?;
        let discarded = project_files::recover_trash(&folder, manifest.id);
        let recovery = project_files::recover(&folder, &discarded, &CancellationToken::new())?;
        project_files::clean_leftovers(&folder, &recovery);
        let project = self.own(manifest, folder, recovery, ownership, discarded);
        tracing::info!(project_id = %project.id, damaged_records = project.damaged_records.len(), "Project opened");
        Ok(project)
    }

    fn own(
        &mut self,
        manifest: Manifest,
        folder: PathBuf,
        recovery: project_files::Recovery,
        ownership: ProjectOwnership,
        discarded: HashSet<Uuid>,
    ) -> Project {
        let project = Project {
            id: manifest.id,
            name: manifest.name,
            folder,
            generation_records: recovery.entries,
            damaged_records: recovery.damaged,
        };
        for damaged in &project.damaged_records {
            tracing::warn!(project_id = %project.id, result_id = ?damaged.result_id, kind = ?damaged.kind, reason = ?damaged.reason, "Damaged Generation Record left out of the Project");
        }
        self.active = Some(Arc::new(OwnedProject {
            project: project.clone(),
            _quarantine: project_files::Quarantine::hold(&project.folder, &project.damaged_records),
            _ownership: ownership,
            cancellation: CancellationToken::new(),
            publication: Mutex::new(0),
            clip_review: std::sync::Mutex::new(()),
            clip_edits: std::sync::Mutex::default(),
            approval: std::sync::Mutex::new(()),
            reference_set_writes: std::sync::Mutex::new(()),
            style_writes: std::sync::Mutex::new(()),
            export_receipts: std::sync::Mutex::new(()),
            godot_deliveries: std::sync::Mutex::new(()),
            known_approvals: crate::assets::KnownApprovals::new(&project.generation_records),
            recovered_jobs: std::sync::Mutex::new(false),
            discarded: Mutex::new(discarded),
            _lease: self.live.track(),
        }));
        project
    }

    pub fn create(&mut self, folder: &Path, name: &str) -> Result<Project, ProjectError> {
        let name = name.trim();
        if name.is_empty() {
            return Err(ProjectError::InvalidName);
        }
        let (folder, ownership) = self.acquire_folder(folder)?;
        let id = Uuid::new_v4();
        let manifest = Manifest {
            schema_version: 1,
            id,
            name: name.to_owned(),
        };
        let recovery = project_files::create(&folder, &manifest)?;
        project_files::clean_leftovers(&folder, &recovery);
        let project = self.own(manifest, folder, recovery, ownership, HashSet::new());
        tracing::info!(project_id = %id, "Project created");
        Ok(project)
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn last_project_lease_releases_lock_even_with_inherited_descriptor() {
        let folder = tempfile::tempdir().unwrap();
        let mut projects = Projects::default();
        projects.create(folder.path(), "Project").unwrap();
        let lease = projects.lease().unwrap();
        // Model a descriptor inherited during another thread's fork/exec.
        let inherited = lease._ownership.0.try_clone().unwrap();
        projects.close();

        let mut contender = Projects::default();
        assert_eq!(
            contender.open(folder.path()),
            Err(ProjectError::OwnershipBlocked)
        );
        drop(lease);
        contender.open(folder.path()).unwrap();
        drop(inherited);
    }
}
