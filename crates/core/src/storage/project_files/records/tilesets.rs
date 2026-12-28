//! Portable evidence of tilesets: what an AI answer was asked to draw, and the
//! local results made from it.

use super::{
    super::library_notes::set_aside_results,
    AiGeneration, ApprovalContent, GenerationRecord, LocalGeneration, MAX_PNG_BYTES, PublishError,
    RecordKind, RecordLookup, RecordMedia, ResultSource, approved_revision, effective_palette_lock,
    grid_source_for_record, load_approval_candidate, local_input, named_entry, png_hash,
    project_file, publish_derived_from, read_bounded, record_error, result_lineage,
    result_metadata,
    terrain::{self, StoredTerrain},
    validate_record_with_media,
};
use crate::{
    ActionId,
    assets::{ResultMetadata, consumed_candidates, mark_active_revisions, untrusted_assets},
    generation::GenerationSettings,
    projects::{OwnedProject, ProjectError},
    styles::Palette,
    tilesets::{
        FactState, MadeBy, MadeFrom, RecordedStep, SourceNow, TerrainOrigin, TilesetFact,
        TilesetIntent, TilesetLayout, TilesetOrigin, TilesetRecipe, TilesetRevision,
    },
};
use serde::Deserialize;
use std::{
    collections::{HashMap, HashSet},
    path::Path,
    rc::Rc,
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

pub(super) const INTENT: &str = "tileset";
pub(super) const ORDINAL: &str = "candidateOrdinal";
pub(super) const GUIDE: &str = "tilesetGuide";
/// A request makes at most four candidates.
const LARGEST_ORDINAL: u32 = 4;

impl AiGeneration {
    pub(super) fn is_tileset(&self) -> bool {
        self.requested_settings.contains_key(INTENT)
    }

    /// `None` for any other request, and for a tileset whose saved words and
    /// settings disagree.
    fn tileset(&self) -> Option<TilesetOrigin> {
        let intent = self.requested_settings.get(INTENT)?;
        let intent = TilesetIntent::deserialize(intent).ok()?;
        let ordinal = u32::deserialize(self.requested_settings.get(ORDINAL)?).ok()?;
        let settings = ["artType", "targetSize", "grid", "transparentBackground"]
            .into_iter()
            .map(|key| Some((key.to_owned(), self.requested_settings.get(key)?.clone())))
            .collect::<Option<serde_json::Map<_, _>>>()?;
        let settings = GenerationSettings::deserialize(serde_json::Value::Object(settings)).ok()?;
        (intent.admits(&self.prompt, Some(settings)) && (1..=LARGEST_ORDINAL).contains(&ordinal))
            .then_some(TilesetOrigin {
                id: self.job_id,
                slot_id: self.slot_id,
                ordinal,
                made_from: MadeFrom::Request(intent),
                art_type: settings.art_type,
                tile_size: settings.target_size?.width,
                palette: self.requested_tileset_palette(),
            })
    }

    fn requested_tileset_palette(&self) -> Option<crate::styles::Palette> {
        (self.requested_settings.get("paletteLock") == Some(&serde_json::Value::Bool(true)))
            .then(|| self.requested_palette())
            .flatten()
    }

    pub(super) fn tileset_evidence_valid(&self, record: &GenerationRecord) -> bool {
        !self.is_tileset()
            || (self.tileset().is_some()
                && record.source_path == record.image_path
                && record.asset_id.is_none())
    }
}

/// The place of the candidate a replacement stands in for, from the record of
/// its answer. That request must have asked for the same tiles.
pub(crate) fn replaced_tileset_ordinal(
    folder: &Path,
    wanted: &TilesetIntent,
    settings: GenerationSettings,
    cancellation: &CancellationToken,
) -> Result<u32, ProjectError> {
    let slot = wanted.replaces.ok_or(ProjectError::RecordInvalid)?;
    let records = RecordLookup::disk(folder);
    records
        .index(Some(cancellation))?
        .by_id
        .values()
        .flatten()
        .filter_map(|record| record.generation.as_ref()?.tileset())
        .find(|origin| (origin.id, origin.slot_id) == (slot.tileset_id, slot.slot_id))
        .filter(|origin| {
            matches!(&origin.made_from, MadeFrom::Request(asked)
                if wanted.asks_like(settings, asked, origin.art_type, origin.tile_size))
        })
        .map(|origin| origin.ordinal)
        .ok_or(ProjectError::RecordInvalid)
}

/// What a result started from and its cell layout. `layout` is `None` for an AI
/// answer itself. The tile size of `origin` is the one the result has.
pub(super) struct Resolved {
    pub(super) origin: TilesetOrigin,
    pub(super) layout: Option<TilesetLayout>,
}

fn terrain_origin(record: &GenerationRecord) -> Option<TilesetOrigin> {
    let recipe = terrain::recipe(record)?;
    Some(TilesetOrigin {
        id: record.result_id,
        slot_id: record.result_id,
        ordinal: 1,
        made_from: MadeFrom::Textures { name: recipe.name },
        art_type: record.art_type?,
        tile_size: recipe.tile_size,
        palette: None,
    })
}

fn tileset_recipe(record: &GenerationRecord) -> Option<TilesetRecipe> {
    TilesetRecipe::from_record(record.local.as_ref()?)
}

/// The tileset step a result still shows, from its lineage, newest first. An
/// edit that keeps the exact size stays a tileset; any other size ends it.
pub(super) fn latest_step<T>(
    lineage: impl IntoIterator<Item = T>,
    describe: impl Fn(&T) -> ((u32, u32), bool),
) -> Option<T> {
    let mut lineage = lineage.into_iter().peekable();
    let (size, _) = describe(lineage.peek()?);
    lineage
        .take_while(|step| describe(step).0 == size)
        .find(|step| describe(step).1)
}

/// Follow a result to what it started from, newest record first.
pub(super) fn resolve(lineage: &[Rc<GenerationRecord>]) -> Option<Resolved> {
    let (selected, root) = (lineage.first()?, lineage.last()?);
    let mut origin = match &root.generation {
        Some(answer) => answer.tileset()?,
        None => terrain_origin(root)?,
    };
    if lineage.len() == 1 && root.generation.is_some() {
        return Some(Resolved {
            origin,
            layout: None,
        });
    }
    let size = (selected.width, selected.height);
    let step = latest_step(lineage, |step| {
        ((step.width, step.height), is_tileset_step(step))
    })?;
    let layout = match terrain::recipe(step) {
        Some(recipe) => recipe.layout(),
        None => tileset_recipe(step)?.layout,
    };
    if let Some(resized) = lineage
        .iter()
        .filter_map(|record| tileset_recipe(record))
        .find(|recipe| recipe.step.sets_size())
    {
        origin.tile_size = resized.layout.tile_size();
    }
    (layout.dimensions() == size && layout.follows(origin.content(), origin.tile_size)).then_some(
        Resolved {
            origin,
            layout: Some(layout),
        },
    )
}

pub(super) fn is_tileset_step(record: &GenerationRecord) -> bool {
    terrain::is_terrain(record)
        || record
            .local
            .as_ref()
            .is_some_and(TilesetRecipe::is_operation)
}

/// Whether a result is reviewed and approved as a tileset, not as one picture.
pub(super) fn is_unapproved_tileset(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &CancellationToken,
) -> Result<bool, ProjectError> {
    if record.asset_id.is_some() {
        return Ok(false);
    }
    if !matches!(record.kind, RecordKind::Local) {
        return Ok(is_uncut_tileset(record) || terrain::is_terrain(record));
    }
    Ok(resolve(&records.walk(record.result_id, cancellation)?).is_some())
}

/// The other local tools would treat the background of an uncut sheet as art.
pub(super) fn refuse_uncut_tileset(
    records: &RecordLookup<'_>,
    input_result_id: Uuid,
    local: &LocalGeneration,
) -> Result<(), ProjectError> {
    if !TilesetRecipe::is_operation(local) && is_uncut_tileset(&*records.get(input_result_id)?) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

pub(super) fn is_uncut_tileset(record: &GenerationRecord) -> bool {
    record
        .generation
        .as_ref()
        .is_some_and(AiGeneration::is_tileset)
}

pub(super) fn tileset_metadata_valid(record: &GenerationRecord) -> bool {
    if terrain::is_terrain(record) {
        return terrain::terrain_metadata_valid(record);
    }
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| TilesetRecipe::is_operation(local))
    else {
        return true;
    };
    TilesetRecipe::from_record(local).is_some_and(|recipe| {
        record.lineage == [recipe.input_result_id]
            && recipe.input_result_id != record.result_id
            && record.source_path != record.image_path
            && record.target_size.is_none()
            && (record.width, record.height) == recipe.layout.dimensions()
            && record.asset_id.is_some() == matches!(recipe.step, RecordedStep::Approve { .. })
            && match &recipe.step {
                RecordedStep::Rebuild { sources } => terrain::sources_valid(sources),
                _ => true,
            }
    })
}

pub(super) fn validate_tileset_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    if !is_tileset_step(record) {
        return Ok(());
    }
    terrain::validate_snapshots(records.folder, record, cancellation, media)?;
    if terrain::is_terrain(record) {
        return Ok(());
    }
    let recipe = tileset_recipe(record).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(record.result_id, cancellation)?;
    let [_, input, ..] = lineage.as_slice() else {
        return Err(ProjectError::RecordInvalid);
    };
    let before = resolve(&lineage[1..]).ok_or(ProjectError::RecordInvalid)?;
    let step_fits = match (&recipe.step, &before.layout) {
        // Only the first cut changes the picture; a later approval copies it.
        (RecordedStep::Approve { .. }, Some(_)) => {
            input.asset_id.is_none() && input.sha256 == record.sha256
        }
        (RecordedStep::Prepare {}, layout) => layout.is_none(),
        (
            RecordedStep::MatchEdge { .. } | RecordedStep::Rebuild { .. },
            Some(TilesetLayout::Terrain { .. }),
        ) => true,
        (RecordedStep::MatchEdge { .. } | RecordedStep::Rebuild { .. }, _) => false,
        (RecordedStep::Resize {}, _) => matches!(recipe.layout, TilesetLayout::Texture { .. }),
        _ => true,
    };
    let tile_size = if recipe.step.sets_size() {
        recipe.layout.tile_size()
    } else {
        before.origin.tile_size
    };
    if !step_fits
        || input.result_id != recipe.input_result_id
        || input.sha256 != recipe.input_sha256
        || !recipe.layout.follows(before.origin.content(), tile_size)
    {
        return Err(ProjectError::RecordInvalid);
    }
    media.verify_png(
        records.folder,
        &input.image_path,
        &input.sha256,
        Some((input.width, input.height, input.has_alpha)),
        cancellation,
    )
}

