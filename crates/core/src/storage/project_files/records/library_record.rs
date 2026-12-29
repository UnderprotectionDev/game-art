use super::{
    AiGeneration, CandidateOrigin, GenerationRecord, HdResizeRecipe, LocalGeneration,
    MAX_PNG_BYTES, PixelGridRecipe, RecordKind, RecordLookup, RecordMedia, Reference,
    approved_revision, bounded_png_decoder, effective_palette_lock, encode_preview, hd_delivery,
    local_input_step, pending_preparation, png_hash, project_file, read_bounded, record_error,
    reference_record, result_metadata, validate_record_lineage, verified_candidate_decoder,
};
use crate::{
    assets::LocalInput,
    characters::ViewRecipe,
    library::record::{
        LibraryRecord, RecordGeneration, RecordLocal, RecordOriginStep, RecordReference,
        RecordScaleInput, RecordSource, RecordStep, record_origin,
    },
    projects::{OwnedProject, ProjectError},
    tilesets::TilesetRecipe,
};
use image::DynamicImage;
use std::rc::Rc;
use uuid::Uuid;

pub(crate) fn library_record(
    project: &OwnedProject,
    result_id: Uuid,
) -> Result<LibraryRecord, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let lineage = record_lineage(&records, result_id, &project.cancellation)?;
    let selected = lineage.first().ok_or(ProjectError::RecordInvalid)?;
    let source = RecordSource {
        source_id: selected.source_id,
        image_path: selected.source_path.clone(),
        sha256: selected.source_sha256.clone(),
    };
    let approval_lineage = LocalInput(
        lineage
            .iter()
            .map(|record| local_input_step(record))
            .collect(),
    );
    let edit_source = approval_lineage.edit_source().cloned();
    let hd_delivery = hd_delivery(&lineage)?;
    let scale_input = super::check_scale_input_lineage(
        &records,
        &lineage,
        &project.cancellation,
        RecordMedia::SavedMetadata,
    )
    .ok()
    .flatten()
    .map(|start| RecordScaleInput {
        base: result_metadata(&lineage[start.base]),
        saved_factor: start.applied.map(|(_, recipe)| recipe.factor),
    });
    let pending_preparation = pending_preparation(&records, result_id, &project.cancellation)?;
    let mut steps = Vec::with_capacity(lineage.len());
    let mut generation = None;
    let origin =
        record_origin(
            lineage
                .iter()
                .enumerate()
                .map(|(index, record)| RecordOriginStep {
                    kind: result_kind(&record.kind),
                    approved: record.revision_id.is_some(),
                    preparation_only: preparation_only(record, &lineage[index + 1..]),
                }),
        );
    for record in lineage {
        let metadata = result_metadata(&record);
        let revision = approved_revision(&record);
        if let Some(ai) = &record.generation {
            generation = Some(generation_details(
                project,
                &records,
                record.result_id,
                ai.clone(),
            )?);
        }
        steps.push(RecordStep {
            schema_version: record.schema_version,
            kind: result_kind(&record.kind),
            result: metadata,
            revision,
            correction_parent: record.correction_parent.clone(),
            target_size: record.target_size,
            local: record.local.clone().map(local_details),
            file_name: record.import_name(),
        });
    }
    Ok(LibraryRecord {
        source,
        origin,
        steps,
        generation,
        edit_source,
        hd_delivery,
        has_scale_input: scale_input.is_some(),
        scale_input,
        pending_preparation,
    })
}

fn result_kind(kind: &RecordKind) -> CandidateOrigin {
    match kind {
        RecordKind::Ai => CandidateOrigin::Ai,
        RecordKind::Import => CandidateOrigin::Import,
        RecordKind::Local | RecordKind::Terrain => CandidateOrigin::Local,
    }
}

fn preparation_only(record: &GenerationRecord, inputs: &[Rc<GenerationRecord>]) -> bool {
    let Some(local) = &record.local else {
        return false;
    };
    local.operation == "approveCandidate"
        || HdResizeRecipe::is_operation(local)
        || TilesetRecipe::is_operation(local)
        || ViewRecipe::is_operation(local)
        || PixelGridRecipe::from_record(local).is_some_and(|grid| {
            grid.manual_grid.is_none()
                && grid.guide.is_none()
                && grid.alpha_threshold.is_none()
                && !grid.silhouette_cropped
                && grid.colors.is_none()
                && !grid.trim
                && grid.palette == effective_palette_lock(inputs.iter().map(Rc::as_ref))
        })
}

