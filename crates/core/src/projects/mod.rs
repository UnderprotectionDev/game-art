use crate::storage::project_files::{self, Manifest};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, TryLockError},
    path::{Path, PathBuf},
    sync::Arc,
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Project {
    pub id: Uuid,
    pub name: String,
    pub folder: PathBuf,
    pub generation_records: Vec<GenerationRecordEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationRecordEntry {
    pub result_id: Uuid,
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
    #[error("Generation job recovery failed")]
    JobRecoveryFailed,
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
        .try_fold(0_u64, |count, entry| entry.map(|_| count + 1))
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
    _ownership: ProjectOwnership,
    pub(crate) cancellation: CancellationToken,
    // A token check alone cannot order cancellation against the publishing rename.
    publication: std::sync::Mutex<()>,
    pub(crate) approval: std::sync::Mutex<()>,
    pub(crate) export_receipts: std::sync::Mutex<()>,
    pub(crate) known_approvals: crate::assets::KnownApprovals,
    pub(crate) recovered_jobs: std::sync::Mutex<bool>,
}

impl OwnedProject {
    /// Order closing the session against the visibility point of a local
    /// result. No image calculation, staging IO or fsync runs under this gate.
    pub(crate) fn commit_publication<T>(
        &self,
        commit: impl FnOnce() -> Result<T, ProjectError>,
    ) -> Result<T, ProjectError> {
        let _gate = self
            .publication
            .lock()
            .map_err(|_| ProjectError::WriteFailed)?;
        if self.cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        commit()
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

fn acquire(folder: &Path) -> Result<ProjectOwnership, ProjectError> {
    let file = File::open(folder).map_err(|_| ProjectError::InvalidFolder)?;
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

pub struct ReferencePreviewOperation {
    project: Arc<OwnedProject>,
    revision_id: Uuid,
}

impl ReferencePreviewOperation {
    pub fn run(self) -> Result<Vec<u8>, ProjectError> {
        self.read(project_files::reference_preview)
    }

    pub fn run_at_actual_size(self) -> Result<Vec<u8>, ProjectError> {
        self.read(|project, revision_id| {
            project_files::resolve_reference(project, revision_id).map(|reference| reference.bytes)
        })
    }

    fn read(
        self,
        preview: impl FnOnce(&Project, Uuid) -> Result<Vec<u8>, ProjectError>,
    ) -> Result<Vec<u8>, ProjectError> {
        let preview = preview(&self.project.project, self.revision_id);
        // The Project may have been closed while the PNG was read.
        if self.project.cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        preview
    }
}

pub struct ProjectSnapshot(Option<Arc<OwnedProject>>);

impl ProjectSnapshot {
    /// Approved entries are committed asynchronously; read their portable
    /// records rather than treating the open-time snapshot as current.
    pub fn read(self) -> Result<Option<Project>, ProjectError> {
        let Some(owned) = self.0 else {
            return Ok(None);
        };
        let entries = owned
            .known_approvals
            .read(&owned.project.folder, &owned.cancellation);
        // The Project may have been closed while its records were read.
        if owned.cancellation.is_cancelled() {
            return Ok(None);
        }
        let mut project = owned.project.clone();
        project
            .generation_records
            .retain(|entry| entry.approved_revision.is_none());
        project.generation_records.extend(entries?);
        Ok(Some(project))
    }
}

impl Projects {
    pub fn current(&self) -> Option<&Project> {
        self.active.as_ref().map(|owned| &owned.project)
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
        self.prepare_reference_preview(project_id, revision_id)?
            .run()
    }

    /// Like `snapshot`, reads PNGs without holding the lock around `Projects`.
    pub fn prepare_reference_preview(
        &self,
        project_id: Uuid,
        revision_id: Uuid,
    ) -> Result<ReferencePreviewOperation, ProjectError> {
        let project = self
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .ok_or(ProjectError::RecordInvalid)?;
        Ok(ReferencePreviewOperation {
            project,
            revision_id,
        })
    }

    /// Background operations retain the same OS ownership handle.
    pub(crate) fn lease(&self) -> Option<Arc<OwnedProject>> {
        self.active.clone()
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
        let mut generation_records = project_files::recover(&folder)?;
        crate::assets::mark_active_revisions(&mut generation_records)?;
        let project = Project {
            id: manifest.id,
            name: manifest.name,
            folder,
            generation_records,
        };
        self.active = Some(Arc::new(OwnedProject {
            project: project.clone(),
            _ownership: ownership,
            cancellation: CancellationToken::new(),
            publication: std::sync::Mutex::new(()),
            approval: std::sync::Mutex::new(()),
            export_receipts: std::sync::Mutex::new(()),
            known_approvals: crate::assets::KnownApprovals::new(&project.generation_records),
            recovered_jobs: std::sync::Mutex::new(false),
        }));
        tracing::info!(project_id = %project.id, "Project opened");
        Ok(project)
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
        let generation_records =
            project_files::create(&folder, &manifest, crate::assets::mark_active_revisions)?;
        let project = Project {
            id,
            name: manifest.name,
            folder,
            generation_records,
        };
        self.active = Some(Arc::new(OwnedProject {
            project: project.clone(),
            _ownership: ownership,
            cancellation: CancellationToken::new(),
            publication: std::sync::Mutex::new(()),
            approval: std::sync::Mutex::new(()),
            export_receipts: std::sync::Mutex::new(()),
            known_approvals: crate::assets::KnownApprovals::new(&project.generation_records),
            recovered_jobs: std::sync::Mutex::new(false),
        }));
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
