//! Device-local journal. The composite scope prevents a copied manifest in a
//! different folder from accidentally inheriting the original's queue.
use super::project_files::sync_directory;
use crate::{
    jobs::{AccountScope, GenerationJob, JobError, UsageLimitStatus},
    projects::Project,
};
use rusqlite::{Connection, ErrorCode, OpenFlags, OptionalExtension, TransactionBehavior, params};
use rusqlite_migration::{M, MigrationDefinitionError, Migrations};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{Read, Seek, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};
use time::OffsetDateTime;

/// Why the whole journal cannot be used. Only `Damaged` may be set aside: the
/// other two can still hold a good journal.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "camelCase")]
pub enum JournalFault {
    #[error("The job journal is damaged")]
    Damaged,
    #[error("A newer app version wrote the job journal")]
    NewerVersion,
    #[error("The job journal cannot be reached")]
    Inaccessible,
}

impl From<JournalFault> for JobError {
    fn from(_: JournalFault) -> Self {
        Self::JournalUnavailable
    }
}

impl From<rusqlite::Error> for JournalFault {
    fn from(error: rusqlite::Error) -> Self {
        match error.sqlite_error_code() {
            // SQLite reports a missing table or column and a malformed schema
            // as its generic error, which rusqlite names `Unknown`. No code at
            // all means a stored value has the wrong type.
            Some(ErrorCode::NotADatabase | ErrorCode::DatabaseCorrupt | ErrorCode::Unknown)
            | None => Self::Damaged,
            Some(_) => Self::Inaccessible,
        }
    }
}

impl From<rusqlite_migration::Error> for JournalFault {
    fn from(error: rusqlite_migration::Error) -> Self {
        use rusqlite_migration::Error;
        match error {
            Error::RusqliteError { err, .. } => err.into(),
            Error::MigrationDefinition(MigrationDefinitionError::DatabaseTooFarAhead) => {
                Self::NewerVersion
            }
            Error::InvalidUserVersion => Self::Damaged,
            _ => Self::Inaccessible,
        }
    }
}

/// The readable jobs of one Project, newest first, and the ids of its rows
/// that cannot be trusted. Those rows are never written or deleted.
pub(crate) struct JournalRows {
    pub jobs: Vec<GenerationJob>,
    pub damaged: Vec<String>,
}

