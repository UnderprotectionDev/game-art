//! Reconcile device-local intent with portable, verified artifact records.
use super::*;
use crate::storage::project_files;

pub(super) fn cancelled_attempt() -> GenerationAttempt {
    GenerationAttempt {
        id: Uuid::new_v4(),
        thread_id: None,
        turn_id: None,
        tool_id: None,
        candidate: None,
        terminal: Some(TerminalOutcome::Cancelled),
        artifact_invalid: false,
        cleanup_reason: Some(CleanupReason::Cancellation),
    }
}

pub(super) fn cancel_waiting(job: &mut GenerationJob) {
    for slot in &mut job.slots {
        if slot.attempts.is_empty() {
            slot.attempts.push(cancelled_attempt());
        }
    }
}

pub(super) fn reconcile(journal: &JobJournal, project: &Project) -> Result<(), JobError> {
    for mut job in journal.list(project)? {
        let before = job.clone();
        for slot in &mut job.slots {
            for attempt in &mut slot.attempts {
                let recovered =
                    project_files::recover_candidate(&project.folder, job.id, slot.id, attempt)
                        .map_err(|_| JobError::ArtifactUnavailable)?;
                let recorded_terminal = recovered.as_ref().and_then(|(_, terminal)| *terminal);
                if let Some((candidate, terminal)) = recovered {
                    attempt.candidate = Some(candidate);
                    attempt.terminal = attempt.terminal.or(terminal);
                } else if attempt.candidate.take().is_some() {
                    attempt.artifact_invalid = true;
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
        cancel_waiting(&mut job);
        if before != job {
            journal.save(project, &job)?;
        }
    }
    Ok(())
}
