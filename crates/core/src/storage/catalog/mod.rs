//! Device-local, disposable index. Each transaction replaces one folder's
//! projection of a Project. A copied Project can share its ID with the original.
use crate::projects::Project;
use rusqlite::{Connection, ErrorCode, OptionalExtension, TransactionBehavior, params};
use rusqlite_migration::{M, Migrations};
use serde::{Serialize, de::DeserializeOwned};
use std::{
    fs::{self, File, OpenOptions},
    path::{Path, PathBuf},
    time::Duration,
};
use time::OffsetDateTime;
use uuid::Uuid;

pub(crate) struct Catalog(PathBuf);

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

pub(crate) struct Projection<T> {
    pub results: Vec<T>,
    pub matched_results: Option<Vec<Uuid>>,
}

pub(crate) type Error = Box<dyn std::error::Error + Send + Sync>;

impl Catalog {
    pub(crate) fn new(app_data: &Path) -> Self {
        Self(app_data.join("catalog"))
    }

    fn path(&self, project: &Project) -> PathBuf {
        self.0.join(format!("{}.sqlite3", project.id))
    }

    pub(crate) fn refresh<'a, T: Serialize + DeserializeOwned>(
        &self,
        project: &Project,
        rows: &[Row<'a, T>],
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        fs::create_dir_all(&self.0)?;
        let path = self.path(project);
        let lock = recovery_lock(&path)?;
        lock.lock()?;
        match Self::refresh_once(project, &path, rows, search) {
            Err(error) if is_corrupt(error.as_ref()) => {
                reset_corrupt_catalog(&path)?;
                tracing::warn!(project_id = %project.id, "Rebuilding a corrupt Library catalog");
                Self::refresh_once(project, &path, rows, search)
            }
            result => result,
        }
    }

    fn refresh_once<T: Serialize + DeserializeOwned>(
        project: &Project,
        path: &Path,
        rows: &[Row<'_, T>],
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        let mut connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        Migrations::new(vec![
            M::up(include_str!("migrations/001-gallery.sql")),
            M::up(include_str!("migrations/002-gallery-search.sql")),
        ])
        .to_latest(&mut connection)?;
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let folder = project.folder.to_str().ok_or("Invalid Project folder")?;
        transaction.execute("DELETE FROM results WHERE folder = ?1", [folder])?;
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
        let indexed = {
            let mut list = transaction.prepare_cached(
                "SELECT summary FROM results WHERE folder = ?1 AND section IS NOT NULL
                ORDER BY published_seconds DESC, published_nanos DESC, record_path",
            )?;
            let mut rows = list.query([folder])?;
            let mut indexed = Vec::new();
            while let Some(row) = rows.next()? {
                indexed.push(serde_json::from_str(row.get_ref(0)?.as_str()?)?);
            }
            indexed
        };
        let matched_results = if let Some(Search { text, tag }) = search {
            let mut matching = transaction.prepare_cached(
                "SELECT result_id FROM results
                 WHERE folder = ?1 AND search_text IS NOT NULL
                 AND (?2 IS NULL OR instr(search_text, ?2) > 0)
                 AND (?3 IS NULL OR EXISTS (SELECT 1 FROM json_each(tag_keys) WHERE value = ?3))
                 ORDER BY published_seconds DESC, published_nanos DESC, record_path",
            )?;
            let ids =
                matching.query_map(params![folder, text, tag], |row| row.get::<_, String>(0))?;
            Some(
                ids.map(|id| Ok(Uuid::parse_str(&id?)?))
                    .collect::<Result<Vec<_>, Error>>()?,
            )
        } else {
            None
        };
        transaction.commit()?;
        Ok(Projection {
            results: indexed,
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

fn reset_corrupt_catalog(path: &Path) -> Result<(), Error> {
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
    Ok(())
}
