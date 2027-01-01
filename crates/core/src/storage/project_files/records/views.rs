//! Portable evidence of character views: what an AI answer was asked to draw,
//! and the approvals made from it.

use super::{
    AiGeneration, ApprovalContent, GenerationRecord, MAX_PNG_BYTES, ProjectError, RecordLookup,
    RecordMedia, RevisionReference, approved_assets::ApprovedAssets, approved_candidate_result_id,
    approved_revision, character_palette, hd_delivery, load_approval_candidate, png_hash,
    project_file, read_bounded, record_error, resolve_reference, result_metadata, tilesets,
    validate_record_with_media,
};
use crate::{
    animations::{Motion, clip_editor::ClipDirection},
    assets::ResultMetadata,
    characters::{SavedView, ViewIntent, ViewRecipe},
    generation::{ResolvedReference, TargetSize},
    projects::OwnedProject,
    storage::project_files::read_clip_matches,
    styles::Palette,
};
use serde::Deserialize;
use std::{path::Path, rc::Rc};
use time::OffsetDateTime;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

pub(super) const INTENT: &str = "view";

impl AiGeneration {
    pub(super) fn is_view(&self) -> bool {
        self.requested_settings.contains_key(INTENT)
    }

    /// `None` for any other request, and for a view whose saved words and
    /// settings disagree.
    fn view(&self) -> Option<ViewIntent> {
        let view = ViewIntent::deserialize(self.requested_settings.get(INTENT)?).ok()?;
        view.admits(self.requested_generation_settings())
            .then_some(view)
    }

    fn reference_revision_id(&self) -> Option<Uuid> {
        self.references.first()?.revision_id
    }

    pub(super) fn view_evidence_valid(&self, record: &GenerationRecord) -> bool {
        !self.is_view()
            || self.view().is_some_and(|view| {
                matches!(self.references.as_slice(), [reference]
                    if reference.asset_id == Some(view.character_asset_id)
                        && reference.revision_id.is_some())
                    && record.source_path == record.image_path
                    && record.asset_id.is_none()
            })
    }
}

fn view_recipe(record: &GenerationRecord) -> Option<ViewRecipe> {
    ViewRecipe::from_record(record.local.as_ref()?)
}

/// The direction an approved view was approved as.
pub(super) fn saved_view(record: &GenerationRecord) -> Option<SavedView> {
    let ViewIntent {
        character_asset_id,
        character_name,
        facing,
        ..
    } = view_recipe(record)?.view;
    Some(SavedView {
        character_asset_id,
        character_name,
        facing,
    })
}

pub(super) fn is_view_step(record: &GenerationRecord) -> bool {
    record.local.as_ref().is_some_and(ViewRecipe::is_operation)
}

pub(super) fn view_metadata_valid(record: &GenerationRecord) -> bool {
    !is_view_step(record)
        || view_recipe(record).is_some_and(|recipe| {
            let size = recipe.checks.size;
            record.lineage == [recipe.input_result_id]
                && recipe.input_result_id != record.result_id
                && record.asset_id.is_some()
                && record.correction_parent.is_none()
                && record.source_path != record.image_path
                && record.target_size == Some(size)
                && (record.width, record.height) == (size.width, size.height)
        })
}

