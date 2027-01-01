mod notes;
pub(crate) mod record;
mod tags;

pub use notes::{RenameAssetInput, SaveSetAsideInput, SetAside};
pub use record::{LibraryRecord, PendingPreparation, RecordScaleInput};
pub(crate) use tags::normalize_tags;
pub use tags::{GalleryFilter, GalleryListInput, SaveAssetTagsInput};

use crate::{
    animations::clip_display_name,
    assets::{ProjectAssetsInput, ResultLineage, ResultMetadata},
    generation::{ArtType, TargetSize},
    projects::{GenerationRecordEntry, OwnedProject, Project, Projects},
    storage::{
        catalog,
        project_files::{self, GalleryRecordFiles, GalleryRecords},
        thumbnails::ThumbnailCache,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    path::Path,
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
    #[error("The saved PNG could not be found")]
    MediaMissing,
    #[error("The saved PNG could not be verified")]
    MediaInvalid,
    #[error("The saved PNG could not be decoded")]
    MediaDecodeFailed,
    #[error("Choose an approved Asset before editing tags")]
    AssetRequired,
    #[error("Enter valid Asset tags")]
    TagsInvalid,
    #[error("Could not save Asset tags")]
    TagsWriteFailed,
    #[error("Enter an Asset name with 1 to 80 characters")]
    NameInvalid,
    #[error("Choose a saved Candidate first")]
    CandidateRequired,
    #[error("Could not save the change")]
    NoteWriteFailed,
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
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryArtifactInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artifact: Option<GalleryArtifact>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GalleryArtifact {
    Result,
    Source,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CandidateOrigin {
    Ai,
    Import,
    Local,
}

/// The local step that made a Candidate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CandidateOperation {
    PixelGrid,
    IntegerScale,
    ScaleRemoved,
    HdResize,
    Background,
    AlphaThreshold,
    Cleanup,
    Palette,
    ColorVariant,
}

impl CandidateOperation {
    /// Search words that match the operation shown in the interface.
    fn label(self) -> &'static str {
        match self {
            Self::PixelGrid => "grid",
            Self::IntegerScale => "scaled",
            Self::ScaleRemoved => "scale removed",
            Self::HdResize => "resized",
            Self::Background => "background removed",
            Self::AlphaThreshold => "alpha",
            Self::Cleanup => "erased",
            Self::Palette => "palette",
            Self::ColorVariant => "recolor",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryCandidate {
    pub result: ResultMetadata,
    pub origin: CandidateOrigin,
    pub target_size: Option<TargetSize>,
    pub art_type: Option<ArtType>,
    /// The Palette Lock ended without a result; only the Source can be used.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub source_only: bool,
    /// The saved result this local result was made from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent_result_id: Option<Uuid>,
    /// The imported file's name. Imports saved before names were kept have none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operation: Option<CandidateOperation>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Gallery {
    pub candidates: Vec<GalleryCandidate>,
    pub approved: Vec<GenerationRecordEntry>,
    pub previous: Vec<GenerationRecordEntry>,
    /// Every imported PNG, whether or not an Asset already uses it.
    pub imports: Vec<GalleryCandidate>,
    #[serde(default, skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    pub asset_tags: tags::AssetTags,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tag_options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matched_results: Option<Vec<Uuid>>,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub unreadable_records: u32,
}

fn is_zero(value: &u32) -> bool {
    *value == 0
}

pub(crate) struct GalleryRecord {
    pub candidate: GalleryCandidate,
    pub approval: Option<GenerationRecordEntry>,
    pub lineage: ResultLineage,
    pub preparation_pending: bool,
    /// Reviewed with the project's tilesets until it is approved.
    pub tileset: bool,
    pub generation_prompt: Option<String>,
    pub published: Option<OffsetDateTime>,
}

#[derive(Serialize, Deserialize)]
enum IndexedResult<'a> {
    Candidate(std::borrow::Cow<'a, GalleryCandidate>),
    Revision(Box<std::borrow::Cow<'a, GenerationRecordEntry>>),
    Import(std::borrow::Cow<'a, GalleryCandidate>),
    Hidden,
}

/// The approved clips drawn from any Revision of an Asset, by their shown name.
type ClipNames = HashMap<Uuid, Vec<String>>;

impl IndexedResult<'_> {
    fn search_fields(
        &self,
        asset_tags: &tags::AssetTags,
        clip_names: &ClipNames,
        prompt: Option<&str>,
        source_name: Option<&str>,
    ) -> (Option<String>, Vec<String>) {
        let (text, tag_keys) = match self {
            Self::Candidate(candidate) => {
                let origin = match candidate.origin {
                    CandidateOrigin::Ai => "AI Candidate",
                    CandidateOrigin::Local => "Local Candidate",
                    CandidateOrigin::Import => "Source",
                };
                let mut text = result_search_text(origin, &candidate.result);
                if let Some(operation) = candidate.operation {
                    text.push('\n');
                    text.push_str(operation.label());
                }
                (text, vec![])
            }
            Self::Import(import) => (result_search_text("Source", &import.result), vec![]),
            Self::Revision(entry) => {
                let Some(revision) = &entry.approved_revision else {
                    return (None, vec![]);
                };
                let asset_id = revision.asset_id;
                let tag_keys = tags::tag_keys(asset_tags, asset_id);
                let mut search = format!(
                    "Asset {}\n{}\n{asset_id}\n{}\n{}\n{}",
                    &asset_id.to_string()[..8],
                    entry.asset_name.as_deref().unwrap_or_default(),
                    revision.revision_id,
                    entry.result_id,
                    searchable_path(&entry.image_path),
                );
                for name in clip_names.get(&asset_id).into_iter().flatten() {
                    search.push('\n');
                    search.push_str(name);
                }
                (search, tag_keys)
            }
            Self::Hidden => return (None, vec![]),
        };
        let mut text = text.to_lowercase();
        if let Some(name) = source_name {
            text.push('\n');
            text.push_str(&name.to_lowercase());
        }
        if let Some(prompt) = prompt {
            text.push('\n');
            text.push_str(&prompt.to_lowercase());
        }
        for tag in &tag_keys {
            text.push('\n');
            text.push_str(tag);
        }
        (Some(text), tag_keys)
    }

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

// These synthetic labels use the same short Result ID as the gallery cards.
// Project paths are also copied from portable records with forward slashes.
fn searchable_path(path: &Path) -> std::borrow::Cow<'_, str> {
    let native = path.to_string_lossy();
    #[cfg(windows)]
    if native.contains('\\') {
        return format!("{native}\n{}", native.replace('\\', "/")).into();
    }
    native
}

fn result_search_text(label: &str, result: &ResultMetadata) -> String {
    let id = result.result_id.to_string();
    format!(
        "{label} {} {id} {}",
        &id[..8],
        searchable_path(&result.image_path)
    )
}

/// Follow local inputs to the saved AI generation. AI reference edges
/// identify an input Revision and never replace this result's own prompt.
fn saved_prompt<'a>(
    mut record: &'a GalleryRecord,
    records: &HashMap<Uuid, &'a GalleryRecord>,
    cache: &mut HashMap<Uuid, Option<&'a str>>,
) -> Option<&'a str> {
    let mut visited = Vec::new();
    let prompt = loop {
        let id = record.candidate.result.result_id;
        match cache.entry(id) {
            std::collections::hash_map::Entry::Occupied(entry) => break *entry.get(),
            std::collections::hash_map::Entry::Vacant(entry) => entry.insert(None),
        };
        visited.push(id);
        if let Some(prompt) = record.generation_prompt.as_deref() {
            break Some(prompt);
        }
        let parent = record
            .lineage
            .parent_result_id
            .and_then(|id| records.get(&id))
            .filter(|parent| record.lineage.shares_source(&parent.lineage));
        match parent {
            Some(parent) => record = parent,
            None => break None,
        }
    };
    for id in visited {
        cache.insert(id, prompt);
    }
    prompt
}

pub struct Library {
    catalog: catalog::Catalog,
    thumbnails: ThumbnailCache,
    // Serialize a refresh from projection through commit within this process
    // so an older concurrent snapshot cannot replace a newer one.
    refresh: Mutex<()>,
}

impl Library {
    pub fn new(app_data: &Path) -> Self {
        Self {
            catalog: catalog::Catalog::new(app_data),
            thumbnails: ThumbnailCache::new(app_data),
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

    pub fn preview_source(
        &self,
        projects: &Projects,
        input: GalleryPreviewInput,
    ) -> Result<Vec<u8>, GalleryError> {
        self.prepare(projects, input.project_id)?
            .preview_source(input.result_id)
    }

    /// Lease the open Project without holding the execution host's state lock
    /// during SQLite, record IO or PNG decoding.
    pub fn prepare(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<OpenGallery, GalleryError> {
        OpenGallery::prepare(projects, project_id)
    }
}

pub struct OpenGallery(Arc<OwnedProject>);

impl OpenGallery {
    pub(crate) fn prepare(projects: &Projects, project_id: Uuid) -> Result<Self, GalleryError> {
        projects
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .map(OpenGallery)
            .ok_or(GalleryError::ProjectRequired)
    }

    pub(crate) fn project(&self) -> &Project {
        &self.0.project
    }

    pub fn catalog_needs_rebuild(self, library: &Library) -> Result<bool, GalleryError> {
        self.ensure_open()?;
        let status = library
            .catalog
            .needs_rebuild(&self.0.project)
            .map_err(|_| GalleryError::CatalogUnavailable);
        self.ensure_open()?;
        status
    }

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
        let known = owned
            .known_approvals
            .lock()
            .map_err(|_| GalleryError::RecordInvalid)?;
        let files = self.record_files()?;
        let fingerprint = files.fingerprint(&owned.project.folder, &owned.cancellation);
        self.ensure_open()?;
        let search = filter.as_ref().map(|filter| catalog::Search {
            text: filter.text.as_deref(),
            tag: filter.tag.as_deref(),
        });
        let fingerprint = fingerprint.as_ref().map(|value| value.as_slice());
        if let Some(fingerprint) = fingerprint
            && let Some((indexed, asset_tags)) = library
                .catalog
                .load(&owned.project, fingerprint, search)
                .map_err(|_| GalleryError::CatalogUnavailable)?
        {
            let gallery = Self::gallery(indexed, asset_tags, 0);
            let consistency = known.validate(gallery.approved.iter().chain(&gallery.previous));
            self.ensure_open()?;
            if consistency.is_ok() {
                return Ok(gallery);
            }
        }

        let (
            GalleryRecords {
                records,
                unreadable,
                cacheable,
            },
            revisions,
        ) = self.records_and_revisions(files)?;
        known
            .validate(revisions.iter())
            .map_err(|_| GalleryError::RecordInvalid)?;
        drop(known);
        let asset_tags = self.read_tags(&revisions);
        let clip_names = self.read_clip_names(&revisions);
        self.ensure_open()?;

        let records_by_id: HashMap<_, _> = records
            .iter()
            .map(|record| (record.candidate.result.result_id, record))
            .collect();
        let lineage = records_by_id
            .iter()
            .map(|(&id, record)| (id, &record.lineage))
            .collect();
        let consumed = crate::assets::consumed_candidates(
            &lineage,
            revisions
                .iter()
                .filter_map(|entry| Some((entry.result_id, entry.approved_candidate_result_id?))),
        );
        let source_names: HashMap<_, _> = records
            .iter()
            .filter_map(|record| {
                let name = record.candidate.file_name.as_deref()?;
                Some((record.lineage.source_id, name))
            })
            .collect();
        let clips_read = clip_names.is_some();
        let clip_names = clip_names.unwrap_or_default();
        let mut prompts = HashMap::new();
        let revisions: HashMap<_, _> = revisions
            .into_iter()
            .map(|entry| (entry.result_id, entry))
            .collect();
        let rows: Vec<_> = records
            .iter()
            .map(|record| {
                let candidate = &record.candidate;
                let result_id = candidate.result.result_id;
                let summary = if let Some(revision) = revisions.get(&result_id) {
                    IndexedResult::Revision(Box::new(std::borrow::Cow::Borrowed(revision)))
                } else if record.tileset {
                    IndexedResult::Hidden
                } else if !record.preparation_pending && !consumed.contains(&result_id) {
                    IndexedResult::Candidate(std::borrow::Cow::Borrowed(candidate))
                } else if candidate.origin == CandidateOrigin::Import {
                    IndexedResult::Import(std::borrow::Cow::Borrowed(candidate))
                } else {
                    IndexedResult::Hidden
                };
                let prompt = saved_prompt(record, &records_by_id, &mut prompts);
                let source_name = source_names.get(&record.lineage.source_id).copied();
                let (search_text, tag_keys) =
                    summary.search_fields(&asset_tags, &clip_names, prompt, source_name);
                catalog::Row {
                    result_id,
                    record_path: &candidate.result.record_path,
                    section: summary.section(),
                    published: record.published,
                    summary,
                    search_text,
                    tag_keys,
                }
            })
            .collect();
        let snapshot = fingerprint
            .filter(|_| cacheable && clips_read && asset_tags.values().all(Option::is_some))
            .map(|fingerprint| (fingerprint, &asset_tags));
        let indexed = library
            .catalog
            .refresh(&owned.project, &rows, snapshot, search)
            .map_err(|_| GalleryError::CatalogUnavailable)?;
        self.ensure_open()?;
        Ok(Self::gallery(indexed, asset_tags, unreadable))
    }

    fn gallery(
        indexed: catalog::Projection<IndexedResult<'_>>,
        asset_tags: tags::AssetTags,
        unreadable_records: u32,
    ) -> Gallery {
        let mut gallery = Gallery {
            tag_options: tags::tag_options(&asset_tags),
            asset_tags,
            matched_results: indexed.matched_results,
            unreadable_records,
            ..Gallery::default()
        };
        for summary in indexed.results {
            match summary {
                IndexedResult::Candidate(candidate) => {
                    if candidate.origin == CandidateOrigin::Import {
                        gallery.imports.push(candidate.clone().into_owned());
                    }
                    gallery.candidates.push(candidate.into_owned())
                }
                IndexedResult::Revision(revision) if revision.active_revision == Some(true) => {
                    gallery.approved.push(revision.into_owned())
                }
                IndexedResult::Revision(revision) => gallery.previous.push(revision.into_owned()),
                IndexedResult::Import(import) => gallery.imports.push(import.into_owned()),
                IndexedResult::Hidden => {}
            }
        }
        gallery
    }

    fn record_files(&self) -> Result<GalleryRecordFiles, GalleryError> {
        let files = GalleryRecordFiles::scan(&self.0);
        self.ensure_open()?;
        files.map_err(|_| GalleryError::RecordInvalid)
    }

    /// Nothing when the clips cannot be listed; that index is not kept.
    fn read_clip_names(&self, revisions: &[GenerationRecordEntry]) -> Option<ClipNames> {
        let clips = project_files::read_clip_names(&self.0.project.folder)
            .inspect_err(|error| {
                tracing::warn!(kind = ?error.kind(), "Clip names unavailable in the Library");
            })
            .ok()?;
        let assets: HashMap<_, _> = revisions
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref())
            .map(|revision| (revision.revision_id, revision.asset_id))
            .collect();
        let mut names = ClipNames::new();
        for clip in clips {
            let character = clip.reference_revision_id;
            if let Some(&asset_id) = character.and_then(|id| assets.get(&id)) {
                let name = clip_display_name(&clip.name).to_owned();
                names.entry(asset_id).or_default().push(name);
            }
        }
        Some(names)
    }

    fn records_and_revisions(
        &self,
        files: GalleryRecordFiles,
    ) -> Result<(GalleryRecords, Vec<GenerationRecordEntry>), GalleryError> {
        let owned = &self.0;
        let records = files.read(&owned.project.folder, &owned.cancellation);
        self.ensure_open()?;
        let records = records.map_err(|_| GalleryError::RecordInvalid)?;
        let mut revisions: Vec<_> = records
            .records
            .iter()
            .filter_map(|record| record.approval.clone())
            .collect();
        crate::assets::mark_active_revisions(&mut revisions)
            .map_err(|_| GalleryError::RecordInvalid)?;
        Ok((records, revisions))
    }

    pub fn preview_artifact(
        self,
        library: &Library,
        result_id: Uuid,
        artifact: Option<GalleryArtifact>,
    ) -> Result<Vec<u8>, GalleryError> {
        match artifact.unwrap_or(GalleryArtifact::Result) {
            GalleryArtifact::Result => self.preview(library, result_id),
            GalleryArtifact::Source => self.preview_source(result_id),
        }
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
                project_files::gallery_preview(
                    &project.folder,
                    &path,
                    result_id,
                    &library.thumbnails,
                )
            });
        self.ensure_open()?;
        preview.inspect_err(|error| {
            tracing::warn!(project_id = %project.id, %result_id, ?error, "Library preview failed");
        })
    }

    pub fn preview_source(self, result_id: Uuid) -> Result<Vec<u8>, GalleryError> {
        self.ensure_open()?;
        let preview = project_files::library_source_preview(&self.0, result_id)
            .map_err(|_| GalleryError::ArtifactUnavailable);
        self.ensure_open()?;
        preview.inspect_err(|error| {
            tracing::warn!(project_id = %self.0.project.id, %result_id, ?error, "Library Source preview failed");
        })
    }

    pub(crate) fn ensure_open(&self) -> Result<(), GalleryError> {
        if self.0.cancellation.is_cancelled() {
            return Err(GalleryError::ProjectRequired);
        }
        Ok(())
    }
}
