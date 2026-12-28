//! The project's tilesets, put together from single saved results. Each result
//! belongs to one candidate slot of the job that first asked for the tileset.

use super::{TilesetContent, TilesetOrigin, TilesetSlot, layout::RecordedStep};
use crate::{
    assets::ResultMetadata,
    generation::{ArtType, RevisionReference},
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use time::OffsetDateTime;
use uuid::Uuid;

/// What made a result.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum MadeBy {
    Ai,
    Prepare,
    Fill,
    ExtraTiles,
    ThinPieces,
    Editor,
}

impl MadeBy {
    pub(crate) fn from_step(step: &RecordedStep) -> Self {
        match step {
            // An approval is a Revision and is never listed as a candidate.
            RecordedStep::Prepare {} | RecordedStep::Approve { .. } => Self::Prepare,
            RecordedStep::Fill { .. } => Self::Fill,
            RecordedStep::ExtraTiles {} => Self::ExtraTiles,
            RecordedStep::ThinPieces {} => Self::ThinPieces,
        }
    }
}

/// The newest result of one slot that is neither approved nor set aside.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TilesetCandidate {
    pub result_id: Uuid,
    pub slot_id: Uuid,
    pub ordinal: u32,
    pub made_by: MadeBy,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_result_id: Option<Uuid>,
    /// The AI answer behind an input that was only prepared. It keeps the
    /// answer's label on screen.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_prepared_from: Option<Uuid>,
    /// Set when approval adds a Revision to this Asset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub correction_parent: Option<RevisionReference>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TilesetRevision {
    pub revision: RevisionReference,
    /// 1 for R1.
    pub number: u32,
    pub name: String,
    pub candidate_result_id: Uuid,
    /// The AI answer behind an approved candidate that was only prepared.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub candidate_prepared_from: Option<Uuid>,
    pub result: ResultMetadata,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Tileset {
    /// The job that first asked for it.
    pub id: Uuid,
    pub name: String,
    pub content: TilesetContent,
    pub tile_size: u32,
    pub art_type: ArtType,
    /// One per slot at most, in slot order. Approving one decides the set, so
    /// from then on only work on the active Revision is listed.
    pub candidates: Vec<TilesetCandidate>,
    /// Oldest first.
    pub revisions: Vec<TilesetRevision>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_revision_id: Option<Uuid>,
}

/// One saved result of a tileset, as its records describe it.
pub(crate) struct TilesetFact {
    pub(crate) origin: TilesetOrigin,
    pub(crate) created_at: OffsetDateTime,
    pub(crate) state: FactState,
}

pub(crate) enum FactState {
    Candidate {
        result_id: Uuid,
        made_by: MadeBy,
        input_result_id: Option<Uuid>,
        input_prepared_from: Option<Uuid>,
        correction_parent: Option<RevisionReference>,
    },
    /// Set aside, approved as part of a later result, or made from a Revision
    /// that is no longer active.
    Settled,
    Revision {
        revision: TilesetRevision,
        active: bool,
    },
}

struct Group {
    asked: TilesetOrigin,
    asked_at: OffsetDateTime,
    heads: HashMap<Uuid, TilesetCandidate>,
    revisions: Vec<(OffsetDateTime, TilesetRevision, bool)>,
}

pub(crate) fn group(mut facts: Vec<TilesetFact>) -> Vec<Tileset> {
    facts.sort_by_key(|fact| fact.created_at);
    let mut groups: BTreeMap<Uuid, Group> = BTreeMap::new();
    for fact in facts {
        let TilesetSlot {
            tileset_id,
            slot_id,
        } = fact.origin.place();
        let group = groups.entry(tileset_id).or_insert_with(|| Group {
            asked: fact.origin.clone(),
            asked_at: fact.created_at,
            heads: HashMap::new(),
            revisions: Vec::new(),
        });
        if group.asked.intent.replaces.is_some() && fact.origin.intent.replaces.is_none() {
            group.asked = fact.origin.clone();
        }
        match fact.state {
            FactState::Candidate {
                result_id,
                made_by,
                input_result_id,
                input_prepared_from,
                correction_parent,
            } => {
                // Facts come oldest first, so the last one stays.
                let head = TilesetCandidate {
                    result_id,
                    slot_id,
                    ordinal: fact.origin.ordinal,
                    made_by,
                    input_result_id,
                    input_prepared_from,
                    correction_parent,
                    created_at: fact.created_at,
                };
                group.heads.insert(slot_id, head);
            }
            FactState::Settled => {}
            FactState::Revision { revision, active } => {
                group.revisions.push((fact.created_at, revision, active));
            }
        }
    }
    let mut groups: Vec<_> = groups.into_iter().collect();
    groups.sort_by_key(|(_, group)| std::cmp::Reverse(group.asked_at));
    groups
        .into_iter()
        .map(|(id, group)| {
            let active = group.revisions.iter().rev().find(|(_, _, active)| *active);
            let active = active.map(|(_, revision, _)| revision);
            let mut candidates: Vec<_> = group.heads.into_values().collect();
            candidates.retain(|candidate| {
                active.is_none_or(|active| {
                    candidate.correction_parent.as_ref() == Some(&active.revision)
                })
            });
            candidates.sort_by_key(|candidate| candidate.ordinal);
            Tileset {
                id,
                name: active.map_or_else(
                    || group.asked.intent.name.clone(),
                    |revision| revision.name.clone(),
                ),
                active_revision_id: active.map(|active| active.revision.revision_id),
                content: group.asked.intent.content,
                tile_size: group.asked.tile_size,
                art_type: group.asked.art_type,
                candidates,
                revisions: group
                    .revisions
                    .into_iter()
                    .map(|(_, revision, _)| revision)
                    .collect(),
            }
        })
        .collect()
}
