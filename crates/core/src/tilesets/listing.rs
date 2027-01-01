//! The project's tilesets, put together from single saved results. Each result
//! belongs to one candidate slot of the job that first asked for the tileset.

use super::{
    MadeFrom, TerrainOrigin, TilesetContent, TilesetOrigin, TilesetSlot, layout::RecordedStep,
};
use crate::{
    assets::ResultMetadata,
    generation::{ArtType, RevisionReference},
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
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
    Resize,
    Terrain,
    MatchEdge,
    Rebuild,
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
            RecordedStep::Resize {} => Self::Resize,
            RecordedStep::MatchEdge { .. } => Self::MatchEdge,
            RecordedStep::Rebuild { .. } => Self::Rebuild,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum TerrainContent {
    Terrain {},
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(untagged)]
pub enum ListedContent {
    Asked(TilesetContent),
    Joined(TerrainContent),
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
    /// Only on a terrain.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub terrain: Option<TerrainOrigin>,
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
    /// Only on a terrain.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub terrain: Option<TerrainOrigin>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Tileset {
    /// The job that first asked for it, or the first result of a terrain. A
    /// candidate approved after another one of its job goes by its slot.
    pub id: Uuid,
    pub name: String,
    pub content: ListedContent,
    /// Of the active Revision, or of the candidates when they agree.
    pub tile_size: u32,
    pub art_type: ArtType,
    /// One per slot at most, in slot order. Once one is approved, only work on
    /// the active Revision is listed here.
    pub candidates: Vec<TilesetCandidate>,
    /// The candidates of the same request that are still open after an
    /// approval. Approving one of them makes a tileset of its own.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub other_candidates: Vec<TilesetCandidate>,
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
        terrain: Option<TerrainOrigin>,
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
    heads: HashMap<Uuid, Head>,
    revisions: Vec<ListedRevision>,
}

struct Head {
    candidate: TilesetCandidate,
    tile_size: u32,
}

struct ListedRevision {
    slot_id: Uuid,
    revision: TilesetRevision,
    tile_size: u32,
    active: bool,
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
        if group.asked.is_replacement() && !fact.origin.is_replacement() {
            group.asked = fact.origin.clone();
        }
        let tile_size = fact.origin.tile_size;
        match fact.state {
            FactState::Candidate {
                result_id,
                made_by,
                input_result_id,
                input_prepared_from,
                correction_parent,
                terrain,
            } => {
                // Facts come oldest first, so the last one stays.
                let candidate = TilesetCandidate {
                    result_id,
                    slot_id,
                    ordinal: fact.origin.ordinal,
                    made_by,
                    input_result_id,
                    input_prepared_from,
                    correction_parent,
                    terrain,
                    created_at: fact.created_at,
                };
                let head = Head {
                    candidate,
                    tile_size,
                };
                group.heads.insert(slot_id, head);
            }
            FactState::Settled => {}
            FactState::Revision { revision, active } => {
                group.revisions.push(ListedRevision {
                    slot_id,
                    revision,
                    tile_size,
                    active,
                });
            }
        }
    }
    let mut groups: Vec<_> = groups.into_iter().collect();
    groups.sort_by_key(|(_, group)| std::cmp::Reverse(group.asked_at));
    groups
        .into_iter()
        .flat_map(|(id, group)| group.into_tilesets(id))
        .collect()
}

impl Group {
    /// The first Asset approved from a request keeps the request's ID. Every
    /// other Asset of it is a tileset of its own.
    fn into_tilesets(self, id: Uuid) -> Vec<Tileset> {
        let approved: HashSet<_> = self.revisions.iter().map(|listed| listed.slot_id).collect();
        let (corrections, mut open): (Vec<_>, Vec<_>) = self
            .heads
            .into_values()
            .partition(|head| head.candidate.correction_parent.is_some());
        let mut assets: Vec<(Uuid, Vec<ListedRevision>)> = Vec::new();
        for listed in self.revisions {
            let asset_id = listed.revision.revision.asset_id;
            match assets.iter_mut().find(|(known, _)| *known == asset_id) {
                Some((_, revisions)) => revisions.push(listed),
                None => assets.push((asset_id, vec![listed])),
            }
        }
        if assets.is_empty() {
            open.extend(corrections);
            return vec![tileset(id, &self.asked, None, open, Vec::new())];
        }
        // What came before in an approved slot is no candidate any more.
        open.retain(|head| !approved.contains(&head.candidate.slot_id));
        let mut corrections = corrections;
        assets
            .into_iter()
            .enumerate()
            .map(|(index, (_, revisions))| {
                let id = if index == 0 { id } else { revisions[0].slot_id };
                let active = revisions.iter().rev().find(|listed| listed.active);
                let (own, rest) = std::mem::take(&mut corrections)
                    .into_iter()
                    .partition(|head| {
                        active.is_some_and(|active| {
                            head.candidate.correction_parent.as_ref()
                                == Some(&active.revision.revision)
                        })
                    });
                corrections = rest;
                let others = if index == 0 {
                    std::mem::take(&mut open)
                } else {
                    Vec::new()
                };
                tileset(id, &self.asked, Some(revisions), own, others)
            })
            .collect()
    }
}

fn tileset(
    id: Uuid,
    asked: &TilesetOrigin,
    revisions: Option<Vec<ListedRevision>>,
    mut heads: Vec<Head>,
    mut others: Vec<Head>,
) -> Tileset {
    let revisions = revisions.unwrap_or_default();
    let active = revisions.iter().rev().find(|listed| listed.active);
    heads.sort_by_key(|head| head.candidate.ordinal);
    others.sort_by_key(|head| head.candidate.ordinal);
    let agreed_size = heads
        .first()
        .map(|first| first.tile_size)
        .filter(|&size| heads.iter().all(|head| head.tile_size == size));
    let candidates = |heads: Vec<Head>| heads.into_iter().map(|head| head.candidate).collect();
    Tileset {
        id,
        name: active.map_or_else(
            || asked.name().to_owned(),
            |active| active.revision.name.clone(),
        ),
        active_revision_id: active.map(|active| active.revision.revision.revision_id),
        tile_size: active
            .map(|active| active.tile_size)
            .or(agreed_size)
            .unwrap_or(asked.tile_size),
        art_type: asked.art_type,
        content: match &asked.made_from {
            MadeFrom::Request(intent) => ListedContent::Asked(intent.content.clone()),
            MadeFrom::Textures { .. } => ListedContent::Joined(TerrainContent::Terrain {}),
        },
        candidates: candidates(heads),
        other_candidates: candidates(others),
        revisions: revisions
            .into_iter()
            .map(|listed| listed.revision)
            .collect(),
    }
}
