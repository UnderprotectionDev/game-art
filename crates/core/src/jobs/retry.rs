//! Explicit retries target a terminal attempt, never a whole Generation Job.
use super::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RetrySlot {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub slot_id: Uuid,
    /// Guards against stale views and repeated transport delivery.
    pub attempt_id: Uuid,
}

impl CandidateSlot {
    pub fn retry_eligible(&self) -> bool {
        !self.attempts.last().is_some_and(|attempt| {
            attempt.has_damaged_candidate()
                || attempt.terminal == Some(TerminalOutcome::ReferenceLimitExceeded)
        }) && matches!(
            self.status(),
            SlotStatus::Failed | SlotStatus::Unknown | SlotStatus::CandidateTurnIncomplete
        )
    }
}

impl RetrySlot {
    fn eligible_index(self, job: &GenerationJob) -> Result<usize, JobError> {
        if job.id != self.job_id {
            return Err(JobError::RetryNotEligible);
        }
        job.slots
            .iter()
            .position(|slot| {
                slot.id == self.slot_id
                    && slot.retry_eligible()
                    && slot
                        .attempts
                        .last()
                        .is_some_and(|attempt| attempt.id == self.attempt_id)
            })
            .ok_or(JobError::RetryNotEligible)
    }
}

impl Jobs {
    pub fn retry(
        &self,
        projects: &Projects,
        input: RetrySlot,
        provider: Arc<dyn GenerationProvider>,
    ) -> Result<GenerationJob, JobError> {
        self.retry_with_provider(projects, input, || Ok(provider))
    }

    pub fn retry_with_provider(
        &self,
        projects: &Projects,
        input: RetrySlot,
        provider: impl FnOnce() -> Result<Arc<dyn GenerationProvider>, JobError>,
    ) -> Result<GenerationJob, JobError> {
        self.prepare_project_jobs(projects, input.project_id)?
            .retry(input, provider)
    }

    pub(super) fn run_retry(
        journal: &JobJournal,
        gate: &UsageLimitGate,
        project: Arc<OwnedProject>,
        input: RetrySlot,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> Result<(), PersistenceFailure> {
        // Only the FIFO worker writes attempts. Reload its latest snapshot
        // instead of overwriting progress made while this command was queued.
        let Some(mut job) = journal.find_job(&project.project, input.job_id)? else {
            return Ok(());
        };
        if cancellation.is_cancelled() {
            recovery::stop_waiting(&mut job, &project);
            return Ok(journal.save(&project.project, &job)?);
        }
        let Ok(index) = input.eligible_index(&job) else {
            // A duplicate or stale command must never create another attempt.
            return Ok(());
        };
        if journal.has_unsaved() || !gate.can_submit(provider, cancellation) {
            return Ok(());
        }
        if job.request.sent_pictures() > provider.reference_limit()
            || !provider.accepts_submissions()
        {
            // No new attempt: the slot stays eligible for an explicit retry.
            return Ok(());
        }
        Self::run_slot(
            journal,
            gate,
            &project,
            &mut job,
            index,
            provider,
            cancellation,
        )?;
        if !Self::settle(journal, &project, job.id)? {
            return Ok(());
        }
        if cancellation.is_cancelled() {
            recovery::stop_waiting(&mut job, &project);
            journal.save(&project.project, &job)?;
        }
        Ok(())
    }
}

impl ProjectJobs<'_> {
    pub fn retry(
        &self,
        input: RetrySlot,
        provider: impl FnOnce() -> Result<Arc<dyn GenerationProvider>, JobError>,
    ) -> Result<GenerationJob, JobError> {
        let project = &self.project;
        if project.project.id != input.project_id {
            return Err(JobError::ProjectRequired);
        }
        self.reconcile()?;
        if self
            .jobs
            .journal
            .unsaved(&project.project, input.job_id)
            .is_some()
        {
            return Err(JobError::JournalUnavailable);
        }
        let job = self
            .jobs
            .journal
            .find_job(&project.project, input.job_id)?
            .ok_or(JobError::RetryNotEligible)?;
        if self
            .jobs
            .active
            .failures
            .lock()
            .unwrap()
            .contains_key(&job.id)
        {
            return Err(JobError::JournalUnavailable);
        }
        input.eligible_index(&job)?;
        if !job.can_retry_settings() {
            return Err(JobError::RetryNotEligible);
        }
        let retry_error = |error| match error {
            JobError::InvalidRequest => JobError::RetryNotEligible,
            error => error,
        };
        let _kit_approval = self.lock_approval(job.request.targeted_ui_kit().is_some())?;
        self.check_ui_kit_target(&job.request)
            .map_err(retry_error)?;
        job.check_edit_source(project).map_err(retry_error)?;
        if let Some(Motion::Replacement(target)) = job.request.motion {
            let parent = self.validate_replacement_target(target)?;
            if job.reference.as_ref() != Some(&parent.reference)
                || job.art_direction != parent.direction
            {
                return Err(JobError::RetryNotEligible);
            }
        }
        project_files::validate_effective_input(&job.request, job.art_direction.as_ref())?;
        self.jobs.ensure_submission_allowed()?;
        let provider = provider()?;
        if job.request.sent_pictures() > provider.reference_limit() {
            return Err(JobError::ReferenceLimitExceeded);
        }
        let _approval = self.lock_approval(job.request.drawn_direction().is_some())?;
        self.check_direction_queue(&job.request)
            .map_err(retry_error)?;
        if let Some(view) = &job.request.view {
            characters::check_retry(project, view, &job).map_err(retry_error)?;
        }
        characters::check_clip_request(project, &job).map_err(retry_error)?;
        let mut entries = self.lock_entries()?;
        if let Some(Motion::Replacement(target)) = job.request.motion {
            self.ensure_latest_replacement(target, job.id)?;
        }
        self.jobs.enqueue(
            &mut entries,
            project.clone(),
            job.clone(),
            provider,
            Some(input),
        )?;
        Ok(job)
    }
}