/// A verified result with everything tileset work needs.
pub(crate) struct StoredTileset {
    pub(crate) result: ResultMetadata,
    pub(crate) origin: TilesetOrigin,
    /// `None` for an AI answer that has not been cut.
    pub(crate) layout: Option<TilesetLayout>,
    /// The Palette Lock still in force.
    pub(crate) palette: Option<Palette>,
    pub(crate) approved: bool,
    /// The local step that made exactly this result.
    pub(crate) step: Option<RecordedStep>,
    pub(crate) png: Vec<u8>,
    /// The untouched AI answer.
    pub(crate) source_png: Vec<u8>,
    /// Only for a terrain.
    pub(crate) terrain: Option<StoredTerrain>,
}

impl StoredTileset {
    pub(crate) fn accepted_faults(&self) -> bool {
        matches!(
            self.step,
            Some(RecordedStep::Approve {
                accepted_faults: true
            })
        )
    }
}

pub(crate) fn load_tileset(
    folder: &Path,
    result_id: Uuid,
    cancellation: &CancellationToken,
    cover_only: bool,
) -> Result<StoredTileset, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(result_id)?;
    let media = if cover_only {
        RecordMedia::SavedMetadata
    } else {
        RecordMedia::Required
    };
    validate_record_with_media(&records, &record, cancellation, media)?;
    let lineage = records.walk(result_id, cancellation)?;
    let Resolved { origin, layout } = resolve(&lineage).ok_or(ProjectError::RecordInvalid)?;
    let palette = match layout {
        None => origin.palette.clone(),
        Some(_) => effective_palette_lock(lineage.iter().map(Rc::as_ref)),
    };
    let read = |path: &Path, sha256: &str| {
        let bytes =
            read_bounded(&project_file(folder, path)?, MAX_PNG_BYTES).map_err(record_error)?;
        if png_hash(&bytes) == sha256 {
            Ok(bytes)
        } else {
            Err(ProjectError::RecordInvalid)
        }
    };
    let source_png = if cover_only && layout.is_some() {
        Vec::new()
    } else {
        read(&record.source_path, &record.source_sha256)?
    };
    Ok(StoredTileset {
        result: result_metadata(&record),
        origin,
        layout,
        palette,
        approved: approved_revision(&record).is_some(),
        png: read(&record.image_path, &record.sha256)?,
        step: tileset_recipe(&record).map(|recipe| recipe.step),
        source_png,
        terrain: terrain::load_terrain(folder, &lineage)?,
    })
}

