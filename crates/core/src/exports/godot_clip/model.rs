//! The Godot clip delivery's transport types, shared with `packages/contracts`.
use crate::{
    animations::{
        ClipPlays,
        clip_editor::{Canvas, ClipError, ClipRevisionId, Point},
    },
    exports::GodotTargetError,
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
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
#[serde(rename_all = "camelCase")]
pub enum GodotCheckResult {
    Ok,
    Problem,
    Unchecked,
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

/// What the user saw in Godot.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotCheck {
    #[serde(with = "time::serde::rfc3339")]
    pub recorded_at: OffsetDateTime,
    pub godot_version: Option<String>,
    pub results: GodotCheckResults,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotClipFileState {
    Waiting,
    Written,
    Restored,
    Untouched,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipDeliveryFile {
    pub name: String,
    pub res_path: String,
    pub state: GodotClipFileState,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotClipStatus {
    Open,
    Delivered,
    Returned,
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
    pub status: GodotClipStatus,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    pub clip: GodotClipContent,
    pub timing: GodotClipTiming,
    pub replaces: Option<Uuid>,
    pub res_folder: String,
    pub picture: GodotClipDeliveryFile,
    pub animation: GodotClipDeliveryFile,
    pub failure: Option<GodotClipError>,
    pub check: Option<GodotCheck>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotClipFileOnDisk {
    Same,
    Edited,
    Missing,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipEditedTiming {
    /// The delivered frames with the durations on disk.
    pub on_disk: Vec<GodotClipFrame>,
    /// The asked Revision's frames with those durations kept.
    pub kept: Vec<GodotClipFrame>,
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
    },
    Edited {
        delivery_id: Uuid,
        picture: GodotClipFileOnDisk,
        animation: GodotClipFileOnDisk,
        timing: Option<GodotClipEditedTiming>,
    },
    Open {
        delivery_id: Uuid,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipTarget {
    pub root: PathBuf,
    pub res_folder: String,
    pub nearest_filter: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipFile {
    pub name: String,
    pub res_path: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipView {
    pub asset_id: Uuid,
    pub name: String,
    pub target: GodotClipTarget,
    pub picture: GodotClipFile,
    pub animation: GodotClipFile,
    pub clip: GodotClipContent,
    pub disk: GodotClipDisk,
    /// Newest first.
    pub deliveries: Vec<GodotClipDelivery>,
    pub scenes: Vec<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartGodotClipInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    /// The last delivery the user saw at this path.
    pub replaces: Option<Uuid>,
    pub timing: GodotClipTiming,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDeliveryInput {
    pub project_id: Uuid,
    pub delivery_id: Uuid,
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

impl From<ClipError> for GodotClipError {
    fn from(error: ClipError) -> Self {
        match error {
            ClipError::ProjectRequired => GodotTargetError::ProjectRequired.into(),
            ClipError::SheetTooLarge => GodotClipFailure::SheetTooLarge.into(),
            _ => GodotClipFailure::ClipUnavailable.into(),
        }
    }
}
