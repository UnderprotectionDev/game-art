//! The views of one character, read from the project's own records, and the
//! review of each one.

use super::{
    Facing, ViewChecks, ViewIntent, ViewPlan, ViewRecipe,
    intent::valid_view_size,
    picture::{Look, look, prepare},
};
use crate::{
    ActionId,
    assets::{Approval, ApprovalCommitError, ApprovalError, commit_approval},
    generation::{RevisionReference, TargetSize},
    jobs::{DrawnDirection, GenerationJob, JobError, Jobs, StartJob},
    projects::{OwnedProject, ProjectError, Projects},
    storage::project_files::{
        self, RecordLookup, StoredCharacter, StoredView, ViewCandidate, ViewSet,
    },
    styles::Palette,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::Arc};
use uuid::Uuid;

const NOTE_MAX_LENGTH: usize = 500;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ViewError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The character has no approved image in the project")]
    CharacterNotFound,
    #[error("Views need a square pixel art character of at most 128 pixels and 256 colors")]
    CharacterUnsupported,
    #[error("Could not read the view or its record")]
    ArtifactUnavailable,
    #[error("The picture does not hold one whole character with transparent margins")]
    ViewFrameInvalid,
    #[error("The view changed; review it again")]
    ViewChanged,
    /// The character's size or palette, or the plan of its approved views, is
    /// no longer the one this picture was made for.
    #[error("The view was made for another camera, equipment, size or palette")]
    ViewOutdated,
    /// A request for the same direction is on its way.
    #[error("The direction is being made again")]
    ViewBeingMade,
    #[error("Every review question needs an answer")]
    ReviewIncomplete,
    #[error("The direction is already approved")]
    AlreadyApproved,
    #[error("This action was already saved with different settings")]
    ActionConflict,
    #[error("Could not save the change")]
    WriteFailed,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterViewsInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewPreviewInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
}

/// The user's own answers, one per item of the plan's equipment. A plan without
/// items has one answer for everything the character carries.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewAnswers {
    pub facing: bool,
    pub camera: bool,
    pub equipment: Vec<bool>,
}

fn equipment_questions(plan: &ViewPlan) -> usize {
    plan.equipment.len().max(1)
}

