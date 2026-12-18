//! Device-local journal. The composite scope prevents a copied manifest in a
//! different folder from accidentally inheriting the original's queue.
use crate::{
    jobs::{GenerationJob, JobError, UsageLimitStatus},
    projects::Project,
};
use rusqlite::{Connection, OptionalExtension, params};
use rusqlite_migration::{M, Migrations};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

pub(crate) struct JobJournal {
    path: PathBuf,
    access: Mutex<()>,
}

fn unavailable<T>(_: T) -> JobError {
    JobError::JournalUnavailable
}

// Project acquisition canonicalizes the folder. Bind both values explicitly
// for every journal operation; a non-UTF-8 folder must not turn into SQL NULL.
fn scope(project: &Project) -> Result<(String, &str), JobError> {
    Ok((
        project.id.to_string(),
        project
            .folder
            .to_str()
            .ok_or(JobError::JournalUnavailable)?,
    ))
}

impl JobJournal {
    pub(crate) fn new(path: &Path) -> Result<Self, JobError> {
        let journal = Self {
            path: path.to_path_buf(),
            access: Mutex::new(()),
        };
        journal.with_connection(|connection| {
            Migrations::new(vec![M::up(
            "CREATE TABLE jobs (
            project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL,
            job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL,
            UNIQUE(project_id, folder, request_id)
        );",
        ), M::up("CREATE TABLE usage_limit (id INTEGER PRIMARY KEY CHECK(id = 1), status TEXT NOT NULL, image_limit_id TEXT);
            UPDATE jobs SET snapshot = json_set(snapshot, '$.request.projectId', project_id);")])
            .to_latest(connection)
            .map_err(unavailable)
        })?;
        Ok(journal)
    }

    // Polling and FIFO writes share this journal owner. SQLite's busy timeout
    // cannot guarantee a reader gets in between consecutive durable writes.
    // Serialize each operation, including connection close, without retaining
    // a connection across calls or changing SQLite's cross-process locking.
    fn with_connection<T>(
        &self,
        operation: impl FnOnce(&mut Connection) -> Result<T, JobError>,
    ) -> Result<T, JobError> {
        let _access = self.access.lock().map_err(unavailable)?;
        let mut connection = Connection::open(&self.path).map_err(unavailable)?;
        connection
            .busy_timeout(Duration::from_secs(5))
            .map_err(unavailable)?;
        operation(&mut connection)
    }

    pub(crate) fn usage_limit(&self) -> Result<(UsageLimitStatus, Option<String>), JobError> {
        let saved: Option<(String, Option<String>)> = self.with_connection(|connection| {
            connection
                .query_row(
                    "SELECT status, image_limit_id FROM usage_limit WHERE id = 1",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(unavailable)
        })?;
        saved
            .map(|(status, id)| Ok((serde_json::from_str(&status).map_err(unavailable)?, id)))
            .transpose()
            .map(|saved| saved.unwrap_or_default())
    }

    pub(crate) fn save_usage_limit(
        &self,
        status: UsageLimitStatus,
        image_limit_id: Option<&str>,
    ) -> Result<(), JobError> {
        self.with_connection(|connection| {
            connection.execute("INSERT INTO usage_limit (id, status, image_limit_id) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET status = excluded.status, image_limit_id = excluded.image_limit_id", params![serde_json::to_string(&status).map_err(unavailable)?, image_limit_id]).map_err(unavailable)?;
            Ok(())
        })
    }

    pub(crate) fn find_request(
        &self,
        project: &Project,
        request_id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        let (project_id, folder) = scope(project)?;
        let saved: Option<String> = self.with_connection(|connection| {
            connection.query_row("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND request_id = ?3", params![project_id, folder, request_id.to_string()], |row| row.get(0)).optional().map_err(unavailable)
        })?;
        saved
            .map(|snapshot| serde_json::from_str(&snapshot).map_err(unavailable))
            .transpose()
    }

    pub(crate) fn find_job(
        &self,
        project: &Project,
        job_id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        let (project_id, folder) = scope(project)?;
        let saved: Option<String> = self.with_connection(|connection| {
            connection.query_row(
                "SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND job_id = ?3",
                params![project_id, folder, job_id.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(unavailable)
        })?;
        saved
            .map(|snapshot| serde_json::from_str(&snapshot).map_err(unavailable))
            .transpose()
    }

    pub(crate) fn insert(
        &self,
        project: &Project,
        job: GenerationJob,
    ) -> Result<(GenerationJob, bool), JobError> {
        let (project_id, folder) = scope(project)?;
        let snapshot = serde_json::to_string(&job).map_err(unavailable)?;
        self.with_connection(|connection| {
            let inserted = connection.execute("INSERT INTO jobs (project_id, folder, request_id, job_id, snapshot) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(project_id, folder, request_id) DO NOTHING",
            params![project_id, folder, job.request.request_id.to_string(), job.id.to_string(), snapshot]).map_err(unavailable)?;
            if inserted == 1 {
                return Ok((job, true));
            }
            let saved: String = connection.query_row("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND request_id = ?3", params![project_id, folder, job.request.request_id.to_string()], |row| row.get(0)).map_err(unavailable)?;
            let saved: GenerationJob = serde_json::from_str(&saved).map_err(unavailable)?;
            if saved.request != job.request {
                return Err(JobError::InvalidRequest);
            }
            Ok((saved, false))
        })
    }

    pub(crate) fn save(&self, project: &Project, job: &GenerationJob) -> Result<(), JobError> {
        let (project_id, folder) = scope(project)?;
        let snapshot = serde_json::to_string(job).map_err(unavailable)?;
        let changed = self.with_connection(|connection| {
            connection.execute("UPDATE jobs SET snapshot = ?4 WHERE project_id = ?1 AND folder = ?2 AND job_id = ?3", params![project_id, folder, job.id.to_string(), snapshot]).map_err(unavailable)
        })?;
        if changed == 1 {
            Ok(())
        } else {
            Err(JobError::JournalUnavailable)
        }
    }

    pub(crate) fn list(&self, project: &Project) -> Result<Vec<GenerationJob>, JobError> {
        let (project_id, folder) = scope(project)?;
        let snapshots = self.with_connection(|connection| {
            let mut statement = connection.prepare("SELECT snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 ORDER BY rowid DESC").map_err(unavailable)?;
            let rows = statement
                .query_map(params![project_id, folder], |row| row.get::<_, String>(0))
                .map_err(unavailable)?;
            rows.collect::<rusqlite::Result<Vec<_>>>().map_err(unavailable)
        })?;
        snapshots
            .iter()
            .map(|snapshot| serde_json::from_str(snapshot).map_err(unavailable))
            .collect()
    }
}
