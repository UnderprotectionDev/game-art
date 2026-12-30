//! The transport types of a delivery that holds one action in several
//! directions, shared with `packages/contracts`.
use crate::{
    animations::{
        ClipPlays,
        clip_editor::{Canvas, ClipRevisionId, Point},
    },
    characters::Facing,
    exports::{
        GodotCheck, GodotCheckResults, GodotClipError, GodotClipFrame, GodotClipTiming,
        GodotDeliveryStatus, GodotFileBefore, GodotFileOnDisk, GodotFileState, GodotFilesTarget,
        GodotOpenFile, GodotScenes,
    },
};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetFrame {
    pub id: u32,
    pub duration_ms: u32,
    /// How far the root stands above the ground line.
    pub root_offset: i32,
    /// The earlier frame that shows the same drawing.
    pub repeats: Option<u32>,
}

impl GodotClipSetFrame {
    pub(super) fn timed(&self) -> GodotClipFrame {
        GodotClipFrame {
            id: self.id,
            duration_ms: self.duration_ms,
        }
    }
}

/// One direction as its picture and the `SpriteFrames` hold it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDirectionClip {
    pub facing: Facing,
    /// `walk_nw`, the name to play in Godot.
    pub animation: String,
    pub asset_id: Uuid,
    pub revision: ClipRevisionId,
    pub plays: ClipPlays,
    /// Visible frames in play order.
    pub frames: Vec<GodotClipSetFrame>,
    /// All of `frames` played once.
    pub length_ms: u32,
    pub hidden: Vec<u32>,
    /// The set's cell, or a larger one around the same feet.
    pub cell: Canvas,
    pub pivot: Point,
    pub hard_edges: bool,
}

/// What the picture of one direction holds.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotClipSetPicture {
    pub width: u32,
    pub height: u32,
    /// Cells the animation plays.
    pub cells: u32,
    /// Cells of the picture. A repeated drawing is in it once.
    pub poses: u32,
}

/// What a delivery does with a file.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotFileChange {
    New,
    Changes,
    /// Never opened for writing.
    LeftAlone,
}

/// One file of the set, and what a delivery would do with it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetFile {
    pub name: String,
    pub res_path: String,
    /// The direction of a picture. None for the `SpriteFrames`.
    pub facing: Option<Facing>,
    /// As it is after this delivery. None for the `SpriteFrames`.
    pub picture: Option<GodotClipSetPicture>,
    pub before: GodotFileBefore,
    pub change: GodotFileChange,
}

/// One file that a delivery writes.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetDeliveryFile {
    pub name: String,
    pub res_path: String,
    /// The direction of a picture. None for the `SpriteFrames`.
    pub facing: Option<Facing>,
    pub picture: Option<GodotClipSetPicture>,
    pub before: GodotFileBefore,
    pub state: GodotFileState,
}

/// One file of an open delivery, read just now.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotClipSetOpenFile {
    pub name: String,
    pub now: GodotOpenFile,
}

/// The character's own folder inside the delivery folder.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetFolder {
    pub name: String,
    pub res_path: String,
    /// A delivery makes it when it is missing.
    pub exists: bool,
}

/// The approved Revision of a direction, compared with the delivered one.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotDirectionChange {
    /// Approved, but not delivered.
    New {
        to: ClipRevisionId,
    },
    Changed {
        from: ClipRevisionId,
        to: ClipRevisionId,
    },
    Same {
        revision: ClipRevisionId,
    },
    /// No clip is approved for it.
    Missing,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDirectionPlan {
    pub facing: Facing,
    pub animation: String,
    pub change: GodotDirectionChange,
    pub selected: bool,
    /// The direction in the Godot project, its picture and its animation.
    /// `Edited` is more than its timing. `Missing` without an `after` was
    /// deleted from the `SpriteFrames` and stays deleted.
    /// None before its first delivery.
    pub on_disk: Option<GodotFileOnDisk>,
    /// Whether Godot plays durations that its Revision does not have.
    pub timing_edited: bool,
    /// Whether this delivery would replace an edit beyond timing.
    pub loses_edit: bool,
    /// As last delivered, with what was edited in Godot where we can read it.
    pub before: Option<GodotDirectionClip>,
    /// None when the `SpriteFrames` will not hold it.
    pub after: Option<GodotDirectionClip>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotClipSetDisk {
    New,
    Delivered {
        delivery_id: Uuid,
    },
    /// A file of the set is edited or gone. `GodotClipSetFile::before` tells
    /// which.
    Edited {
        delivery_id: Uuid,
    },
    Open {
        delivery_id: Uuid,
        /// In the order they are written.
        files: Vec<GodotClipSetOpenFile>,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetDelivery {
    pub delivery_id: Uuid,
    pub status: GodotDeliveryStatus,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    pub character_asset_id: Uuid,
    pub action: String,
    /// The directions this delivery renewed. The others stay as they were.
    pub facings: Vec<Facing>,
    /// Whose durations the renewed directions hold.
    pub timing: GodotClipTiming,
    /// The cell and foot point of the first delivery. They never change.
    pub cell: Canvas,
    pub pivot: Point,
    /// Everything the `SpriteFrames` holds, clockwise from north.
    pub directions: Vec<GodotDirectionClip>,
    pub replaces: Option<Uuid>,
    /// The character's folder.
    pub res_folder: String,
    /// The files it writes, one picture for each of `facings` and the
    /// `SpriteFrames`, which comes first when it is new. The pictures are
    /// always written before it.
    pub files: Vec<GodotClipSetDeliveryFile>,
    pub failure: Option<GodotClipError>,
    pub check: Option<GodotCheck<GodotCheckResults>>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetView {
    pub character_asset_id: Uuid,
    pub character_name: String,
    pub action: String,
    pub target: GodotFilesTarget,
    pub folder: GodotClipSetFolder,
    /// First the files this delivery writes, then the ones it leaves alone.
    /// The `SpriteFrames` leads when it is new, else it follows the pictures
    /// that change.
    pub files: Vec<GodotClipSetFile>,
    /// Stands for the files to write as they were found and for the selected
    /// Revisions. A start sends it back.
    pub seen: String,
    pub cell: Canvas,
    pub pivot: Point,
    /// All eight, clockwise from north.
    pub directions: Vec<GodotDirectionPlan>,
    pub disk: GodotClipSetDisk,
    /// Newest first.
    pub deliveries: Vec<GodotClipSetDelivery>,
    pub scenes: GodotScenes,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotClipSetInput {
    pub project_id: Uuid,
    pub character_asset_id: Uuid,
    pub action: String,
    /// The directions to deliver. None for every new or changed one, and every
    /// one whose picture is gone, but none that was deleted in Godot.
    pub facings: Option<Vec<Facing>>,
    pub timing: GodotClipTiming,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartGodotClipSetInput {
    pub project_id: Uuid,
    pub character_asset_id: Uuid,
    pub action: String,
    pub facings: Vec<Facing>,
    pub timing: GodotClipTiming,
    /// The last delivery the user saw at this path.
    pub replaces: Option<Uuid>,
    /// `seen` of the view the user decided on.
    pub seen: String,
}
