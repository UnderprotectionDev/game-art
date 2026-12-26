use super::{
    ActiveEntry, Candidate, CandidatePreview, GenerationJob, JobError, ProjectJobs, SlotStatus,
};
use crate::{
    animations::{
        self, ApprovedReplacement, ClipPreview, ClipReviewAction, ClipReviewState, Motion,
        ReplacementPreview, ReplacementResult, ReplacementTarget,
    },
    generation::ResolvedReference,
    storage::project_files,
};
use std::collections::HashMap;
use uuid::Uuid;

struct ClipSource {
    job: GenerationJob,
    reference: ResolvedReference,
    clip: ClipPreview,
}

impl ProjectJobs<'_> {
    pub(super) fn validate_replacement_target(
        &self,
        target: ReplacementTarget,
    ) -> Result<GenerationJob, JobError> {
        if target.pose >= 4 {
            return Err(JobError::InvalidRequest);
        }
        let parent = CandidatePreview {
            project: self.project.clone(),
            journal: self.jobs.journal.clone(),
            job_id: target.clip_job_id,
            result_id: target.clip_result_id,
        };
        Ok(parent.extract_clip()?.job)
    }

    pub(super) fn check_replacement_queue(
        &self,
        target: ReplacementTarget,
        request_id: Uuid,
        entries: &HashMap<Uuid, ActiveEntry>,
    ) -> Result<(), JobError> {
        let jobs = self.jobs.journal.list(&self.project.project)?.jobs;
        if jobs.iter().any(|job| job.request.request_id == request_id) {
            return Ok(());
        }
        if jobs.iter().any(|job| {
            job.request.motion == Some(Motion::Replacement(target))
                && (entries.contains_key(&job.id)
                    || job.slots.iter().any(|slot| {
                        matches!(
                            slot.status(),
                            SlotStatus::Waiting
                                | SlotStatus::Running
                                | SlotStatus::CandidateAwaitingTurn
                                | SlotStatus::Unknown
                                | SlotStatus::CandidateTurnIncomplete
                        )
                    }))
        }) {
            Err(JobError::InvalidRequest)
        } else {
            Ok(())
        }
    }

    pub(super) fn ensure_latest_replacement(
        &self,
        target: ReplacementTarget,
        job_id: Uuid,
    ) -> Result<(), JobError> {
        let jobs = self.jobs.journal.list(&self.project.project)?.jobs;
        if jobs
            .iter()
            .find(|job| job.request.motion == Some(Motion::Replacement(target)))
            .is_some_and(|job| job.id == job_id)
        {
            Ok(())
        } else {
            Err(JobError::RetryNotEligible)
        }
    }
}

impl CandidatePreview {
    pub fn clip(self) -> Result<ClipPreview, JobError> {
        self.clip_with_replacement(None)
    }

    pub fn clip_with_replacement(
        self,
        replacement: Option<ReplacementResult>,
    ) -> Result<ClipPreview, JobError> {
        self.while_open(|| {
            let mut source = self.extract_clip()?;
            let state = self.clip_review_state()?;
            self.apply_clip_state(&mut source, &state)?;
            if let Some(result) = replacement {
                source.clip.replacement = Some(self.replacement(&source, result)?);
            }
            Ok(source.clip)
        })
    }

    pub fn edit_clip(self, action: ClipReviewAction) -> Result<ClipPreview, JobError> {
        self.while_open(|| {
            let _guard = self
                .project
                .clip_review
                .lock()
                .map_err(|_| JobError::ArtifactUnavailable)?;
            let mut source = self.extract_clip()?;
            let mut state = self.clip_review_state()?;
            match action {
                ClipReviewAction::SetKeyframe { pose, selected } => {
                    *state
                        .keyframes
                        .get_mut(pose)
                        .ok_or(JobError::InvalidRequest)? = selected;
                }
                ClipReviewAction::ApplyReplacement {
                    result,
                    previous_result_id,
                    choice,
                    identity_approved,
                    pose_approved,
                } => {
                    if !identity_approved || !pose_approved {
                        return Err(JobError::InvalidRequest);
                    }
                    let replacement = self.replacement(&source, result)?;
                    if state.rejected[replacement.pose] == Some(result) {
                        return Err(JobError::InvalidRequest);
                    }
                    let current = &mut state.replacements[replacement.pose];
                    let reviewed = ApprovedReplacement { result, choice };
                    let expected =
                        current.map_or(self.result_id, |applied| applied.result.result_id);
                    if *current != Some(reviewed) && expected != previous_result_id {
                        return Err(JobError::InvalidRequest);
                    }
                    *current = Some(reviewed);
                }
                ClipReviewAction::RejectReplacement { result } => {
                    let (target, _) = self.replacement_candidate(&source, result)?;
                    let rejected = state
                        .rejected
                        .get_mut(target.pose)
                        .ok_or(JobError::InvalidRequest)?;
                    if state.replacements[target.pose]
                        .is_some_and(|applied| applied.result == result)
                    {
                        return Err(JobError::InvalidRequest);
                    }
                    *rejected = Some(result);
                }
            }
            self.apply_clip_state(&mut source, &state)?;
            project_files::save_clip_review(&self.project, self.result_id, state)
                .map_err(|_| JobError::ArtifactUnavailable)?;
            Ok(source.clip)
        })
    }

