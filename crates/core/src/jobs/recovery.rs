//! Reconcile device-local intent with portable, verified artifact records.
use super::*;
use crate::storage::project_files;

pub(super) fn cancel_waiting(job: &mut GenerationJob) {
    for slot in &mut job.slots {
        if slot.attempts.is_empty() {
            slot.cancelled_before_submission = true;
        }
    }
}

pub(super) fn reconcile(
    journal: &JobJournal,
    project: &Project,
    cancel_unsubmitted: bool,
) -> Result<(), JobError> {
    for mut job in journal.list(project)? {
        let before = job.clone();
        reconcile_job(&mut job, project, cancel_unsubmitted, true)?;
        if before != job {
            journal.save(project, &job)?;
        }
    }
    Ok(())
}

pub(super) fn reconcile_job(
    job: &mut GenerationJob,
    project: &Project,
    cancel_unsubmitted: bool,
    opening: bool,
) -> Result<(), JobError> {
    if !job.art_direction_matches_request() {
        return Err(JobError::ArtifactUnavailable);
    }
    let before = job.clone();
    let reference = job
        .reference_evidence()
        .map(|(identity, edit)| (identity.clone(), edit));
    for slot in &mut job.slots {
        for attempt in &mut slot.attempts {
            if attempt.candidate.as_ref().is_some_and(|candidate| {
                project
                    .damaged_records
                    .iter()
                    .any(|record| record.record_path == candidate.record_path)
            }) {
                attempt.artifact_invalid = true;
                continue;
            }
            let recovered = project_files::recover_candidate(
                &project.folder,
                job.id,
                slot.id,
                attempt,
                reference.as_ref().map(|(identity, edit)| (identity, *edit)),
                job.art_direction.as_ref(),
                &CancellationToken::new(),
            )
            .map_err(|_| JobError::ArtifactUnavailable)?;
            let recorded_terminal = recovered.as_ref().and_then(|value| value.terminal);
            if let Some(recovered) = recovered {
                attempt.artifact_invalid = false;
                attempt.preparation = recovered.preparation;
                if recovered.preparation == Some(Preparation::Pending) {
                    project_files::mark_preparation(
                        &project.folder,
                        &recovered.candidate,
                        Preparation::Interrupted,
                    )
                    .map_err(|_| JobError::ArtifactUnavailable)?;
                    attempt.preparation = Some(Preparation::Interrupted);
                }
                attempt.candidate = Some(recovered.candidate);
                attempt.terminal = attempt.terminal.or(recovered.terminal);
            } else if attempt.candidate.is_some() {
                if !opening && !attempt.artifact_invalid {
                    return Err(JobError::ArtifactUnavailable);
                }
                attempt.artifact_invalid = true;
                continue;
            }
            if attempt.terminal.is_none() {
                attempt.terminal = Some(TerminalOutcome::Unknown);
            }
            if let Some(candidate) = &attempt.candidate
                && recorded_terminal != attempt.terminal
            {
                project_files::finish_candidate(
                    &project.folder,
                    candidate,
                    attempt.id,
                    attempt.terminal.unwrap(),
                )
                .map_err(|_| JobError::ArtifactUnavailable)?;
            }
            if before
                .slots
                .iter()
                .flat_map(|s| &s.attempts)
                .any(|a| a.id == attempt.id && a != attempt)
            {
                tracing::info!(job_id = %job.id, slot_id = %slot.id, attempt_id = %attempt.id, terminal = ?attempt.terminal, "Generation Attempt reconciled");
            }
        }
    }
    if cancel_unsubmitted {
        cancel_waiting(job);
    }
    Ok(())
}