/// An approved view was made from the answer to exactly its own request.
pub(super) fn validate_view_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
) -> Result<(), ProjectError> {
    if !is_view_step(record) {
        return Ok(());
    }
    let recipe = view_recipe(record).ok_or(ProjectError::RecordInvalid)?;
    let input = records.get(recipe.input_result_id)?;
    let answer = input
        .generation
        .as_ref()
        .ok_or(ProjectError::RecordInvalid)?;
    if answer.view().as_ref() != Some(&recipe.view)
        || answer.reference_revision_id() != Some(recipe.reference_revision_id)
        || input.sha256 != recipe.input_sha256
        || input.target_size != Some(recipe.checks.size)
        || input.source_id != record.source_id
        || input.source_path != record.source_path
        || input.source_sha256 != record.source_sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

/// The active Revision of an Asset, with what decides whether it can have
/// views.
pub(crate) struct StoredCharacter {
    pub(crate) reference: ResolvedReference,
    pub(crate) revision_number: u32,
    pub(crate) name: Option<String>,
    /// False for HD pictures and tilesets.
    pub(crate) pixel_art: bool,
    /// The palette its colors were locked or remapped to.
    pub(crate) palette_id: Option<Uuid>,
}

/// `None` for an Asset without a usable approved Revision.
pub(crate) fn load_character(
    project: &OwnedProject,
    asset_id: Uuid,
) -> Result<Option<StoredCharacter>, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let assets = ApprovedAssets::read(records.folder, &records.all(&project.cancellation)?)?;
    let Some((entry, revision)) = assets
        .active(asset_id)
        .and_then(|entry| Some((entry, entry.approved_revision.as_ref()?)))
    else {
        return Ok(None);
    };
    let lineage = records.walk(entry.result_id, &project.cancellation)?;
    Ok(Some(StoredCharacter {
        reference: resolve_reference(&project.project, revision.revision_id)?,
        revision_number: assets.number(entry),
        name: entry.asset_name.clone(),
        pixel_art: hd_delivery(&lineage)?.is_none() && tilesets::resolve(&lineage).is_none(),
        palette_id: character_palette(&lineage).map(|palette| palette.id),
    }))
}

pub(crate) struct ViewCandidate {
    pub(crate) view: ViewIntent,
    pub(crate) job_id: Uuid,
    pub(crate) result_id: Uuid,
    /// The turn that drew it has ended. A verified picture stays usable however
    /// the turn ended, as every other Candidate does.
    pub(crate) completed: bool,
    created_at: Option<OffsetDateTime>,
}

pub(crate) struct ApprovedView {
    pub(crate) view: ViewIntent,
    pub(crate) size: TargetSize,
    /// The palette and the character Revision its request was sent with.
    pub(crate) palette: Option<Palette>,
    pub(crate) reference_revision_id: Uuid,
    pub(crate) ground_row: u32,
    /// The result and the Candidate of the approval that made it a view.
    pub(crate) result_id: Uuid,
    pub(crate) candidate_result_id: Uuid,
    /// The Revision whose pixels passed direction review.
    pub(crate) revision: RevisionReference,
    pub(crate) revision_number: u32,
    created_at: Option<OffsetDateTime>,
}

/// Every readable view of one character, oldest first.
pub(crate) struct ViewSet {
    pub(crate) candidates: Vec<ViewCandidate>,
    pub(crate) approved: Vec<ApprovedView>,
}

pub(crate) fn view_set(
    records: &RecordLookup<'_>,
    character_asset_id: Uuid,
    cancellation: &CancellationToken,
) -> Result<ViewSet, ProjectError> {
    let all = records.all(cancellation)?;
    let assets = ApprovedAssets::read(records.folder, &all)?;
    let of_character = |view: &ViewIntent| view.character_asset_id == character_asset_id;
    let mut candidates: Vec<_> = all
        .iter()
        .filter_map(|record| {
            let answer = record.generation.as_ref()?;
            Some(ViewCandidate {
                view: answer.view().filter(of_character)?,
                job_id: answer.job_id,
                result_id: record.result_id,
                completed: matches!(answer.terminal_outcome(), Ok(Some(_))),
                created_at: record.created_at,
            })
        })
        .collect();
    candidates.sort_by_key(|candidate| (candidate.created_at, candidate.result_id));
    let mut approved: Vec<_> = all
        .iter()
        .filter_map(|record| {
            let ViewRecipe {
                view,
                checks,
                reference_revision_id,
                ..
            } = view_recipe(record)?;
            if !of_character(&view) {
                return None;
            }
            validate_view_lineage(records, record).ok()?;
            let candidate_result_id = approved_candidate_result_id(record)?;
            let answer = records.get(candidate_result_id).ok()?;
            let answer = answer.generation.as_ref()?;
            let revision = approved_revision(record)?;
            let entry = assets.get(revision.revision_id)?;
            Some(ApprovedView {
                view,
                size: checks.size,
                palette: answer.requested_palette(),
                reference_revision_id,
                ground_row: checks.ground_row,
                result_id: record.result_id,
                candidate_result_id,
                revision,
                revision_number: assets.number(entry),
                created_at: record.created_at,
            })
        })
        .collect();
    approved.sort_by_key(|view| (view.created_at, view.result_id));
    // An approved answer is decided, even when its view left the set.
    candidates.retain(|candidate| {
        approved
            .iter()
            .all(|view| view.candidate_result_id != candidate.result_id)
    });
    Ok(ViewSet {
        candidates,
        approved,
    })
}

