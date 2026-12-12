pub(crate) mod record;
mod tags;

pub use record::LibraryRecord;
pub(crate) use tags::normalize_tags;
pub use tags::{GalleryFilter, GalleryListInput, SaveAssetTagsInput};

use crate::{
    assets::{ProjectAssetsInput, ResultMetadata},
    generation::{ArtType, TargetSize},
    projects::{GenerationRecordEntry, OwnedProject, Projects},
    storage::{catalog, project_files},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GalleryError {
    #[error("Open the project before browsing the Library")]
    ProjectRequired,
    #[error("The Library could not validate the saved records")]
    RecordInvalid,
    #[error("The local Library catalog is unavailable")]
    CatalogUnavailable,
    #[error("The saved result preview is unavailable")]
    ArtifactUnavailable,
    #[error("Choose an approved Asset before editing tags")]
    AssetRequired,
    #[error("Enter valid Asset tags")]
    TagsInvalid,
    #[error("Could not save Asset tags")]
    TagsWriteFailed,
    #[error("Enter a valid Library filter")]
    FilterInvalid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryPreviewInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CandidateOrigin {
    Ai,
    Import,
    Local,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryCandidate {
    pub result: ResultMetadata,
    pub origin: CandidateOrigin,
    pub target_size: Option<TargetSize>,
    pub art_type: Option<ArtType>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Gallery {
    pub candidates: Vec<GalleryCandidate>,
    pub approved: Vec<GenerationRecordEntry>,
    pub previous: Vec<GenerationRecordEntry>,
    // Preserve access to the original imported PNGs after approval.
    pub imports: Vec<ResultMetadata>,
    #[serde(default, skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    pub asset_tags: tags::AssetTags,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tag_options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matched_revisions: Option<Vec<Uuid>>,
}

pub(crate) struct GalleryRecord {
    pub candidate: GalleryCandidate,
    pub approval: Option<GenerationRecordEntry>,
    pub parent_result_id: Option<Uuid>,
    pub source_only: bool,
    pub source_path: PathBuf,
    pub source_sha256: String,
    pub published: Option<OffsetDateTime>,
}

#[derive(Serialize, Deserialize)]
enum IndexedResult<'a> {
    Candidate(std::borrow::Cow<'a, GalleryCandidate>),
    Revision(Box<std::borrow::Cow<'a, GenerationRecordEntry>>),
    Import(std::borrow::Cow<'a, ResultMetadata>),
    Hidden,
}

impl IndexedResult<'_> {
    fn section(&self) -> Option<&'static str> {
        match self {
            Self::Candidate(_) => Some("candidate"),
            Self::Revision(revision) if revision.active_revision == Some(true) => Some("approved"),
            Self::Revision(_) => Some("previous"),
            Self::Import(_) => Some("import"),
            Self::Hidden => None,
        }
    }
}

pub struct Library {
    catalog: catalog::Catalog,
    // Serialize a refresh from projection through commit within this process
    // so an older concurrent snapshot cannot replace a newer one.
    refresh: Mutex<()>,
}

impl Library {
    pub fn new(app_data: &Path) -> Self {
        Self {
            catalog: catalog::Catalog::new(app_data),
            refresh: Mutex::new(()),
        }
    }

    pub fn list(
        &self,
        projects: &Projects,
        input: ProjectAssetsInput,
    ) -> Result<Gallery, GalleryError> {
        self.prepare(projects, input.project_id)?.list(self)
    }

    pub fn browse(
        &self,
        projects: &Projects,
        input: GalleryListInput,
    ) -> Result<Gallery, GalleryError> {
        self.prepare(projects, input.project_id)?
            .browse(self, input.filter)
    }

    pub fn preview(
        &self,
        projects: &Projects,
        input: GalleryPreviewInput,
    ) -> Result<Vec<u8>, GalleryError> {
        self.prepare(projects, input.project_id)?
            .preview(self, input.result_id)
    }

    /// Lease the open Project without holding the execution host's state lock
    /// during SQLite, record IO or PNG decoding.
    pub fn prepare(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<OpenGallery, GalleryError> {
        projects
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .map(OpenGallery)
            .ok_or(GalleryError::ProjectRequired)
    }
}

pub struct OpenGallery(Arc<OwnedProject>);

impl OpenGallery {
    pub fn list(self, library: &Library) -> Result<Gallery, GalleryError> {
        self.browse(library, None)
    }

    pub fn browse(
        self,
        library: &Library,
        filter: Option<GalleryFilter>,
    ) -> Result<Gallery, GalleryError> {
        let project_id = self.0.project.id;
        let filter = filter.map(GalleryFilter::normalized).transpose()?.flatten();
        let result = self.list_inner(library, filter);
        result.inspect_err(|error| tracing::warn!(%project_id, ?error, "Library refresh failed"))
    }

    fn list_inner(
        &self,
        library: &Library,
        filter: Option<GalleryFilter>,
    ) -> Result<Gallery, GalleryError> {
        let owned = &self.0;
        let _refresh = library
            .refresh
            .lock()
            .map_err(|_| GalleryError::CatalogUnavailable)?;
        self.ensure_open()?;
        let (records, revisions) = self.records_and_revisions()?;
        let asset_tags = self.read_tags(&revisions);
        self.ensure_open()?;

        let consumed = crate::assets::consumed_candidates(&records, &revisions);
        let revisions: HashMap<_, _> = revisions
            .into_iter()
            .map(|entry| (entry.result_id, entry))
            .collect();
        let rows = records.iter().map(|record| {
            let candidate = &record.candidate;
            let result_id = candidate.result.result_id;
            let summary = if let Some(revision) = revisions.get(&result_id) {
                IndexedResult::Revision(Box::new(std::borrow::Cow::Borrowed(revision)))
            } else if !record.source_only && !consumed.contains(&result_id) {
                IndexedResult::Candidate(std::borrow::Cow::Borrowed(candidate))
            } else if candidate.origin == CandidateOrigin::Import {
                IndexedResult::Import(std::borrow::Cow::Borrowed(&candidate.result))
            } else {
                IndexedResult::Hidden
            };
            let (search_text, tag_keys) =
                tags::search_fields(revisions.get(&result_id), &asset_tags);
            catalog::Row {
                result_id,
                record_path: &candidate.result.record_path,
                section: summary.section(),
                published: record.published,
                summary,
                search_text,
                tag_keys,
            }
        });
        let indexed = library
            .catalog
            .refresh(
                &owned.project,
                rows,
                filter.as_ref().map(|filter| catalog::Search {
                    text: filter.text.as_deref(),
                    tag: filter.tag.as_deref(),
                }),
            )
            .map_err(|_| GalleryError::CatalogUnavailable)?;
        self.ensure_open()?;
        let mut gallery = Gallery {
            tag_options: tags::tag_options(&asset_tags),
            asset_tags,
            matched_revisions: indexed.matched_revisions,
            ..Gallery::default()
        };
        for summary in indexed.results {
            match summary {
                IndexedResult::Candidate(candidate) => {
                    if candidate.origin == CandidateOrigin::Import {
                        gallery.imports.push(candidate.result.clone());
                    }
                    gallery.candidates.push(candidate.into_owned());
                }
                IndexedResult::Revision(revision) if revision.active_revision == Some(true) => {
                    gallery.approved.push(revision.into_owned())
                }
                IndexedResult::Revision(revision) => gallery.previous.push(revision.into_owned()),
                IndexedResult::Import(result) => gallery.imports.push(result.into_owned()),
                IndexedResult::Hidden => {}
            }
        }
        Ok(gallery)
    }

    fn records_and_revisions(
        &self,
    ) -> Result<(Vec<GalleryRecord>, Vec<GenerationRecordEntry>), GalleryError> {
        let owned = &self.0;
        let result = owned.known_approvals.read_with(|| {
            let records =
                project_files::gallery_records(&owned.project.folder, &owned.cancellation)?;
            let mut revisions: Vec<_> = records
                .iter()
                .filter_map(|record| record.approval.clone())
                .collect();
            crate::assets::mark_active_revisions(&mut revisions)?;
            Ok((records, revisions))
        });
        self.ensure_open()?;
        result.map_err(|_| GalleryError::RecordInvalid)
    }

    pub fn preview(self, library: &Library, result_id: Uuid) -> Result<Vec<u8>, GalleryError> {
        self.ensure_open()?;
        let project = &self.0.project;
        let preview = library
            .catalog
            .record_path(project, result_id)
            .map_err(|_| GalleryError::CatalogUnavailable)
            .and_then(|path| path.ok_or(GalleryError::ArtifactUnavailable))
            .and_then(|path| {
                project_files::gallery_preview(&project.folder, &path, result_id)
                    .map_err(|_| GalleryError::ArtifactUnavailable)
            });
        self.ensure_open()?;
        preview.inspect_err(|error| {
            tracing::warn!(project_id = %project.id, %result_id, ?error, "Library preview failed");
        })
    }

    fn ensure_open(&self) -> Result<(), GalleryError> {
        if self.0.cancellation.is_cancelled() {
            return Err(GalleryError::ProjectRequired);
        }
        Ok(())
    }
}