pub(crate) fn publish_tileset_result(
    project: &OwnedProject,
    input: &ResultMetadata,
    bytes: &[u8],
    recipe: &TilesetRecipe,
    snapshots: Option<[&[u8]; 2]>,
    action_id: ActionId,
) -> Result<ResultMetadata, PublishError> {
    let folder = &project.project.folder;
    let record = RecordLookup::disk(folder).get(input.result_id)?;
    let (source, _) = grid_source_for_record(folder, &record)?;
    let id = source.source_id;
    publish_derived_from(
        project,
        &source,
        snapshots.map_or(ResultSource::Local(id), |snapshots| {
            ResultSource::Terrain(Some(id), snapshots)
        }),
        input.result_id,
        bytes,
        recipe.to_record(),
        None,
        action_id,
    )
}

/// What an approval of `input` publishes: the picture the user saw, never the
/// uncut sheet.
pub(crate) fn tileset_approval_content(
    records: &RecordLookup<'_>,
    input: &ResultMetadata,
    bytes: Vec<u8>,
    recipe: &TilesetRecipe,
    cancellation: &CancellationToken,
) -> Result<ApprovalContent, ProjectError> {
    let candidate = load_approval_candidate(records, input.result_id, cancellation)?;
    if candidate.identity() != *input {
        return Err(ProjectError::RecordInvalid);
    }
    let correction_parent = candidate
        .local_input(records, cancellation)?
        .correction_parent()
        .cloned();
    Ok(ApprovalContent {
        record: candidate.record,
        bytes,
        target: None,
        local: recipe.to_record(),
        correction_parent,
        asset_name: None,
    })
}

