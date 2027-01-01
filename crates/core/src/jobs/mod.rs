//! Generation Job state and execution. Provider I/O, file storage and device
//! persistence are adapters; only this module derives slot/job outcomes.
mod art_direction;
mod clip_review;
pub use art_direction::ArtDirection;
mod usage_limit;
pub use crate::storage::job_journal::JournalFault;
use usage_limit::UsageLimitGate;
pub use usage_limit::{AccountScope, RateLimitReading, UsageLimitStatus};

use crate::{
    animations::{self, Motion},
    assets::usable_approvals,
    characters::{self, Facing, ViewIntent},
    generation::{GenerationSettings, ResolvedReference, RevisionReference},
    projects::{OwnedProject, Project, ProjectError, Projects},
    references::{JobReferences, PictureIdentity, REFERENCE_LIMIT, ResolvedReferences},
    storage::{
        job_journal::{JobJournal, ProjectScope, project_scope},
        project_files,
    },
    tilesets::TilesetIntent,
    ui_kits::{UiKitIntent, UiKitPiece},
    vfx::{VfxIntent, VfxRequest},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Condvar, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use std::{
    path::{Path, PathBuf},
    sync::{Arc, mpsc},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;
mod recovery;

mod retry;
pub use retry::RetrySlot;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartJob {
    pub project_id: Uuid,
    pub request_id: Uuid,
    pub prompt: String,
    pub candidate_count: u32,
    /// Older journal snapshots did not capture these choices. Preserve that
    /// lack of evidence instead of inventing settings on recovery.
    #[serde(default)]
    pub settings: Option<GenerationSettings>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_revision_id: Option<Uuid>,
    /// Pictures with a purpose each. Replaces `reference_revision_id`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub references: Option<JobReferences>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub motion: Option<Motion>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tileset: Option<TilesetIntent>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ui_kit: Option<UiKitIntent>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vfx: Option<VfxIntent>,
    /// One direction of an approved character.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view: Option<ViewIntent>,
    /// An explicit full-image correction of an approved Revision.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub edit_revision_id: Option<Uuid>,
    /// None is Off; existing requests that predate Style Profiles stay Off.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub style_profile_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub palette_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub palette_lock: bool,
}

impl StartJob {
    fn is_reskin(&self) -> bool {
        self.motion.as_ref().and_then(Motion::reskin).is_some()
    }

    fn valid_motion_intent(&self) -> bool {
        if let Some(Motion::Replacement(target)) = self.motion
            && (target.pose >= 4 || target.clip_job_id.is_nil() || target.clip_result_id.is_nil())
        {
            return false;
        }
        if self
            .motion
            .as_ref()
            .and_then(Motion::clip_options)
            .is_some_and(|options| !options.valid())
        {
            return false;
        }
        self.motion.is_none()
            || (self.reference_revision_id.is_some()
                && self.edit_revision_id.is_none()
                && (self.style_profile_id.is_none() || self.is_reskin())
                && !self.palette_lock
                && self.candidate_count == 1
                && Motion::cell(self.settings).is_some())
    }

    fn valid_tileset_intent(&self) -> bool {
        self.tileset.as_ref().is_none_or(|tileset| {
            tileset.admits(&self.prompt, self.settings)
                && self.motion.is_none()
                && self.reference_revision_id.is_none()
                && self.edit_revision_id.is_none()
                && (tileset.replaces.is_none() || self.candidate_count == 1)
        })
    }

    fn valid_ui_kit_intent(&self) -> bool {
        self.ui_kit.as_ref().is_none_or(|intent| {
            intent.admits(self.reference_revision_id)
                && self
                    .settings
                    .is_some_and(|settings| settings.transparent_background)
                && self.references.is_none()
                && self.motion.is_none()
                && self.tileset.is_none()
                && self.view.is_none()
                && self.edit_revision_id.is_none()
        })
    }

    fn valid_vfx_intent(&self) -> bool {
        self.vfx.as_ref().is_none_or(|intent| {
            intent.admits(self.settings)
                && self.reference_revision_id.is_none()
                && self.references.is_none()
                && self.motion.is_none()
                && self.tileset.is_none()
                && self.ui_kit.is_none()
                && self.view.is_none()
                && self.edit_revision_id.is_none()
                && self.style_profile_id.is_none()
                && self.palette_id.is_none()
                && !self.palette_lock
        })
    }

    fn targeted_ui_kit(&self) -> Option<&UiKitIntent> {
        self.ui_kit
            .as_ref()
            .filter(|intent| intent.piece.uses_ready())
    }

    fn sent_pictures(&self) -> usize {
        if let Some(reskin) = self.motion.as_ref().and_then(Motion::reskin) {
            return reskin.send.count();
        }
        if self.motion.as_ref().and_then(Motion::step).is_some() {
            return 2;
        }
        if let Some(vfx) = &self.vfx {
            // Its parts are joined into one picture.
            return usize::from(!vfx.parts.is_empty());
        }
        self.references
            .as_ref()
            .map_or(0, |references| references.sent.len())
    }

    /// The saved pictures this request is made from, in order.
    fn picked_results(&self) -> impl Iterator<Item = Uuid> {
        let sent = self.references.iter().flat_map(|picked| &picked.sent);
        let parts = self.vfx.iter().flat_map(|vfx| &vfx.parts);
        sent.map(|item| item.result_id)
            .chain(parts.map(|part| part.result_id))
    }

    fn valid_references(&self) -> bool {
        self.references.as_ref().is_none_or(|references| {
            references.valid()
                && self.reference_revision_id.is_none()
                && self.edit_revision_id.is_none()
                && self.motion.is_none()
                && self.tileset.is_none()
                && self.view.is_none()
                && self.settings.is_some()
        })
    }

    fn valid_view_intent(&self) -> bool {
        self.view.as_ref().is_none_or(|view| {
            view.admits(self.settings)
                && self.reference_revision_id.is_some()
                && self.candidate_count == 1
                && self.motion.is_none()
                && self.tileset.is_none()
                && self.edit_revision_id.is_none()
                && self.style_profile_id.is_none()
                && !self.palette_lock
        })
    }

    /// What one request at a time can draw.
    fn drawn_direction(&self) -> Option<DrawnDirection> {
        let (view, action) = match (&self.view, &self.motion) {
            (Some(view), _) => (view.clone(), None),
            (None, Some(motion)) => {
                let clip = motion.clip_direction()?;
                (clip.view, Some(clip.action))
            }
            (None, None) => return None,
        };
        Some(DrawnDirection {
            character_asset_id: view.character_asset_id,
            action,
            facing: view.facing,
        })
    }

    /// The layout guide takes the one picture a request can send, so a Style
    /// Profile's own Reference stays behind.
    fn sends_guide(&self) -> bool {
        self.tileset
            .as_ref()
            .is_some_and(|tileset| tileset.content.is_platform())
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CancelJobInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum JobError {
    #[error("Open a project with write ownership first")]
    ProjectRequired,
    #[error("Invalid generation request")]
    InvalidRequest,
    #[error("Codex takes fewer images than were picked")]
    ReferenceLimitExceeded,
    #[error("Effective generation input exceeds the record budget")]
    InputTooLarge,
    #[error("The generation job journal is unavailable")]
    JournalUnavailable,
    #[error("Could not read or save a generation artifact")]
    ArtifactUnavailable,
    #[error("The sheet has an empty, clipped or overlapping pose, or does not fit a 2 by 2 grid")]
    ClipSheetInvalid,
    #[error("The replacement needs one complete, unclipped pose on a square transparent canvas")]
    ClipFrameInvalid,
    #[error("Choose a project Palette for this approved Revision")]
    ClipPaletteRequired,
    #[error("The generation provider is not available")]
    ProviderUnavailable,
    #[error("Usage limit reached or continuation not confirmed")]
    UsageLimitReached,
    #[error("Could not verify the provider usage limit")]
    RateLimitUnavailable,
    #[error("Only an eligible terminal attempt can be retried")]
    RetryNotEligible,
    #[error("A tileset is changed with the tileset steps, not with an AI edit")]
    TilesetEditUnavailable,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SlotStatus {
    Waiting,
    Running,
    CandidateAwaitingTurn,
    Succeeded,
    CandidateTurnIncomplete,
    PreparationFailed,
    Failed,
    Unknown,
    Cancelled,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TerminalOutcome {
    Completed,
    Failed,
    ReferenceLimitExceeded,
    ToolUnavailable,
    Unknown,
    Interrupted,
    Cancelled,
    Timeout,
    UsageLimit,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CleanupReason {
    Cancellation,
    Timeout,
}

pub use crate::assets::Candidate;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Preparation {
    Pending,
    Locked,
    ProcessingLimit,
    Cancelled,
    Failed,
    Interrupted,
}

impl Preparation {
    pub(crate) fn incomplete(self) -> bool {
        self != Self::Locked
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationAttempt {
    pub id: Uuid,
    pub thread_id: Option<String>,
    pub turn_id: Option<String>,
    pub tool_id: Option<String>,
    pub candidate: Option<Candidate>,
    pub terminal: Option<TerminalOutcome>,
    pub artifact_invalid: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preparation: Option<Preparation>,
    #[serde(default)]
    pub cleanup_reason: Option<CleanupReason>,
    /// Unix time in milliseconds. Attempts from before it was recorded have none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<u64>,
}

fn unix_millis() -> Option<u64> {
    let elapsed = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
    u64::try_from(elapsed.as_millis()).ok()
}

impl GenerationAttempt {
    fn has_damaged_candidate(&self) -> bool {
        self.artifact_invalid && self.candidate.is_some()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CandidateSlot {
    #[serde(default)]
    pub cancelled_before_submission: bool,
    pub id: Uuid,
    pub ordinal: u32,
    pub attempts: Vec<GenerationAttempt>,
}

impl CandidateSlot {
    pub fn status(&self) -> SlotStatus {
        let Some(attempt) = self.attempts.last() else {
            return if self.cancelled_before_submission {
                SlotStatus::Cancelled
            } else {
                SlotStatus::Waiting
            };
        };
        if attempt.has_damaged_candidate() {
            return SlotStatus::Failed;
        }
        if attempt.preparation.is_some_and(Preparation::incomplete) {
            return if attempt.terminal.is_none() {
                SlotStatus::Running
            } else {
                SlotStatus::PreparationFailed
            };
        }
        match (attempt.candidate.is_some(), attempt.terminal) {
            (true, None) => SlotStatus::CandidateAwaitingTurn,
            (true, Some(TerminalOutcome::Completed)) => SlotStatus::Succeeded,
            (true, Some(_)) => SlotStatus::CandidateTurnIncomplete,
            (false, None) => SlotStatus::Running,
            (false, Some(TerminalOutcome::Interrupted | TerminalOutcome::Timeout))
                if attempt.cleanup_reason == Some(CleanupReason::Cancellation) =>
            {
                SlotStatus::Cancelled
            }
            (false, Some(TerminalOutcome::Interrupted))
                if attempt.cleanup_reason == Some(CleanupReason::Timeout) =>
            {
                SlotStatus::Unknown
            }
            (false, Some(TerminalOutcome::Unknown | TerminalOutcome::Timeout)) => {
                SlotStatus::Unknown
            }
            (false, Some(TerminalOutcome::Cancelled)) => SlotStatus::Cancelled,
            (false, Some(_)) => SlotStatus::Failed,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationJob {
    pub id: Uuid,
    pub request: StartJob,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<RevisionReference>,
    /// The exact pictures of `request.references.sent` or `request.vfx.parts`,
    /// in its order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pictures: Vec<PictureIdentity>,
    /// The exact frame of the request's `StepFrame`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<RevisionReference>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub art_direction: Option<ArtDirection>,
    pub slots: Vec<CandidateSlot>,
}

/// Transport projection: state, counts and attempt records belong to the core,
/// not a renderer-side progress reducer.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationJobView {
    pub id: Uuid,
    pub request: StartJob,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub art_direction: Option<ArtDirection>,
    pub slots: Vec<CandidateSlotView>,
    pub verified_count: usize,
    pub succeeded_count: usize,
    pub can_cancel: bool,
    pub cancel_requested: bool,
    pub paused: bool,
    pub persistence_failure: Option<PersistenceFailure>,
}

/// Whether the device's journal can serve this Project. Damaged rows stay out
/// of every job list; only their ids can be shown.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum JournalStatus {
    Available { damaged_job_ids: Vec<String> },
    Unavailable { reason: JournalFault },
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct JournalSetAside {
    /// None when the journal was already readable and nothing moved.
    pub kept_file: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuitImpact {
    pub project_name: Option<String>,
    pub active_job_ids: Option<Vec<Uuid>>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CandidateSlotView {
    pub id: Uuid,
    pub ordinal: u32,
    pub status: SlotStatus,
    pub retry_eligible: bool,
    pub attempts: Vec<GenerationAttempt>,
}

impl GenerationJob {
    pub(crate) fn art_direction_matches_request(&self) -> bool {
        self.request.valid_motion_intent()
            && self.request.valid_tileset_intent()
            && self.request.valid_ui_kit_intent()
            && self.request.valid_vfx_intent()
            && self.request.valid_references()
            && self
                .pictures
                .iter()
                .map(|picture| picture.result_id)
                .eq(self.request.picked_results())
            && self
                .step
                .as_ref()
                .map(|step| (step.asset_id, step.revision_id))
                == self
                    .request
                    .motion
                    .as_ref()
                    .and_then(Motion::reference_frame)
                    .map(|step| (step.asset_id, step.revision_id))
            && self.request.valid_view_intent()
            && ArtDirection::matches_request(
                &self.request,
                self.art_direction.as_ref(),
                self.reference.as_ref(),
            )
    }

    pub(crate) fn reference_evidence(&self) -> Option<(&RevisionReference, bool)> {
        self.reference
            .as_ref()
            .map(|identity| (identity, self.request.edit_revision_id.is_some()))
    }

    /// Read every input again before an Attempt. A changed picture is an error,
    /// never a smaller request.
    fn resolve_inputs(
        &self,
        project: &Project,
        cancellation: &CancellationToken,
    ) -> Result<ResolvedInputs, ProjectError> {
        let reference = self
            .reference
            .as_ref()
            .map(|expected| {
                project_files::resolve_reference(project, expected.revision_id).and_then(
                    |reference| {
                        if &reference.identity == expected {
                            Ok(reference)
                        } else {
                            Err(ProjectError::RecordInvalid)
                        }
                    },
                )
            })
            .transpose()?;
        let pictures = self
            .pictures
            .iter()
            .map(|expected| {
                let picture =
                    project_files::resolve_picture(project, expected.result_id, cancellation)?;
                if &picture.identity == expected {
                    Ok(picture)
                } else {
                    Err(ProjectError::RecordInvalid)
                }
            })
            .collect::<Result<_, _>>()?;
        let (references, vfx) = if let Some(intent) = &self.request.vfx {
            let size = self
                .request
                .settings
                .and_then(|settings| settings.target_size)
                .ok_or(ProjectError::RecordInvalid)?
                .width;
            let vfx = VfxRequest::new(intent.clone(), pictures, &self.request.prompt, size)?;
            (None, Some(vfx))
        } else {
            let request = self.request.references.clone();
            let references = request.map(|request| ResolvedReferences { request, pictures });
            (references, None)
        };
        let step = characters::resolve_clip_reference(
            project,
            self.request.motion.as_ref(),
            self.reference.as_ref(),
        )
        .map_err(|_| ProjectError::RecordInvalid)?;
        if step.as_ref().map(|step| &step.identity) != self.step.as_ref() {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(ResolvedInputs {
            reference,
            references,
            step,
            vfx,
        })
    }

    /// An AI edit starts from an active Revision. A tileset has its own checks,
    /// which the answer to an edit could not pass.
    fn check_edit_source(&self, project: &OwnedProject) -> Result<(), JobError> {
        if self.request.edit_revision_id.is_none() {
            return Ok(());
        }
        let reference = self.reference.as_ref().ok_or(JobError::InvalidRequest)?;
        let source = project
            .known_approvals
            .active_entry(&project.project.folder, &project.cancellation, reference)
            .map_err(|error| {
                tracing::warn!(
                    project_id = %project.project.id,
                    job_id = %self.id,
                    request_id = %self.request.request_id,
                    ?error,
                    "Could not verify AI Edit approval records"
                );
                JobError::ArtifactUnavailable
            })?;
        match source {
            None => Err(JobError::InvalidRequest),
            Some(source) if source.tileset => Err(JobError::TilesetEditUnavailable),
            Some(_) => Ok(()),
        }
    }

    fn can_retry_settings(&self) -> bool {
        self.request.settings.is_none_or(GenerationSettings::valid)
    }

    pub fn view(&self) -> GenerationJobView {
        GenerationJobView {
            id: self.id,
            request: self.request.clone(),
            art_direction: self.art_direction.clone(),
            can_cancel: self.slots.iter().any(|slot| {
                matches!(
                    slot.status(),
                    SlotStatus::Waiting | SlotStatus::Running | SlotStatus::CandidateAwaitingTurn
                )
            }),
            cancel_requested: false,
            paused: false,
            persistence_failure: None,
            slots: self
                .slots
                .iter()
                .map(|slot| CandidateSlotView {
                    id: slot.id,
                    ordinal: slot.ordinal,
                    status: slot.status(),
                    retry_eligible: self.can_retry_settings() && slot.retry_eligible(),
                    attempts: slot
                        .attempts
                        .iter()
                        .cloned()
                        .map(|mut attempt| {
                            if attempt.has_damaged_candidate() {
                                attempt.candidate = None;
                                attempt.preparation = None;
                            }
                            attempt
                        })
                        .collect(),
                })
                .collect(),
            verified_count: self
                .slots
                .iter()
                .filter(|slot| {
                    slot.attempts.iter().any(|attempt| {
                        attempt.candidate.is_some()
                            && !attempt.artifact_invalid
                            && !attempt.preparation.is_some_and(Preparation::incomplete)
                    })
                })
                .count(),
            succeeded_count: self
                .slots
                .iter()
                .filter(|slot| slot.status() == SlotStatus::Succeeded)
                .count(),
        }
    }
}

struct ResolvedInputs {
    reference: Option<ResolvedReference>,
    references: Option<ResolvedReferences>,
    step: Option<ResolvedReference>,
    vfx: Option<VfxRequest>,
}

/// The tileset one attempt draws.
pub struct TilesetAttempt {
    pub intent: TilesetIntent,
    /// The candidate's place in its tileset.
    pub ordinal: u32,
    /// The layout guide a platform request attaches.
    pub guide: Option<Vec<u8>>,
}

/// One turn, one attempt. A provider cannot choose the durable identifiers.
pub struct AttemptRequest {
    pub job_id: Uuid,
    pub slot_id: Uuid,
    pub attempt_id: Uuid,
    pub prompt: String,
    pub motion: Option<Motion>,
    pub tileset: Option<TilesetAttempt>,
    pub ui_kit: Option<UiKitIntent>,
    pub vfx: Option<VfxRequest>,
    pub view: Option<ViewIntent>,
    pub candidate_count: u32,
    pub settings: Option<GenerationSettings>,
    pub reference: Option<ResolvedReference>,
    pub references: Option<ResolvedReferences>,
    /// Sent after `reference`.
    pub step: Option<ResolvedReference>,
    pub art_direction: Option<ArtDirection>,
    pub edit: bool,
    pub cancellation: CancellationToken,
}

impl AttemptRequest {
    fn attached_revisions(&self) -> impl Iterator<Item = &ResolvedReference> {
        let reskin = self.motion.as_ref().and_then(Motion::reskin);
        let character = self
            .reference
            .as_ref()
            .filter(|_| reskin.is_none_or(|pick| pick.send.character()));
        let step = self
            .step
            .as_ref()
            .filter(|_| reskin.is_none_or(|pick| pick.send.motion()));
        character.into_iter().chain(step)
    }

    fn publish_candidate(
        &self,
        folder: &Path,
        artifact_root: &Path,
        path: &Path,
        attempt: &GenerationAttempt,
        binary_version: &str,
        observed_input_images: Option<Vec<ObservedInputImage>>,
    ) -> Result<(Candidate, Option<Preparation>), ProjectError> {
        let bytes = project_files::read_provider_artifact(artifact_root, path)?;
        // A lock would recolour the background a tileset is cut out by. It
        // applies to the cut and joined tiles instead.
        let palette = self
            .art_direction
            .as_ref()
            .and_then(ArtDirection::locked_palette)
            .filter(|_| self.tileset.is_none());
        let preparation = palette.map(|_| Preparation::Pending);
        // The portable Source and its record must exist before any cancellable
        // or budget-limited local processing begins.
        let source = project_files::publish_candidate(
            folder,
            &bytes,
            self,
            attempt,
            binary_version,
            observed_input_images,
            preparation,
        )?;
        let Some(palette) = palette else {
            return Ok((source, None));
        };
        let prepared = project_files::bounded_png_decoder(&bytes)
            .map_err(|_| crate::editing::PaletteLockError::ArtifactUnavailable)
            .and_then(|decoder| crate::editing::lock_png(decoder, palette, &self.cancellation));
        let failure = match prepared {
            Ok(locked) if !self.cancellation.is_cancelled() => {
                return project_files::publish_prepared_candidate(folder, &source, &locked)
                    .map(|candidate| (candidate, Some(Preparation::Locked)))
                    .map_err(|_| ProjectError::WriteFailed);
            }
            _ if self.cancellation.is_cancelled() => Preparation::Cancelled,
            Err(crate::editing::PaletteLockError::ProcessingLimit) => Preparation::ProcessingLimit,
            _ => Preparation::Failed,
        };
        project_files::mark_preparation(folder, &source, failure)
            .map_err(|_| ProjectError::WriteFailed)?;
        Ok((source, Some(failure)))
    }

    /// The pictures sent with the words, in order.
    pub fn attached_pngs(&self) -> Vec<&[u8]> {
        let guide = self
            .tileset
            .as_ref()
            .and_then(|tileset| tileset.guide.as_deref());
        if let Some(guide) = guide {
            return vec![guide];
        }
        if let Some(vfx) = &self.vfx {
            return vfx.image.iter().map(|image| &*image.png).collect();
        }
        let reference = self.attached_revisions().map(|reference| &reference.bytes);
        let pictures = self
            .references
            .iter()
            .flat_map(|references| &references.pictures)
            .map(|picture| &picture.bytes);
        reference.chain(pictures).map(Vec::as_slice).collect()
    }

    /// SHA-256 of each attached Reference, in the order of `attached_pngs`. A
    /// layout guide is not a Reference.
    pub(crate) fn sent_hashes(&self) -> Vec<&str> {
        if let Some(vfx) = &self.vfx {
            return vfx.image.iter().map(|image| &*image.sha256).collect();
        }
        let reference = self
            .attached_revisions()
            .map(|reference| &reference.identity.sha256);
        let pictures = self
            .references
            .iter()
            .flat_map(|references| &references.pictures)
            .map(|picture| &picture.identity.sha256);
        reference.chain(pictures).map(String::as_str).collect()
    }

    pub fn provider_prompt(&self) -> String {
        if let Some(vfx) = &self.vfx {
            return vfx.text.join("\n\n");
        }
        let prefix = "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.";
        let profile = self
            .art_direction
            .as_ref()
            .and_then(|direction| direction.profile.as_ref());
        let prefix = if self.edit {
            format!(
                "{prefix} Edit the attached approved Revision according to the requested change. Return the complete edited image of the same asset."
            )
        } else if let Some(reskin) = self.motion.as_ref().and_then(Motion::reskin) {
            format!("{prefix} {}", reskin.send.direction())
        } else if let Some(references) = &self.references {
            format!("{prefix} {}", references.request.prompt_direction())
        } else if self.reference.is_some()
            && profile.is_some_and(|profile| profile.reference.is_some())
        {
            format!(
                "{prefix} Use the attached Reference for visual style; create a new independent image following the requested subject."
            )
        } else if self.reference.is_some()
            && !self
                .ui_kit
                .as_ref()
                .is_some_and(|intent| intent.piece.uses_ready())
        {
            format!(
                "{prefix} Use the attached Reference to preserve the subject identity while following the requested pose or other changes. Create a new independent image."
            )
        } else {
            prefix.to_owned()
        };
        let mut prompt = prefix;
        if let (Some(motion), Some(cell)) = (&self.motion, Motion::cell(self.settings)) {
            prompt.push_str("\n\n");
            if let Motion::Replacement(target) = motion {
                prompt.push_str(&format!("Replace only pose {} of 4. ", target.pose + 1));
            } else {
                prompt.push_str(&animations::sheet_direction(cell));
                if motion.reskin().is_none() {
                    prompt.push_str(" Keep the attached character's identity, facing direction, palette, proportions and scale.");
                }
                prompt.push_str(animations::SHEET_PLACEMENT);
                if motion
                    .clip_options()
                    .is_some_and(|options| options.plays == animations::ClipPlays::Once)
                {
                    prompt.push_str(" End in a complete final pose for single playback.");
                } else {
                    prompt.push_str(" Design the last pose to flow into the first.");
                }
                prompt.push(' ');
            }
            prompt.push_str(&motion.direction(cell));
            if let Some(clip) = motion.clip_direction() {
                prompt.push_str(&format!(
                    "\n\n{}",
                    clip.view.clip_direction(self.step.is_some())
                ));
            }
        } else if let (Some(tileset), Some(settings)) = (&self.tileset, self.settings) {
            let tile_size = settings.target_size.map_or(0, |size| size.width);
            let direction = tileset.intent.direction(settings.art_type, tile_size);
            prompt.push_str(&format!("\n\n{direction}"));
        } else if let Some(view) = &self.view {
            let size = self
                .settings
                .and_then(|settings| settings.target_size)
                .map_or(0, |size| size.width);
            let reference = self.reference.as_ref().map(|item| item.bytes.as_slice());
            prompt.push_str(&format!("\n\n{}", view.direction(size, reference)));
        } else if let Some(settings) = self.settings {
            let direction = self
                .ui_kit
                .as_ref()
                .and_then(|intent| intent.pixel_direction(settings))
                .unwrap_or_else(|| settings.prompt_direction(self.edit));
            prompt.push_str(&format!("\n\n{direction}"));
        }
        if let Some(profile) = profile {
            prompt.push_str(&format!(
                "\n\nStyle Profile: {}\n{}",
                profile.name, profile.rules
            ));
        }
        if let Some(palette) = self
            .art_direction
            .as_ref()
            .and_then(|direction| direction.palette.as_ref())
        {
            prompt.push_str(&format!(
                "\n\nPalette: {} ({})",
                palette.name,
                palette.colors.join(", ")
            ));
            if let Some(tileset) = &self.tileset {
                prompt.push(' ');
                prompt.push_str(tileset.intent.palette_direction());
            }
        }
        // A tileset's direction already holds its description.
        if self.tileset.is_none() {
            prompt.push_str(&format!("\n\n{}", self.prompt));
        }
        if let Some(intent) = &self.ui_kit {
            intent.append_direction(
                &mut prompt,
                self.reference
                    .as_ref()
                    .map(|reference| reference.bytes.as_slice()),
                self.settings.and_then(|settings| settings.target_size),
            );
        }
        prompt
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ObservedInputImage {
    pub sha256: String,
    pub matches_sent_reference: bool,
}

pub enum ProviderEvent {
    BeforeSubmission,
    CleanupStarted(CleanupReason),
    RateLimits(RateLimitReading),
    Bound {
        thread_id: String,
        turn_id: String,
        artifact_root: PathBuf,
        binary_version: String,
    },
    ImageStarted {
        thread_id: String,
        turn_id: String,
        tool_id: String,
    },
    ImageCompleted {
        thread_id: String,
        turn_id: String,
        tool_id: String,
        path: PathBuf,
        // Absent or malformed metadata is not evidence of image use. Keep
        // reported SHA-256 values separately from the matched Revision.
        observed_input_images: Option<Vec<ObservedInputImage>>,
    },
}

pub trait GenerationProvider: Send + Sync + 'static {
    fn rate_limit_account(&self) -> Option<AccountScope> {
        None
    }

    /// A provider may identify a specific image-generation quota bucket.
    /// The gate persists that scope alongside confirmed exhaustion.
    fn rate_limit_scope(&self) -> Option<String> {
        None
    }
    fn restore_rate_limit_scope(&self, _scope: Option<&str>) {}

    /// False once the user withdraws the connection this work was queued on.
    fn accepts_submissions(&self) -> bool {
        true
    }

    /// Pictures one request can send under the provider’s current capability.
    fn reference_limit(&self) -> usize {
        REFERENCE_LIMIT
    }

    /// Read only account metadata; never submits a generation request.
    fn read_rate_limits(&self) -> Option<RateLimitReading> {
        None
    }

    /// A queued preflight must be abortable before Project ownership is released.
    fn read_rate_limits_with_cancellation(
        &self,
        cancellation: &CancellationToken,
    ) -> Option<RateLimitReading> {
        if cancellation.is_cancelled() {
            None
        } else {
            self.read_rate_limits()
        }
    }

    /// Request and receive approval through `BeforeSubmission` before sending
    /// a generation request. Returning without approval means nothing was sent.
    /// Return the terminal outcome separately from image completion. The
    /// image-completion callback returns true only after the artifact has been
    /// durably verified; quota observations return true only when submissions
    /// remain permitted by the core gate.
    fn generate(
        &self,
        request: &AttemptRequest,
        observe: &mut dyn FnMut(ProviderEvent) -> bool,
    ) -> TerminalOutcome;
}

/// Correlation metadata only; no provider payload or prompt is exposed.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PersistenceFailure {
    pub error: JobError,
    pub slot_id: Option<Uuid>,
    pub attempt_id: Option<Uuid>,
    /// The app saves the job by itself once the journal is writable.
    pub retrying: bool,
}
impl From<JobError> for PersistenceFailure {
    fn from(error: JobError) -> Self {
        Self {
            error,
            slot_id: None,
            attempt_id: None,
            retrying: false,
        }
    }
}

#[derive(Clone)]
pub struct Jobs {
    journal: Arc<JobJournal>,
    gate: Arc<UsageLimitGate>,
    // A single FIFO worker owns submissions; list queries never wait for a turn.
    dispatch: mpsc::Sender<QueuedJob>,
    active: Arc<ActiveJobs>,
}

#[derive(Default)]
struct ActiveJobs {
    entries: Mutex<HashMap<Uuid, ActiveEntry>>,
    drained: Condvar,
    failures: Mutex<HashMap<Uuid, JobFailure>>,
}

/// Names its Project so that closing can report it without the journal.
struct JobFailure {
    scope: ProjectScope,
    failure: PersistenceFailure,
}

struct ActiveEntry {
    scope: ProjectScope,
    cancellation: CancellationToken,
    /// The user cancelled this job. A closing Project also cancels the token,
    /// but what was never sent stays for the next session.
    cancel_requested: bool,
    queued: usize,
    finish_close: bool,
    direction: Option<DrawnDirection>,
    ui_kit_target: Option<(Uuid, UiKitPiece)>,
    request_id: Uuid,
    retrying: bool,
}

impl ActiveJobs {
    fn finish_close(&self, journal: &JobJournal, project: &Project) -> bool {
        let mut unsaved = journal.forget(project);
        let scope = project_scope(project);
        self.failures.lock().unwrap().retain(|_, failed| {
            let reported = failed.scope == scope;
            unsaved |= reported;
            !reported
        });
        unsaved
    }
}

struct QueuedJob {
    project: Arc<OwnedProject>,
    job: GenerationJob,
    provider: Arc<dyn GenerationProvider>,
    cancellation: CancellationToken,
    retry: Option<RetrySlot>,
}

/// One facing of a character: its still view, or its clip of one action.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct DrawnDirection {
    pub(crate) character_asset_id: Uuid,
    pub(crate) action: Option<String>,
    pub(crate) facing: Facing,
}

pub struct ProjectJobs<'a> {
    jobs: &'a Jobs,
    project: Arc<OwnedProject>,
}

impl ProjectJobs<'_> {
    fn ensure_open(&self) -> Result<(), JobError> {
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        Ok(())
    }

    fn reconcile(&self) -> Result<(), JobError> {
        self.ensure_open()?;
        self.jobs.reconcile_owned(&self.project)
    }

    fn lock_entries(
        &self,
    ) -> Result<std::sync::MutexGuard<'_, HashMap<Uuid, ActiveEntry>>, JobError> {
        let entries = self.jobs.active.entries.lock().unwrap();
        // Close cancels the Project before locking entries to reconcile and drain.
        self.ensure_open()?;
        Ok(entries)
    }

    pub fn list(&self) -> Result<Vec<GenerationJob>, JobError> {
        self.ensure_open()?;
        let result = self.jobs.list_owned(&self.project);
        self.ensure_open()?;
        result
    }

    pub fn quit_impact(project: Option<Self>) -> QuitImpact {
        let closed = || QuitImpact {
            project_name: None,
            active_job_ids: Some(Vec::new()),
        };
        let Some(project) = project else {
            return closed();
        };
        let mut active_job_ids: Vec<Uuid> = project
            .list()
            .unwrap_or_default()
            .iter()
            .map(|job| project.jobs.view(job))
            // What was never sent waits for the next session.
            .filter(|job| job.can_cancel && !job.paused)
            .map(|job| job.id)
            .collect();
        // The journal cannot name running work once it is damaged or set aside.
        let Ok(entries) = project.lock_entries() else {
            return closed();
        };
        for (job_id, entry) in entries.iter() {
            if entry.scope.0 == project.project.project.id
                && entry.scope.1 == project.project.project.folder
                && !active_job_ids.contains(job_id)
            {
                active_job_ids.push(*job_id);
            }
        }
        QuitImpact {
            project_name: Some(project.project.project.name.clone()),
            active_job_ids: Some(active_job_ids),
        }
    }

    pub fn start(
        &self,
        input: StartJob,
        provider: impl FnOnce() -> Result<Arc<dyn GenerationProvider>, JobError>,
    ) -> Result<GenerationJob, JobError> {
        let project = &self.project;
        if project.project.id != input.project_id {
            return Err(JobError::ProjectRequired);
        }
        self.reconcile()?;
        if input.request_id.is_nil()
            || input.prompt.trim().is_empty()
            || input.prompt.encode_utf16().count() > 8192
            || !(1..=4).contains(&input.candidate_count)
        {
            return Err(JobError::InvalidRequest);
        }
        let _kit_approval = self.lock_approval(input.targeted_ui_kit().is_some())?;
        if let Some(job) = self
            .jobs
            .journal
            .find_request(&project.project, input.request_id)?
        {
            self.ensure_open()?;
            return if job.request == input {
                Ok(job)
            } else {
                Err(JobError::InvalidRequest)
            };
        }
        if !input.settings.is_some_and(GenerationSettings::valid) {
            return Err(JobError::InvalidRequest);
        }
        if !input.valid_motion_intent()
            || !input.valid_tileset_intent()
            || !input.valid_ui_kit_intent()
            || !input.valid_vfx_intent()
            || !input.valid_references()
            || !input.valid_view_intent()
        {
            return Err(JobError::InvalidRequest);
        }
        self.check_ui_kit_target(&input)?;
        let sent_pictures = input.sent_pictures();
        if sent_pictures > REFERENCE_LIMIT {
            return Err(JobError::ReferenceLimitExceeded);
        }
        // A replacement keeps the place of the candidate it stands in for.
        let first_ordinal = self.replaced_ordinal(&input)?.unwrap_or(1);
        let (art_direction, reference) = match input.motion {
            Some(Motion::Replacement(target)) => {
                let parent = self.validate_replacement_target(target)?;
                if input.reference_revision_id != Some(parent.reference.revision_id)
                    || Motion::cell(input.settings) != Some(parent.size)
                    || input.palette_id
                        != parent
                            .direction
                            .as_ref()
                            .and_then(|direction| direction.palette.as_ref())
                            .map(|palette| palette.id)
                {
                    return Err(JobError::InvalidRequest);
                }
                (parent.direction, Some(parent.reference))
            }
            _ => ArtDirection::resolve(&project.project, &input)?,
        };
        let pictures = self.admit_pictures(&input)?;
        let step = characters::resolve_clip_reference(
            &project.project,
            input.motion.as_ref(),
            reference.as_ref(),
        )
        .map_err(|error| match error {
            characters::ClipDirectionError::ClipUnavailable => JobError::ArtifactUnavailable,
            _ => JobError::InvalidRequest,
        })?
        .map(|step| step.identity);
        // Codex's report could not tell two copies of one picture apart.
        if sent_pictures == 2
            && step.is_some()
            && step.as_ref().map(|step| &step.sha256)
                == reference.as_ref().map(|reference| &reference.sha256)
        {
            return Err(JobError::InvalidRequest);
        }
        project_files::validate_effective_input(&input, art_direction.as_ref())?;
        let job = GenerationJob {
            id: Uuid::new_v4(),
            slots: (first_ordinal..)
                .take(input.candidate_count as usize)
                .map(|ordinal| CandidateSlot {
                    cancelled_before_submission: false,
                    id: Uuid::new_v4(),
                    ordinal,
                    attempts: vec![],
                })
                .collect(),
            request: input,
            reference,
            pictures,
            step,
            art_direction,
        };
        job.check_edit_source(project)?;
        self.jobs.ensure_submission_allowed()?;
        let provider = provider()?;
        if sent_pictures > provider.reference_limit() {
            return Err(JobError::ReferenceLimitExceeded);
        }
        let _approval = self.lock_approval(job.request.drawn_direction().is_some())?;
        self.check_direction_queue(&job.request)?;
        if let Some(view) = &job.request.view {
            characters::check_request(project, view, &job.request)?;
        }
        characters::check_clip_request(project, &job)?;
        let mut entries = self.lock_entries()?;
        if let Some(Motion::Replacement(target)) = job.request.motion {
            self.check_replacement_queue(target, job.request.request_id, &entries)?;
        }
        let (job, inserted) = self.jobs.journal.insert(&project.project, job)?;
        if inserted {
            self.jobs
                .enqueue(&mut entries, project.clone(), job.clone(), provider, None)?;
        }
        Ok(job)
    }

    /// Two copies of one picture would not be two References, and Codex's
    /// report could not tell them apart.
    fn admit_pictures(&self, input: &StartJob) -> Result<Vec<PictureIdentity>, JobError> {
        let project = &self.project;
        let mut pictures: Vec<PictureIdentity> = Vec::new();
        let resolve = |result_id| {
            project_files::resolve_picture(&project.project, result_id, &project.cancellation)
                .map_err(|_| {
                    if project.cancellation.is_cancelled() {
                        JobError::ProjectRequired
                    } else {
                        JobError::ArtifactUnavailable
                    }
                })
        };
        if let Some(vfx) = &input.vfx {
            // Joined into one picture, so two copies cannot be confused.
            return vfx
                .parts
                .iter()
                .map(|part| Ok(resolve(part.result_id)?.identity))
                .collect();
        }
        for item in input.references.iter().flat_map(|picked| &picked.sent) {
            let picture = resolve(item.result_id)?;
            if item
                .expected_sha256
                .as_ref()
                .is_some_and(|expected| expected != &picture.identity.sha256)
            {
                return Err(JobError::ArtifactUnavailable);
            }
            if pictures
                .iter()
                .any(|other| other.sha256 == picture.identity.sha256)
            {
                return Err(JobError::InvalidRequest);
            }
            pictures.push(picture.identity);
        }
        Ok(pictures)
    }

    /// Admissions that depend on approved Revisions take the approval lock
    /// before the queue, so the eligibility check and enqueue are serialized.
    fn lock_approval(
        &self,
        needed: bool,
    ) -> Result<Option<std::sync::MutexGuard<'_, ()>>, JobError> {
        needed
            .then(|| self.project.approval.lock())
            .transpose()
            .map_err(|_| JobError::ArtifactUnavailable)
    }

    fn check_ui_kit_target(&self, request: &StartJob) -> Result<(), JobError> {
        let Some(target) = request.targeted_ui_kit() else {
            return Ok(());
        };
        let project = &self.project.project;
        if self.lock_entries()?.values().any(|entry| {
            entry.scope.0 == project.id
                && entry.scope.1 == project.folder
                && entry.ui_kit_target == Some((target.kit_id, target.piece))
                && entry.request_id != request.request_id
        }) {
            return Err(JobError::InvalidRequest);
        }
        let approvals =
            usable_approvals(&self.project).map_err(|_| JobError::ArtifactUnavailable)?;
        let mut has_ready = false;
        for entry in approvals.entries {
            let (Some(intent), Some(revision)) = (entry.ui_kit, entry.approved_revision) else {
                continue;
            };
            if intent.kit_id != target.kit_id {
                continue;
            }
            if intent.piece == target.piece {
                return Err(JobError::InvalidRequest);
            }
            has_ready |= intent.piece == UiKitPiece::Ready
                && Some(revision.revision_id) == request.reference_revision_id
                && intent
                    .planned_pieces
                    .is_none_or(|pieces| pieces.contains(&target.piece));
        }
        has_ready.then_some(()).ok_or(JobError::InvalidRequest)
    }

    /// Called under the approval lock before reading candidate records. A
    /// matching active job might publish a picture while those reads run.
    fn check_direction_queue(&self, request: &StartJob) -> Result<(), JobError> {
        let Some(direction) = request.drawn_direction() else {
            return Ok(());
        };
        let project = &self.project.project;
        if self.jobs.active_direction(project, &direction, |_, entry| {
            entry.request_id != request.request_id
        }) || self.jobs.waiting_direction(project, &direction, |job| {
            job.request.request_id != request.request_id
        })? {
            return Err(JobError::InvalidRequest);
        }
        Ok(())
    }

    /// The place of the tileset candidate this request stands in for. A slot
    /// that stopped before its picture has no record, so the journal is asked
    /// first; the records still know the slot when the journal is gone.
    fn replaced_ordinal(&self, input: &StartJob) -> Result<Option<u32>, JobError> {
        let project = &self.project;
        let Some((tileset, slot)) = input
            .tileset
            .as_ref()
            .and_then(|tileset| Some((tileset, tileset.replaces?)))
        else {
            return Ok(None);
        };
        let settings = input.settings.ok_or(JobError::InvalidRequest)?;
        let asked = self
            .jobs
            .journal
            .find_job(&project.project, slot.tileset_id)?;
        if let Some(job) = asked {
            let request = &job.request;
            let same =
                request
                    .tileset
                    .as_ref()
                    .zip(request.settings)
                    .is_some_and(|(asked, saved)| {
                        saved.target_size.is_some_and(|size| {
                            tileset.asks_like(settings, asked, saved.art_type, size.width)
                        })
                    });
            let slot = job.slots.iter().find(|saved| saved.id == slot.slot_id);
            return slot
                .filter(|_| same)
                .map(|slot| Some(slot.ordinal))
                .ok_or(JobError::InvalidRequest);
        }
        project_files::replaced_tileset_ordinal(
            &project.project.folder,
            tileset,
            settings,
            &project.cancellation,
        )
        .map(Some)
        .map_err(|_| JobError::InvalidRequest)
    }

    /// Request cancellation without waiting for a provider response. The FIFO
    /// owner persists terminal outcomes, retaining the Project lease until done.
    pub fn cancel(&self, job_id: Uuid) -> Result<GenerationJob, JobError> {
        let project = &self.project.project;
        let project_id = project.id;
        self.reconcile()?;
        let mut entries = self.lock_entries()?;
        let mut job = self
            .jobs
            .journal
            .find_job(project, job_id)?
            .ok_or(JobError::InvalidRequest)?;
        if let Some(entry) = entries.get_mut(&job_id) {
            entry.cancel_requested = true;
            entry.cancellation.cancel();
        } else {
            recovery::reconcile_job(&mut job, project, true, false)?;
            self.jobs.journal.save(project, &job)?;
            self.jobs.active.failures.lock().unwrap().remove(&job_id);
        }
        tracing::info!(%project_id, %job_id, "Generation Job cancellation requested");
        Ok(job)
    }

    /// Cancel paused work as well as queued and running work when Codex is disabled.
    pub fn cancel_for_disabled_provider(&self) -> Result<(), JobError> {
        self.reconcile()?;
        let mut entries = self.lock_entries()?;
        let project = &self.project.project;
        for mut job in self.jobs.journal.list(project)?.jobs {
            if let Some(entry) = entries.get_mut(&job.id) {
                entry.cancel_requested = true;
                entry.cancellation.cancel();
            } else if job
                .slots
                .iter()
                .any(|slot| slot.status() == SlotStatus::Waiting)
            {
                recovery::cancel_waiting(&mut job);
                self.jobs.journal.save(project, &job)?;
            }
        }
        Ok(())
    }

    /// Resume only never-submitted slots; a terminal/unknown Attempt is never
    /// replayed. The worker reloads journal snapshots before executing.
    pub fn continue_after_limit(
        &self,
        provider: Arc<dyn GenerationProvider>,
    ) -> Result<UsageLimitStatus, JobError> {
        let project = &self.project;
        self.reconcile()?;
        let _approval = project
            .approval
            .lock()
            .map_err(|_| JobError::ArtifactUnavailable)?;
        let mut waiting = self.jobs.journal.list(&project.project)?.jobs;
        waiting.retain(|job| {
            job.slots
                .iter()
                .any(|slot| slot.status() == SlotStatus::Waiting)
        });
        let paused = waiting.len();
        let limit = provider.reference_limit();
        waiting.retain(|job| job.request.sent_pictures() <= limit);
        if paused > 0 && waiting.is_empty() {
            return Err(JobError::ReferenceLimitExceeded);
        }
        for job in &waiting {
            project_files::validate_effective_input(&job.request, job.art_direction.as_ref())?;
        }
        let mut entries = self.lock_entries()?;
        let status = self.jobs.gate.continue_after_limit()?;
        for job in waiting.into_iter().rev() {
            self.jobs
                .enqueue(&mut entries, project.clone(), job, provider.clone(), None)?;
        }
        Ok(status)
    }
}

/// Leases the Project so journal IO runs without the native Projects mutex.
pub struct ProjectJournal<'a> {
    jobs: &'a Jobs,
    project: Arc<OwnedProject>,
}

impl ProjectJournal<'_> {
    pub fn status(self) -> Result<JournalStatus, JobError> {
        let status = match self.jobs.journal.diagnose(&self.project.project) {
            Ok(damaged_job_ids) => JournalStatus::Available { damaged_job_ids },
            Err(reason) => JournalStatus::Unavailable { reason },
        };
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        Ok(status)
    }

    pub fn set_aside(self) -> Result<JournalSetAside, JobError> {
        let mut recovered = self.project.recovered_jobs.lock().unwrap();
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        let kept_file = self.jobs.journal.set_aside(&self.project.project)?;
        if kept_file.is_some() {
            *recovered = false;
        }
        Ok(JournalSetAside { kept_file })
    }
}

/// Retain ownership while verifying and decoding a Candidate without holding
/// the native Projects mutex. A closed project cancels the preview.
pub struct CandidatePreview {
    project: Arc<OwnedProject>,
    journal: Arc<JobJournal>,
    job_id: Uuid,
    result_id: Uuid,
}

impl CandidatePreview {
    pub fn run(self) -> Result<Vec<u8>, JobError> {
        self.preview(false)
    }

    pub fn original(self) -> Result<Vec<u8>, JobError> {
        self.preview(true)
    }

    fn preview(self, original: bool) -> Result<Vec<u8>, JobError> {
        self.while_open(|| {
            let (_, candidate) = self.verified_candidate()?;
            let folder = &self.project.project.folder;
            if original {
                project_files::generation_source_preview(folder, &candidate)
            } else {
                project_files::candidate_preview(folder, &candidate)
            }
            .map_err(|_| JobError::ArtifactUnavailable)
        })
    }

    fn while_open<T>(&self, read: impl FnOnce() -> Result<T, JobError>) -> Result<T, JobError> {
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        let result = read();
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        result
    }

    fn verified_candidate(&self) -> Result<(GenerationJob, Candidate), JobError> {
        let project = &self.project.project;
        let job = self
            .journal
            .find_job(project, self.job_id)?
            .ok_or(JobError::ArtifactUnavailable)?;
        let (slot, attempt, candidate) = job
            .slots
            .iter()
            .find_map(|slot| {
                slot.attempts.iter().find_map(|attempt| {
                    let candidate = attempt.candidate.as_ref()?;
                    (!attempt.artifact_invalid && candidate.result_id == self.result_id)
                        .then_some((slot, attempt, candidate))
                })
            })
            .ok_or(JobError::ArtifactUnavailable)?;
        let recovered = project_files::recover_candidate(
            &project.folder,
            &job,
            slot.id,
            attempt,
            &self.project.cancellation,
        )
        .map_err(|_| JobError::ArtifactUnavailable)?;
        if recovered.is_none_or(|recovered| {
            &recovered.candidate != candidate
                || attempt
                    .preparation
                    .is_some_and(|value| Some(value) != recovered.preparation)
        }) {
            return Err(JobError::ArtifactUnavailable);
        }
        if self.project.cancellation.is_cancelled() {
            return Err(JobError::ProjectRequired);
        }
        let candidate = candidate.clone();
        Ok((job, candidate))
    }
}

impl Jobs {
    fn active_direction(
        &self,
        project: &Project,
        direction: &DrawnDirection,
        matches_job: impl Fn(Uuid, &ActiveEntry) -> bool,
    ) -> bool {
        self.active
            .entries
            .lock()
            .unwrap()
            .iter()
            .any(|(&id, entry)| {
                entry.scope.0 == project.id
                    && entry.scope.1 == project.folder
                    && entry.direction.as_ref() == Some(direction)
                    && matches_job(id, entry)
            })
    }

    fn waiting_direction(
        &self,
        project: &Project,
        direction: &DrawnDirection,
        matches_job: impl Fn(&GenerationJob) -> bool,
    ) -> Result<bool, JobError> {
        Ok(self.journal.list(project)?.jobs.iter().any(|job| {
            matches_job(job)
                && job.request.drawn_direction().as_ref() == Some(direction)
                && job.view().can_cancel
        }))
    }

    /// The FIFO's active entries still identify redraws if journal rows are
    /// unreadable. The approval lock excludes new enqueues of a direction.
    pub(crate) fn draws_direction(
        &self,
        project: &OwnedProject,
        direction: &DrawnDirection,
        own_job_id: Uuid,
    ) -> Result<bool, JobError> {
        if self.active_direction(&project.project, direction, |id, entry| {
            id != own_job_id || entry.retrying
        }) {
            return Ok(true);
        }
        self.waiting_direction(&project.project, direction, |job| job.id != own_job_id)
    }

    /// Fails only when the worker cannot start. The journal reports its own
    /// faults on use.
    pub fn new(path: &Path) -> Result<Self, JobError> {
        let journal = Arc::new(JobJournal::new(path));
        let (dispatch, queued) = mpsc::channel::<QueuedJob>();
        let worker_journal = journal.clone();
        let active = Arc::new(ActiveJobs::default());
        let worker_active = active.clone();
        let gate = Arc::new(UsageLimitGate::new(journal.clone()));
        let worker_gate = gate.clone();
        std::thread::Builder::new()
            .name("generation-jobs".into())
            .spawn(move || {
                for queued in queued {
                    let job_id = queued.job.id;
                    let project = queued.project.clone();
                    let project_id = project.project.id;
                    let scope = project_scope(&project.project);
                    let failed = worker_active.failures.lock().unwrap().contains_key(&job_id);
                    let result = if failed { Ok(()) } else if let Some(retry) = queued.retry {
                        Self::run_retry(
                            &worker_journal,
                            &worker_gate,
                            queued.project,
                            retry,
                            queued.provider.as_ref(),
                            &queued.cancellation,
                        )
                    } else {
                        Self::run(
                            &worker_journal,
                            &worker_gate,
                            queued.project,
                            queued.job,
                            queued.provider.as_ref(),
                            &queued.cancellation,
                        )
                    };
                    if let Err(failure) = result {
                        tracing::error!(%job_id, slot_id = ?failure.slot_id, attempt_id = ?failure.attempt_id, error = %failure.error, "Generation Job persistence failed");
                        worker_active.failures.lock().unwrap().insert(job_id, JobFailure { scope: scope.clone(), failure });
                        if let Err(error) = Self::settle(&worker_journal, &project, job_id) {
                            tracing::warn!(%job_id, %error, "Generation Job snapshot could not be saved");
                        }
                    }
                    let mut entries = worker_active.entries.lock().unwrap();
                    if let Some(entry) = entries.get_mut(&job_id) {
                        if entry.cancel_requested
                            && let Err(error) = (|| {
                                if let Some(mut saved) = worker_journal.find_job(&project.project, job_id)? {
                                    let before = saved.clone();
                                    recovery::cancel_waiting(&mut saved);
                                    if before != saved || worker_journal.unsaved(&project.project, job_id).is_some() {
                                        worker_journal.save(&project.project, &saved)?;
                                    }
                                }
                                Ok::<(), JobError>(())
                            })()
                        {
                            tracing::error!(%job_id, %error, "Generation Job cancellation persistence failed");
                            worker_active.failures.lock().unwrap().entry(job_id).or_insert(JobFailure { scope: scope.clone(), failure: error.into() });
                        }
                        entry.queued -= 1;
                        if entry.queued == 0 {
                            let finish_close = entry.finish_close;
                            entries.remove(&job_id);
                            if finish_close
                                && !entries.values().any(|other| other.scope == scope)
                                && worker_active.finish_close(&worker_journal, &project.project)
                            {
                                tracing::error!(%project_id, "Timed-out Project closed with unsaved jobs; recovery required");
                            }
                        }
                    }
                    drop(project);
                    worker_active.drained.notify_all();
                }
            })
            .map_err(|_| JobError::JournalUnavailable)?;
        Ok(Self {
            journal,
            gate,
            dispatch,
            active,
        })
    }

    /// Include the FIFO owner's queued retry and cancellation state in the
    /// existing journal projection; the renderer must not infer queue state.
    pub fn view(&self, job: &GenerationJob) -> GenerationJobView {
        let mut view = job.view();
        let active = if let Some(entry) = self.active.entries.lock().unwrap().get(&job.id) {
            view.can_cancel = true;
            view.cancel_requested = entry.cancellation.is_cancelled();
            true
        } else {
            false
        };
        let failure = self
            .active
            .failures
            .lock()
            .unwrap()
            .get(&job.id)
            .map(|failed| failed.failure);
        view.persistence_failure = failure.or_else(|| {
            self.journal
                .unsaved_for_job(job.request.project_id, job.id)
                .map(|(slot_id, attempt_id)| PersistenceFailure {
                    error: JobError::JournalUnavailable,
                    slot_id: Some(slot_id),
                    attempt_id: Some(attempt_id),
                    retrying: true,
                })
        });
        if view.persistence_failure.is_some() {
            view.can_cancel = true;
            for slot in &mut view.slots {
                slot.retry_eligible = false;
            }
        } else if !active {
            view.paused = view
                .slots
                .iter()
                .any(|slot| slot.status == SlotStatus::Waiting);
        }
        view
    }

    /// Local work never depends on the journal: when recovery fails the
    /// Project still opens and the next job operation tries again.
    pub fn open_project(
        &self,
        projects: &mut Projects,
        folder: &Path,
    ) -> Result<Project, ProjectError> {
        let project = projects.open(folder)?;
        if let Err(error) = self.reconcile(projects) {
            tracing::warn!(project_id = %project.id, %error, "Project opened without job recovery");
        }
        Ok(project)
    }

    /// How long a session close waits for owned work. It must exceed the
    /// provider cleanup budget (grace, interrupt, shutdown: 15 s) and stay
    /// below the Electron main worker shutdown timeout (20 s).
    pub const CLOSE_DRAIN_TIMEOUT: Duration = Duration::from_secs(18);

    /// Preserve the close outcome across the native and IPC boundaries.
    pub fn close_project_session(
        &self,
        projects: &mut Projects,
        timeout: Duration,
    ) -> Result<(), ProjectError> {
        match self.close_project(projects, timeout) {
            Ok(true) => Ok(()),
            Ok(false) => Err(ProjectError::JobDrainTimeout),
            Err(_) => Err(ProjectError::JobCloseFailed),
        }
    }

    /// Recover once per acquired Project session, before any new submission.
    pub fn reconcile(&self, projects: &Projects) -> Result<(), JobError> {
        let project = projects.lease().ok_or(JobError::ProjectRequired)?;
        self.reconcile_owned(&project)
    }

    fn reconcile_owned(&self, project: &OwnedProject) -> Result<(), JobError> {
        let mut recovered = project.recovered_jobs.lock().unwrap();
        if !*recovered {
            self.journal.forget(&project.project);
            let recovered_ids = recovery::reconcile(&self.journal, &project.project)?;
            let mut failures = self.active.failures.lock().unwrap();
            for id in recovered_ids {
                failures.remove(&id);
            }
            *recovered = true;
        }
        Ok(())
    }

    pub fn cancel(
        &self,
        projects: &Projects,
        project_id: Uuid,
        job_id: Uuid,
    ) -> Result<GenerationJob, JobError> {
        self.prepare_project_jobs(projects, project_id)?
            .cancel(job_id)
    }

    /// Close the Project session immediately to future submissions, then drain
    /// queued and active work before releasing its final ownership lease. An
    /// unusable journal alone does not fail the close; work of this session
    /// that could not be saved does.
    pub fn close_project(
        &self,
        projects: &mut Projects,
        timeout: Duration,
    ) -> Result<bool, JobError> {
        let Some(project) = projects.lease() else {
            return Ok(true);
        };
        project.cancel();
        let result = (|| {
            self.reconcile(projects)?;
            let entries = self.active.entries.lock().unwrap();
            for mut job in self.journal.list(&project.project)?.jobs {
                if !entries.contains_key(&job.id) {
                    let before = job.clone();
                    recovery::reconcile_job(&mut job, &project.project, false, false)?;
                    if before != job {
                        self.journal.save(&project.project, &job)?;
                    }
                    self.active.failures.lock().unwrap().remove(&job.id);
                }
            }
            Ok(())
        })();
        let id = project.project.id;
        projects.close();
        let drained = self.drain_project(id, timeout, Some(&project.project.folder));
        let unsaved = drained && self.active.finish_close(&self.journal, &project.project);
        match result {
            Err(JobError::JournalUnavailable) if !unsaved => {
                tracing::warn!(project_id = %id, "Project closed without a usable job journal");
            }
            result => result?,
        }
        if unsaved {
            return Err(JobError::JournalUnavailable);
        }
        Ok(drained)
    }

    /// Application shutdown waits for owned generation work to relinquish
    /// its leases. No new requests may start after the project token is closed.
    pub fn wait_for_project(&self, project_id: Uuid, timeout: Duration) -> bool {
        self.drain_project(project_id, timeout, None)
    }

    fn drain_project(&self, project_id: Uuid, timeout: Duration, closing: Option<&Path>) -> bool {
        let belongs = |entry: &ActiveEntry| {
            entry.scope.0 == project_id && closing.is_none_or(|folder| folder == entry.scope.1)
        };
        let entries = self.active.entries.lock().unwrap();
        let (mut entries, _) = self
            .active
            .drained
            .wait_timeout_while(entries, timeout, |entries| entries.values().any(belongs))
            .unwrap();
        // Hand off cleanup under the same lock as the last worker removal.
        // A plain wait never relinquishes a still-open Project's journal.
        let mut drained = true;
        for entry in entries.values_mut().filter(|entry| belongs(entry)) {
            entry.finish_close |= closing.is_some();
            drained = false;
        }
        drained
    }
    pub(crate) fn diagnose_usage_limit(
        &self,
        account: Option<&AccountScope>,
        reading: Option<RateLimitReading>,
    ) -> Result<(), JobError> {
        self.gate.diagnose(account, reading)
    }

    /// An unreadable journal is an error, not a usage limit.
    pub fn usage_limit(&self) -> Result<UsageLimitStatus, JobError> {
        self.gate.status()
    }

    /// Retry and every new Job must use this check before enqueueing.
    pub fn ensure_submission_allowed(&self) -> Result<(), JobError> {
        self.gate.ensure_allowed(None)
    }

    pub fn recheck_usage_limit(
        &self,
        provider: &dyn GenerationProvider,
    ) -> Result<UsageLimitStatus, JobError> {
        self.gate.recheck(provider)
    }

    pub fn continue_after_limit(
        &self,
        projects: &Projects,
        project_id: Uuid,
        provider: Arc<dyn GenerationProvider>,
    ) -> Result<UsageLimitStatus, JobError> {
        self.prepare_project_jobs(projects, project_id)?
            .continue_after_limit(provider)
    }

    pub fn list(&self, projects: &Projects) -> Result<Vec<GenerationJob>, JobError> {
        match self.lease_current_jobs(projects) {
            Some(project) => project.list(),
            None => Ok(Vec::new()),
        }
    }

    fn list_owned(&self, project: &OwnedProject) -> Result<Vec<GenerationJob>, JobError> {
        self.reconcile_owned(project)?;
        Ok(self.journal.list(&project.project)?.jobs)
    }

    /// Closing depends on the open session and job state, even when portable
    /// Project files or the journal can no longer be read.
    pub fn quit_impact(&self, projects: &Projects) -> QuitImpact {
        ProjectJobs::quit_impact(self.lease_current_jobs(projects))
    }

    pub fn lease_current_jobs(&self, projects: &Projects) -> Option<ProjectJobs<'_>> {
        projects.lease().map(|project| ProjectJobs {
            jobs: self,
            project,
        })
    }

    /// List for a caller that names the Project it expects to be open.
    pub fn list_project(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<Vec<GenerationJob>, JobError> {
        self.prepare_project_jobs(projects, project_id)?.list()
    }

    /// Validate and lease the open Project before operating on its jobs.
    pub fn prepare_project_jobs(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<ProjectJobs<'_>, JobError> {
        let project = projects
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .ok_or(JobError::ProjectRequired)?;
        Ok(ProjectJobs {
            jobs: self,
            project,
        })
    }

    pub fn journal_status(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<JournalStatus, JobError> {
        self.prepare_journal(projects, project_id)?.status()
    }

    /// Keep a damaged journal under a new name and continue with an empty one.
    pub fn set_journal_aside(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<JournalSetAside, JobError> {
        self.prepare_journal(projects, project_id)?.set_aside()
    }

    /// Validate and lease the open Project before touching the journal file.
    pub fn prepare_journal(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<ProjectJournal<'_>, JobError> {
        let project = projects
            .lease()
            .filter(|owned| owned.project.id == project_id)
            .ok_or(JobError::ProjectRequired)?;
        Ok(ProjectJournal {
            jobs: self,
            project,
        })
    }

    pub fn preview(
        &self,
        projects: &Projects,
        project_id: &str,
        job_id: &str,
        result_id: &str,
    ) -> Result<Vec<u8>, JobError> {
        self.prepare_preview(projects, project_id, job_id, result_id)?
            .run()
    }

    pub fn prepare_preview(
        &self,
        projects: &Projects,
        project_id: &str,
        job_id: &str,
        result_id: &str,
    ) -> Result<CandidatePreview, JobError> {
        let project = projects
            .lease()
            .filter(|owned| owned.project.id.to_string() == project_id)
            .ok_or(JobError::ProjectRequired)?;
        Ok(CandidatePreview {
            project,
            journal: self.journal.clone(),
            job_id: job_id.parse().map_err(|_| JobError::InvalidRequest)?,
            result_id: result_id.parse().map_err(|_| JobError::InvalidRequest)?,
        })
    }

    pub fn start(
        &self,
        projects: &Projects,
        input: StartJob,
        provider: Arc<dyn GenerationProvider>,
    ) -> Result<GenerationJob, JobError> {
        self.start_with_provider(projects, input, || Ok(provider))
    }

    pub fn start_with_provider(
        &self,
        projects: &Projects,
        input: StartJob,
        provider: impl FnOnce() -> Result<Arc<dyn GenerationProvider>, JobError>,
    ) -> Result<GenerationJob, JobError> {
        self.prepare_project_jobs(projects, input.project_id)?
            .start(input, provider)
    }

    fn enqueue(
        &self,
        entries: &mut HashMap<Uuid, ActiveEntry>,
        project: Arc<OwnedProject>,
        job: GenerationJob,
        provider: Arc<dyn GenerationProvider>,
        retry: Option<RetrySlot>,
    ) -> Result<(), JobError> {
        let job_id = job.id;
        let entry = entries.entry(job_id).or_insert_with(|| ActiveEntry {
            scope: project_scope(&project.project),
            cancellation: project.cancellation.child_token(),
            cancel_requested: false,
            queued: 0,
            finish_close: false,
            direction: job.request.drawn_direction(),
            ui_kit_target: job
                .request
                .targeted_ui_kit()
                .map(|intent| (intent.kit_id, intent.piece)),
            request_id: job.request.request_id,
            retrying: false,
        });
        let cancellation = entry.cancellation.clone();
        let was_retrying = entry.retrying;
        entry.retrying |= retry.is_some();
        entry.queued += 1;
        if self
            .dispatch
            .send(QueuedJob {
                project,
                job,
                provider,
                cancellation,
                retry,
            })
            .is_err()
        {
            entry.retrying = was_retrying;
            entry.queued -= 1;
            if entry.queued == 0 {
                entries.remove(&job_id);
            }
            return Err(JobError::JournalUnavailable);
        }
        Ok(())
    }

    fn run(
        journal: &JobJournal,
        gate: &UsageLimitGate,
        project: Arc<OwnedProject>,
        job: GenerationJob,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> Result<(), PersistenceFailure> {
        // A continuation can enqueue an already pending Job. The durable
        // snapshot, not its older queued copy, decides which slots remain.
        let mut job = journal
            .find_request(&project.project, job.request.request_id)?
            .ok_or(JobError::JournalUnavailable)?;
        for index in 0..job.slots.len() {
            if cancellation.is_cancelled() {
                recovery::stop_waiting(&mut job, &project);
                journal.save(&project.project, &job)?;
                break;
            }
            if job.slots[index].status() != SlotStatus::Waiting {
                continue;
            }
            if journal.has_unsaved() || !gate.can_submit(provider, cancellation) {
                break;
            }
            if !job.request.is_reskin() && job.request.sent_pictures() > provider.reference_limit()
            {
                break;
            }
            if !provider.accepts_submissions() {
                // Never sent, so not a failure; never resend it on its own.
                recovery::stop_waiting(&mut job, &project);
                journal.save(&project.project, &job)?;
                break;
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
            if job.slots[index].status() == SlotStatus::Waiting {
                break;
            }
        }
        Ok(())
    }

    /// Nothing may be submitted before the last snapshot is durable. False means
    /// that the Project closed first. Every job shares this journal, so blocking
    /// the FIFO worker holds back nothing that could run.
    fn settle(
        journal: &JobJournal,
        project: &OwnedProject,
        job_id: Uuid,
    ) -> Result<bool, JobError> {
        loop {
            if journal.flush(&project.project, job_id)? {
                return Ok(true);
            }
            if project.cancellation.is_cancelled() {
                return Ok(false);
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    }

    fn run_slot(
        journal: &JobJournal,
        gate: &UsageLimitGate,
        owned: &OwnedProject,
        job: &mut GenerationJob,
        index: usize,
        provider: &dyn GenerationProvider,
        cancellation: &CancellationToken,
    ) -> Result<(), PersistenceFailure> {
        let project = &owned.project;
        if cancellation.is_cancelled() {
            recovery::stop_waiting(job, owned);
            return Ok(journal.save(project, job)?);
        }
        let attempt_id = Uuid::new_v4();
        let slot_id = job.slots[index].id;
        let result = (|| -> Result<(), JobError> {
            let reference_limit_exceeded =
                job.request.is_reskin() && job.request.sent_pictures() > provider.reference_limit();
            job.slots[index].attempts.push(GenerationAttempt {
                id: attempt_id,
                thread_id: None,
                turn_id: None,
                tool_id: None,
                candidate: None,
                terminal: reference_limit_exceeded
                    .then_some(TerminalOutcome::ReferenceLimitExceeded),
                artifact_invalid: false,
                preparation: None,
                cleanup_reason: None,
                started_at: unix_millis(),
            });
            // Persist the intent before the provider can receive a request.
            journal.save(project, job)?;
            if reference_limit_exceeded {
                return Ok(());
            }
            let source_is_usable = match job.check_edit_source(owned) {
                Ok(()) => true,
                Err(JobError::InvalidRequest | JobError::TilesetEditUnavailable) => false,
                Err(error) => {
                    // Nothing was submitted, so the Slot keeps no Attempt.
                    job.slots[index].attempts.pop();
                    journal.save(project, job)?;
                    return Err(error);
                }
            };
            let ResolvedInputs {
                reference,
                references,
                step,
                vfx,
            } = match job.resolve_inputs(project, cancellation) {
                _ if cancellation.is_cancelled() => {
                    job.slots[index].attempts.pop();
                    recovery::stop_waiting(job, owned);
                    return journal.save(project, job);
                }
                Ok(inputs) if source_is_usable => inputs,
                _ => {
                    let attempt = job.slots[index].attempts.last_mut().unwrap();
                    attempt.artifact_invalid = true;
                    attempt.terminal = Some(TerminalOutcome::Failed);
                    return journal.save(project, job);
                }
            };
            let request = AttemptRequest {
                job_id: job.id,
                slot_id,
                attempt_id,
                prompt: job.request.prompt.clone(),
                motion: job.request.motion.clone(),
                tileset: job.request.tileset.as_ref().map(|intent| TilesetAttempt {
                    intent: intent.clone(),
                    ordinal: job.slots[index].ordinal,
                    guide: intent.guide(),
                }),
                ui_kit: job.request.ui_kit.clone(),
                vfx,
                view: job.request.view.clone(),
                candidate_count: job.request.candidate_count,
                settings: job.request.settings,
                reference,
                references,
                step,
                art_direction: job.art_direction.clone(),
                edit: job.request.edit_revision_id.is_some(),
                cancellation: cancellation.clone(),
            };
            let mut artifact_root = None;
            let mut binary_version = String::new();
            let mut persistence_failed = None;
            let mut submitted = false;
            tracing::info!(job_id = %job.id, %slot_id, %attempt_id, "Generation Attempt intent persisted");
            if cancellation.is_cancelled() {
                job.slots[index].attempts.pop();
                recovery::stop_waiting(job, owned);
                return journal.save(project, job);
            }
            let account = provider.rate_limit_account();
            let terminal = provider.generate(&request, &mut |event| {
                if matches!(event, ProviderEvent::BeforeSubmission) {
                    let allowed = !journal.has_unsaved() && gate.ensure_allowed(Some(provider)).is_ok();
                    submitted |= allowed;
                    return allowed;
                }
                if let ProviderEvent::RateLimits(reading) = event {
                    if gate.observe(account.as_ref(), reading, provider.rate_limit_scope()).is_err() {
                        if !submitted {
                            persistence_failed = Some(JobError::JournalUnavailable);
                        }
                        return false;
                    }
                    return gate.ensure_allowed(Some(provider)).is_ok();
                }
                if persistence_failed.is_some() {
                    return false;
                }
                let attempt = job.slots[index].attempts.last_mut().unwrap();
                match event {
                    ProviderEvent::CleanupStarted(reason) => {
                        attempt.cleanup_reason = Some(reason);
                        tracing::info!(job_id = %job.id, %slot_id, %attempt_id, ?reason, "Generation Attempt cleanup started");
                    }
                    ProviderEvent::Bound {
                        thread_id,
                        turn_id,
                        artifact_root: root,
                        binary_version: version,
                    } if attempt.thread_id.is_none() => {
                        submitted = true;
                        attempt.thread_id = Some(thread_id);
                        attempt.turn_id = Some(turn_id);
                        artifact_root = Some(root);
                        binary_version = version;
                    }
                    ProviderEvent::ImageStarted {
                        thread_id,
                        turn_id,
                        tool_id,
                    } if attempt.thread_id.as_ref() == Some(&thread_id)
                        && attempt.turn_id.as_ref() == Some(&turn_id)
                        && attempt.tool_id.is_none() =>
                    {
                        attempt.tool_id = Some(tool_id);
                    }
                    ProviderEvent::ImageCompleted {
                        thread_id,
                        turn_id,
                        tool_id,
                        path,
                        observed_input_images,
                    } if attempt.thread_id.as_ref() == Some(&thread_id)
                        && attempt.turn_id.as_ref() == Some(&turn_id)
                        && attempt.tool_id.as_ref() == Some(&tool_id)
                        && attempt.candidate.is_none() =>
                    {
                        if let Some(root) = &artifact_root {
                            match request.publish_candidate(
                                &project.folder,
                                root,
                                &path,
                                attempt,
                                &binary_version,
                                observed_input_images,
                            ) {
                                Ok((candidate, preparation)) => {
                                    attempt.candidate = Some(candidate);
                                    attempt.preparation = preparation;
                                    attempt.artifact_invalid = false;
                                }
                                Err(crate::projects::ProjectError::WriteFailed) => {
                                    persistence_failed = Some(JobError::ArtifactUnavailable);
                                }
                                Err(_) => {
                                    attempt.artifact_invalid = true;
                                }
                            }
                        }
                    }
                    _ => return false,
                }
                let verified = attempt.candidate.is_some();
                if submitted {
                    let _ = journal.save_or_keep(project, job, (slot_id, attempt_id));
                } else if journal.save(project, job).is_err() {
                    persistence_failed = Some(JobError::JournalUnavailable);
                    return false;
                }
                verified
            });
            if !submitted && let Some(error) = persistence_failed {
                return Err(error);
            }
            if !submitted && terminal != TerminalOutcome::ReferenceLimitExceeded {
                job.slots[index].attempts.pop();
                if cancellation.is_cancelled() || !provider.accepts_submissions() {
                    recovery::stop_waiting(job, owned);
                }
                journal.save(project, job)?;
                tracing::info!(job_id = %job.id, %slot_id, %attempt_id, ?terminal, "Generation Attempt ended before submission");
                return Ok(());
            }
            if terminal == TerminalOutcome::UsageLimit
                && let Err(error) = gate.terminal_limit(account.as_ref())
            {
                tracing::warn!(job_id = %job.id, %slot_id, %attempt_id, %error, "Generation Attempt usage limit could not be saved");
            }
            let attempt = job.slots[index].attempts.last_mut().unwrap();
            attempt.terminal = Some(terminal);
            if terminal == TerminalOutcome::Cancelled && attempt.cleanup_reason.is_none() {
                attempt.cleanup_reason = Some(CleanupReason::Cancellation);
            }
            let candidate = attempt.candidate.clone();
            // Publish terminal evidence in the portable record first. The journal
            // is reconciled from that record if the worker exits between writes.
            if let Some(candidate) = &candidate {
                project_files::finish_candidate(&project.folder, candidate, attempt_id, terminal)
                    .map_err(|_| JobError::ArtifactUnavailable)?;
            }
            let saved = journal.save_or_keep(project, job, (slot_id, attempt_id));
            if let Some(error) = persistence_failed {
                return Err(error);
            }
            saved?;
            tracing::info!(job_id = %job.id, %slot_id, %attempt_id, ?terminal, "Generation Attempt finished");
            Ok(())
        })();
        result.map_err(|error| PersistenceFailure {
            error,
            slot_id: Some(slot_id),
            attempt_id: Some(attempt_id),
            retrying: false,
        })
    }
}
