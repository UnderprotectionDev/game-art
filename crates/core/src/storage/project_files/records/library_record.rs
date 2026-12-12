use super::{
    AiGeneration, CandidateOrigin, LocalGeneration, RecordKind, Reference, approved_revision,
    lineage_walk, project_file, read_record_cancellable, result_metadata,
    verified_reference_record,
};
use crate::{
    library::record::{
        LibraryRecord, RecordGeneration, RecordLocal, RecordReference, RecordSource, RecordStep,
    },
    projects::{OwnedProject, ProjectError},
};
use uuid::Uuid;

pub(crate) fn library_record(
    project: &OwnedProject,
    result_id: Uuid,
) -> Result<LibraryRecord, ProjectError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let lineage = lineage_walk(folder, result_id, cancellation)?;
    let selected = lineage.first().ok_or(ProjectError::RecordInvalid)?;
    let source = RecordSource {
        source_id: selected.source_id,
        image_path: selected.source_path.clone(),
        sha256: selected.source_sha256.clone(),
    };
    let mut steps = Vec::with_capacity(lineage.len());
    let mut generation = None;
    for saved in lineage {
        let metadata = result_metadata(&saved);
        let path = project_file(folder, &metadata.record_path)?;
        let record = read_record_cancellable(folder, &path, cancellation)?;
        if metadata != result_metadata(&record)
            || record.source_path != source.image_path
            || record.source_sha256 != source.sha256
            || saved.kind != record.kind
            || saved.lineage != record.lineage
            || approved_revision(&saved) != approved_revision(&record)
        {
            return Err(ProjectError::RecordInvalid);
        }
        let revision = approved_revision(&record);
        if let Some(ai) = record.generation {
            generation = Some(generation_details(project, record.result_id, ai)?);
        }
        steps.push(RecordStep {
            schema_version: record.schema_version,
            kind: match record.kind {
                RecordKind::Ai => CandidateOrigin::Ai,
                RecordKind::Import => CandidateOrigin::Import,
                RecordKind::Local => CandidateOrigin::Local,
            },
            result: metadata,
            revision,
            correction_parent: record.correction_parent,
            target_size: record.target_size,
            local: record.local.map(local_details),
        });
    }
    Ok(LibraryRecord {
        source,
        steps,
        generation,
    })
}

fn generation_details(
    project: &OwnedProject,
    result_id: Uuid,
    ai: AiGeneration,
) -> Result<RecordGeneration, ProjectError> {
    let terminal = ai.terminal_outcome()?;
    // Only the provider evidence fields describe what was sent and used.
    // The AI sidecar's lineage contains Revision IDs, never local result IDs.
    let sent_references: Option<Vec<_>> = ai.sent_references.map(|references| {
        references
            .into_iter()
            .map(|reference| reference_details(project, reference))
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

fn reference_details(project: &OwnedProject, reference: Reference) -> RecordReference {
    let result_id = reference.revision_id.and_then(|id| {
        let (record, identity) =
            verified_reference_record(&project.project, id, &project.cancellation).ok()?;
        (reference.asset_id == Some(identity.asset_id)
            && reference.source_id == identity.source_id
            && reference.source_version == identity.revision_id.to_string()
            && reference.sha256 == identity.sha256)
            .then_some(record.result_id)
    });
    reference_fields(reference, result_id)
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