impl ViewAnswers {
    pub(super) fn complete(&self, plan: &ViewPlan) -> bool {
        self.facing
            && self.camera
            && self.equipment.len() == equipment_questions(plan)
            && self.equipment.iter().all(|answer| *answer)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApproveViewInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub expected_sha256: String,
    pub answers: ViewAnswers,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RejectViewInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub rejection: ViewRejection,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum ViewProblem {
    Facing {},
    Camera {},
    /// The place of the item in the plan.
    Equipment {
        index: usize,
    },
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewRejection {
    pub reason: ViewProblem,
    pub note: String,
}

impl ViewRejection {
    pub(super) fn fits(&self, plan: &ViewPlan) -> bool {
        self.note.encode_utf16().count() <= NOTE_MAX_LENGTH
            && match self.reason {
                ViewProblem::Equipment { index } => index < equipment_questions(plan),
                ViewProblem::Facing {} | ViewProblem::Camera {} => true,
            }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum CharacterView {
    InReview {
        facing: Facing,
        job_id: Uuid,
        result_id: Uuid,
    },
    Rejected {
        facing: Facing,
        job_id: Uuid,
        result_id: Uuid,
        /// What the reason speaks of.
        plan: ViewPlan,
        /// `None` when the picture was set aside outside the view review.
        rejection: Option<ViewRejection>,
    },
    Approved {
        facing: Facing,
        /// The active Revision of the view's own Asset.
        revision: RevisionReference,
        revision_number: u32,
    },
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterPalette {
    pub id: Uuid,
    pub name: String,
}

impl From<Palette> for CharacterPalette {
    fn from(palette: Palette) -> Self {
        Self {
            id: palette.id,
            name: palette.name,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterViews {
    pub character_asset_id: Uuid,
    pub revision: RevisionReference,
    pub revision_number: u32,
    pub name: String,
    pub target_size: TargetSize,
    pub palette: Option<CharacterPalette>,
    /// How many colors a view may use.
    pub colors: usize,
    pub ground_row: u32,
    /// What the next view must keep, or repeats from the newest one.
    pub plan: Option<ViewPlan>,
    pub views: Vec<CharacterView>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewPreviewMetadata {
    pub art_height: u32,
    pub reference_art_height: u32,
    pub result_id: Uuid,
    pub job_id: Uuid,
    pub view: ViewIntent,
    /// False until the AI turn that drew the picture has ended.
    pub completed: bool,
    /// Of the prepared picture; an approval names it.
    pub sha256: String,
    pub checks: ViewChecks,
}

pub struct ViewPreview {
    pub metadata: ViewPreviewMetadata,
    pub png: Vec<u8>,
}

/// A character that can have views, with what every view shares.
pub(super) struct Character {
    pub(super) stored: StoredCharacter,
    pub(super) look: Look,
    pub(super) palette: Option<Palette>,
}

pub(super) fn character(project: &OwnedProject, asset_id: Uuid) -> Result<Character, ViewError> {
    let stored = project_files::load_character(project, asset_id)
        .map_err(|_| ViewError::ArtifactUnavailable)?
        .ok_or(ViewError::CharacterNotFound)?;
    if !stored.pixel_art {
        return Err(ViewError::CharacterUnsupported);
    }
    let look = look(&stored.reference)?;
    // A palette that is gone or damaged can no longer be sent.
    let palette = stored.palette_id.and_then(|id| {
        project_files::get_palette(&project.project.folder, id)
            .ok()
            .flatten()
    });
    if !valid_view_size(look.size)
        || palette
            .as_ref()
            .is_some_and(|palette| palette.colors.len() > 256)
    {
        return Err(ViewError::CharacterUnsupported);
    }
    Ok(Character {
        stored,
        look,
        palette,
    })
}

impl Character {
    /// Whether a picture of this size and these colors can stand next to the
    /// views made from the character as it is now. A palette keeps its ID when
    /// it is edited, so its colors are compared too.
    pub(super) fn matches(
        &self,
        project: &OwnedProject,
        size: TargetSize,
        palette: Option<&Palette>,
        reference_revision_id: Uuid,
    ) -> bool {
        let palette_id = palette.map(|palette| palette.id);
        if size != self.look.size
            || !(palette_id == self.stored.palette_id
                || (self.palette.is_none() && palette_id.is_none()))
        {
            return false;
        }
        let now = self.palette.as_ref().unwrap_or(&self.look.colors);
        if let Some(palette) = palette {
            return palette.colors.len() == now.colors.len()
                && palette
                    .colors
                    .iter()
                    .zip(&now.colors)
                    .all(|(before, now)| before.eq_ignore_ascii_case(now));
        }
        // A character's own colors are the ones of the Revision it was sent as.
        // A Revision that can't be read is no sign of a change.
        reference_revision_id == self.stored.reference.identity.revision_id
            || project_files::resolve_reference(&project.project, reference_revision_id)
                .ok()
                .and_then(|reference| look(&reference).ok())
                .is_none_or(|before| same_colors(&before.colors, now))
    }

    /// The views that share the character's size and palette. Approved views
    /// from before such a change stay in the Library as ordinary Assets.
    pub(super) fn view_set(
        &self,
        records: &RecordLookup<'_>,
        project: &OwnedProject,
    ) -> Result<ViewSet, ProjectError> {
        let asset_id = self.stored.reference.identity.asset_id;
        let mut set = project_files::view_set(records, asset_id, &project.cancellation)?;
        set.approved.retain(|view| {
            self.matches(
                project,
                view.size,
                view.palette.as_ref(),
                view.reference_revision_id,
            )
        });
        Ok(set)
    }
}

/// One of them holds all colors of the other: a touch-up that adds or drops a
/// shade keeps the set, and a recolored character starts a new one.
fn same_colors(before: &Palette, now: &Palette) -> bool {
    let colors = |palette: &Palette| -> HashSet<String> {
        palette
            .colors
            .iter()
            .map(|color| color.to_ascii_uppercase())
            .collect()
    };
    let (before, now) = (colors(before), colors(now));
    before.is_subset(&now) || now.is_subset(&before)
}

fn newest(set: &ViewSet, facing: Facing) -> Option<&ViewCandidate> {
    set.candidates
        .iter()
        .rfind(|candidate| candidate.view.facing == facing)
}

/// Approved views keep the row they stand on when the character is edited.
fn ground_row(set: &ViewSet, look: &Look) -> u32 {
    set.approved
        .first()
        .map_or(look.ground_row, |view| view.ground_row)
}

/// An approved facing is never drawn again, a finished picture is decided
/// before another is drawn, and every view follows the camera and equipment of
/// the approved ones.
fn check_facing(
    project: &OwnedProject,
    character: &Character,
    view: &ViewIntent,
) -> Result<(), JobError> {
    let folder = &project.project.folder;
    let set = character
        .view_set(&RecordLookup::disk(folder), project)
        .map_err(|_| JobError::ArtifactUnavailable)?;
    let set_aside =
        project_files::set_aside_notes(folder).map_err(|_| JobError::ArtifactUnavailable)?;
    let waits = newest(&set, view.facing).is_some_and(|candidate| {
        candidate.completed && !set_aside.contains_key(&candidate.result_id)
    });
    if waits
        || set
            .approved
            .iter()
            .any(|approved| approved.view.facing == view.facing || approved.view.plan != view.plan)
    {
        return Err(JobError::InvalidRequest);
    }
    Ok(())
}

fn requested_character(project: &OwnedProject, view: &ViewIntent) -> Result<Character, JobError> {
    character(project, view.character_asset_id).map_err(|error| match error {
        ViewError::ArtifactUnavailable => JobError::ArtifactUnavailable,
        _ => JobError::InvalidRequest,
    })
}

pub(crate) fn check_request(
    project: &OwnedProject,
    view: &ViewIntent,
    input: &StartJob,
) -> Result<(), JobError> {
    let character = requested_character(project, view)?;
    let palette_id = character.palette.as_ref().map(|palette| palette.id);
    if input.reference_revision_id != Some(character.stored.reference.identity.revision_id)
        || requested_size(input) != Some(character.look.size)
        || input.palette_id != palette_id
    {
        return Err(JobError::InvalidRequest);
    }
    check_facing(project, &character, view)
}

/// A retry sends the saved request again, so an edited character is fine while
/// its size and colors are the same.
pub(crate) fn check_retry(
    project: &OwnedProject,
    view: &ViewIntent,
    job: &GenerationJob,
) -> Result<(), JobError> {
    let character = requested_character(project, view)?;
    let palette = job
        .art_direction
        .as_ref()
        .and_then(|direction| direction.palette.as_ref());
    if !requested_size(&job.request)
        .zip(job.request.reference_revision_id)
        .is_some_and(|(size, reference)| character.matches(project, size, palette, reference))
    {
        return Err(JobError::InvalidRequest);
    }
    check_facing(project, &character, view)
}

fn requested_size(input: &StartJob) -> Option<TargetSize> {
    input.settings?.target_size
}

/// An open Project leased for view work, so that image work never holds the
/// caller's Projects state.
pub struct ProjectCharacters {
    pub(super) project: Arc<OwnedProject>,
}

pub fn prepare_characters(
    projects: &Projects,
    project_id: Uuid,
) -> Result<ProjectCharacters, ViewError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(|project| ProjectCharacters { project })
        .ok_or(ViewError::ProjectRequired)
}

impl ProjectCharacters {
    fn while_open<T>(&self, work: impl FnOnce() -> Result<T, ViewError>) -> Result<T, ViewError> {
        if self.project.cancellation.is_cancelled() {
            return Err(ViewError::ProjectRequired);
        }
        work().map_err(|error| {
            if self.project.cancellation.is_cancelled() {
                ViewError::ProjectRequired
            } else {
                error
            }
        })
    }

    /// Read from the project's own records, so it needs neither the job journal
    /// nor a connection.
    pub fn views(self, asset_id: Uuid) -> Result<CharacterViews, ViewError> {
        let project_id = self.project.project.id;
        self.while_open(|| self.read_views(asset_id)).inspect_err(
            |error| tracing::warn!(%project_id, %asset_id, ?error, "Character views failed"),
        )
    }

    fn read_views(&self, asset_id: Uuid) -> Result<CharacterViews, ViewError> {
        let folder = &self.project.project.folder;
        let character = character(&self.project, asset_id)?;
        let set = character
            .view_set(&RecordLookup::disk(folder), &self.project)
            .map_err(|_| ViewError::ArtifactUnavailable)?;
        let ground_row = ground_row(&set, &character.look);
        let Character {
            stored,
            look,
            palette,
        } = character;
        let mut set_aside =
            project_files::set_aside_notes(folder).map_err(|_| ViewError::ArtifactUnavailable)?;
        let plan = set
            .approved
            .first()
            .map(|approved| &approved.view.plan)
            .or_else(|| set.candidates.last().map(|candidate| &candidate.view.plan))
            .cloned();
        let views = Facing::RING
            .into_iter()
            .filter_map(|facing| {
                if let Some(approved) = set
                    .approved
                    .iter()
                    .find(|approved| approved.view.facing == facing)
                {
                    return Some(CharacterView::Approved {
                        facing,
                        revision: approved.revision.clone(),
                        revision_number: approved.revision_number,
                    });
                }
                let newest = newest(&set, facing)?;
                let (job_id, result_id) = (newest.job_id, newest.result_id);
                Some(match set_aside.remove(&result_id) {
                    Some(rejection) => CharacterView::Rejected {
                        facing,
                        job_id,
                        result_id,
                        plan: newest.view.plan.clone(),
                        rejection,
                    },
                    None => CharacterView::InReview {
                        facing,
                        job_id,
                        result_id,
                    },
                })
            })
            .collect();
        Ok(CharacterViews {
            character_asset_id: asset_id,
            revision: stored.reference.identity,
            revision_number: stored.revision_number,
            // Assets approved before names existed show the same words in the
            // Library.
            name: stored
                .name
                .unwrap_or_else(|| format!("Asset {}", &asset_id.to_string()[..8])),
            target_size: look.size,
            colors: palette.as_ref().unwrap_or(&look.colors).colors.len(),
            palette: palette.map(CharacterPalette::from),
            ground_row,
            plan,
            views,
        })
    }

    pub fn preview(self, result_id: Uuid) -> Result<ViewPreview, ViewError> {
        let project_id = self.project.project.id;
        self.while_open(|| {
            let stored = self.stored(result_id)?;
            self.prepared(stored)
        })
        .inspect_err(|error| tracing::warn!(%project_id, %result_id, ?error, "View preview failed"))
    }

    fn stored(&self, result_id: Uuid) -> Result<StoredView, ViewError> {
        project_files::load_view(
            &self.project.project.folder,
            result_id,
            &self.project.cancellation,
        )
        .map_err(|_| ViewError::ArtifactUnavailable)
    }

    /// The Revision and palette the request was sent with give the same
    /// picture every time.
    fn prepared(&self, stored: StoredView) -> Result<ViewPreview, ViewError> {
        let reference =
            project_files::resolve_reference(&self.project.project, stored.reference_revision_id)
                .map_err(|_| ViewError::ArtifactUnavailable)?;
        let mut look = look(&reference)?;
        // An unreadable character leaves the picture's own row; approval
        // refuses it.
        if let Ok(character) = character(&self.project, stored.view.character_asset_id) {
            let records = RecordLookup::disk(&self.project.project.folder);
            let set = character
                .view_set(&records, &self.project)
                .map_err(|_| ViewError::ArtifactUnavailable)?;
            look.ground_row = ground_row(&set, &look);
        }
        let (png, checks, art_height) = prepare(
            &stored.png,
            &look,
            stored.palette.as_ref(),
            &self.project.cancellation,
        )?;
        Ok(ViewPreview {
            metadata: ViewPreviewMetadata {
                art_height,
                reference_art_height: look.art_height,
                result_id: stored.result.result_id,
                job_id: stored.job_id,
                view: stored.view,
                completed: stored.completed,
                sha256: project_files::png_hash(&png),
                checks,
            },
            png,
        })
    }

    /// Projects can also be used without a job runner.
    pub fn approve(
        self,
        input: ApproveViewInput,
        action_id: ActionId,
        jobs: Option<&Jobs>,
    ) -> Result<Approval, ViewError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        let result = self.while_open(|| self.approve_open(&input, action_id, jobs));
        match &result {
            Ok(approval) => {
                tracing::info!(%project_id, %result_id, asset_id = %approval.asset_id, revision_id = %approval.revision_id, "View approved");
            }
            Err(error) => {
                tracing::warn!(%project_id, %result_id, action_id = %action_id.get(), ?error, "View approval failed");
            }
        }
        result
    }

    fn approve_open(
        &self,
        input: &ApproveViewInput,
        action_id: ActionId,
        jobs: Option<&Jobs>,
    ) -> Result<Approval, ViewError> {
        let stored = self.stored(input.result_id)?;
        let result = stored.result.clone();
        let reference_revision_id = stored.reference_revision_id;
        let (palette, job_id) = (stored.palette.clone(), stored.job_id);
        let ViewPreview { metadata, png } = self.prepared(stored)?;
        if metadata.sha256 != input.expected_sha256 {
            return Err(ViewError::ViewChanged);
        }
        let view = metadata.view;
        if !metadata.completed || !input.answers.complete(&view.plan) {
            return Err(ViewError::ReviewIncomplete);
        }
        let name = view.asset_name();
        let recipe = ViewRecipe {
            input_result_id: result.result_id,
            input_sha256: result.sha256.clone(),
            view,
            reference_revision_id,
            checks: metadata.checks,
        };
        let mut refused = None;
        commit_approval(
            &self.project,
            input.result_id,
            action_id,
            Some(&name),
            |records, cancellation| {
                // A redraw can finish and publish while we read the records.
                let redrawn = jobs.map_or(Ok(false), |jobs| {
                    let direction = DrawnDirection {
                        character_asset_id: recipe.view.character_asset_id,
                        action: None,
                        facing: recipe.view.facing,
                    };
                    jobs.draws_direction(&self.project, &direction, job_id)
                });
                self.check_approval(records, &recipe, palette.as_ref(), action_id)
                    .and_then(|new| {
                        if new && redrawn.map_err(|_| ViewError::ArtifactUnavailable)? {
                            Err(ViewError::ViewBeingMade)
                        } else {
                            Ok(())
                        }
                    })
                    .map_err(|error| {
                        refused = Some(error);
                        ProjectError::RecordInvalid
                    })?;
                project_files::view_approval_content(records, &result, png, &recipe, cancellation)
            },
        )
        .map_err(|error| {
            refused.unwrap_or(match error {
                ApprovalCommitError::ActionConflict => ViewError::ActionConflict,
                ApprovalCommitError::Approval(error) => match error {
                    ApprovalError::ProjectRequired => ViewError::ProjectRequired,
                    ApprovalError::AlreadyApproved => ViewError::AlreadyApproved,
                    ApprovalError::WriteFailed => ViewError::WriteFailed,
                    _ => ViewError::ArtifactUnavailable,
                },
            })
        })
    }

    /// False when this same approval was already saved. The caller holds the
    /// approval lock, so the answer stays true until the Revision is saved.
    fn check_approval(
        &self,
        records: &RecordLookup<'_>,
        recipe: &ViewRecipe,
        palette: Option<&Palette>,
        action_id: ActionId,
    ) -> Result<bool, ViewError> {
        let view = &recipe.view;
        let character = character(&self.project, view.character_asset_id)?;
        let set = character
            .view_set(records, &self.project)
            .map_err(|_| ViewError::ArtifactUnavailable)?;
        if let Some(approved) = set
            .approved
            .iter()
            .find(|approved| approved.view.facing == view.facing)
        {
            return if approved.result_id == action_id.get()
                && approved.candidate_result_id == recipe.input_result_id
            {
                Ok(false)
            } else {
                Err(ViewError::AlreadyApproved)
            };
        }
        // A rejected picture has to be restored first, and a newer picture of
        // the direction takes its place.
        let set_aside = project_files::set_aside_notes(&self.project.project.folder)
            .map_err(|_| ViewError::ArtifactUnavailable)?;
        if set_aside.contains_key(&recipe.input_result_id)
            || newest(&set, view.facing)
                .is_none_or(|candidate| candidate.result_id != recipe.input_result_id)
            || set
                .approved
                .first()
                .is_some_and(|approved| approved.ground_row != recipe.checks.ground_row)
        {
            return Err(ViewError::ViewChanged);
        }
        if !character.matches(
            &self.project,
            recipe.checks.size,
            palette,
            recipe.reference_revision_id,
        ) || set
            .approved
            .iter()
            .any(|approved| approved.view.plan != view.plan)
        {
            return Err(ViewError::ViewOutdated);
        }
        Ok(true)
    }

    pub fn reject(self, input: RejectViewInput) -> Result<ViewRejection, ViewError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        self.while_open(|| self.reject_open(&input))
            .inspect(|()| tracing::info!(%project_id, %result_id, "View rejected"))
            .inspect_err(
                |error| tracing::warn!(%project_id, %result_id, ?error, "View rejection failed"),
            )?;
        Ok(input.rejection)
    }

    fn reject_open(&self, input: &RejectViewInput) -> Result<(), ViewError> {
        let _approval = self
            .project
            .approval
            .lock()
            .map_err(|_| ViewError::WriteFailed)?;
        let view = self.stored(input.result_id)?.view;
        if !input.rejection.fits(&view.plan) {
            return Err(ViewError::ViewChanged);
        }
        let set = character(&self.project, view.character_asset_id)?
            .view_set(
                &RecordLookup::disk(&self.project.project.folder),
                &self.project,
            )
            .map_err(|_| ViewError::ArtifactUnavailable)?;
        if set
            .approved
            .iter()
            .any(|approved| approved.view.facing == view.facing)
        {
            return Err(ViewError::AlreadyApproved);
        }
        project_files::save_view_rejection(&self.project, input.result_id, &input.rejection)
            .map_err(|_| ViewError::WriteFailed)
    }
}
