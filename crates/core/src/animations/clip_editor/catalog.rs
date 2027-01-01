//! The approved clip Assets of a Project, read from their Revisions.
use super::model::{ClipDirection, ClipError, ClipTarget};
use crate::storage::project_files::{self, ClipRevision, UnreadableRevision};
use std::{
    collections::{BTreeMap, HashSet},
    path::Path,
};
use uuid::Uuid;

/// An Asset's Revisions, oldest first. The last one is active.
pub(crate) struct SavedClip {
    pub(crate) asset_id: Uuid,
    pub(crate) active: ClipRevision,
    previous: Vec<ClipRevision>,
}

impl SavedClip {
    pub(super) fn previous(&self) -> Option<&ClipRevision> {
        self.previous.last()
    }

    pub(crate) fn revisions(&self) -> impl Iterator<Item = &ClipRevision> {
        self.previous.iter().chain(std::iter::once(&self.active))
    }
}

pub(crate) struct Catalog {
    pub(crate) clips: Vec<SavedClip>,
    /// The working edits that became Revisions.
    approved_edits: HashSet<Uuid>,
    damaged: BTreeMap<Uuid, DamagedClip>,
}

/// What is still known about an Asset with an unusable Revision.
#[derive(Default)]
struct DamagedClip {
    /// The generated clips it came from.
    result_ids: Vec<Uuid>,
    direction: Option<ClipDirection>,
    separate: bool,
}

impl DamagedClip {
    fn add(&mut self, revision: UnreadableRevision) {
        self.result_ids.extend(revision.result_id);
        self.direction = self.direction.take().or(revision.direction);
        self.separate |= revision.separate;
    }
}

/// A direction's clip is drawn again as its next Revision. Any other clip
/// keeps the generated clip it came from.
fn continues(first: &ClipRevision, revision: &ClipRevision) -> bool {
    revision.origin == first.origin
        || first
            .direction
            .as_ref()
            .zip(revision.direction.as_ref())
            .is_some_and(|(first, direction)| direction.same_place(first))
}

impl Catalog {
    pub(crate) fn read(folder: &Path) -> Result<Self, ClipError> {
        let (revisions, unreadable) =
            project_files::read_clip_revisions(folder).map_err(|_| ClipError::ClipUnavailable)?;
        let approved_edits = revisions.iter().map(|revision| revision.edit_id).collect();
        let mut chains: BTreeMap<Uuid, Vec<ClipRevision>> = BTreeMap::new();
        for revision in revisions {
            chains.entry(revision.asset_id).or_default().push(revision);
        }
        let mut damaged: BTreeMap<Uuid, DamagedClip> = BTreeMap::new();
        for revision in unreadable {
            damaged.entry(revision.asset_id).or_default().add(revision);
        }
        let mut clips = Vec::new();
        for (asset_id, mut chain) in chains {
            chain.sort_by_key(|revision| revision.number);
            let whole = chain
                .iter()
                .zip(1..)
                .enumerate()
                .all(|(index, (own, number))| {
                    own.number == number
                        && continues(&chain[0], own)
                        && own.separate == chain[0].separate
                        && own.parent_revision_id
                            == index.checked_sub(1).map(|parent| chain[parent].revision_id)
                });
            if !whole || damaged.contains_key(&asset_id) {
                let clip = damaged.entry(asset_id).or_default();
                for revision in chain {
                    clip.add(UnreadableRevision {
                        asset_id,
                        result_id: Some(revision.origin.result_id),
                        direction: revision.direction,
                        separate: revision.separate,
                    });
                }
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
            approved_edits,
            damaged,
        })
    }

    pub(crate) fn approved_origins(&self) -> HashSet<Uuid> {
        self.clips
            .iter()
            .flat_map(|clip| clip.revisions().map(|revision| revision.origin.result_id))
            .chain(
                self.damaged
                    .values()
                    .flat_map(|clip| clip.result_ids.iter().copied()),
            )
            .collect()
    }

    pub(crate) fn damaged(&self) -> u32 {
        u32::try_from(self.damaged.len()).unwrap_or(u32::MAX)
    }

    fn asset(&self, asset_id: Uuid) -> Option<&SavedClip> {
        self.clips.iter().find(|clip| clip.asset_id == asset_id)
    }

    /// The approved clip behind a target, or none while a generated clip has
    /// no approval yet. A generated clip stays with its Asset after a redraw.
    pub(crate) fn find(&self, target: ClipTarget) -> Result<Option<&SavedClip>, ClipError> {
        match target {
            ClipTarget::Asset { asset_id } => self
                .asset(asset_id)
                .map(Some)
                .ok_or(ClipError::ClipUnavailable),
            ClipTarget::Candidate { job_id, result_id } => {
                let approved = self
                    .clips
                    .iter()
                    .filter(|clip| !clip.active.separate)
                    .find_map(|clip| {
                        clip.revisions()
                            .find(|revision| revision.origin.result_id == result_id)
                            .map(|revision| (clip, revision.origin.job_id))
                    });
                let unusable = approved.is_some_and(|(_, saved_job)| saved_job != job_id)
                    || self
                        .damaged
                        .values()
                        .any(|clip| !clip.separate && clip.result_ids.contains(&result_id));
                if unusable {
                    // Opening it as never approved would hide the Revision.
                    Err(ClipError::ClipUnavailable)
                } else {
                    Ok(approved.map(|(clip, _)| clip))
                }
            }
        }
    }

    /// The approved clip of this character, action and facing.
    pub(crate) fn direction(
        &self,
        direction: &ClipDirection,
    ) -> Result<Option<&SavedClip>, ClipError> {
        let same = |saved: Option<&ClipDirection>| saved.is_some_and(|s| s.same_place(direction));
        if self
            .damaged
            .values()
            .any(|clip| same(clip.direction.as_ref()))
        {
            // Another Asset for the direction would hide the Revision.
            return Err(ClipError::ClipUnavailable);
        }
        Ok(self
            .clips
            .iter()
            .find(|clip| same(clip.active.direction.as_ref())))
    }

    /// Whether an approval took this edit, so only removing its file is left.
    pub(super) fn has_approved(&self, edit_id: Uuid) -> bool {
        self.approved_edits.contains(&edit_id)
    }

    /// What an earlier approval request saved.
    pub(crate) fn saved_by(&self, operation_id: Uuid) -> Option<(&SavedClip, &ClipRevision)> {
        self.clips.iter().find_map(|clip| {
            clip.revisions()
                .find(|revision| revision.operation_id == operation_id)
                .map(|revision| (clip, revision))
        })
    }
}
