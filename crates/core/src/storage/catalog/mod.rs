//! Device-local, disposable index. Each refresh replaces one folder's
//! projection of a Project. A copied Project can share its ID with the original.
use super::file_version::FileVersion;
use crate::projects::Project;
use rusqlite::{Connection, ErrorCode, OpenFlags, OptionalExtension, TransactionBehavior, params};
use rusqlite_migration::{M, Migrations};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};
use time::OffsetDateTime;
use uuid::Uuid;

pub(crate) struct Catalog {
    directory: PathBuf,
    checked: Mutex<Option<CheckedCatalog>>,
}

struct CheckedCatalog {
    path: PathBuf,
    version: FileVersion,
    health: CatalogHealth,
}

const MIGRATIONS: &[M<'_>] = &[
    M::up(include_str!("migrations/001-gallery.sql")),
    M::up(include_str!("migrations/002-gallery-search.sql")),
    M::up(include_str!("migrations/003-gallery-projections.sql")),
    M::up(include_str!("migrations/004-import-names.sql")),
    M::up(include_str!("migrations/005-direction-views.sql")),
];

pub(crate) struct Row<'a, T> {
    pub result_id: Uuid,
    pub record_path: &'a Path,
    pub section: Option<&'static str>,
    pub published: Option<OffsetDateTime>,
    pub summary: T,
    pub search_text: Option<String>,
    pub tag_keys: Vec<String>,
}

#[derive(Clone, Copy)]
pub(crate) struct Search<'a> {
    pub text: Option<&'a str>,
    pub tag: Option<&'a str>,
}

#[derive(Serialize, Deserialize)]
struct Snapshot {
    projection_sha256: [u8; 32],
    metadata: Value,
}

fn projection_digest(
    connection: &Connection,
    folder: &str,
    metadata: &Value,
) -> Result<[u8; 32], Error> {
    let mut statement = connection.prepare(
        "SELECT json_array(result_id, record_path, section, published_seconds, published_nanos,
                           summary, search_text, tag_keys)
         FROM results WHERE folder = ?1 ORDER BY result_id",
    )?;
    let mut rows = statement.query([folder])?;
    let mut digest = Sha256::new();
    digest.update(serde_json::to_vec(metadata)?);
    while let Some(row) = rows.next()? {
        digest.update(row.get_ref(0)?.as_str()?.as_bytes());
    }
    Ok(digest.finalize().into())
}

pub(crate) struct Projection<T> {
    pub results: Vec<T>,
    pub matched_results: Option<Vec<Uuid>>,
}

pub(crate) type Error = Box<dyn std::error::Error + Send + Sync>;

impl Catalog {
    pub(crate) fn new(app_data: &Path) -> Self {
        Self {
            directory: app_data.join("catalog"),
            checked: Mutex::new(None),
        }
    }

    fn path(&self, project: &Project) -> PathBuf {
        self.directory.join(format!("{}.sqlite3", project.id))
    }

    pub(crate) fn needs_rebuild(&self, project: &Project) -> Result<bool, Error> {
        Ok(
            match self.health(&self.path(project), OpenFlags::SQLITE_OPEN_READ_ONLY)? {
                CatalogHealth::Missing => !project.generation_records.is_empty(),
                CatalogHealth::Healthy => {
                    let mut connection = Connection::open_with_flags(
                        self.path(project),
                        OpenFlags::SQLITE_OPEN_READ_ONLY,
                    )?;
                    connection.busy_timeout(Duration::from_secs(5))?;
                    let transaction = connection.transaction()?;
                    let folder = project.folder.to_str().ok_or("Invalid Project folder")?;
                    Self::snapshot::<serde::de::IgnoredAny>(&transaction, folder, None)?.is_none()
                }
                CatalogHealth::Corrupt => true,
            },
        )
    }

    fn health(&self, path: &Path, flags: OpenFlags) -> Result<CatalogHealth, Error> {
        let version = match fs::symlink_metadata(path) {
            Ok(metadata) if metadata.is_file() => FileVersion::of(&metadata),
            Ok(_) => return Err("Catalog is not a regular file".into()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                return Ok(CatalogHealth::Missing);
            }
            Err(error) => return Err(error.into()),
        };
        let mut checked = self
            .checked
            .lock()
            .map_err(|_| "Catalog health unavailable")?;
        if let Some(cached) = checked.as_ref()
            && cached.path == path
            && Some(&cached.version) == version.as_ref()
        {
            return Ok(cached.health);
        }
        let health = check_catalog(path, flags)?;
        *checked = version.map(|version| CheckedCatalog {
            path: path.to_owned(),
            version,
            health,
        });
        Ok(health)
    }

