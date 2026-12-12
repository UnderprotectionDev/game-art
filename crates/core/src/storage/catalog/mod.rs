//! Device-local, disposable index. Each transaction replaces one folder's
//! projection of a Project. A copied Project can share its ID with the original.
use crate::projects::Project;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use rusqlite_migration::{M, Migrations};
use serde::{Serialize, de::DeserializeOwned};
use std::{
    fs,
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

pub(crate) struct Search<'a> {
    pub text: Option<&'a str>,
    pub tag: Option<&'a str>,
}

pub(crate) struct Projection<T> {
    pub results: Vec<T>,
    pub matched_revisions: Option<Vec<Uuid>>,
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
        rows: impl IntoIterator<Item = Row<'a, T>>,
        search: Option<Search<'_>>,
    ) -> Result<Projection<T>, Error> {
        fs::create_dir_all(&self.0)?;
        let mut connection = Connection::open(self.path(project))?;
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
        let matched_revisions = if let Some(Search { text, tag }) = search {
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
            matched_revisions,
        })
    }

    pub(crate) fn record_path(
        &self,
        project: &Project,
        result_id: Uuid,
    ) -> Result<Option<PathBuf>, Error> {
        let connection = Connection::open_with_flags(
            self.path(project),
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )?;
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