/// A generated clip of one direction.
pub(crate) struct ClipCandidate {
    pub(crate) direction: ClipDirection,
    pub(crate) motion: Motion,
    pub(crate) job_id: Uuid,
    pub(crate) result_id: Uuid,
    /// The turn that drew it has ended.
    pub(crate) completed: bool,
    /// Recolored on this computer from another clip of the direction.
    pub(crate) matched: bool,
    created_at: Option<OffsetDateTime>,
}

/// Every readable direction clip of one character, oldest first.
pub(crate) fn clip_candidates(
    records: &RecordLookup<'_>,
    character_asset_id: Uuid,
    cancellation: &CancellationToken,
) -> Result<Vec<ClipCandidate>, ProjectError> {
    let mut candidates: Vec<_> = records
        .all(cancellation)?
        .iter()
        .filter_map(|record| {
            let answer = record.generation.as_ref()?;
            let motion = Motion::deserialize(answer.requested_settings.get("motion")?).ok()?;
            Some(ClipCandidate {
                direction: motion
                    .clip_direction()
                    .filter(|direction| direction.view.character_asset_id == character_asset_id)?,
                motion,
                job_id: answer.job_id,
                result_id: record.result_id,
                completed: matches!(answer.terminal_outcome(), Ok(Some(_))),
                matched: false,
                created_at: record.created_at,
            })
        })
        .collect();
    let matches = read_clip_matches(records.folder).map_err(record_error)?;
    candidates.extend(matches.into_iter().filter_map(|matched| {
        Some(ClipCandidate {
            direction: matched
                .motion
                .clip_direction()
                .filter(|direction| direction.view.character_asset_id == character_asset_id)?,
            motion: matched.motion,
            job_id: matched.job_id,
            result_id: matched.result_id,
            completed: true,
            matched: true,
            created_at: Some(matched.created_at),
        })
    }));
    candidates.sort_by_key(|candidate| (candidate.created_at, candidate.result_id));
    Ok(candidates)
}

/// A verified answer to a view request.
pub(crate) struct StoredView {
    pub(crate) result: ResultMetadata,
    pub(crate) view: ViewIntent,
    pub(crate) job_id: Uuid,
    pub(crate) completed: bool,
    pub(crate) reference_revision_id: Uuid,
    /// The colors the request was sent with.
    pub(crate) palette: Option<Palette>,
    pub(crate) png: Vec<u8>,
}

pub(crate) fn load_view(
    folder: &Path,
    result_id: Uuid,
    cancellation: &CancellationToken,
) -> Result<StoredView, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(result_id)?;
    let answer = record
        .generation
        .as_ref()
        .ok_or(ProjectError::RecordInvalid)?;
    let view = answer.view().ok_or(ProjectError::RecordInvalid)?;
    validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)?;
    let png = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    if png_hash(&png) != record.sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(StoredView {
        result: result_metadata(&record),
        view,
        job_id: answer.job_id,
        completed: answer.terminal_outcome()?.is_some(),
        reference_revision_id: answer
            .reference_revision_id()
            .ok_or(ProjectError::RecordInvalid)?,
        palette: answer.requested_palette(),
        png,
    })
}

/// What an approval of `input` publishes: the prepared picture the user saw.
pub(crate) fn view_approval_content(
    records: &RecordLookup<'_>,
    input: &ResultMetadata,
    bytes: Vec<u8>,
    recipe: &ViewRecipe,
    cancellation: &CancellationToken,
) -> Result<ApprovalContent, ProjectError> {
    let candidate = load_approval_candidate(records, input.result_id, cancellation)?;
    if candidate.identity() != *input {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(ApprovalContent {
        record: Rc::clone(&candidate.record),
        bytes,
        target: Some(recipe.checks.size),
        local: recipe.to_record(),
        correction_parent: None,
        asset_name: None,
    })
}
