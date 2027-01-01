use super::{ResultMetadata, usable_approvals};
use crate::{
    ActionId,
    editing::{self, ApplyPixelGridInput, GridPreviewMetadata, PixelGridError, PixelGridOperation},
    generation::RevisionReference,
    jobs::Preparation,
    library::normalize_tags,
    projects::{DamagedRecord, GenerationRecordEntry, OwnedProject, ProjectError, Projects},
    references::{answered_checks, checks_passed},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

/// Verified lineage facts, interpreted here rather than in persistence or UI.
pub(crate) struct PreparationFacts {
    pub(crate) pixel_art_origin: bool,
    pub(crate) threshold_target: Option<crate::generation::TargetSize>,
}

impl PreparationFacts {
    pub(crate) fn requires_grid(&self, width: u32, height: u32) -> bool {
        self.pixel_art_origin
            || self
                .threshold_target
                .is_some_and(|target| (width, height) != (target.width, target.height))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PreparedApproval {
    pub request: ApplyPixelGridInput,
    pub metadata: GridPreviewMetadata,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApprovalInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub expected_sha256: String,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub prepared: Option<PreparedApproval>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub correction_parent: Option<RevisionReference>,
    /// Required for a new Asset or independent variant; a correction keeps
    /// the name of the Asset it revises and ignores this.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Saved with a new Asset or independent variant; a correction keeps the
    /// tags of the Asset it revises and ignores these.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// Client-chosen correlation ID for one approval attempt. It is logged
    /// with the outcome so a visible Log ID can be matched to diagnostics.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operation_id: Option<Uuid>,
}

pub const ASSET_NAME_MAX_CHARS: usize = 80;

/// Trimmed display name, 1 to 80 characters without control characters.
pub(crate) fn valid_asset_name(name: Option<&str>) -> Result<String, ApprovalError> {
    let name = name.map(str::trim).unwrap_or_default();
    if name.is_empty()
        || name.chars().count() > ASSET_NAME_MAX_CHARS
        || name.chars().any(char::is_control)
    {
        return Err(ApprovalError::NameRequired);
    }
    Ok(name.to_owned())
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Approval {
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    pub candidate_result_id: Uuid,
    pub revision: ResultMetadata,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ApprovalError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The selected Candidate is unavailable or invalid")]
    ArtifactUnavailable,
    #[error("The prepared preview changed; review it again")]
    StalePreview,
    #[error("A target-size preview is required")]
    PreparationRequired,
    #[error("The Candidate has already been approved")]
    AlreadyApproved,
    #[error("This UI kit piece already has an approved Asset")]
    UiKitPieceApproved,
    #[error("The correction must belong to the active parent Revision")]
    CorrectionParentInvalid,
    #[error("Could not save the approved Revision")]
    WriteFailed,
    #[error("Enter an Asset name of 1 to 80 characters")]
    NameRequired,
    #[error("Enter valid Asset tags")]
    TagsInvalid,
    #[error("Only a tileset that passed its own checks can follow a tileset Revision")]
    TilesetCheckRequired,
    #[error("The Candidate must be compared with its Reference images first")]
    ReferenceCheckRequired,
}

/// Operation and approval facts from a verified result lineage, newest first.
pub(crate) enum LocalOperation {
    Grid,
    Background,
    Scale,
    ScaleRemoved,
    HdResize,
    Cleanup,
    Palette,
    Tileset,
    Other,
}

pub(crate) struct LocalInputStep {
    pub(crate) operation: LocalOperation,
    pub(crate) revision: Option<RevisionReference>,
    pub(crate) edit_source: Option<RevisionReference>,
}

pub(crate) struct LocalInput(pub(crate) Vec<LocalInputStep>);

impl LocalInput {
    /// A background or grid correction belongs to the Revision it consumed.
    /// Grid can inherit that parent through background, cleanup or palette
    /// preparation. Integer scaling retains the parent of its verified grid input.
    pub(crate) fn correction_parent(&self) -> Option<&RevisionReference> {
        for (result, input) in self.0.iter().zip(self.0.iter().skip(1)) {
            match result.operation {
                LocalOperation::HdResize => continue,
                LocalOperation::Scale
                | LocalOperation::ScaleRemoved
                | LocalOperation::Cleanup
                | LocalOperation::Background
                | LocalOperation::Palette
                | LocalOperation::Tileset => {
                    if let Some(revision) = &input.revision {
                        return Some(revision);
                    }
                }
                LocalOperation::Grid => {
                    if let Some(revision) = &input.revision {
                        return Some(revision);
                    }
                    if !matches!(
                        input.operation,
                        LocalOperation::Background
                            | LocalOperation::Cleanup
                            | LocalOperation::Palette
                    ) {
                        return None;
                    }
                }
                LocalOperation::Other => return None,
            }
        }
        None
    }

    /// An AI Edit keeps its required parent through correction tools. Stop
    /// at a separate operation or an already approved Revision.
    pub(crate) fn edit_source(&self) -> Option<&RevisionReference> {
        for step in &self.0 {
            if step.revision.is_some() {
                break;
            }
            if matches!(step.operation, LocalOperation::Other) {
                return step.edit_source.as_ref();
            }
        }
        None
    }

    pub(crate) fn matches_approval_parent(
        &self,
        requested: Option<&RevisionReference>,
        referenced: bool,
    ) -> bool {
        if let Some(edit_source) = self.edit_source() {
            return requested == Some(edit_source);
        }
        requested.is_none_or(|parent| {
            self.correction_parent()
                .map_or(referenced, |local| local == parent)
        })
    }
}

/// What a repeated confirmation must match to return the earlier Revision.
#[derive(PartialEq)]
pub(crate) struct RevisionContent {
    pub(crate) sha256: String,
    pub(crate) local: Option<project_files::LocalGeneration>,
    pub(crate) correction_parent: Option<RevisionReference>,
}

pub struct ApprovalOperation {
    project: Arc<OwnedProject>,
    input: ApprovalInput,
    grid: Option<PixelGridOperation>,
}

pub fn prepare_approval(
    projects: &Projects,
    input: ApprovalInput,
) -> Result<ApprovalOperation, ApprovalError> {
    let project = projects
        .lease()
        .filter(|p| p.project.id == input.project_id)
        .ok_or(ApprovalError::ProjectRequired)?;
    let grid = input
        .prepared
        .as_ref()
        .map(|prepared| {
            if prepared.request.project_id != input.project_id
                || prepared.request.result_id != input.result_id
            {
                return Err(ApprovalError::StalePreview);
            }
            editing::prepare_pixel_grid(projects, prepared.request).map_err(grid_error)
        })
        .transpose()?;
    Ok(ApprovalOperation {
        project,
        input,
        grid,
    })
}

fn grid_error(error: PixelGridError) -> ApprovalError {
    match error {
        PixelGridError::ProjectRequired => ApprovalError::ProjectRequired,
        PixelGridError::ArtifactUnavailable => ApprovalError::ArtifactUnavailable,
        _ => ApprovalError::StalePreview,
    }
}

pub fn approve(projects: &Projects, input: ApprovalInput) -> Result<Approval, ApprovalError> {
    prepare_approval(projects, input)?.run()
}

impl ApprovalOperation {
    pub fn run(self) -> Result<Approval, ApprovalError> {
        let project_id = self.input.project_id;
        let result_id = self.input.result_id;
        let operation_id = self.input.operation_id;
        let result = self.save();
        match &result {
            Ok(approval) => {
                tracing::info!(%project_id, %result_id, ?operation_id, asset_id = %approval.asset_id, revision_id = %approval.revision_id, "Candidate approved")
            }
            Err(error) => {
                tracing::warn!(%project_id, %result_id, ?operation_id, ?error, "Candidate approval failed")
            }
        }
        result
    }

    fn save(self) -> Result<Approval, ApprovalError> {
        // Single project owner can have concurrent native tasks. Serialize
        // approval check + commit so repeat requests cannot create duplicates.
        let _guard = self
            .project
            .approval
            .lock()
            .map_err(|_| ApprovalError::WriteFailed)?;
        if self.project.cancellation.is_cancelled() {
            return Err(ApprovalError::ProjectRequired);
        }
        let preview = self
            .grid
            .map(PixelGridOperation::preview)
            .transpose()
            .map_err(grid_error)?;
        if let Some(preview) = &preview
            && self.input.prepared.as_ref().map(|p| &p.metadata) != Some(&preview.metadata)
        {
            return Err(ApprovalError::StalePreview);
        }
        let folder = &self.project.project.folder;
        let records = project_files::RecordLookup::disk(folder);
        let selected = project_files::load_approval_candidate(
            &records,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| ApprovalError::ArtifactUnavailable)?;
        if selected.approved()
            || selected.identity().sha256 != self.input.expected_sha256
            || selected.preparation().is_some_and(Preparation::incomplete)
        {
            return Err(ApprovalError::ArtifactUnavailable);
        }
        // The checks of a tileset belong to its own approval, and the AI answer
        // behind it is an uncut sheet.
        if selected
            .is_tileset(&records, &self.project.cancellation)
            .map_err(|_| ApprovalError::ArtifactUnavailable)?
        {
            return Err(ApprovalError::ArtifactUnavailable);
        }
        // A view is prepared and approved in the review of its character.
        if selected.is_view_answer() {
            return Err(ApprovalError::ArtifactUnavailable);
        }
        // A prepared preview settles the target size of a grid result only.
        if project_files::pending_preparation(
            &records,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| ApprovalError::ArtifactUnavailable)?
        .is_some_and(|pending| {
            pending.hd
                || preview.as_ref().is_none_or(|preview| {
                    pending
                        .target_size
                        .is_some_and(|target| target != preview.metadata.settings.target_size)
                })
        }) {
            return Err(ApprovalError::PreparationRequired);
        }
        let parent = self.input.correction_parent;
        let lineage = selected
            .local_input(&records, &self.project.cancellation)
            .map_err(|_| ApprovalError::ArtifactUnavailable)?;
        if !lineage.matches_approval_parent(
            parent.as_ref(),
            parent.as_ref().is_some_and(|parent| {
                selected.ui_kit().is_none() && selected.references_revision(parent)
            }),
        ) {
            return Err(ApprovalError::CorrectionParentInvalid);
        }
        // Validate the whole lifecycle before any approval (including a
        // new Asset or idempotent retry) can succeed.
        let entries = approvals_for(&self.project, self.input.result_id)?;
        if parent.as_ref().is_some_and(|parent| {
            !entries
                .iter()
                .any(|entry| entry.approved_revision.as_ref() == Some(parent))
        }) {
            return Err(ApprovalError::CorrectionParentInvalid);
        }
        if entries
            .iter()
            .any(|entry| entry.tileset && entry.approved_revision == parent)
        {
            return Err(ApprovalError::TilesetCheckRequired);
        }
        if preview.as_ref().is_some_and(|preview| {
            let (source_path, source_sha256) = selected.source();
            selected.identity().source_id != preview.metadata.input_candidate.source_id
                || preview.metadata.source.source_id != preview.metadata.input_candidate.source_id
                || source_path != preview.metadata.source.image_path
                || source_sha256 != preview.metadata.source.sha256
        }) {
            return Err(ApprovalError::StalePreview);
        }
        let content =
            project_files::prepare_approval_content(folder, selected, preview, parent.clone())
                .map_err(|_| ApprovalError::ArtifactUnavailable)?;
        commit_content(
            &self.project,
            records,
            &entries,
            content,
            self.input.name.as_deref(),
            &self.input.tags,
            None,
        )
        .map_err(|error| match error {
            ApprovalCommitError::Approval(error) => error,
            // Only a named action can meet itself again.
            ApprovalCommitError::ActionConflict => ApprovalError::WriteFailed,
        })
    }
}

/// Why reviewed content did not become a Revision.
pub(crate) enum ApprovalCommitError {
    Approval(ApprovalError),
    ActionConflict,
}

impl From<ApprovalError> for ApprovalCommitError {
    fn from(error: ApprovalError) -> Self {
        Self::Approval(error)
    }
}

/// The approvals that the approval of a Candidate can build on. None for a
/// damaged Candidate, or for one whose own approval is left out.
fn approvals_for(
    project: &OwnedProject,
    candidate_id: Uuid,
) -> Result<Vec<GenerationRecordEntry>, ApprovalError> {
    usable_approvals(project)
        .ok()
        .filter(|usable| {
            let damaged = |record: &DamagedRecord| record.result_id == Some(candidate_id);
            let approved = |entry: &GenerationRecordEntry| {
                entry.approved_candidate_result_id == Some(candidate_id)
            };
            !usable.damaged.iter().any(damaged) && !usable.left_out.iter().any(approved)
        })
        .map(|usable| usable.entries)
        .ok_or(ApprovalError::ArtifactUnavailable)
}

/// Approve content that its own feature has checked. The single directory
/// rename publishes the picture and the approval together, so a retry after a
/// crash finds either nothing or the whole Revision.
pub(crate) fn commit_approval(
    project: &OwnedProject,
    candidate_id: Uuid,
    action_id: ActionId,
    name: Option<&str>,
    content: impl FnOnce(
        &project_files::RecordLookup<'_>,
        &CancellationToken,
    ) -> Result<project_files::ApprovalContent, ProjectError>,
) -> Result<Approval, ApprovalCommitError> {
    let _guard = project
        .approval
        .lock()
        .map_err(|_| ApprovalError::WriteFailed)?;
    let folder = &project.project.folder;
    let records = project_files::RecordLookup::disk(folder);
    let entries = approvals_for(project, candidate_id)?;
    let content =
        content(&records, &project.cancellation).map_err(|_| ApprovalError::ArtifactUnavailable)?;
    commit_content(
        project,
        records,
        &entries,
        content,
        name,
        &[],
        Some(action_id),
    )
}

/// The caller holds the Project's approval lock.
fn commit_content(
    project: &OwnedProject,
    records: project_files::RecordLookup<'_>,
    entries: &[GenerationRecordEntry],
    content: project_files::ApprovalContent,
    name: Option<&str>,
    tags: &[String],
    action_id: Option<ActionId>,
) -> Result<Approval, ApprovalCommitError> {
    // Repeated confirmation or a lost response returns the previous
    // identity only for the same exact reviewed content and recipe.
    if let Some(existing) =
        project_files::existing_approval(&records, entries, &content, &project.cancellation)
            .map_err(|_| ApprovalError::ArtifactUnavailable)?
    {
        let proposed = content.revision_content();
        let tileset = proposed
            .local
            .as_ref()
            .is_some_and(crate::tilesets::TilesetRecipe::is_operation);
        let same_action =
            action_id.is_some_and(|action| action.get() == existing.approval.revision.result_id);
        return if existing.content == proposed && (!tileset || same_action) {
            Ok(existing.approval)
        } else {
            Err(ApprovalError::AlreadyApproved.into())
        };
    }
    let answered = answered_checks(project, &records, content.candidate_result_id())
        .map_err(|_| ApprovalError::ArtifactUnavailable)?;
    if !checks_passed(&answered) {
        return Err(ApprovalError::ReferenceCheckRequired.into());
    }
    // Export rejects an incomplete PNG, so a new Revision must not hold one.
    content
        .validate_png()
        .map_err(|_| ApprovalError::ArtifactUnavailable)?;
    if project.cancellation.is_cancelled() {
        return Err(ApprovalError::ProjectRequired.into());
    }
    let (asset_id, asset_name, tags) = if let Some(parent) = content.correction_parent() {
        let Some(entry) = entries.iter().find(|entry| {
            entry.active_revision == Some(true) && entry.approved_revision.as_ref() == Some(parent)
        }) else {
            return Err(ApprovalError::CorrectionParentInvalid.into());
        };
        (parent.asset_id, entry.asset_name.clone(), vec![])
    } else {
        if content.ui_kit(&records).is_some_and(|intent| {
            entries.iter().any(|entry| {
                entry.ui_kit.as_ref().is_some_and(|approved| {
                    approved.kit_id == intent.kit_id && approved.piece == intent.piece
                })
            })
        }) {
            return Err(ApprovalError::UiKitPieceApproved.into());
        }
        (
            Uuid::new_v4(),
            Some(valid_asset_name(name)?),
            normalize_tags(tags).map_err(|_| ApprovalError::TagsInvalid)?,
        )
    };
    drop(records);
    let write_error = || {
        if project.cancellation.is_cancelled() {
            ApprovalError::ProjectRequired
        } else {
            ApprovalError::WriteFailed
        }
    };
    let first_tags = if tags.is_empty() {
        None
    } else {
        Some(
            project_files::FirstApprovalTags::publish(project, asset_id, &tags)
                .map_err(|_| write_error())?,
        )
    };
    let approval = project_files::publish_approved_revision(
        project,
        content.with_asset_name(asset_name),
        asset_id,
        Uuid::new_v4(),
        action_id,
    );
    if let Some(tags) = first_tags {
        tags.finish(approval.is_ok());
    }
    let approval = approval.map_err(|error| match error {
        project_files::PublishError::ActionConflict => ApprovalCommitError::ActionConflict,
        project_files::PublishError::Project(_)
        | project_files::PublishError::StorageFull { .. } => write_error().into(),
    })?;
    project
        .known_approvals
        .remember(&approval)
        .map_err(|_| ApprovalError::WriteFailed)?;
    Ok(approval)
}
