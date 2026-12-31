use super::{ReferencePurpose, distinct_pictures};
use crate::{
    ActionId,
    assets::ProjectAssetsInput,
    generation::RevisionReference,
    projects::{OwnedProject, Projects},
    storage::project_files::{self, RecordLookup, StoredItem, StoredSet, resolve_picture},
    vfx::VfxPartRole,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

const NAME_MAX_LENGTH: usize = 80;
pub(crate) const MAX_ITEMS: usize = 64;

/// A picture as a set keeps it.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetPicture {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expected_sha256: Option<String>,
    /// What the picture gives an effect. Other requests use `purpose`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<VfxPartRole>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveReferenceSetInput {
    pub project_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub editing_id: Option<Uuid>,
    pub name: String,
    pub items: Vec<SetPicture>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DeleteReferenceSetInput {
    pub project_id: Uuid,
    pub set_id: Uuid,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReferenceSetItem {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<VfxPartRole>,
    pub source_id: Uuid,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub revision: Option<RevisionReference>,
    pub available: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReferenceSet {
    pub id: Uuid,
    pub name: String,
    pub items: Vec<ReferenceSetItem>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReferenceSetList {
    pub sets: Vec<ReferenceSet>,
    pub damaged: Vec<Uuid>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReferenceSetError {
    #[error("This action already saved a different Reference Set")]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Enter a set name of 1 to 80 characters")]
    InvalidName,
    #[error("A Reference Set holds each picture once")]
    InvalidItems,
    #[error("The picture is missing or damaged")]
    PictureUnavailable,
    #[error("The Reference Set no longer exists")]
    RecordNotFound,
    #[error("Could not save the change")]
    WriteFailed,
    #[error("Could not read saved Reference Sets")]
    ReadFailed,
}

pub(crate) fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name == name.trim()
        && name.encode_utf16().count() <= NAME_MAX_LENGTH
        && !name.chars().any(char::is_control)
}

pub struct ProjectReferenceSets(Option<Arc<OwnedProject>>);

pub fn prepare_reference_sets(projects: &Projects) -> ProjectReferenceSets {
    ProjectReferenceSets(projects.lease())
}

impl ProjectReferenceSets {
    fn active(&self, id: Uuid) -> Result<&OwnedProject, ReferenceSetError> {
        self.0
            .as_deref()
            .filter(|owned| owned.project.id == id && !owned.cancellation.is_cancelled())
            .ok_or(ReferenceSetError::ProjectRequired)
    }

    pub fn save_set(
        &self,
        input: SaveReferenceSetInput,
        action_id: ActionId,
    ) -> Result<ReferenceSet, ReferenceSetError> {
        let owned = self.active(input.project_id)?;
        let _write = owned
            .reference_set_writes
            .lock()
            .map_err(|_| ReferenceSetError::WriteFailed)?;
        self.active(input.project_id)?;
        let name = input.name.trim();
        if !valid_name(name) {
            return Err(ReferenceSetError::InvalidName);
        }
        if input.items.len() > MAX_ITEMS
            || input.items.iter().any(|item| item.result_id.is_nil())
            || !distinct_pictures(input.items.iter().map(|item| item.result_id))
        {
            return Err(ReferenceSetError::InvalidItems);
        }

        let id = input.editing_id.unwrap_or_else(|| action_id.get());
        let existing = project_files::get_reference_set(
            &owned.project.folder,
            id,
            input.editing_id.is_some(),
        )?;
        if input.editing_id.is_some() && existing.is_none() {
            return Err(ReferenceSetError::RecordNotFound);
        }
        if let Some(existing) = existing.as_ref().filter(|_| input.editing_id.is_none()) {
            if existing.name == name && existing.picks().eq(input.items.iter().cloned()) {
                let records = picture_lookup(owned, !existing.items.is_empty());
                let result = present(owned, records.as_ref(), existing.clone());
                self.active(input.project_id)?;
                return Ok(result);
            }
            return Err(ReferenceSetError::ActionConflict);
        }

        let mut items = Vec::with_capacity(input.items.len());
        for picked in input.items {
            if let Some(item) = existing.as_ref().and_then(|set| {
                set.items
                    .iter()
                    .find(|item| item.result_id == picked.result_id)
            }) {
                items.push(StoredItem {
                    purpose: picked.purpose,
                    part: picked.part,
                    ..item.clone()
                });
                continue;
            }
            if owned.any_discarded(&[picked.result_id]) {
                return Err(ReferenceSetError::PictureUnavailable);
            }
            let picture = resolve_picture(&owned.project, picked.result_id, &owned.cancellation)
                .map_err(|_| {
                    if owned.cancellation.is_cancelled() {
                        ReferenceSetError::ProjectRequired
                    } else {
                        ReferenceSetError::PictureUnavailable
                    }
                })?;
            items.push(StoredItem {
                result_id: picked.result_id,
                purpose: picked.purpose,
                part: picked.part,
                source_id: picture.identity.source_id,
                sha256: picture.identity.sha256,
                width: picture.width,
                height: picture.height,
            });
        }
        let set = StoredSet {
            id,
            name: name.to_owned(),
            items,
        };
        let records = picture_lookup(owned, !set.items.is_empty());
        let result = present(owned, records.as_ref(), set.clone());
        project_files::save_reference_set(owned, &set)?;
        tracing::info!(project_id = %input.project_id, set_id = %id, "Reference Set saved");
        Ok(result)
    }

    pub fn list_sets(
        &self,
        input: ProjectAssetsInput,
    ) -> Result<ReferenceSetList, ReferenceSetError> {
        let owned = self.active(input.project_id)?;
        let (sets, damaged) = project_files::list_reference_sets(&owned.project.folder)?;
        let records = picture_lookup(owned, sets.iter().any(|set| !set.items.is_empty()));
        let sets = sets
            .into_iter()
            .map(|set| present(owned, records.as_ref(), set))
            .collect();
        self.active(input.project_id)?;
        Ok(ReferenceSetList { sets, damaged })
    }

    pub fn delete_set(&self, input: DeleteReferenceSetInput) -> Result<(), ReferenceSetError> {
        let owned = self.active(input.project_id)?;
        let _write = owned
            .reference_set_writes
            .lock()
            .map_err(|_| ReferenceSetError::WriteFailed)?;
        self.active(input.project_id)?;
        project_files::delete_reference_set(owned, input.set_id)?;
        tracing::info!(project_id = %input.project_id, set_id = %input.set_id, "Reference Set deleted");
        Ok(())
    }
}

fn picture_lookup(owned: &OwnedProject, needed: bool) -> Option<RecordLookup<'_>> {
    let records = RecordLookup::disk(&owned.project.folder);
    (needed && records.scan_pictures(&owned.cancellation).is_ok()).then_some(records)
}

fn present(
    owned: &OwnedProject,
    records: Option<&RecordLookup<'_>>,
    set: StoredSet,
) -> ReferenceSet {
    let items = set
        .items
        .into_iter()
        .map(|item| {
            let identity = records
                .and_then(|records| records.picture_identity(item.result_id).ok())
                .filter(|identity| {
                    identity.source_id == item.source_id && identity.sha256 == item.sha256
                });
            let available = identity.is_some()
                && !owned.any_discarded(&[item.result_id])
                && records.is_some_and(|records| {
                    records
                        .resolve_picture(item.result_id, &owned.cancellation)
                        .is_ok()
                });
            let revision = identity.and_then(|identity| identity.revision);
            ReferenceSetItem {
                result_id: item.result_id,
                purpose: item.purpose,
                part: item.part,
                source_id: item.source_id,
                sha256: item.sha256,
                width: item.width,
                height: item.height,
                revision,
                available,
            }
        })
        .collect();
    ReferenceSet {
        id: set.id,
        name: set.name,
        items,
    }
}

pub fn save_set(
    projects: &Projects,
    input: SaveReferenceSetInput,
) -> Result<ReferenceSet, ReferenceSetError> {
    prepare_reference_sets(projects).save_set(input, ActionId::new())
}

pub fn list_sets(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<ReferenceSetList, ReferenceSetError> {
    prepare_reference_sets(projects).list_sets(input)
}

pub fn delete_set(
    projects: &Projects,
    input: DeleteReferenceSetInput,
) -> Result<(), ReferenceSetError> {
    prepare_reference_sets(projects).delete_set(input)
}
