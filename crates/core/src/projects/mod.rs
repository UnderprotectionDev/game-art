use crate::storage::project_files::{self, Manifest};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, TryLockError},
    io,
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Project {
    pub id: Uuid,
    pub name: String,
    pub folder: PathBuf,
    pub saved_results: Vec<SavedResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavedResult {
    pub result_id: Uuid,
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub record_path: PathBuf,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ProjectError {
    #[error("Enter a valid project name")]
    InvalidName,
    #[error("Choose an accessible project folder")]
    InvalidFolder,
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
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateProjectInput {
    pub name: String,
}

struct OwnedProject {
    project: Project,
    // The OS releases ownership when this handle is dropped or the process exits.
    _ownership: File,
}

/// The execution owner's active project. Keep this owner alive for the
/// entire duration that project operations may modify files.
#[derive(Default)]
pub struct Projects {
    active: Option<OwnedProject>,
}

fn acquire(folder: &Path) -> Result<File, ProjectError> {
    let file = File::open(folder).map_err(|_| ProjectError::InvalidFolder)?;
    match file.try_lock() {
        Ok(()) => Ok(file),
        Err(TryLockError::WouldBlock) => Err(ProjectError::OwnershipBlocked),
        Err(TryLockError::Error(_)) => Err(ProjectError::WriteFailed),
    }
}

impl Projects {
    pub fn current(&self) -> Option<&Project> {
        self.active.as_ref().map(|owned| &owned.project)
    }

    pub fn close(&mut self) {
        if let Some(owned) = self.active.take() {
            tracing::info!(project_id = %owned.project.id, "Project closed");
        }
    }

    pub fn open(&mut self, folder: &Path) -> Result<Project, ProjectError> {
        if self.active.is_some() {
            return Err(ProjectError::ProjectActive);
        }
        let folder = fs::canonicalize(folder).map_err(|_| ProjectError::InvalidFolder)?;
        if !folder.is_dir() || folder.to_str().is_none() {
            return Err(ProjectError::InvalidFolder);
        }
        let ownership = acquire(&folder)?;
        let manifest = project_files::read_manifest(&folder)?;
        let saved_results = project_files::recover(&folder)?;
        let project = Project {
            id: manifest.id,
            name: manifest.name,
            folder,
            saved_results,
        };
        self.active = Some(OwnedProject {
            project: project.clone(),
            _ownership: ownership,
        });
        tracing::info!(project_id = %project.id, "Project opened");
        Ok(project)
    }

    pub fn create(&mut self, folder: &Path, name: &str) -> Result<Project, ProjectError> {
        if self.active.is_some() {
            return Err(ProjectError::ProjectActive);
        }
        let name = name.trim();
        if name.is_empty() {
            return Err(ProjectError::InvalidName);
        }
        let folder = fs::canonicalize(folder).map_err(|_| ProjectError::InvalidFolder)?;
        if !folder.is_dir() || folder.to_str().is_none() {
            return Err(ProjectError::InvalidFolder);
        }
        let ownership = acquire(&folder)?;
        let id = Uuid::new_v4();
        let project = Project {
            id,
            name: name.to_owned(),
            folder,
            saved_results: Vec::new(),
        };
        let manifest = Manifest {
            schema_version: 1,
            id,
            name: project.name.clone(),
        };
        project_files::create(&project.folder, &manifest).map_err(|error| {
            if error.kind() == io::ErrorKind::AlreadyExists {
                ProjectError::ProjectExists
            } else {
                ProjectError::WriteFailed
            }
        })?;
        self.active = Some(OwnedProject {
            project: project.clone(),
            _ownership: ownership,
        });
        tracing::info!(project_id = %id, "Project created");
        Ok(project)
    }
}
