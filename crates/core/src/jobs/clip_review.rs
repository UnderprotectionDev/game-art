use super::{
    ActiveEntry, Candidate, CandidatePreview, GenerationJob, JobError, Jobs, ProjectJobs,
    SlotStatus,
};
use crate::{
    animations::{
        self, ApprovedReplacement, ClipPose, ClipPreview, ClipRendering, ClipReviewAction,
        ClipReviewState, Motion, Placement, ReplacementPreview, ReplacementResult,
        ReplacementTarget,
        clip_editor::{ClipDirection, ClipEditor, ClipError},
    },
    editing::encode_verified_png,
    generation::ResolvedReference,
    projects::{OwnedProject, Projects},
    storage::{
        job_journal::JobJournal,
        project_files::{self, ClipMatchRecord, MotionArtifact},
    },
};
use image::{DynamicImage, RgbaImage, imageops};
use std::{collections::HashMap, sync::Arc};
use uuid::Uuid;

struct ClipSource {
    artifact: MotionArtifact,
    reference: ResolvedReference,
    clip: ClipPreview,
    rendering: ClipRendering,
    alignment: Option<Placement>,
}

fn latest_replacement(jobs: &[GenerationJob], target: ReplacementTarget) -> Option<&GenerationJob> {
    jobs.iter()
        .find(|job| job.request.motion == Some(Motion::Replacement(target)))
}

impl ProjectJobs<'_> {
    pub(super) fn validate_replacement_target(
        &self,
        target: ReplacementTarget,
    ) -> Result<MotionArtifact, JobError> {
        if target.pose >= 4 {
            return Err(JobError::InvalidRequest);
        }
        let parent = CandidatePreview {
            project: self.project.clone(),
            journal: self.jobs.journal.clone(),
            job_id: target.clip_job_id,
            result_id: target.clip_result_id,
        };
        let (_, rendering) = parent.clip_review_state()?;
        Ok(parent.extract_clip(rendering)?.artifact)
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
        if latest_replacement(&jobs, target).is_some_and(|job| job.id == job_id) {
            Ok(())
        } else {
            Err(JobError::RetryNotEligible)
        }
    }
}

impl Jobs {
    /// Leases the Project, so clips are read and written without holding the
    /// lock around `Projects`.
    pub fn clip_editor(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<ClipEditor, ClipError> {
        let project = projects
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .ok_or(ClipError::ProjectRequired)?;
        Ok(self.project_clip_editor(project))
    }

    pub(crate) fn project_clip_editor(&self, project: Arc<OwnedProject>) -> ClipEditor {
        ClipEditor::new(project, self.journal.clone())
    }
}

/// A generated clip with the pictures its review settled on.
pub(crate) struct GeneratedClip {
    pub title: String,
    pub reference_revision_id: Uuid,
    pub direction: Option<ClipDirection>,
    pub reskin: bool,
    pub clip: ClipPreview,
    pub replacements: [Option<ApprovedReplacement>; 4],
}

impl CandidatePreview {
    pub(crate) fn new(
        project: Arc<OwnedProject>,
        journal: Arc<JobJournal>,
        job_id: Uuid,
        result_id: Uuid,
    ) -> Self {
        Self {
            project,
            journal,
            job_id,
            result_id,
        }
    }

    pub(crate) fn generated_clip(self) -> Result<GeneratedClip, JobError> {
        self.while_open(|| {
            let (state, rendering) = self.clip_review_state()?;
            let mut source = self.extract_clip(rendering)?;
            let state = state.unwrap_or_else(|| ClipReviewState::new(&source.clip));
            self.apply_clip_state(&mut source, &state)?;
            let direction = source.artifact.motion.clip_direction();
            Ok(GeneratedClip {
                direction,
                reskin: source.artifact.motion.reskin().is_some(),
                title: source.artifact.title,
                reference_revision_id: source.artifact.reference.revision_id,
                clip: source.clip,
                replacements: state.replacements,
            })
        })
    }

    pub fn clip(self) -> Result<ClipPreview, JobError> {
        self.clip_with_replacement(None)
    }