pub(crate) fn library_source_preview(
    project: &OwnedProject,
    result_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let lineage = record_lineage(&records, result_id, &project.cancellation)?;
    let selected = lineage.first().ok_or(ProjectError::RecordInvalid)?;
    let path = project_file(&project.project.folder, &selected.source_path)?;
    let bytes = read_bounded(&path, MAX_PNG_BYTES).map_err(record_error)?;
    let decoder = if selected.source_path == selected.image_path {
        verified_candidate_decoder(&result_metadata(selected), &bytes)?
    } else {
        if png_hash(&bytes) != selected.source_sha256 {
            return Err(ProjectError::RecordInvalid);
        }
        bounded_png_decoder(&bytes)?
    };
    encode_preview(DynamicImage::from_decoder(decoder).map_err(record_error)?)
}

fn record_lineage(
    records: &RecordLookup<'_>,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<Rc<GenerationRecord>>, ProjectError> {
    let lineage = records.walk(result_id, cancellation)?;
    for record in &lineage {
        validate_record_lineage(records, record, cancellation, RecordMedia::SavedMetadata)?;
    }
    Ok(lineage)
}

fn generation_details(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    result_id: Uuid,
    ai: AiGeneration,
) -> Result<RecordGeneration, ProjectError> {
    let terminal = ai.terminal_outcome()?;
    // Only the provider evidence fields describe what was sent and used.
    // The AI sidecar's lineage contains Revision IDs, never local result IDs.
    let sent_references: Option<Vec<_>> = ai.sent_references.map(|references| {
        references
            .into_iter()
            .map(|reference| reference_details(project, records, reference))
            .collect()
    });
    let used_references = ai.used_references.map(|references| {
        references
            .into_iter()
            .map(|reference| {
                // The reader has verified used references against the sent inputs.
                let result_id = sent_references
                    .iter()
                    .flatten()
                    .find(|sent| {
                        sent.revision_id == reference.revision_id && sent.sha256 == reference.sha256
                    })
                    .and_then(|sent| sent.result_id);
                reference_fields(reference, result_id)
            })
            .collect()
    });
    Ok(RecordGeneration {
        result_id,
        job_id: ai.job_id,
        slot_id: ai.slot_id,
        attempt_id: ai.attempt_id,
        thread_id: ai.thread_id,
        turn_id: ai.turn_id,
        tool_id: ai.tool_id,
        provider: ai.provider,
        binary_version: ai.binary_version,
        protocol_version: ai.protocol_version,
        prompt: ai.prompt,
        requested_settings: ai.requested_settings,
        sent_settings: ai.sent_settings,
        actual_settings: ai.actual_settings,
        sent_references,
        used_references,
        png_status: ai.png_status,
        turn_status: terminal.map(|_| ai.turn_status),
        error_reason: ai.error_reason,
        preparation: ai.preparation,
        palette_lock_algorithm_version: ai.palette_lock_algorithm_version,
    })
}

fn reference_details(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    reference: Reference,
) -> RecordReference {
    let result_id = match reference.revision_id {
        Some(id) => approved_result(project, id, &reference),
        None => unapproved_result(project, records, &reference),
    };
    reference_fields(reference, result_id)
}

fn approved_result(project: &OwnedProject, id: Uuid, reference: &Reference) -> Option<Uuid> {
    let (_, record, identity) = reference_record(
        &project.project,
        id,
        &project.cancellation,
        RecordMedia::SavedMetadata,
    )
    .ok()?;
    (reference.asset_id == Some(identity.asset_id)
        && reference.source_id == identity.source_id
        && reference.source_version == identity.revision_id.to_string()
        && reference.sha256 == identity.sha256)
        .then_some(record.result_id)
}

/// A picture that was not approved names its result as its version.
fn unapproved_result(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    reference: &Reference,
) -> Option<Uuid> {
    let record = records.get(reference.source_version.parse().ok()?).ok()?;
    validate_record_lineage(
        records,
        &record,
        &project.cancellation,
        RecordMedia::SavedMetadata,
    )
    .ok()?;
    (record.source_id == reference.source_id && record.sha256 == reference.sha256)
        .then_some(record.result_id)
}

fn reference_fields(reference: Reference, result_id: Option<Uuid>) -> RecordReference {
    RecordReference {
        role: reference.role,
        asset_id: reference.asset_id,
        revision_id: reference.revision_id,
        source_id: reference.source_id,
        source_version: reference.source_version,
        sha256: reference.sha256,
        result_id,
    }
}

fn local_details(local: LocalGeneration) -> RecordLocal {
    RecordLocal {
        selection_id: local.selection_id,
        selection_sha256: local.selection_sha256,
        operation: local.operation,
        parameters: local.parameters,
        local_seed: local.local_seed,
        algorithm_version: local.algorithm_version,
    }
}
