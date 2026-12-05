//! Device-local journal. The composite scope prevents a copied manifest in a
//! different folder from accidentally inheriting the original's queue.
use crate::{
    jobs::{GenerationJob, JobError},
    projects::Project,
};
use rusqlite::{Connection, OptionalExtension, params};
use rusqlite_migration::{M, Migrations};
use std::{
    path::{Path, PathBuf},
    time::Duration,
};

pub(crate) struct JobJournal {
    path: PathBuf,
}

fn unavailable<T>(_: T) -> JobError {
    JobError::JournalUnavailable
}

impl JobJournal {
    pub(crate) fn new(path: &Path) -> Result<Self, JobError> {
        let journal = Self {
            path: path.to_path_buf(),
        };
        let mut connection = journal.connect()?;
        Migrations::new(vec![M::up(
            "CREATE TABLE jobs (
            project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL,
            job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL,
            UNIQUE(project_id, folder, request_id)
        );",
        )])
        .to_latest(&mut connection)
        .map_err(unavailable)?;
        Ok(journal)
    }

    fn connect(&self) -> Result<Connection, JobError> {
        let connection = Connection::open(&self.path).map_err(unavailable)?;
        connection
            .busy_timeout(Duration::from_secs(5))
            .map_err(unavailable)?;
        Ok(connection)
    }

    pub(crate) fn find_request(
        &self,
        project: &Project,
        request_id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        let connection = self.connect()?;
        let saved: Option<String> = connection.query_row("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND request_id = ?3", params![project.id.to_string(), project.folder.to_str(), request_id.to_string()], |row| row.get(0)).optional().map_err(unavailable)?;
        saved
            .map(|snapshot| serde_json::from_str(&snapshot).map_err(unavailable))
            .transpose()
    }

    pub(crate) fn find_job(
        &self,
        project: &Project,
        job_id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        let connection = self.connect()?;
        let saved: Option<String> = connection
            .query_row(
                "SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND job_id = ?3",
                params![
                    project.id.to_string(),
                    project.folder.to_str(),
                    job_id.to_string()
                ],
                |row| row.get(0),
            )
            .optional()
            .map_err(unavailable)?;
        saved
            .map(|snapshot| serde_json::from_str(&snapshot).map_err(unavailable))
            .transpose()
    }

    pub(crate) fn insert(
        &self,
        project: &Project,
        job: GenerationJob,
    ) -> Result<(GenerationJob, bool), JobError> {
        let connection = self.connect()?;
        let snapshot = serde_json::to_string(&job).map_err(unavailable)?;
        let inserted = connection.execute("INSERT INTO jobs (project_id, folder, request_id, job_id, snapshot) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(project_id, folder, request_id) DO NOTHING",
            params![project.id.to_string(), project.folder.to_str(), job.request.request_id.to_string(), job.id.to_string(), snapshot]).map_err(unavailable)?;
        if inserted == 1 {
            return Ok((job, true));
        }
        let saved: String = connection.query_row("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND request_id = ?3", params![project.id.to_string(), project.folder.to_str(), job.request.request_id.to_string()], |row| row.get(0)).map_err(unavailable)?;
        Ok((serde_json::from_str(&saved).map_err(unavailable)?, false))
    }

    pub(crate) fn save(&self, project: &Project, job: &GenerationJob) -> Result<(), JobError> {
        let connection = self.connect()?;
        let changed = connection.execute("UPDATE jobs SET snapshot = ?4 WHERE project_id = ?1 AND folder = ?2 AND job_id = ?3", params![project.id.to_string(), project.folder.to_str(), job.id.to_string(), serde_json::to_string(job).map_err(unavailable)?]).map_err(unavailable)?;
        if changed == 1 {
            Ok(())
        } else {
            Err(JobError::JournalUnavailable)
        }
    }

    pub(crate) fn list(&self, project: &Project) -> Result<Vec<GenerationJob>, JobError> {
        let connection = self.connect()?;
        let mut statement = connection.prepare("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 ORDER BY rowid DESC").map_err(unavailable)?;
        let rows = statement
            .query_map(
                params![project.id.to_string(), project.folder.to_str()],
                |row| row.get::<_, String>(0),
            )
            .map_err(unavailable)?;
        rows.map(|row| serde_json::from_str(&row.map_err(unavailable)?).map_err(unavailable))
            .collect()
    }
}