    pub fn clip_with_replacement(
        self,
        replacement: Option<ReplacementResult>,
    ) -> Result<ClipPreview, JobError> {
        self.while_open(|| {
            let folder = &self.project.project.folder;
            let matched = project_files::read_clip_match(folder, self.job_id, self.result_id)
                .map_err(|_| JobError::ArtifactUnavailable)?;
            if let Some(matched) = matched {
                return self.matched_clip(&matched);
            }
            let (state, rendering) = self.clip_review_state()?;
            let mut source = self.extract_clip(rendering)?;
            let state = state.unwrap_or_else(|| ClipReviewState::new(&source.clip));
            self.apply_clip_state(&mut source, &state)?;
            if let Some(result) = replacement {
                source.clip.replacement = Some(self.replacement(&source, result)?);
            }
            Ok(source.clip)
        })
    }

    /// A recolored clip has its finished poses and no answer of its own, so its
    /// sheet is put together from them.
    fn matched_clip(&self, matched: &ClipMatchRecord) -> Result<ClipPreview, JobError> {
        let pictures = project_files::read_match_pictures(&self.project.project.folder, matched)
            .map_err(|_| JobError::ArtifactUnavailable)?;
        let [first, second, third, fourth, ..] = pictures;
        let poses = [first, second, third, fourth];
        let pictures = poses
            .iter()
            .map(|png| png.as_deref().map(animations::decode).transpose())
            .collect::<Result<Vec<_>, _>>()?;
        let size = pictures
            .iter()
            .flatten()
            .map(RgbaImage::width)
            .next()
            .ok_or(JobError::ArtifactUnavailable)?;
        let mut sheet = RgbaImage::new(size * 2, size * 2);
        for (cell, picture) in (0..).zip(&pictures) {
            if let Some(picture) = picture {
                let (x, y) = (cell % 2 * size, cell / 2 * size);
                imageops::replace(&mut sheet, picture, x.into(), y.into());
            }
        }
        let sheet = encode_verified_png(&DynamicImage::ImageRgba8(sheet))
            .map_err(|_| JobError::ArtifactUnavailable)?;
        let ground_row = u32::try_from(matched.state.ground_y).unwrap_or_default();
        Ok(ClipPreview {
            poses: poses.map(|png| png.map(|png| ClipPose { png, ground_row })),
            size,
            sheet,
            reference_revision_id: matched.reference_revision_id,
            palette_id: matched.palette.as_ref().map(|palette| palette.id),
            playback_cells: matched.state.visible().map(|frame| frame.pose).collect(),
            plays: matched.state.plays,
            keyframes: [false; 4],
            problems: [false; 4],
            applied_results: [None; 4],
            rejected_results: [None; 4],
            replacement: None,
        })
    }

    pub fn edit_clip(self, action: ClipReviewAction) -> Result<ClipPreview, JobError> {
        self.while_open(|| {
            let _guard = self
                .project
                .clip_review
                .lock()
                .map_err(|_| JobError::ArtifactUnavailable)?;
            let (state, rendering) = self.clip_review_state()?;
            let mut source = self.extract_clip(rendering)?;
            let mut state = state.unwrap_or_else(|| ClipReviewState::new(&source.clip));
            match action {
                ClipReviewAction::SetKeyframe { pose, selected } => {
                    if !source.clip.poses.get(pose).is_some_and(Option::is_some)
                        && state.replacements.get(pose).is_none_or(Option::is_none)
                    {
                        return Err(JobError::InvalidRequest);
                    }
                    *state
                        .keyframes
                        .get_mut(pose)
                        .ok_or(JobError::InvalidRequest)? = selected;
                }
                ClipReviewAction::SetProblem { pose, marked } => {
                    *state
                        .problems
                        .get_mut(pose)
                        .ok_or(JobError::InvalidRequest)? = marked;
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
                    if *current != Some(reviewed) {
                        self.ensure_current_candidate(result, replacement.pose)?;
                    }
                    *current = Some(reviewed);
                    // An approved replacement is the fix the mark asked for.
                    state.problems[replacement.pose] = false;
                }
                ClipReviewAction::RejectReplacement { result } => {
                    let (target, _) = self.replacement_candidate(&source, result)?;
                    self.ensure_current_candidate(result, target.pose)?;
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
                    // Keeping the current pose settles the mark as well.
                    state.problems[target.pose] = false;
                }
            }
            self.apply_clip_state(&mut source, &state)?;
            project_files::save_clip_review(&self.project, self.result_id, state, rendering)
                .map_err(|_| JobError::ArtifactUnavailable)?;
            Ok(source.clip)
        })
    }

    fn clip_review_state(&self) -> Result<(Option<ClipReviewState>, ClipRendering), JobError> {
        project_files::read_clip_review(&self.project.project.folder, self.result_id)
            .map_err(|_| JobError::ArtifactUnavailable)
    }

