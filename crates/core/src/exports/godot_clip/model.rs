//! The Godot clip delivery's transport types, shared with `packages/contracts`.
use crate::{
    animations::{
        ClipPlays,
        clip_editor::{Canvas, ClipError, ClipRevisionId, Point},
    },
    exports::{
        GodotCheck, GodotCheckResult, GodotDeliveryFile, GodotDeliveryStatus, GodotFileFailure,
        GodotFileOnDisk, GodotFilesTarget, GodotOpenFile, GodotPlannedFile, GodotScenes,
        GodotTargetError,
    },
};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipFrame {
    pub id: u32,
    pub duration_ms: u32,
}

/// What one delivery puts into its picture and its `SpriteFrames`.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipContent {
    pub revision: ClipRevisionId,
    pub animation: String,
    pub plays: ClipPlays,
    /// Visible frames in play order, one cell each from left to right.
    pub frames: Vec<GodotClipFrame>,
    pub hidden: Vec<u32>,
    pub cell: Canvas,
    pub pivot: Point,
    pub hard_edges: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotCheckResults {
    pub import: GodotCheckResult,
    pub order: GodotCheckResult,
    pub timing: GodotCheckResult,
    pub foot_line: GodotCheckResult,
    pub trimmed_edges: GodotCheckResult,
}

/// Whose durations the `SpriteFrames` holds.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotClipTiming {
    Clip,
    Godot,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipDelivery {
    pub delivery_id: Uuid,
    pub status: GodotDeliveryStatus,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    pub clip: GodotClipContent,
    pub timing: GodotClipTiming,
    pub replaces: Option<Uuid>,
    pub res_folder: String,
    pub picture: GodotDeliveryFile,
    pub animation: GodotDeliveryFile,
    pub failure: Option<GodotClipError>,
    pub check: Option<GodotCheck<GodotCheckResults>>,
}

/// Durations that were edited in Godot and can be kept.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipEditedTiming {
    /// The delivered frames with the durations on disk.
    pub on_disk: Vec<GodotClipFrame>,
    /// The asked Revision's frames with the edited durations kept.
    pub kept: Vec<GodotClipFrame>,
    /// Whether keeping them still changes the `SpriteFrames`.
    pub kept_changes: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotClipDisk {
    New,
    Delivered {
        delivery_id: Uuid,
        /// Set when the files hold kept timing the asked Revision would lose.
        timing: Option<GodotClipEditedTiming>,
    },
    Edited {
        delivery_id: Uuid,
        picture: GodotFileOnDisk,
        animation: GodotFileOnDisk,
        timing: Option<GodotClipEditedTiming>,
    },
    Open {
        delivery_id: Uuid,
        picture: GodotOpenFile,
        animation: GodotOpenFile,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipView {
    pub asset_id: Uuid,
    pub name: String,
    pub target: GodotFilesTarget,
    pub picture: GodotPlannedFile,
    pub animation: GodotPlannedFile,
    /// Stands for what was at both paths. A start sends it back.
    pub seen: String,
    pub clip: GodotClipContent,
    pub disk: GodotClipDisk,
    /// Newest first.
    pub deliveries: Vec<GodotClipDelivery>,
    pub scenes: GodotScenes,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartGodotClipInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    /// The last delivery the user saw at this path.
    pub replaces: Option<Uuid>,
    /// `seen` of the view the user decided on.
    pub seen: String,
    pub timing: GodotClipTiming,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordGodotCheckInput {
    pub project_id: Uuid,
    pub delivery_id: Uuid,
    pub results: GodotCheckResults,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotClipFailure {
    #[error("This clip can't be read")]
    ClipUnavailable,
    #[error("This sprite sheet is too large to prepare")]
    SheetTooLarge,
    #[error("Other files occupy the clip's names in the delivery folder")]
    FileOccupied,
    #[error("The files in the Godot project changed")]
    FilesChanged,
    #[error("This delivery can't be read")]
    DeliveryUnavailable,
    #[error("This delivery moved on in the meantime")]
    DeliveryChanged,
    #[error("The delivery record can't be read or written")]
    HistoryUnreadable,
    #[error("The disk is full")]
    DiskFull,
    #[error("The Godot project folder can't be written")]
    WriteFailed,
    #[error("The file read back from the disk isn't the one we wrote")]
    ReadBackFailed,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(untagged)]
pub enum GodotClipError {
    #[error(transparent)]
    Target(#[from] GodotTargetError),
    #[error(transparent)]
    Clip(#[from] GodotClipFailure),
}

impl From<GodotFileFailure> for GodotClipError {
    fn from(failure: GodotFileFailure) -> Self {
        Self::Clip(match failure {
            GodotFileFailure::FileOccupied => GodotClipFailure::FileOccupied,
            GodotFileFailure::FilesChanged => GodotClipFailure::FilesChanged,
            GodotFileFailure::DeliveryUnavailable => GodotClipFailure::DeliveryUnavailable,
            GodotFileFailure::DeliveryChanged => GodotClipFailure::DeliveryChanged,
            GodotFileFailure::HistoryUnreadable => GodotClipFailure::HistoryUnreadable,
            GodotFileFailure::DiskFull => GodotClipFailure::DiskFull,
            GodotFileFailure::WriteFailed => GodotClipFailure::WriteFailed,
            GodotFileFailure::ReadBackFailed => GodotClipFailure::ReadBackFailed,
        })
    }
}

impl From<ClipError> for GodotClipError {
    fn from(error: ClipError) -> Self {
        match error {
            ClipError::ProjectRequired => GodotTargetError::ProjectRequired.into(),
            ClipError::SheetTooLarge => GodotClipFailure::SheetTooLarge.into(),
            _ => GodotClipFailure::ClipUnavailable.into(),
        }
    }
}
