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
        GodotDeliveryFile, GodotDeliveryStatus, GodotFileOnDisk, GodotFilesTarget, GodotOpenFile,
        GodotPlannedFile, GodotScenes,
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

/// One direction as the two files hold it.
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
    pub hidden: Vec<u32>,
    /// The picture row where this direction's cells start.
    pub top: u32,
    /// The set's cell, or a larger one around the same feet.
    pub cell: Canvas,
    pub pivot: Point,
    pub hard_edges: bool,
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
    /// The direction in the Godot project. `Edited` is more than its timing.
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

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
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
    Edited {
        delivery_id: Uuid,
        picture: GodotFileOnDisk,
        animation: GodotFileOnDisk,
    },
    Open {
        delivery_id: Uuid,
        picture: GodotOpenFile,
        animation: GodotOpenFile,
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
    /// Everything the files hold, clockwise from north.
    pub directions: Vec<GodotDirectionClip>,
    pub replaces: Option<Uuid>,
    pub res_folder: String,
    pub picture: GodotDeliveryFile,
    pub animation: GodotDeliveryFile,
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
    pub picture: GodotPlannedFile,
    pub animation: GodotPlannedFile,
    /// Stands for what was at both paths and for the selected Revisions. A
    /// start sends it back.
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
    /// The directions to deliver. None for every new or changed one.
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