    pub(crate) fn load<T: DeserializeOwned, Metadata: DeserializeOwned>(
        &self,
        project: &Project,
        fingerprint: &[u8],
        search: Option<Search<'_>>,
    ) -> Result<Option<(Projection<T>, Metadata)>, Error> {
        let path = self.path(project);
        let lock = match recovery_lock(&path) {
            Ok(lock) => lock,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error.into()),
        };
        lock.lock_shared()?;
        if !matches!(
            self.health(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?,
            CatalogHealth::Healthy
        ) {
            return Ok(None);
        }
        match Self::load_once(project, &path, fingerprint, search) {
            Err(error)
                if is_corrupt(error.as_ref())
                    || error.is::<serde_json::Error>()
                    || error.is::<uuid::Error>()
                    || error
                        .downcast_ref::<rusqlite::Error>()
                        .is_some_and(|error| {
                            error.sqlite_error_code() == Some(ErrorCode::ReadOnly)
                        }) =>
            {
                Ok(None)
            }
            result => result,
        }
    }

    fn load_once<T: DeserializeOwned, Metadata: DeserializeOwned>(
        project: &Project,
        path: &Path,
        fingerprint: &[u8],
        search: Option<Search<'_>>,
    ) -> Result<Option<(Projection<T>, Metadata)>, Error> {
        let mut connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        let transaction = connection.transaction()?;
        let folder = project.folder.to_str().ok_or("Invalid Project folder")?;
        let Some(metadata) = Self::snapshot(&transaction, folder, Some(fingerprint))? else {
            return Ok(None);
        };
        let projection = Self::projection(&transaction, folder, search)?;
        transaction.commit()?;
        Ok(Some((projection, metadata)))
    }

    fn snapshot<T: DeserializeOwned>(
        transaction: &rusqlite::Transaction<'_>,
        folder: &str,
        fingerprint: Option<&[u8]>,
    ) -> Result<Option<T>, Error> {
        let version: i64 =
            transaction.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if usize::try_from(version).ok() != Some(MIGRATIONS.len()) {
            return Ok(None);
        }
        let stored: Option<String> = transaction
            .query_row(
                "SELECT metadata FROM projections WHERE folder = ?1 AND (?2 IS NULL OR fingerprint = ?2)",
                params![folder, fingerprint],
                |row| row.get(0),
            )
            .optional()?;
        let Some(snapshot) = stored.and_then(|value| serde_json::from_str::<Snapshot>(&value).ok())
        else {
            return Ok(None);
        };
        if snapshot.projection_sha256 != projection_digest(transaction, folder, &snapshot.metadata)?
        {
            return Ok(None);
        }
        Ok(serde_json::from_value(snapshot.metadata).ok())
    }