#[derive(Default)]
pub(crate) struct UsageLimitSnapshot {
    pub status: UsageLimitStatus,
    pub epoch: i64,
    pub image_limit_id: Option<String>,
    pub recovery: Vec<u8>,
    pub unversioned_scope: Option<String>,
    pub account: Option<AccountScope>,
    pub parked: BTreeMap<AccountScope, ParkedUsageLimit>,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ParkedUsageLimit {
    pub resets_at: Option<i64>,
    pub image_limit_id: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct UsageLimitRecovery {
    #[serde(rename = "id")]
    observation_id: uuid::Uuid,
    base_epoch: Option<i64>,
    image_limit_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    account: Option<AccountScope>,
}

pub(crate) struct JobJournal {
    path: PathBuf,
    // True once this process has migrated the file. Lock order: the
    // usage-limit file lock, then `access`. A second handle on that file lock
    // deadlocks its own process, so call `prepare` before taking it.
    access: Mutex<bool>,
    volatile_recovery: Mutex<Vec<u8>>,
}

fn unavailable<T>(_: T) -> JobError {
    JobError::JournalUnavailable
}

fn inaccessible<T>(_: T) -> JournalFault {
    JournalFault::Inaccessible
}

/// A row counts only when its snapshot parses, names the job the row is stored
/// under and carries the inputs its request asked for.
fn read_job(row: &rusqlite::Row<'_>) -> rusqlite::Result<Result<GenerationJob, String>> {
    let id = row.get_ref("job_id")?;
    let id = String::from_utf8_lossy(id.as_bytes().unwrap_or_default());
    let job = row
        .get_ref("snapshot")?
        .as_bytes()
        .ok()
        .and_then(|snapshot| serde_json::from_slice::<GenerationJob>(snapshot).ok())
        .filter(|job| job.id.to_string() == id && job.art_direction_matches_request());
    Ok(job.ok_or_else(|| id.into_owned()))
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
    /// Does no IO, so an unusable journal cannot stop the app or a Project.
    pub(crate) fn new(path: &Path) -> Self {
        Self {
            path: path.to_path_buf(),
            access: Mutex::new(false),
            volatile_recovery: Mutex::new(Vec::new()),
        }
    }

    /// Migrate before the first use. A failure is retried by the next
    /// operation, so a repaired file recovers without a restart.
    fn prepare(&self) -> Result<(), JournalFault> {
        if *self.access.lock().map_err(inaccessible)? {
            return Ok(());
        }
        // The migration library reads user_version before starting its SQL
        // transaction. Serialize that read and the migration across processes.
        let _guard = self.lock_usage_limit().map_err(inaccessible)?;
        self.migrate(&mut *self.access.lock().map_err(inaccessible)?)
            .inspect_err(|fault| tracing::warn!(?fault, "Generation job journal unavailable"))
    }

    /// The caller holds the usage-limit file lock.
    fn migrate(&self, migrated: &mut bool) -> Result<(), JournalFault> {
        if *migrated {
            return Ok(());
        }
        sync_directory(self.directory()).map_err(inaccessible)?;
        let mut connection = self.connect(OpenFlags::default())?;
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
                UPDATE jobs SET snapshot = json_set(snapshot, '$.request.projectId', project_id)
                WHERE json_valid(snapshot);",
            ),
            M::up("ALTER TABLE usage_limit ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0;"),
            M::up(
                "ALTER TABLE usage_limit ADD COLUMN account TEXT;
                ALTER TABLE usage_limit ADD COLUMN parked TEXT NOT NULL DEFAULT '{}';",
            ),
        ])
        .to_latest(&mut connection)?;
        *migrated = true;
        Ok(())
    }

    fn directory(&self) -> &Path {
        self.path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."))
    }

    fn connect(&self, flags: OpenFlags) -> Result<Connection, JournalFault> {
        let connection = Connection::open_with_flags(&self.path, flags)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        Ok(connection)
    }

    /// A migrated journal that disappears must not come back as an empty file.
    fn connect_existing(&self) -> Result<Connection, JournalFault> {
        self.connect(OpenFlags::default().difference(OpenFlags::SQLITE_OPEN_CREATE))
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
        account: Option<AccountScope>,
        image_limit_id: Option<String>,
        base_epoch: Option<i64>,
    ) -> Result<Vec<u8>, JobError> {
        serde_json::to_vec(&UsageLimitRecovery {
            observation_id: uuid::Uuid::new_v4(),
            base_epoch,
            image_limit_id,
            account,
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
        let migrated = self.access.lock().map_err(unavailable)?;
        if !*migrated {
            return Err(JobError::JournalUnavailable);
        }
        operation(&mut self.connect_existing()?)
    }

    fn read_usage_limit(
        connection: &Connection,
        recovery: Vec<u8>,
    ) -> Result<UsageLimitSnapshot, JournalFault> {
        let saved = connection
            .query_row(
                "SELECT status, epoch, image_limit_id, account, parked FROM usage_limit WHERE id = 1",
                [],
                |row| Ok((row.get::<_, String>(0)?, row.get(1)?, row.get(2)?, row.get::<_, Option<String>>(3)?, row.get::<_, String>(4)?)),
            )
            .optional()?;
        let mut state = match saved {
            None => UsageLimitSnapshot::default(),
            Some((status, epoch, image_limit_id, account, parked)) => UsageLimitSnapshot {
                status: serde_json::from_str(&status).map_err(|_| JournalFault::Damaged)?,
                epoch,
                image_limit_id,
                recovery: Vec::new(),
                unversioned_scope: None,
                account: account.map(AccountScope::from_hex),
                parked: serde_json::from_str(&parked).map_err(|_| JournalFault::Damaged)?,
            },
        };
        if !recovery.is_empty() {
            if let Ok(record) = serde_json::from_slice::<UsageLimitRecovery>(&recovery)
                && record.base_epoch.is_none_or(|base| base >= state.epoch)
            {
                if record.account == state.account {
                    if !state.status.requires_recheck() {
                        state.status = UsageLimitStatus::Blocked { resets_at: None };
                    }
                    if record.base_epoch.is_none() && state.image_limit_id.is_some() {
                        state.unversioned_scope = record
                            .image_limit_id
                            .filter(|id| Some(id) != state.image_limit_id.as_ref());
                    } else {
                        state.image_limit_id = record.image_limit_id.or(state.image_limit_id);
                    }
                } else if let Some(account) = record.account {
                    state.parked.insert(
                        account,
                        ParkedUsageLimit {
                            resets_at: None,
                            image_limit_id: record.image_limit_id,
                        },
                    );
                }
            }
            state.recovery = recovery;
        }
        Ok(state)
    }

    pub(crate) fn usage_limit(&self) -> Result<UsageLimitSnapshot, JobError> {
        self.prepare()?;
        let mut guard = self.lock_usage_limit()?;
        let mut recovery = Vec::new();
        guard.read_to_end(&mut recovery).map_err(unavailable)?;
        let volatile = self.volatile_recovery.lock().map_err(unavailable)?;
        if !volatile.is_empty() {
            recovery.clone_from(&volatile);
        }
        self.with_connection(|connection| Ok(Self::read_usage_limit(connection, recovery)?))
    }

    pub(crate) fn update_usage_limit(
        &self,
        exhaustion: Option<(Option<&AccountScope>, Option<&str>)>,
        verified_reopening: bool,
        update: impl FnOnce(&mut UsageLimitSnapshot) -> Result<bool, JobError>,
    ) -> Result<UsageLimitStatus, JobError> {
        // Without a usable journal the write below fails and the observation
        // falls back to the recovery marker.
        let _ = self.prepare();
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
        let previous = serde_json::from_slice::<UsageLimitRecovery>(&recovery).ok();
        let mut pending = if let Some((account, scope)) = exhaustion {
            let scope = scope.map(str::to_owned).or_else(|| {
                previous
                    .as_ref()
                    .filter(|record| record.account.as_ref() == account)
                    .and_then(|record| record.image_limit_id.clone())
            });
            Some(Self::recovery_record(account.cloned(), scope, None)?)
        } else {
            None
        };
        let mut recovery_synced = false;
        let result =
            self.with_connection(|connection| {
                let transaction = connection
                    .transaction_with_behavior(TransactionBehavior::Immediate)
                    .map_err(unavailable)?;
                let mut state = Self::read_usage_limit(&transaction, recovery)?;
                let keep_recovery = !state.recovery.is_empty() && !verified_reopening;
                if !update(&mut state)? {
                    return Ok(state.status);
                }
                let record = if !state.recovery.is_empty() && exhaustion.is_none() {
                    state.recovery
                } else {
                    let account = exhaustion.map_or(state.account.as_ref(), |(account, _)| account);
                    let (scope, base) = if account == state.account.as_ref() {
                        if let Some(scope) = &state.unversioned_scope {
                            (Some(scope.clone()), None)
                        } else {
                            (state.image_limit_id.clone(), Some(state.epoch))
                        }
                    } else {
                        let bucket = exhaustion
                            .and_then(|(_, scope)| scope)
                            .map(str::to_owned)
                            .or_else(|| {
                                account
                                    .and_then(|account| state.parked.get(account))
                                    .and_then(|limit| limit.image_limit_id.clone())
                            });
                        (bucket, Some(state.epoch))
                    };
                    Self::recovery_record(account.cloned(), scope, base)?
                };
                recovery_synced = guard
                    .as_mut()
                    .is_some_and(|file| Self::sync_usage_limit_recovery(file, &record).is_ok());
                pending = Some(record);
                if recovery_synced {
                    volatile.clear();
                }
                if !recovery_synced && exhaustion.is_none() && !state.status.requires_recheck() {
                    return Err(JobError::JournalUnavailable);
                }
                transaction.execute(
                "INSERT INTO usage_limit (id, status, image_limit_id, account, parked, epoch)
                VALUES (1, ?1, ?2, ?3, ?4, 1)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status,
                image_limit_id = excluded.image_limit_id, account = excluded.account,
                parked = excluded.parked, epoch = usage_limit.epoch + 1",
                params![
                    serde_json::to_string(&state.status).map_err(unavailable)?,
                    state.image_limit_id,
                    state.account.as_ref().map(AccountScope::as_str),
                    serde_json::to_string(&state.parked).map_err(unavailable)?,
                ],
            ).map_err(unavailable)?;
                transaction.commit().map_err(unavailable)?;
                if !keep_recovery && recovery_synced {
                    let file = guard.as_mut().ok_or(JobError::JournalUnavailable)?;
                    file.set_len(0).map_err(unavailable)?;
                    recovery_synced = false;
                    file.sync_all().map_err(unavailable)?;
                }
                Ok(state.status)
            });
        if matches!(result, Err(JobError::JournalUnavailable))
            && !recovery_synced
            && let Some(record) = pending
        {
            if guard
                .as_mut()
                .is_some_and(|file| Self::sync_usage_limit_recovery(file, &record).is_ok())
            {
                volatile.clear();
            } else {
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
        self.find(project, "request_id", request_id)
    }

    pub(crate) fn find_job(
        &self,
        project: &Project,
        job_id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        self.find(project, "job_id", job_id)
    }

    fn find(
        &self,
        project: &Project,
        column: &'static str,
        id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        self.prepare()?;
        self.with_connection(|connection| Self::read_one(connection, project, column, id))
    }

    fn read_one(
        connection: &Connection,
        project: &Project,
        column: &'static str,
        id: uuid::Uuid,
    ) -> Result<Option<GenerationJob>, JobError> {
        let (project_id, folder) = scope(project)?;
        connection
            .query_row(
                &format!("SELECT job_id, snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 AND {column} = ?3"),
                params![project_id, folder, id.to_string()],
                read_job,
            )
            .optional()
            .map_err(unavailable)?
            .transpose()
            .map_err(unavailable)
    }

    pub(crate) fn insert(
        &self,
        project: &Project,
        job: GenerationJob,
    ) -> Result<(GenerationJob, bool), JobError> {
        let (project_id, folder) = scope(project)?;
        let snapshot = serde_json::to_string(&job).map_err(unavailable)?;
        self.prepare()?;
        self.with_connection(|connection| {
            let inserted = connection.execute("INSERT INTO jobs (project_id, folder, request_id, job_id, snapshot) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(project_id, folder, request_id) DO NOTHING",
            params![project_id, folder, job.request.request_id.to_string(), job.id.to_string(), snapshot]).map_err(unavailable)?;
            if inserted == 1 {
                return Ok((job, true));
            }
            let saved = Self::read_one(connection, project, "request_id", job.request.request_id)?
                .ok_or(JobError::JournalUnavailable)?;
            if saved.request != job.request {
                return Err(JobError::InvalidRequest);
            }
            Ok((saved, false))
        })
    }

    pub(crate) fn save(&self, project: &Project, job: &GenerationJob) -> Result<(), JobError> {
        let (project_id, folder) = scope(project)?;
        let snapshot = serde_json::to_string(job).map_err(unavailable)?;
        self.prepare()?;
        let changed = self.with_connection(|connection| {
            connection.execute("UPDATE jobs SET snapshot = ?4 WHERE project_id = ?1 AND folder = ?2 AND job_id = ?3", params![project_id, folder, job.id.to_string(), snapshot]).map_err(unavailable)
        })?;
        if changed == 1 {
            Ok(())
        } else {
            Err(JobError::JournalUnavailable)
        }
    }

    pub(crate) fn list(&self, project: &Project) -> Result<JournalRows, JobError> {
        self.prepare()?;
        self.with_connection(|connection| Ok(Self::read_rows(connection, project)?))
    }

    fn read_rows(connection: &Connection, project: &Project) -> Result<JournalRows, JournalFault> {
        let (project_id, folder) = scope(project).map_err(inaccessible)?;
        let mut statement = connection.prepare("SELECT job_id, snapshot FROM jobs WHERE project_id = ?1 AND folder = ?2 ORDER BY rowid DESC")?;
        let mut rows = JournalRows {
            jobs: Vec::new(),
            damaged: Vec::new(),
        };
        for row in statement.query_map(params![project_id, folder], read_job)? {
            match row? {
                Ok(job) => rows.jobs.push(job),
                Err(id) => rows.damaged.push(id),
            }
        }
        Ok(rows)
    }

    /// The ids of this Project's damaged rows, or why no row can be used.
    pub(crate) fn diagnose(&self, project: &Project) -> Result<Vec<String>, JournalFault> {
        self.prepare()?;
        let _access = self.access.lock().map_err(inaccessible)?;
        self.inspect(project)
    }

    /// The caller holds `access` on a migrated journal.
    fn inspect(&self, project: &Project) -> Result<Vec<String>, JournalFault> {
        let mut connection = self.connect_existing()?;
        let transaction = connection.transaction()?;
        let rows = Self::read_rows(&transaction, project)?;
        Self::read_usage_limit(&transaction, Vec::new())?;
        Ok(rows.damaged)
    }

    /// Keep a damaged journal under a new name and start an empty one. Returns
    /// the kept file name, or None when the journal is readable after all. The
    /// usage-limit marker stays, so an unresolved limit still blocks.
    pub(crate) fn set_aside(&self, project: &Project) -> Result<Option<String>, JobError> {
        let _guard = self.lock_usage_limit()?;
        let mut migrated = self.access.lock().map_err(unavailable)?;
        match self
            .migrate(&mut migrated)
            .and_then(|()| self.inspect(project))
        {
            Ok(_) => return Ok(None),
            Err(JournalFault::Damaged) => {}
            Err(fault) => return Err(fault.into()),
        }
        let kept = self.keep_damaged_files().map_err(unavailable)?;
        tracing::warn!(kept_file = %kept, "Damaged generation job journal set aside");
        *migrated = false;
        self.migrate(&mut migrated)?;
        Ok(Some(kept))
    }

    fn keep_damaged_files(&self) -> std::io::Result<String> {
        // The main file moves last: SQLite would replay a leftover hot journal
        // into the new database.
        const SUFFIXES: [&str; 4] = ["-journal", "-wal", "-shm", ""];
        let name = self
            .path
            .file_name()
            .and_then(|name| name.to_str())
            .ok_or(std::io::ErrorKind::InvalidFilename)?;
        let mut now = OffsetDateTime::now_utc();
        let kept = loop {
            let kept = format!(
                "{name}.damaged-{:04}{:02}{:02}-{:02}{:02}{:02}-{:03}",
                now.year(),
                u8::from(now.month()),
                now.day(),
                now.hour(),
                now.minute(),
                now.second(),
                now.millisecond()
            );
            let taken = SUFFIXES.iter().any(|suffix| {
                let path = self.path.with_file_name(format!("{kept}{suffix}"));
                fs::symlink_metadata(path).is_ok()
            });
            if !taken {
                break kept;
            }
            now += Duration::from_millis(1);
        };
        for suffix in SUFFIXES {
            let moved = fs::rename(
                self.path.with_file_name(format!("{name}{suffix}")),
                self.path.with_file_name(format!("{kept}{suffix}")),
            );
            match moved {
                Err(error)
                    if !suffix.is_empty() && error.kind() == std::io::ErrorKind::NotFound => {}
                moved => moved?,
            }
        }
        sync_directory(self.directory())?;
        Ok(kept)
    }
}
