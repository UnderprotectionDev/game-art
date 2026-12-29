//! The clips of one character by action and facing, read from the project's own
//! records, and the review of each one.

use super::{
    CharacterPalette, Facing, ProjectCharacters, ViewAnswers, ViewError, ViewPlan, ViewRejection,
    views::{Character, character},
};
use crate::{
    animations::{
        ClipPlays, ClipPreset, Motion,
        clip_editor::{
            ActiveClipRevision, ApproveAs, ApproveClipInput, Catalog, ClipDirection, ClipDocument,
            ClipError, ClipTarget,
        },
    },
    generation::{ResolvedReference, RevisionReference, TargetSize},
    jobs::{DrawnDirection, GenerationJob, JobError, Jobs},
    projects::OwnedProject,
    storage::project_files::{self, ClipCandidate, RecordLookup, ViewSet},
    styles::Palette,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    path::Path,
};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ClipDirectionError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The character has no approved image in the project")]
    CharacterNotFound,
    #[error("Clips need a square pixel art character of at most 128 pixels and 256 colors")]
    CharacterUnsupported,
    #[error("Could not read the clip or its record")]
    ClipUnavailable,
    #[error("A frame of this clip has no picture yet")]
    ClipUnfinished,
    #[error("The working edit of this clip can't be read")]
    EditUnreadable,
    /// Another version was reviewed, the clip was rejected, or a newer one of
    /// the same direction takes its place.
    #[error("The clip changed; review it again")]
    ClipChanged,
    /// The direction's approved view, its plan or the character's palette is no
    /// longer the one this clip was made from.
    #[error("The clip was made from another view, camera, equipment or palette")]
    ClipOutdated,
    #[error("The direction is being made again")]
    ClipBeingMade,
    /// Only the colors of a clip that waits for review or is approved match.
    #[error("The direction has no clip to match")]
    ClipMissing,
    #[error("Every review question needs an answer")]
    ReviewIncomplete,
    #[error("The clip is already approved")]
    AlreadyApproved,
    #[error("This action was already saved with different settings")]
    ActionConflict,
    #[error("The disk is full")]
    DiskFull,
    #[error("Could not save the change")]
    WriteFailed,
}

impl From<ViewError> for ClipDirectionError {
    fn from(error: ViewError) -> Self {
        match error {
            ViewError::ProjectRequired => Self::ProjectRequired,
            ViewError::CharacterNotFound => Self::CharacterNotFound,
            ViewError::CharacterUnsupported => Self::CharacterUnsupported,
            _ => Self::ClipUnavailable,
        }
    }
}