    pub(crate) fn refresh<T: Serialize + DeserializeOwned, Metadata: Serialize>(
        &self,
        project: &Project,
        rows: &[Row<'_, T>],
        snapshot: Option<(&[u8], &Metadata)>,
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        fs::create_dir_all(&self.directory)?;
        let path = self.path(project);
        let lock = recovery_lock(&path)?;
        lock.lock()?;
        // Recheck while holding the writer lock in case another process repaired it.
        if matches!(
            self.health(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?,
            CatalogHealth::Corrupt
        ) {
            rebuild_catalog(project, &path)?;
        }
        match Self::refresh_once(project, &path, rows, snapshot, search) {
            Err(error) if is_corrupt(error.as_ref()) => {
                rebuild_catalog(project, &path)?;
                Self::refresh_once(project, &path, rows, snapshot, search)
            }
            result => result,
        }
    }

    fn refresh_once<T: Serialize + DeserializeOwned, Metadata: Serialize>(
        project: &Project,
        path: &Path,
        rows: &[Row<'_, T>],
        snapshot: Option<(&[u8], &Metadata)>,
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        let mut connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        Migrations::from_slice(MIGRATIONS).to_latest(&mut connection)?;
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let folder = project.folder.to_str().ok_or("Invalid Project folder")?;
        transaction.execute("DELETE FROM results WHERE folder = ?1", [folder])?;
        transaction.execute("DELETE FROM projections WHERE folder = ?1", [folder])?;
        {
            let mut insert = transaction.prepare_cached(
                "INSERT INTO results
                (folder, result_id, record_path, section, published_seconds, published_nanos, summary, search_text, tag_keys)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            )?;
            for row in rows {
                insert.execute(params![
                    folder,
                    row.result_id.to_string(),
                    row.record_path.to_str().ok_or("Invalid record path")?,
                    row.section,
                    row.published.map(OffsetDateTime::unix_timestamp),
                    row.published.map(OffsetDateTime::nanosecond),
                    serde_json::to_string(&row.summary)?,
                    row.search_text,
                    serde_json::to_string(&row.tag_keys)?,
                ])?;
            }
        }
        if let Some((fingerprint, metadata)) = snapshot {
            let metadata = serde_json::to_value(metadata)?;
            let snapshot = Snapshot {
                projection_sha256: projection_digest(&transaction, folder, &metadata)?,
                metadata,
            };
            transaction.execute(
                "INSERT INTO projections (folder, fingerprint, metadata) VALUES (?1, ?2, ?3)",
                params![folder, fingerprint, serde_json::to_string(&snapshot)?],
            )?;
        }
        let projection = Self::projection(&transaction, folder, search)?;
        transaction.commit()?;
        Ok(projection)
    }

    fn projection<T: DeserializeOwned>(
        connection: &Connection,
        folder: &str,
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        let mut list = connection.prepare_cached(if search.is_some() {
            "SELECT summary,
                    CASE WHEN search_text IS NOT NULL
                         AND (?2 IS NULL OR instr(search_text, ?2) > 0)
                         AND (?3 IS NULL OR EXISTS (SELECT 1 FROM json_each(tag_keys) WHERE value = ?3))
                    THEN result_id END
             FROM results WHERE folder = ?1 AND section IS NOT NULL
             ORDER BY published_seconds DESC, published_nanos DESC, record_path"
        } else {
            "SELECT summary FROM results WHERE folder = ?1 AND section IS NOT NULL
             ORDER BY published_seconds DESC, published_nanos DESC, record_path"
        })?;
        let mut rows = match search {
            Some(Search { text, tag }) => list.query(params![folder, text, tag])?,
            None => list.query([folder])?,
        };
        let mut results = Vec::new();
        let mut matched_results = search.map(|_| Vec::new());
        while let Some(row) = rows.next()? {
            results.push(serde_json::from_str(row.get_ref(0)?.as_str()?)?);
            if let Some(ids) = &mut matched_results
                && let Some(id) = row.get_ref(1)?.as_str_or_null()?
            {
                ids.push(Uuid::parse_str(id)?);
            }
        }
        Ok(Projection {
            results,
            matched_results,
        })
    }

    pub(crate) fn record_path(
        &self,
        project: &Project,
        result_id: Uuid,
    ) -> Result<Option<PathBuf>, Error> {
        let path = self.path(project);
        let lock = recovery_lock(&path)?;
        lock.lock_shared()?;
        let connection =
            Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        let folder = project.folder.to_str().ok_or("Invalid Project folder")?;
        let path = connection
            .query_row(
                "SELECT record_path FROM results WHERE folder = ?1 AND result_id = ?2",
                params![folder, result_id.to_string()],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        Ok(path.map(PathBuf::from))
    }
}

#[derive(Clone, Copy)]
enum CatalogHealth {
    Missing,
    Healthy,
    Corrupt,
}

fn check_catalog(path: &Path, flags: OpenFlags) -> Result<CatalogHealth, Error> {
    let check = Connection::open_with_flags(path, flags).and_then(|connection| {
        connection.busy_timeout(Duration::from_secs(5))?;
        connection.query_row("PRAGMA quick_check(1)", [], |row| row.get::<_, String>(0))
    });
    match check {
        Ok(result) if result == "ok" => Ok(CatalogHealth::Healthy),
        Ok(_) => Ok(CatalogHealth::Corrupt),
        Err(error) if is_corrupt(&error) => Ok(CatalogHealth::Corrupt),
        Err(error) => Err(error.into()),
    }
}

// A copied Project can share this database with another process. SQLite
// protects open transactions; this lock also protects the file replacement.
fn recovery_lock(path: &Path) -> std::io::Result<File> {
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path.with_extension("lock"))
}

fn is_corrupt(error: &(dyn std::error::Error + 'static)) -> bool {
    if let Some(sqlite) = error.downcast_ref::<rusqlite::Error>() {
        return matches!(
            sqlite.sqlite_error_code(),
            Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase)
        );
    }
    error.source().is_some_and(is_corrupt)
}

fn rebuild_catalog(project: &Project, path: &Path) -> Result<(), Error> {
    // Honor permissions and never reset through a link or a non-regular file.
    if !fs::symlink_metadata(path)?.is_file() {
        return Err("Catalog is not a regular file".into());
    }
    OpenOptions::new().write(true).open(path)?;
    let sidecars = ["sqlite3-journal", "sqlite3-wal", "sqlite3-shm"]
        .map(|extension| path.with_extension(extension));
    for sidecar in &sidecars {
        match fs::symlink_metadata(sidecar) {
            Ok(metadata) if metadata.is_file() => {}
            Ok(_) => return Err("Catalog sidecar is not a regular file".into()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
    }
    for sidecar in &sidecars {
        match fs::remove_file(sidecar) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
    }
    fs::remove_file(path)?;
    tracing::warn!(project_id = %project.id, "Rebuilding a corrupt Library catalog");
    Ok(())
}
