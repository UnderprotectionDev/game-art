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
