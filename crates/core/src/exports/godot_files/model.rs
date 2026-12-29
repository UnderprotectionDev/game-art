//! What every two-file Godot delivery says the same way, shared with
//! `packages/contracts`: a picture, and the resource that reads it.
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotCheckResult {
    Ok,
    Problem,
    Unchecked,
}

/// What the user saw in Godot.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotCheck<Results> {
    #[serde(with = "time::serde::rfc3339")]
    pub recorded_at: OffsetDateTime,
    pub godot_version: Option<String>,
    pub results: Results,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotFileState {
    Waiting,
    Written,
    Restored,
    Untouched,
    /// Someone else changed it, so going back left it alone.
    Left,
}

/// What is at a file's path before a delivery.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotFileBefore {
    Nothing,
    /// What the delivery wants is already there, so it does not write the file.
    Same,
    /// What the last delivery put there.
    Delivered,
    Edited,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDeliveryFile {
    pub name: String,
    pub res_path: String,
    pub before: GodotFileBefore,
    pub state: GodotFileState,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotDeliveryStatus {
    Open,
    Delivered,
    Returned,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotFileOnDisk {
    Same,
    Edited,
    Missing,
}

/// One file of an open delivery, read just now.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotOpenFile {
    /// As the delivery found it.
    Before,
    /// As it should be.
    After,
    /// We wrote it, but it did not read back right.
    Misread,
    /// Someone else changed it.
    Other,
    /// Someone else removed it.
    Missing,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotFilesTarget {
    pub res_folder: String,
    pub nearest_filter: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotPlannedFile {
    pub name: String,
    pub res_path: String,
    pub before: GodotFileBefore,
}

/// Text scenes that name the resource.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotScenes {
    pub names: Vec<String>,
    /// False when the search stopped at a limit.
    pub complete: bool,
}

impl GodotScenes {
    /// Of a resource that was never delivered.
    pub(in crate::exports) fn none() -> Self {
        Self {
            names: Vec::new(),
            complete: true,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDeliveryInput {
    pub project_id: Uuid,
    pub delivery_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotFileFailure {
    #[error("Other files occupy these names in the delivery folder")]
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