/// Every readable tileset result of the project. A damaged one is left out, as
/// in the Library.
pub(crate) fn tileset_facts(
    folder: &Path,
    cancellation: &CancellationToken,
) -> Result<Vec<TilesetFact>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let index = records.index(Some(cancellation))?;
    let all: Vec<_> = index.by_id.values().flatten().cloned().collect();
    let mut entries: Vec<_> = all
        .iter()
        .filter(|record| approved_revision(record).is_some())
        .map(|record| named_entry(folder, record))
        .collect();
    let untrusted = untrusted_assets(&entries);
    entries.retain(|entry| {
        entry
            .approved_revision
            .as_ref()
            .is_some_and(|revision| !untrusted.contains(&revision.asset_id))
    });
    mark_active_revisions(&mut entries)?;
    let revisions: HashMap<_, _> = entries
        .iter()
        .filter_map(|entry| Some((entry.approved_revision.as_ref()?.revision_id, entry)))
        .collect();
    let is_active = |id: &Uuid| {
        revisions
            .get(id)
            .is_some_and(|entry| entry.active_revision == Some(true))
    };
    let consumed: HashSet<_> = {
        let lineage: HashMap<_, _> = all
            .iter()
            .map(|record| (record.result_id, result_lineage(record)))
            .collect();
        consumed_candidates(
            &lineage.iter().map(|(id, lineage)| (*id, lineage)).collect(),
            entries
                .iter()
                .filter_map(|entry| Some((entry.result_id, entry.approved_candidate_result_id?))),
        )
    };
    let set_aside = set_aside_results(folder).map_err(record_error)?;
    let prepared: HashMap<_, _> = all
        .iter()
        .filter_map(|record| {
            let recipe = TilesetRecipe::from_record(record.local.as_ref()?)?;
            matches!(recipe.step, RecordedStep::Prepare {})
                .then_some((record.result_id, recipe.input_result_id))
        })
        .collect();
    let mut facts = Vec::new();
    for record in &all {
        let Ok(lineage) = records.walk(record.result_id, cancellation) else {
            if cancellation.is_cancelled() {
                return Err(ProjectError::RecordInvalid);
            }
            continue;
        };
        let (Some(Resolved { origin, .. }), Some(created_at)) =
            (resolve(&lineage), record.created_at)
        else {
            continue;
        };
        let terrain = lineage
            .iter()
            .find_map(|step| terrain::recorded_sources(step))
            .map(|sources| {
                let now = [SourceNow::Same {}, SourceNow::Same {}];
                TerrainOrigin::new(sources, now)
            });
        let state = if let Some(revision) = approved_revision(record) {
            let Some(entry) = revisions.get(&revision.revision_id) else {
                continue;
            };
            let mut number = 1;
            let mut parent = entry.correction_parent.as_ref();
            while let Some(entry) = parent.and_then(|parent| revisions.get(&parent.revision_id)) {
                number += 1;
                parent = entry.correction_parent.as_ref();
            }
            let (Some(name), Some(candidate_result_id)) =
                (entry.asset_name.clone(), entry.approved_candidate_result_id)
            else {
                continue;
            };
            FactState::Revision {
                active: is_active(&revision.revision_id),
                revision: TilesetRevision {
                    revision,
                    number,
                    name,
                    candidate_result_id,
                    candidate_prepared_from: prepared.get(&candidate_result_id).copied(),
                    result: result_metadata(record),
                    terrain,
                },
            }
        } else {
            let correction_parent = local_input(&records, record, cancellation)?
                .correction_parent()
                .cloned();
            let from_revision = lineage.iter().any(|step| step.asset_id.is_some());
            // One AI answer becomes one Asset. Steps left over from before its
            // approval are not another candidate.
            let answer_used = !from_revision
                && lineage
                    .last()
                    .is_some_and(|answer| consumed.contains(&answer.result_id));
            if answer_used
                || set_aside.contains(&record.result_id)
                || consumed.contains(&record.result_id)
                || correction_parent
                    .as_ref()
                    .is_some_and(|parent| !is_active(&parent.revision_id))
            {
                FactState::Settled
            } else {
                let input_result_id = record.local.as_ref().and(record.lineage.first().copied());
                FactState::Candidate {
                    result_id: record.result_id,
                    made_by: match &record.local {
                        None => MadeBy::Ai,
                        Some(_) if terrain::is_terrain(record) => MadeBy::Terrain,
                        Some(local) => TilesetRecipe::from_record(local)
                            .map_or(MadeBy::Editor, |recipe| MadeBy::from_step(&recipe.step)),
                    },
                    input_result_id,
                    input_prepared_from: input_result_id.and_then(|id| prepared.get(&id).copied()),
                    correction_parent,
                    terrain,
                }
            }
        };
        facts.push(TilesetFact {
            origin,
            created_at,
            state,
        });
    }
    Ok(facts)
}
