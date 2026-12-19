//! Device-local journal. The composite scope prevents a copied manifest in a
//! different folder from accidentally inheriting the original's queue.
use super::project_files::sync_directory;
use crate::{
    jobs::{GenerationJob, JobError, UsageLimitStatus},
    projects::Project,
};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use rusqlite_migration::{M, Migrations};
use serde::{Deserialize, Serialize};
use std::{
    fs::{File, OpenOptions},
    io::{Read, Seek, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

#[derive(Default)]
pub(crate) struct UsageLimitSnapshot {
    pub status: UsageLimitStatus,
    pub epoch: i64,
    pub image_limit_id: Option<String>,
    pub recovery: Vec<u8>,
    pub unversioned_scope: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct UsageLimitRecovery {
    #[serde(rename = "id")]
    observation_id: uuid::Uuid,
    base_epoch: Option<i64>,
    image_limit_id: Option<String>,
}

pub(crate) struct JobJournal {
    path: PathBuf,
    access: Mutex<()>,
    volatile_recovery: Mutex<Vec<u8>>,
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
            volatile_recovery: Mutex::new(Vec::new()),
        };
        // The migration library reads user_version before starting its SQL
        // transaction. Serialize that read and the migration across processes.
        let _guard = journal.lock_usage_limit()?;
        let parent = path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        sync_directory(parent).map_err(unavailable)?;
        journal.with_connection(|connection| {
            connection.set_transaction_behavior(TransactionBehavior::Immediate);
            Migrations::new(vec![
                M::up(
                    "CREATE TABLE jobs (
                        project_id TEXT NOT NULL, folder TEXT NOT NULL, request_id TEXT NOT NULL,
                        job_id TEXT NOT NULL UNIQUE, snapshot TEXT NOT NULL,
                        UNIQUE(project_id, folder, request_id)
                    );",
                ),
                M::up(
                    "CREATE TABLE usage_limit (
                        id INTEGER PRIMARY KEY CHECK(id = 1), status TEXT NOT NULL, image_limit_id TEXT
                    );
                    UPDATE jobs SET snapshot = json_set(snapshot, '$.request.projectId', project_id);",
                ),
                M::up("ALTER TABLE usage_limit ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0;"),
            ])
            .to_latest(connection)
            .map_err(unavailable)
        })?;
        Ok(journal)
    }

    fn lock_usage_limit(&self) -> Result<File, JobError> {
        let path = self.path.with_added_extension("usage-limit");
        let guard = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(&path)
            .or_else(|_| File::open(&path))
            .map_err(unavailable)?;
        guard.lock().map_err(unavailable)?;
        Ok(guard)
    }

    fn recovery_record(
        image_limit_id: Option<String>,
        base_epoch: Option<i64>,
    ) -> Result<Vec<u8>, JobError> {
        serde_json::to_vec(&UsageLimitRecovery {
            observation_id: uuid::Uuid::new_v4(),
            base_epoch,
            image_limit_id,
        })
        .map_err(unavailable)
    }

    fn sync_usage_limit_recovery(guard: &mut File, bytes: &[u8]) -> Result<(), JobError> {
        guard.rewind().map_err(unavailable)?;
        guard.write_all(bytes).map_err(unavailable)?;
        guard.set_len(bytes.len() as u64).map_err(unavailable)?;
        guard.sync_all().map_err(unavailable)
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

    fn read_usage_limit(
        connection: &Connection,
        recovery: Vec<u8>,
    ) -> Result<UsageLimitSnapshot, JobError> {
        let saved: Option<(String, i64, Option<String>)> = connection
            .query_row(
                "SELECT status, epoch, image_limit_id FROM usage_limit WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .map_err(unavailable)?;
        let mut state = match saved {
            None => UsageLimitSnapshot::default(),
            Some((status, epoch, image_limit_id)) => UsageLimitSnapshot {
                status: serde_json::from_str(&status).map_err(unavailable)?,
                epoch,
                image_limit_id,
                recovery: Vec::new(),
                unversioned_scope: None,
            },
        };
        if !recovery.is_empty() {
            if let Ok(record) = serde_json::from_slice::<UsageLimitRecovery>(&recovery) {
                match record.base_epoch {
                    None if state.image_limit_id.is_some() => {
                        state.unversioned_scope = record
                            .image_limit_id
                            .filter(|id| Some(id) != state.image_limit_id.as_ref());
                    }
                    Some(base) if base < state.epoch => {}
                    _ => state.image_limit_id = record.image_limit_id.or(state.image_limit_id),
                }
            }
            state.recovery = recovery;
        }
        Ok(state)
    }

    fn recovery_scope(recovery: &[u8]) -> Option<String> {
        serde_json::from_slice::<UsageLimitRecovery>(recovery)
            .ok()
            .and_then(|record| record.image_limit_id)
    }

    pub(crate) fn usage_limit(&self) -> Result<UsageLimitSnapshot, JobError> {
        let mut guard = self.lock_usage_limit()?;
        let mut recovery = Vec::new();
        guard.read_to_end(&mut recovery).map_err(unavailable)?;
        let volatile = self.volatile_recovery.lock().map_err(unavailable)?;
        if !volatile.is_empty() {
            recovery.clone_from(&volatile);
        }
        self.with_connection(|connection| Self::read_usage_limit(connection, recovery))
    }

    pub(crate) fn update_usage_limit(
        &self,
        observed_scope: Option<&str>,
        verified_reopening: bool,
        update: impl FnOnce(&mut UsageLimitSnapshot) -> Result<bool, JobError>,
    ) -> Result<UsageLimitStatus, JobError> {
        let mut recovery = Vec::new();
        let mut guard = self
            .lock_usage_limit()
            .and_then(|mut file| {
                file.read_to_end(&mut recovery).map_err(unavailable)?;
                Ok(file)
            })
            .ok();
        let mut volatile = self.volatile_recovery.lock().map_err(unavailable)?;
        if !volatile.is_empty() {
            recovery.clone_from(&volatile);
        }
        let mut recovery_scope = observed_scope
            .map(str::to_owned)
            .or_else(|| Self::recovery_scope(&recovery));
        let mut base_epoch = None;
        let mut recovery_synced = false;
        let result = self.with_connection(|connection| {
            let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate).map_err(unavailable)?;
            let mut state = Self::read_usage_limit(&transaction, recovery)?;
            let keep_recovery = !state.recovery.is_empty() && !verified_reopening;
            if let Some(unversioned) = &state.unversioned_scope {
                recovery_scope = Some(unversioned.clone());
            } else {
                base_epoch = Some(state.epoch);
                recovery_scope = observed_scope.map(str::to_owned).or_else(|| state.image_limit_id.clone());
            }
            if !update(&mut state)? {
                return Ok(state.status);
            }
            let record = Self::recovery_record(recovery_scope.clone(), base_epoch)?;
            recovery_synced = guard.as_mut().is_some_and(|file| Self::sync_usage_limit_recovery(file, &record).is_ok());
            if !recovery_synced && !state.status.requires_recheck() {
                return Err(JobError::JournalUnavailable);
            }
            transaction.execute(
                "INSERT INTO usage_limit (id, status, image_limit_id, epoch) VALUES (1, ?1, ?2, 1)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status,
                image_limit_id = excluded.image_limit_id, epoch = usage_limit.epoch + 1",
                params![serde_json::to_string(&state.status).map_err(unavailable)?, state.image_limit_id],
            ).map_err(unavailable)?;
            transaction.commit().map_err(unavailable)?;
            if !keep_recovery && recovery_synced {
                let file = guard.as_mut().ok_or(JobError::JournalUnavailable)?;
                file.set_len(0).map_err(unavailable)?;
                recovery_synced = false;
                file.sync_all().map_err(unavailable)?;
                volatile.clear();
            }
            Ok(state.status)
        });
        if matches!(result, Err(JobError::JournalUnavailable)) && !recovery_synced {
            let record = Self::recovery_record(recovery_scope, base_epoch)?;
            if !guard
                .as_mut()
                .is_some_and(|file| Self::sync_usage_limit_recovery(file, &record).is_ok())
            {
                *volatile = record;
            }
        }
        result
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