    fn ensure_current_candidate(
        &self,
        result: ReplacementResult,
        pose: usize,
    ) -> Result<(), JobError> {
        let target = ReplacementTarget {
            clip_job_id: self.job_id,
            clip_result_id: self.result_id,
            pose,
        };
        let jobs = self.journal.list(&self.project.project)?.jobs;
        if latest_replacement(&jobs, target)
            .filter(|job| job.id == result.job_id)
            .and_then(|job| job.slots.first())
            .filter(|slot| slot.status() == SlotStatus::Succeeded)
            .and_then(|slot| slot.attempts.last())
            .and_then(|attempt| attempt.candidate.as_ref())
            .is_some_and(|candidate| candidate.result_id == result.result_id)
        {
            Ok(())
        } else {
            Err(JobError::InvalidRequest)
        }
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
                source.clip.poses[index] = Some(replacement.choose(applied.choice)?);
                source.clip.applied_results[index] = Some(applied.result);
            }
        }
        source.clip.keyframes = state.keyframes;
        source.clip.problems = state.problems;
        source.clip.rejected_results = state.rejected;
        Ok(())
    }

    fn replacement_candidate(
        &self,
        source: &ClipSource,
        result: ReplacementResult,
    ) -> Result<(ReplacementTarget, Candidate), JobError> {
        let artifact =
            project_files::motion_artifact(&self.project, result.job_id, result.result_id)
                .map_err(|_| JobError::ArtifactUnavailable)?;
        let Motion::Replacement(target) = artifact.motion else {
            return Err(JobError::InvalidRequest);
        };
        // A picture that arrived is reviewable whether or not its Turn finished;
        // reading it back verifies the saved bytes.
        if target.clip_job_id != self.job_id
            || target.clip_result_id != self.result_id
            || target.pose >= source.clip.poses.len()
            || artifact.size != source.artifact.size
            || artifact.reference != source.artifact.reference
            || artifact.direction != source.artifact.direction
        {
            return Err(JobError::InvalidRequest);
        }
        Ok((target, artifact.candidate))
    }

    fn replacement(
        &self,
        source: &ClipSource,
        result: ReplacementResult,
    ) -> Result<ReplacementPreview, JobError> {
        let (target, candidate) = self.replacement_candidate(source, result)?;
        let bytes =
            project_files::read_verified_candidate_png(&self.project.project.folder, &candidate)
                .map_err(|_| JobError::ArtifactUnavailable)?;
        animations::replacement_preview(
            &bytes,
            &source.reference,
            source
                .artifact
                .direction
                .as_ref()
                .and_then(|direction| direction.palette.as_ref()),
            animations::ReplacedCell {
                pose: target.pose,
                size: source.artifact.size,
                tallest: animations::tallest_pose(&source.clip.poses)?,
            },
            source.alignment,
            source.rendering,
            &self.project.cancellation,
        )
    }

    fn extract_clip(&self, rendering: ClipRendering) -> Result<ClipSource, JobError> {
        let artifact = project_files::motion_artifact(&self.project, self.job_id, self.result_id)
            .map_err(|_| JobError::ArtifactUnavailable)?;
        // A PNG that arrives before its Turn finishes is still a live Job result.
        if !artifact.completed {
            self.verified_candidate()?;
        }
        let motion = match &artifact.motion {
            motion @ (Motion::Walk | Motion::Custom | Motion::Clip(_)) => motion.clone(),
            _ => return Err(JobError::InvalidRequest),
        };
        let expected = &artifact.reference;
        let project = &self.project.project;
        let reference = project_files::resolve_reference(project, expected.revision_id)
            .map_err(|_| JobError::ArtifactUnavailable)?;
        if &reference.identity != expected {
            return Err(JobError::ArtifactUnavailable);
        }
        let sheet =
            project_files::read_verified_candidate_png(&project.folder, &artifact.candidate)
                .map_err(|_| JobError::ArtifactUnavailable)?;
        let (clip, alignment) = animations::extract_clip(
            &sheet,
            artifact.size,
            &reference,
            artifact
                .direction
                .as_ref()
                .and_then(|direction| direction.palette.as_ref()),
            motion,
            rendering,
            &self.project.cancellation,
        )?;
        Ok(ClipSource {
            artifact,
            reference,
            clip,
            rendering,
            alignment,
        })
    }
}
