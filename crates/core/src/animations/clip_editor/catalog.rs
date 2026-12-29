//! The approved clip Assets of a Project, read from their Revisions.
use super::model::{ClipError, ClipTarget};
use crate::storage::project_files::{self, ClipRevision, UnreadableRevision};
use std::{
    collections::{BTreeMap, HashSet},
    path::Path,
};
use uuid::Uuid;

/// An Asset's Revisions, oldest first. The last one is active.
pub(super) struct SavedClip {
    pub(super) asset_id: Uuid,
    pub(super) active: ClipRevision,
    previous: Vec<ClipRevision>,
}

impl SavedClip {
    pub(super) fn previous(&self) -> Option<&ClipRevision> {
        self.previous.last()
    }

    pub(super) fn revisions(&self) -> impl Iterator<Item = &ClipRevision> {
        self.previous.iter().chain(std::iter::once(&self.active))
    }
}

pub(super) struct Catalog {
    pub(super) clips: Vec<SavedClip>,
    /// Which clip an earlier approval request saved.
    operations: BTreeMap<Uuid, Uuid>,
    /// The working edits that became Revisions.
    approved_edits: HashSet<Uuid>,
    damaged: Vec<UnreadableRevision>,
}

impl Catalog {
    pub(super) fn read(folder: &Path) -> Result<Self, ClipError> {
        let (revisions, unreadable) =
            project_files::read_clip_revisions(folder).map_err(|_| ClipError::ClipUnavailable)?;
        let operations = revisions
            .iter()
            .filter(|revision| revision.palette_recipe.is_none())
            .map(|revision| (revision.operation_id, revision.asset_id))
            .collect();
        let approved_edits = revisions.iter().map(|revision| revision.edit_id).collect();
        let mut chains: BTreeMap<Uuid, Vec<ClipRevision>> = BTreeMap::new();
        for revision in revisions {
            chains.entry(revision.asset_id).or_default().push(revision);
        }
        let mut broken: BTreeMap<Uuid, UnreadableRevision> = unreadable
            .into_iter()
            .map(|revision| (revision.asset_id, revision))
            .collect();
        let mut clips = Vec::new();
        for (asset_id, mut chain) in chains {
            chain.sort_by_key(|revision| revision.number);
            let whole = chain
                .iter()
                .zip(1..)
                .enumerate()
                .all(|(index, (own, number))| {
                    own.number == number
                        && own.origin == chain[0].origin
                        && own.separate == chain[0].separate
                        && own.parent_revision_id
                            == index.checked_sub(1).map(|parent| chain[parent].revision_id)
                });
            if !whole || broken.contains_key(&asset_id) {
                broken.insert(
                    asset_id,
                    UnreadableRevision {
                        asset_id,
                        result_id: Some(chain[0].origin.result_id),
                        separate: chain[0].separate,
                    },
                );
                continue;
            }
            let Some(active) = chain.pop() else { continue };
            clips.push(SavedClip {
                asset_id,
                active,
                previous: chain,
            });
        }
        Ok(Self {
            clips,
            operations,
            approved_edits,
            damaged: broken.into_values().collect(),
        })
    }

    pub(super) fn damaged(&self) -> u32 {
        u32::try_from(self.damaged.len()).unwrap_or(u32::MAX)
    }

    fn asset(&self, asset_id: Uuid) -> Option<&SavedClip> {
        self.clips.iter().find(|clip| clip.asset_id == asset_id)
    }

    /// The approved clip behind a target, or none while a generated clip has
    /// no approval yet.
    pub(super) fn find(&self, target: ClipTarget) -> Result<Option<&SavedClip>, ClipError> {
        match target {
            ClipTarget::Asset { asset_id } => self
                .asset(asset_id)
                .map(Some)
                .ok_or(ClipError::ClipUnavailable),
            ClipTarget::Candidate { job_id, result_id } => {
                let approved = self.clips.iter().find(|clip| {
                    !clip.active.separate && clip.active.origin.result_id == result_id
                });
                let unusable = approved.is_some_and(|clip| clip.active.origin.job_id != job_id)
                    || self
                        .damaged
                        .iter()
                        .any(|clip| !clip.separate && clip.result_id == Some(result_id));
                if unusable {
                    // Opening it as never approved would hide the Revision.
                    Err(ClipError::ClipUnavailable)
                } else {
                    Ok(approved)
                }
            }
        }
    }

    /// Whether an approval took this edit, so only removing its file is left.
    pub(super) fn has_approved(&self, edit_id: Uuid) -> bool {
        self.approved_edits.contains(&edit_id)
    }

    pub(super) fn saved_by(&self, operation_id: Uuid) -> Option<&SavedClip> {
        self.asset(*self.operations.get(&operation_id)?)
    }
}