    fn clip_review_state(&self) -> Result<ClipReviewState, JobError> {
        project_files::read_clip_review(&self.project.project.folder, self.result_id)
            .map_err(|_| JobError::ArtifactUnavailable)
    }

    fn apply_clip_state(
        &self,
        source: &mut ClipSource,
        state: &ClipReviewState,
    ) -> Result<(), JobError> {
        for (index, applied) in state.replacements.iter().enumerate() {
            if let Some(applied) = applied {
                let replacement = self.replacement(source, applied.result)?;
                if replacement.pose != index {
                    return Err(JobError::ArtifactUnavailable);
                }
                source.clip.poses[index] = replacement.choose(applied.choice)?;
                source.clip.applied_results[index] = Some(applied.result);
            }
        }
        source.clip.keyframes = state.keyframes;
        source.clip.rejected_results = state.rejected;
        Ok(())
    }

    fn replacement_candidate(
        &self,
        source: &ClipSource,
        result: ReplacementResult,
    ) -> Result<(ReplacementTarget, Candidate), JobError> {
        let preview = Self {
            project: self.project.clone(),
            journal: self.journal.clone(),
            job_id: result.job_id,
            result_id: result.result_id,
        };
        let (job, candidate) = preview.verified_candidate()?;
        let Some(Motion::Replacement(target)) = job.request.motion else {
            return Err(JobError::InvalidRequest);
        };
        if target.clip_job_id != self.job_id
            || target.clip_result_id != self.result_id
            || job.reference != source.job.reference
            || job.art_direction != source.job.art_direction
            || !job.slots.first().is_some_and(|slot| {
                slot.status() == SlotStatus::Succeeded
                    && slot
                        .attempts
                        .last()
                        .and_then(|attempt| attempt.candidate.as_ref())
                        == Some(&candidate)
            })
        {
            return Err(JobError::InvalidRequest);
        }
        Ok((target, candidate))
    }

    fn replacement(
        &self,
        source: &ClipSource,
        result: ReplacementResult,
    ) -> Result<ReplacementPreview, JobError> {
        let (target, candidate) = self.replacement_candidate(source, result)?;
        let previous = source
            .clip
            .poses
            .get(target.pose)
            .ok_or(JobError::InvalidRequest)?;
        let bytes =
            project_files::read_verified_candidate_png(&self.project.project.folder, &candidate)
                .map_err(|_| JobError::ArtifactUnavailable)?;
        animations::replacement_preview(
            &bytes,
            &source.reference,
            source
                .job
                .art_direction
                .as_ref()
                .and_then(|direction| direction.palette.as_ref()),
            target.pose,
            (source.job.request.motion == Some(Motion::Walk)).then_some(previous.ground_row),
            &self.project.cancellation,
        )
    }

    fn extract_clip(&self) -> Result<ClipSource, JobError> {
        let (job, candidate) = self.verified_candidate()?;
        let motion = match job.request.motion {
            Some(motion @ (Motion::Walk | Motion::Custom)) => motion,
            _ => return Err(JobError::InvalidRequest),
        };
        let expected = job
            .reference
            .as_ref()
            .ok_or(JobError::ArtifactUnavailable)?;
        let project = &self.project.project;
        let reference = project_files::resolve_reference(project, expected.revision_id)
            .map_err(|_| JobError::ArtifactUnavailable)?;
        if &reference.identity != expected {
            return Err(JobError::ArtifactUnavailable);
        }
        let sheet = project_files::read_verified_candidate_png(&project.folder, &candidate)
            .map_err(|_| JobError::ArtifactUnavailable)?;
        let clip = animations::extract_clip(
            &sheet,
            &reference,
            job.art_direction
                .as_ref()
                .and_then(|direction| direction.palette.as_ref()),
            motion,
            &self.project.cancellation,
        )?;
        Ok(ClipSource {
            job,
            reference,
            clip,
        })
    }
}
