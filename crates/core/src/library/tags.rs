use super::{GalleryError, Library, OpenGallery};
use crate::{
    projects::{GenerationRecordEntry, OwnedProject, ProjectError, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use uuid::Uuid;

const MAX_TAGS: usize = 32;
const MAX_TAG_LENGTH: usize = 48;
const MAX_SEARCH_LENGTH: usize = 128;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryListInput {
    pub project_id: Uuid,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filter: Option<GalleryFilter>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GalleryFilter {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
}

impl GalleryFilter {
    pub(super) fn normalized(self) -> Result<Option<Self>, GalleryError> {
        fn normalize(value: Option<String>, limit: usize) -> Result<Option<String>, GalleryError> {
            let Some(value) = value else { return Ok(None) };
            if !within_limit(&value, limit) {
                return Err(GalleryError::FilterInvalid);
            }
            let value = value.trim();
            Ok((!value.is_empty()).then(|| value.to_lowercase()))
        }
        let text = normalize(self.text, MAX_SEARCH_LENGTH)?;
        let tag = normalize(self.tag, MAX_TAG_LENGTH)?;
        Ok((text.is_some() || tag.is_some()).then_some(Self { text, tag }))
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveAssetTagsInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub tags: Vec<String>,
}

/// Missing entries are untagged. Null entries have unavailable tag metadata.
pub(super) type AssetTags = BTreeMap<Uuid, Option<Vec<String>>>;

fn within_limit(value: &str, limit: usize) -> bool {
    value.encode_utf16().count() <= limit && !value.chars().any(char::is_control)
}

pub(crate) fn normalize_tags(tags: &[String]) -> Result<Vec<String>, GalleryError> {
    if tags.len() > MAX_TAGS {
        return Err(GalleryError::TagsInvalid);
    }
    let mut normalized = Vec::new();
    let mut seen = HashSet::new();
    for tag in tags {
        if !within_limit(tag, MAX_TAG_LENGTH) || tag.trim().is_empty() {
            return Err(GalleryError::TagsInvalid);
        }
        let tag = tag.trim();
        if seen.insert(tag.to_lowercase()) {
            normalized.push(tag.to_owned());
        }
    }
    Ok(normalized)
}

pub(super) fn tag_options(tags: &AssetTags) -> Vec<String> {
    let mut options = BTreeMap::new();
    for tag in tags.values().flatten().flatten() {
        options
            .entry(tag.to_lowercase())
            .or_insert_with(|| tag.clone());
    }
    options.into_values().collect()
}

pub(super) fn tag_keys(asset_tags: &AssetTags, asset_id: Uuid) -> Vec<String> {
    asset_tags
        .get(&asset_id)
        .and_then(Option::as_ref)
        .into_iter()
        .flatten()
        .map(|tag| tag.to_lowercase())
        .collect()
}

impl Library {
    pub fn save_asset_tags(
        &self,
        projects: &Projects,
        input: SaveAssetTagsInput,
    ) -> Result<Vec<String>, GalleryError> {
        self.prepare(projects, input.project_id)?
            .save_asset_tags(self, input.asset_id, &input.tags)
    }
}

impl OpenGallery {
    pub fn save_asset_tags(
        self,
        library: &Library,
        asset_id: Uuid,
        tags: &[String],
    ) -> Result<Vec<String>, GalleryError> {
        let project_id = self.0.project.id;
        let result = self.save_asset_tags_inner(library, asset_id, tags);
        result.inspect_err(|error| {
            tracing::warn!(%project_id, %asset_id, ?error, "Asset tag save failed");
        })
    }

    pub(super) fn read_tags(&self, revisions: &[GenerationRecordEntry]) -> AssetTags {
        let project = &self.0.project;
        revisions.iter().filter(|entry| entry.active_revision == Some(true))
            .filter_map(|entry| entry.approved_revision.as_ref())
            .filter_map(|revision| {
                let asset_id = revision.asset_id;
                match project_files::read_asset_tags(&project.folder, asset_id) {
                    Ok(tags) if tags.is_empty() => None,
                    Ok(tags) => Some((asset_id, Some(tags))),
                    Err(error) => {
                        tracing::warn!(project_id = %project.id, %asset_id, kind = ?error.kind(), "Asset tags unavailable");
                        Some((asset_id, None))
                    }
                }
            }).collect()
    }

    fn save_asset_tags_inner(
        &self,
        library: &Library,
        asset_id: Uuid,
        tags: &[String],
    ) -> Result<Vec<String>, GalleryError> {
        let tags = normalize_tags(tags)?;
        let failed = GalleryError::TagsWriteFailed;
        self.with_asset(
            library,
            asset_id,
            |_| Ok(false),
            failed,
            |owned| project_files::save_asset_tags(owned, asset_id, &tags),
        )?;
        Ok(tags)
    }

    /// Run one save for an approved Asset. It reads the same approval
    /// lifecycle as the gallery while preventing a concurrent publisher from
    /// changing its projection during this write.
    /// `other_asset` says whether an Asset that is not an image may be saved.
    pub(super) fn with_asset(
        &self,
        library: &Library,
        asset_id: Uuid,
        other_asset: impl FnOnce(&OwnedProject) -> Result<bool, GalleryError>,
        failed: GalleryError,
        save: impl FnOnce(&OwnedProject) -> Result<(), ProjectError>,
    ) -> Result<(), GalleryError> {
        let _refresh = library.refresh.lock().map_err(|_| failed)?;
        self.with_approved_revisions(|owned, revisions| {
            let image = revisions.iter().any(|entry| {
                entry
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.asset_id == asset_id)
            });
            if !image && !other_asset(owned)? {
                return Err(GalleryError::AssetRequired);
            }
            save(owned).map_err(|error| {
                if owned.refused_by_close(error) {
                    GalleryError::ProjectRequired
                } else {
                    failed
                }
            })
        })
    }

    pub(crate) fn with_approved_revisions<T, E: From<GalleryError>>(
        &self,
        action: impl FnOnce(&OwnedProject, &[GenerationRecordEntry]) -> Result<T, E>,
    ) -> Result<T, E> {
        let owned = &self.0;
        let _approval = owned
            .approval
            .lock()
            .map_err(|_| GalleryError::RecordInvalid)?;
        self.ensure_open()?;
        let known = owned
            .known_approvals
            .lock()
            .map_err(|_| GalleryError::RecordInvalid)?;
        let (_, revisions) = self.records_and_revisions(self.record_files()?)?;
        known
            .validate(revisions.iter())
            .map_err(|_| GalleryError::RecordInvalid)?;
        drop(known);
        action(owned, &revisions)
    }
}