impl From<ClipError> for ClipDirectionError {
    fn from(error: ClipError) -> Self {
        match error {
            ClipError::ProjectRequired => Self::ProjectRequired,
            ClipError::ClipUnfinished => Self::ClipUnfinished,
            ClipError::EditUnreadable => Self::EditUnreadable,
            ClipError::EditStale => Self::ClipChanged,
            ClipError::DiskFull => Self::DiskFull,
            ClipError::WriteFailed => Self::WriteFailed,
            _ => Self::ClipUnavailable,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApproveDirectionClipInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    /// Of the opened clip the user reviewed.
    pub version: u32,
    pub answers: ViewAnswers,
    /// The same ID returns what an earlier attempt already saved.
    pub operation_id: Uuid,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RejectDirectionClipInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    pub rejection: ViewRejection,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApprovedClip {
    pub asset_id: Uuid,
    pub revision: ActiveClipRevision,
    pub ground_y: i32,
}

/// The clip a direction was drawn again after.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReplacedClip {
    pub result_id: Uuid,
    /// What the reason speaks of.
    pub plan: ViewPlan,
    /// `None` when the clip was set aside outside the direction review.
    pub rejection: Option<ViewRejection>,
}

/// The newest generated clip of a direction while it is not approved.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum PendingClip {
    InReview {
        job_id: Uuid,
        result_id: Uuid,
        plan: ViewPlan,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        replaces: Option<ReplacedClip>,
    },
    Rejected {
        job_id: Uuid,
        result_id: Uuid,
        /// What the reason speaks of.
        plan: ViewPlan,
        /// `None` when the clip was set aside outside the direction review.
        rejection: Option<ViewRejection>,
    },
}

/// A redraw of an approved direction has both parts.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DirectionClip {
    pub facing: Facing,
    pub approved: Option<ApprovedClip>,
    pub pending: Option<PendingClip>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipRequest {
    pub preset: ClipPreset,
    pub frames: u8,
    pub plays: ClipPlays,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ActionClips {
    pub action: String,
    /// How the newest clip was asked for; `None` when its record is gone.
    pub request: Option<ClipRequest>,
    /// What the next clip must follow: the plan of the approved views, or the
    /// newest clip's while no approved view fits the character.
    pub plan: ViewPlan,
    pub target_size: TargetSize,
    pub palette: Option<CharacterPalette>,
    /// The ground line of the direction approved first.
    pub ground_y: Option<i32>,
    /// In the order of the compass. A facing without a clip is left out.
    pub clips: Vec<DirectionClip>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterClips {
    pub character_asset_id: Uuid,
    pub actions: Vec<ActionClips>,
    /// The project's clip Assets left out because a Revision can't be read.
    pub damaged: u32,
}

/// Every clip of one character, oldest first, with the approved ones.
pub(super) struct ClipSet {
    pub(super) candidates: Vec<ClipCandidate>,
    pub(super) catalog: Catalog,
    pub(super) set_aside: HashMap<Uuid, Option<ViewRejection>>,
}

impl ClipSet {
    pub(super) fn read(
        records: &RecordLookup<'_>,
        project: &OwnedProject,
        character_asset_id: Uuid,
    ) -> Result<Self, ClipDirectionError> {
        let folder = &project.project.folder;
        let set_aside = project_files::set_aside_notes(folder)
            .map_err(|_| ClipDirectionError::ClipUnavailable)?;
        let mut candidates =
            project_files::clip_candidates(records, character_asset_id, &project.cancellation)
                .map_err(|_| ClipDirectionError::ClipUnavailable)?;
        // Rejecting a color match brings back the clip it was made from.
        candidates.retain(|clip| !clip.matched || !set_aside.contains_key(&clip.result_id));
        Ok(Self {
            candidates,
            catalog: Catalog::read(folder)?,
            set_aside,
        })
    }

    fn newest(&self, direction: &ClipDirection) -> Option<&ClipCandidate> {
        self.candidates
            .iter()
            .rfind(|candidate| candidate.direction.same_place(direction))
    }

    /// The newest clip unless it is decided by an approval.
    pub(super) fn pending(&self, direction: &ClipDirection) -> Option<&ClipCandidate> {
        self.newest(direction).filter(|candidate| {
            let target = ClipTarget::Candidate {
                job_id: candidate.job_id,
                result_id: candidate.result_id,
            };
            matches!(self.catalog.find(target), Ok(None))
        })
    }
}

fn view_set(
    character: &Character,
    records: &RecordLookup<'_>,
    project: &OwnedProject,
) -> Result<ViewSet, ClipDirectionError> {
    character
        .view_set(records, project)
        .map_err(|_| ClipDirectionError::ClipUnavailable)
}

/// A clip is drawn from the approved view of its own facing, with the camera,
/// equipment and palette the character has now.
pub(super) fn check_source(
    project: &OwnedProject,
    records: &RecordLookup<'_>,
    direction: &ClipDirection,
    reference_revision_id: Option<Uuid>,
    palette: Option<&Palette>,
) -> Result<(), ClipDirectionError> {
    let view = &direction.view;
    let character = character(project, view.character_asset_id)?;
    let own_look = character.matches(
        project,
        character.look.size,
        palette,
        character.stored.reference.identity.revision_id,
    );
    let drawn_from_view = view_set(&character, records, project)?
        .approved
        .iter()
        .any(|approved| {
            approved.view.facing == view.facing
                && approved.view.plan == view.plan
                && Some(approved.revision.revision_id) == reference_revision_id
        });
    if own_look && drawn_from_view {
        Ok(())
    } else {
        Err(ClipDirectionError::ClipOutdated)
    }
}

/// For a new request and a retry. A finished clip is decided before another is
/// drawn; an approved one can be drawn again.
pub(crate) fn check_clip_request(
    project: &OwnedProject,
    job: &GenerationJob,
) -> Result<(), JobError> {
    let Some(direction) = job.request.motion.as_ref().and_then(Motion::clip_direction) else {
        return Ok(());
    };
    let refused = |error| match error {
        ClipDirectionError::ClipUnavailable => JobError::ArtifactUnavailable,
        _ => JobError::InvalidRequest,
    };
    let records = RecordLookup::disk(&project.project.folder);
    let palette = job
        .art_direction
        .as_ref()
        .and_then(|direction| direction.palette.as_ref());
    check_source(
        project,
        &records,
        &direction,
        job.request.reference_revision_id,
        palette,
    )
    .map_err(refused)?;
    let set =
        ClipSet::read(&records, project, direction.view.character_asset_id).map_err(refused)?;
    // No clip could be approved next to a damaged one of the same direction.
    set.catalog
        .direction(&direction)
        .map_err(|_| JobError::ArtifactUnavailable)?;
    if set
        .pending(&direction)
        .is_some_and(|clip| clip.completed && !set.set_aside.contains_key(&clip.result_id))
    {
        return Err(JobError::InvalidRequest);
    }
    Ok(())
}

/// The frame a request takes its step from. Read again before each Attempt.
pub(crate) fn resolve_step(
    folder: &Path,
    motion: Option<&Motion>,
) -> Result<Option<ResolvedReference>, ClipDirectionError> {
    let Some((step, direction)) =
        motion.and_then(|motion| motion.step().zip(motion.clip_direction()))
    else {
        return Ok(None);
    };
    let catalog = Catalog::read(folder)?;
    let revision = catalog
        .clips
        .iter()
        .filter(|clip| clip.asset_id == step.asset_id)
        .flat_map(|clip| clip.revisions())
        .find(|revision| revision.revision_id == step.revision_id)
        .filter(|revision| {
            revision.direction.as_ref().is_some_and(|other| {
                other.action == direction.action
                    && other.view.character_asset_id == direction.view.character_asset_id
                    && other.view.facing != direction.view.facing
            })
        })
        .ok_or(ClipDirectionError::ClipChanged)?;
    let pose = revision
        .state
        .visible()
        .nth(usize::from(step.frame) - 1)
        .ok_or(ClipDirectionError::ClipChanged)?
        .pose;
    let bytes = project_files::read_revision_pictures(folder, revision)
        .map_err(|_| ClipDirectionError::ClipUnavailable)?[pose]
        .take()
        .ok_or(ClipDirectionError::ClipUnavailable)?;
    // A color match keeps its pictures apart from the clip it was made from.
    let mut drawn = revision.origin;
    let mut read = HashSet::new();
    while let Some(matched) = project_files::read_clip_match(folder, drawn.job_id, drawn.result_id)
        .map_err(|_| ClipDirectionError::ClipUnavailable)?
    {
        if !read.insert(drawn.result_id) {
            return Err(ClipDirectionError::ClipUnavailable);
        }
        drawn.result_id = matched.recipe.source_result_id;
    }
    let source = RecordLookup::disk(folder)
        .picture_identity(drawn.result_id)
        .map_err(|_| ClipDirectionError::ClipUnavailable)?;
    Ok(Some(ResolvedReference {
        identity: RevisionReference {
            asset_id: revision.asset_id,
            revision_id: revision.revision_id,
            source_id: source.source_id,
            sha256: project_files::png_hash(&bytes),
        },
        bytes,
    }))
}

pub(super) struct StoredClip {
    pub(super) motion: Motion,
    pub(super) direction: ClipDirection,
    pub(super) reference_revision_id: Uuid,
    pub(super) palette: Option<Palette>,
}

impl ProjectCharacters {
    /// Read from the project's own records, so it needs neither the job journal
    /// nor a connection.
    pub fn clips(self, asset_id: Uuid) -> Result<CharacterClips, ClipDirectionError> {
        let project_id = self.project.project.id;
        self.clip_work(|| self.read_clips(asset_id)).inspect_err(
            |error| tracing::warn!(%project_id, %asset_id, ?error, "Character clips failed"),
        )
    }

    pub(super) fn clip_work<T>(
        &self,
        work: impl FnOnce() -> Result<T, ClipDirectionError>,
    ) -> Result<T, ClipDirectionError> {
        let closed = || self.project.cancellation.is_cancelled();
        if closed() {
            return Err(ClipDirectionError::ProjectRequired);
        }
        work().map_err(|error| {
            if closed() {
                ClipDirectionError::ProjectRequired
            } else {
                error
            }
        })
    }

    fn read_clips(&self, asset_id: Uuid) -> Result<CharacterClips, ClipDirectionError> {
        let project = &self.project;
        let records = RecordLookup::disk(&project.project.folder);
        let character = character(project, asset_id)?;
        let view_plan = view_set(&character, &records, project)?
            .approved
            .first()
            .map(|approved| approved.view.plan.clone());
        let set = ClipSet::read(&records, project, asset_id)?;

        // The newest clip of an action comes last and gives its plan.
        let approved = set
            .catalog
            .clips
            .iter()
            .filter_map(|clip| clip.active.direction.as_ref());
        let mut plans: BTreeMap<&str, &ViewPlan> = BTreeMap::new();
        for direction in approved.chain(set.candidates.iter().map(|clip| &clip.direction)) {
            if direction.view.character_asset_id == asset_id {
                plans.insert(&direction.action, &direction.view.plan);
            }
        }
        let actions = plans
            .into_iter()
            .map(|(action, newest_plan)| {
                let of_action = |direction: &ClipDirection| {
                    direction.view.character_asset_id == asset_id && direction.action == action
                };
                let clips = Facing::RING
                    .into_iter()
                    .filter_map(|facing| direction_clip(&set, facing, of_action))
                    .collect();
                ActionClips {
                    action: action.to_owned(),
                    request: set
                        .candidates
                        .iter()
                        .rfind(|clip| of_action(&clip.direction))
                        .and_then(|clip| clip.motion.clip_options())
                        .map(|options| ClipRequest {
                            preset: options.preset,
                            frames: options.frames,
                            plays: options.plays,
                        }),
                    plan: view_plan.as_ref().unwrap_or(newest_plan).clone(),
                    target_size: Motion::TARGET_SIZE,
                    palette: character.palette.clone().map(CharacterPalette::from),
                    ground_y: set
                        .catalog
                        .clips
                        .iter()
                        .filter(|clip| clip.active.direction.as_ref().is_some_and(of_action))
                        .min_by_key(|clip| {
                            clip.revisions().next().map(|revision| revision.created_at)
                        })
                        .map(|clip| clip.active.state.ground_y),
                    clips,
                }
            })
            .collect();
        Ok(CharacterClips {
            character_asset_id: asset_id,
            actions,
            damaged: set.catalog.damaged(),
        })
    }

    pub(super) fn stored_clip(
        &self,
        job_id: Uuid,
        result_id: Uuid,
    ) -> Result<StoredClip, ClipDirectionError> {
        let unavailable = |_| ClipDirectionError::ClipUnavailable;
        let matched =
            project_files::read_clip_match(&self.project.project.folder, job_id, result_id)
                .map_err(unavailable)?;
        let (motion, reference_revision_id, palette) = if let Some(matched) = matched {
            (
                matched.motion,
                matched.reference_revision_id,
                matched.palette,
            )
        } else {
            let artifact = project_files::motion_artifact(&self.project, job_id, result_id)
                .map_err(|_| ClipDirectionError::ClipUnavailable)?;
            (
                artifact.motion,
                artifact.reference.revision_id,
                artifact.direction.and_then(|direction| direction.palette),
            )
        };
        Ok(StoredClip {
            direction: motion
                .clip_direction()
                .ok_or(ClipDirectionError::ClipUnavailable)?,
            motion,
            reference_revision_id,
            palette,
        })
    }

    pub fn approve_clip(
        self,
        input: ApproveDirectionClipInput,
        jobs: &Jobs,
    ) -> Result<ClipDocument, ClipDirectionError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        self.clip_work(|| self.approve_open_clip(&input, jobs))
            .inspect_err(|error| tracing::warn!(%project_id, %result_id, operation_id = %input.operation_id, ?error, "Clip direction approval failed"))
    }

    fn approve_open_clip(
        &self,
        input: &ApproveDirectionClipInput,
        jobs: &Jobs,
    ) -> Result<ClipDocument, ClipDirectionError> {
        // A request of the same direction takes this lock too.
        let _approval = self
            .project
            .approval
            .lock()
            .map_err(|_| ClipDirectionError::WriteFailed)?;
        let stored = self.stored_clip(input.job_id, input.result_id)?;
        let view = &stored.direction.view;
        if !input.answers.complete(&view.plan) {
            return Err(ClipDirectionError::ReviewIncomplete);
        }
        // A redraw can finish and publish while we read the records.
        let redrawn = jobs.draws_direction(
            &self.project,
            &DrawnDirection {
                character_asset_id: view.character_asset_id,
                action: Some(stored.direction.action.clone()),
                facing: view.facing,
            },
            input.job_id,
        );
        let records = RecordLookup::disk(&self.project.project.folder);
        let set = ClipSet::read(&records, &self.project, view.character_asset_id)?;
        if let Some((_, saved)) = set.catalog.saved_by(input.operation_id) {
            if saved.origin.result_id != input.result_id {
                return Err(ClipDirectionError::ActionConflict);
            }
        } else {
            self.check_clip_approval(input, &stored, &set, &records)?;
            if redrawn.map_err(|_| ClipDirectionError::ClipUnavailable)? {
                return Err(ClipDirectionError::ClipBeingMade);
            }
        }
        Ok(jobs
            .project_clip_editor(self.project.clone())
            .approve_direction(ApproveClipInput {
                project_id: input.project_id,
                target: ClipTarget::Candidate {
                    job_id: input.job_id,
                    result_id: input.result_id,
                },
                version: input.version,
                approve_as: ApproveAs::Asset {
                    name: view.clip_name(&stored.direction.action),
                },
                operation_id: input.operation_id,
            })?)
    }

    fn check_clip_approval(
        &self,
        input: &ApproveDirectionClipInput,
        stored: &StoredClip,
        set: &ClipSet,
        records: &RecordLookup<'_>,
    ) -> Result<(), ClipDirectionError> {
        let target = ClipTarget::Candidate {
            job_id: input.job_id,
            result_id: input.result_id,
        };
        if set.catalog.find(target)?.is_some() {
            return Err(ClipDirectionError::AlreadyApproved);
        }
        let newest = set
            .newest(&stored.direction)
            .filter(|clip| clip.result_id == input.result_id)
            .ok_or(ClipDirectionError::ClipChanged)?;
        // A rejected clip has to be restored first.
        if set.set_aside.contains_key(&input.result_id) {
            return Err(ClipDirectionError::ClipChanged);
        }
        if !newest.completed {
            return Err(ClipDirectionError::ClipBeingMade);
        }
        check_source(
            &self.project,
            records,
            &stored.direction,
            Some(stored.reference_revision_id),
            stored.palette.as_ref(),
        )
    }

    pub fn reject_clip(
        self,
        input: RejectDirectionClipInput,
    ) -> Result<ViewRejection, ClipDirectionError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        self.clip_work(|| self.reject_open_clip(&input))
            .inspect(|()| tracing::info!(%project_id, %result_id, "Clip rejected"))
            .inspect_err(
                |error| tracing::warn!(%project_id, %result_id, ?error, "Clip rejection failed"),
            )?;
        Ok(input.rejection)
    }

    fn reject_open_clip(&self, input: &RejectDirectionClipInput) -> Result<(), ClipDirectionError> {
        let _approval = self
            .project
            .approval
            .lock()
            .map_err(|_| ClipDirectionError::WriteFailed)?;
        let stored = self.stored_clip(input.job_id, input.result_id)?;
        if !input.rejection.fits(&stored.direction.view.plan) {
            return Err(ClipDirectionError::ClipChanged);
        }
        let target = ClipTarget::Candidate {
            job_id: input.job_id,
            result_id: input.result_id,
        };
        if Catalog::read(&self.project.project.folder)?
            .find(target)?
            .is_some()
        {
            return Err(ClipDirectionError::AlreadyApproved);
        }
        project_files::save_view_rejection(&self.project, input.result_id, &input.rejection)
            .map_err(|_| ClipDirectionError::WriteFailed)
    }
}

fn direction_clip(
    set: &ClipSet,
    facing: Facing,
    of_action: impl Fn(&ClipDirection) -> bool,
) -> Option<DirectionClip> {
    let here = |direction: &ClipDirection| direction.view.facing == facing && of_action(direction);
    let approved = set
        .catalog
        .clips
        .iter()
        .find(|clip| clip.active.direction.as_ref().is_some_and(here))
        .map(|clip| ApprovedClip {
            asset_id: clip.asset_id,
            revision: (&clip.active).into(),
            ground_y: clip.active.state.ground_y,
        });
    let mut newest_first = set
        .candidates
        .iter()
        .rev()
        .filter(|clip| here(&clip.direction));
    let pending = newest_first
        .next()
        .and_then(|clip| set.pending(&clip.direction))
        .map(|clip| {
            let (job_id, result_id) = (clip.job_id, clip.result_id);
            let plan = clip.direction.view.plan.clone();
            match set.set_aside.get(&result_id) {
                Some(rejection) => PendingClip::Rejected {
                    job_id,
                    result_id,
                    plan,
                    rejection: rejection.clone(),
                },
                None => PendingClip::InReview {
                    job_id,
                    result_id,
                    plan,
                    replaces: newest_first.next().and_then(|before| {
                        set.set_aside
                            .get(&before.result_id)
                            .map(|rejection| ReplacedClip {
                                result_id: before.result_id,
                                plan: before.direction.view.plan.clone(),
                                rejection: rejection.clone(),
                            })
                    }),
                },
            }
        });
    (approved.is_some() || pending.is_some()).then_some(DirectionClip {
        facing,
        approved,
        pending,
    })
}
