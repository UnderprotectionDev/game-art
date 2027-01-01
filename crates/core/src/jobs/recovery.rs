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

/// Ends what was never sent, unless the Project is closing. Then it stays and
/// waits for the user in the next session.
pub(super) fn stop_waiting(job: &mut GenerationJob, project: &OwnedProject) {
    if !project.cancellation.is_cancelled() {
        cancel_waiting(job);
    }
}

pub(super) fn reconcile(journal: &JobJournal, project: &Project) -> Result<Vec<Uuid>, JobError> {
    let jobs = journal.list(project)?.jobs;
    let mut recovered_ids = Vec::with_capacity(jobs.len());
    for mut job in jobs {
        let before = job.clone();
        reconcile_job(&mut job, project, false, true)?;
        if before != job {
            journal.save(project, &job)?;
        }
        recovered_ids.push(job.id);
    }
    Ok(recovered_ids)
}

/// Opening closes each unverifiable attempt on its own. Later calls accept only
/// what is already closed: an attempt that breaks during the session is an error.
pub(super) fn reconcile_job(
    job: &mut GenerationJob,
    project: &Project,
    cancel_unsubmitted: bool,
    opening: bool,
) -> Result<(), JobError> {
    let context = job.clone();
    for slot in &mut job.slots {
        for attempt in &mut slot.attempts {
            let before = attempt.clone();
            if let Err(error) = reconcile_attempt(&context, slot.id, attempt, project) {
                if !opening && !before.artifact_invalid {
                    return Err(error);
                }
                *attempt = before.clone();
                attempt.artifact_invalid = true;
                if attempt.candidate.is_none() {
                    attempt.terminal.get_or_insert(TerminalOutcome::Unknown);
                }
                tracing::warn!(job_id = %context.id, slot_id = %slot.id, attempt_id = %attempt.id, "Generation Attempt closed: its record cannot be verified");
            } else if *attempt != before {
                tracing::info!(job_id = %context.id, slot_id = %slot.id, attempt_id = %attempt.id, terminal = ?attempt.terminal, "Generation Attempt reconciled");
            }
        }
    }
    if cancel_unsubmitted {
        cancel_waiting(job);
    }
    Ok(())
}

fn reconcile_attempt(
    job: &GenerationJob,
    slot_id: Uuid,
    attempt: &mut GenerationAttempt,
    project: &Project,
) -> Result<(), JobError> {
    let damaged = |candidate: &Candidate| {
        project
            .damaged_records
            .iter()
            .any(|record| record.record_path == candidate.record_path)
    };
    if attempt.candidate.as_ref().is_some_and(damaged) {
        return Err(JobError::ArtifactUnavailable);
    }
    let recovered = project_files::recover_candidate(
        &project.folder,
        job,
        slot_id,
        attempt,
        &CancellationToken::new(),
    )
    .map_err(|_| JobError::ArtifactUnavailable)?;
    let recorded_terminal = recovered.as_ref().and_then(|value| value.terminal);
    if let Some(recovered) = recovered {
        if damaged(&recovered.candidate) {
            return Err(JobError::ArtifactUnavailable);
        }
        if attempt.artifact_invalid && attempt.terminal == Some(TerminalOutcome::Unknown) {
            // Unknown stood in for a record that could not be read then.
            attempt.terminal = None;
        }
        attempt.artifact_invalid = false;
        attempt.preparation = recovered.preparation;
        attempt.thread_id = recovered.thread_id;
        attempt.turn_id = recovered.turn_id;
        attempt.tool_id = recovered.tool_id;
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
        return Err(JobError::ArtifactUnavailable);
    }
    let terminal = *attempt.terminal.get_or_insert(TerminalOutcome::Unknown);
    if let Some(candidate) = &attempt.candidate
        && recorded_terminal != Some(terminal)
    {
        project_files::finish_candidate(&project.folder, candidate, attempt.id, terminal)
            .map_err(|_| JobError::ArtifactUnavailable)?;
    }
    Ok(())
}
