//! The Godot UI kit delivery's transport types, shared with
//! `packages/contracts`.
use crate::{
    exports::{
        GodotDeliveryStatus, GodotFileBefore, GodotFileFailure, GodotFileOnDisk, GodotFileState,
        GodotFilesTarget, GodotOpenFile, GodotTargetError,
    },
    ui_kits::{NineSliceSettings, UiKitPiece},
};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitRevision {
    pub revision_id: Uuid,
    pub number: u32,
}

/// An approved picture as a delivery writes it: the very bytes of its Revision.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitPicture {
    pub asset_id: Uuid,
    pub revision: GodotUiKitRevision,
    pub width: u32,
    pub height: u32,
    pub sha256: String,
}

/// A picture that the manifest lists.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitListedPicture {
    pub piece: UiKitPiece,
    pub asset_id: Uuid,
    pub revision: GodotUiKitRevision,
    pub width: u32,
    pub height: u32,
    pub sha256: String,
    pub res_path: String,
    /// The delivery that wrote it.
    pub delivery_id: Uuid,
    /// The margins used by the delivered Theme. Older records omit them.
    #[serde(default)]
    pub margins: Option<NineSliceSettings>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitDeliveryFile {
    /// None for the Theme and manifest.
    pub piece: Option<UiKitPiece>,
    pub name: String,
    pub res_path: String,
    pub before: GodotFileBefore,
    pub state: GodotFileState,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitDelivery {
    pub delivery_id: Uuid,
    pub status: GodotDeliveryStatus,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    pub kit_id: Uuid,
    pub name: String,
    /// The pieces this delivery renews. The others stay as they were.
    pub pieces: Vec<UiKitPiece>,
    /// Everything the manifest lists after this delivery, one for each piece.
    pub pictures: Vec<GodotUiKitListedPicture>,
    pub replaces: Option<Uuid>,
    pub res_folder: String,
    /// One picture for each of `pieces`, then the Theme if changed, then the manifest.
    pub files: Vec<GodotUiKitDeliveryFile>,
    pub failure: Option<GodotUiKitError>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitPieceView {
    pub piece: UiKitPiece,
    pub name: String,
    pub res_path: String,
    /// The active approved Revision.
    pub approved: Option<GodotUiKitPicture>,
    /// What the manifest lists for it.
    pub delivered: Option<GodotUiKitListedPicture>,
    /// The file at its path, compared with `delivered`.
    pub on_disk: Option<GodotFileOnDisk>,
    /// What a delivery of it finds at its path.
    pub before: GodotFileBefore,
    pub margins: Option<GodotUiKitMargins>,
    /// Delivering this piece would write the Theme to update its slots or restore its UID.
    pub restyles: bool,
    /// The approved picture or its margins differ from the delivery.
    pub due: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitMargins {
    pub settings: NineSliceSettings,
    pub saved: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitTheme {
    pub name: String,
    pub res_path: String,
    pub on_disk: Option<GodotFileOnDisk>,
    pub before: GodotFileBefore,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitFolder {
    pub name: String,
    pub res_path: String,
    pub exists: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitManifest {
    pub name: String,
    pub res_path: String,
    /// Compared with the last delivery. None before the first one.
    pub on_disk: Option<GodotFileOnDisk>,
    pub before: GodotFileBefore,
    /// The file as it is on disk now.
    pub text: Option<String>,
}

/// One file of an open delivery, read just now.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotUiKitOpenFile {
    pub name: String,
    pub now: GodotOpenFile,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotUiKitDisk {
    New,
    /// The pictures, Theme and manifest are as they were delivered.
    Delivered {
        delivery_id: Uuid,
    },
    Edited {
        delivery_id: Uuid,
    },
    Open {
        delivery_id: Uuid,
        files: Vec<GodotUiKitOpenFile>,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitView {
    pub kit_id: Uuid,
    pub name: String,
    pub target: GodotFilesTarget,
    pub folder: GodotUiKitFolder,
    pub manifest: GodotUiKitManifest,
    pub theme: GodotUiKitTheme,
    /// Every planned, approved or delivered piece.
    pub pieces: Vec<GodotUiKitPieceView>,
    /// Stands for the files as they were found and for the approved Revisions.
    pub seen: String,
    pub disk: GodotUiKitDisk,
    /// Newest first.
    pub deliveries: Vec<GodotUiKitDelivery>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitInput {
    pub project_id: Uuid,
    pub kit_id: Uuid,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartGodotUiKitInput {
    pub project_id: Uuid,
    pub kit_id: Uuid,
    pub pieces: Vec<UiKitPiece>,
    /// The last delivery the user saw in this folder.
    pub replaces: Option<Uuid>,
    /// `seen` of the view the user decided on.
    pub seen: String,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotUiKitFileInput {
    pub project_id: Uuid,
    pub kit_id: Uuid,
    pub piece: UiKitPiece,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotUiKitFailure {
    #[error("An approved picture of this UI kit can't be read")]
    KitUnavailable,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(untagged)]
pub enum GodotUiKitError {
    #[error(transparent)]
    Target(#[from] GodotTargetError),
    #[error(transparent)]
    File(#[from] GodotFileFailure),
    #[error(transparent)]
    Kit(#[from] GodotUiKitFailure),
}
