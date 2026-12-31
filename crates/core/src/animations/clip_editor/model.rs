//! The clip editor's transport types, shared with `packages/contracts`.
use crate::{animations::ClipPlays, characters::ViewIntent};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ClipTarget {
    /// A generated clip before its first approval.
    Candidate {
        job_id: Uuid,
        result_id: Uuid,
    },
    Asset {
        asset_id: Uuid,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipOrigin {
    pub job_id: Uuid,
    pub result_id: Uuid,
    /// Absent for an effect, which no character is drawn in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_revision_id: Option<Uuid>,
}

/// The place of a clip among the directions of one character's action. A redraw
/// of the same direction becomes the next Revision of the same clip.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipDirection {
    /// "Walk". Stays the same when the clip is renamed.
    pub action: String,
    pub view: ViewIntent,
}

impl ClipDirection {
    pub(crate) fn is_of(&self, character_asset_id: Uuid, action: &str) -> bool {
        self.view.character_asset_id == character_asset_id && self.action == action
    }

    /// The plan may differ: the camera or equipment can change before a redraw.
    pub(crate) fn same_place(&self, other: &Self) -> bool {
        self.is_of(other.view.character_asset_id, &other.action)
            && self.view.facing == other.view.facing
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ClipLoopNote {
    Intended,
    Stutter,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipFrame {
    pub id: u32,
    pub picture: String,
    pub duration_ms: u32,
    pub hidden: bool,
    pub pivot: Point,
    pub root_offset: i32,
    pub feet: i32,
    pub feet_x: i32,
    pub position: Point,
    pub edge: Option<EdgeContact>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum EdgeSide {
    Right,
    Left,
    Top,
    Bottom,
}

/// Where a Frame's opaque pixels touch the edge of its picture or of the clip
/// canvas, in clip canvas px.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct EdgeContact {
    pub side: EdgeSide,
    /// The column or row the edge lies on.
    pub at: i32,
    /// The touching span along the edge.
    pub from: i32,
    pub to: i32,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipLoopMeasure {
    pub last: u32,
    pub first: u32,
    pub shift_x: i32,
    pub shift_y: i32,
    pub shift: u32,
    pub held_frame: u32,
    pub held_ms: u32,
    pub neighbour_ms: u32,
    pub jump: bool,
    pub hold: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipRevisionId {
    pub revision_id: Uuid,
    pub number: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Canvas {
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipTrack {
    pub revision: Option<ClipRevisionId>,
    pub plays: ClipPlays,
    pub frames: Vec<ClipFrame>,
    pub ground_y: i32,
    pub root: Point,
    pub canvas: Canvas,
    pub length_ms: u32,
    #[serde(rename = "loop")]
    pub loop_point: Option<ClipLoopMeasure>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ClipChange {
    Duration {
        frame: u32,
        from: u32,
        to: u32,
    },
    Hidden {
        frame: u32,
    },
    Shown {
        frame: u32,
    },
    Deleted {
        frame: u32,
    },
    Repeated {
        frame: u32,
        of: u32,
    },
    Moved {
        frame: u32,
        after: Option<u32>,
    },
    Pivot {
        frame: u32,
        from: Point,
        to: Point,
    },
    Height {
        frame: u32,
        from: i32,
        to: i32,
        in_air: bool,
    },
    Picture {
        frame: u32,
    },
    Ground {
        from: i32,
        to: i32,
    },
    Plays {
        to: ClipPlays,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum WriteFailure {
    DiskFull,
    WriteFailed,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Unsaved {
    pub reason: WriteFailure,
    /// What closing the Project now would lose.
    pub changes: Vec<ClipChange>,
    /// What the last written edit holds, measured from the base.
    pub saved: Vec<ClipChange>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipDocument {
    pub target: ClipTarget,
    pub name: String,
    pub origin: ClipOrigin,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direction: Option<ClipDirection>,
    pub picture_size: u32,
    pub version: u32,
    pub base: ClipTrack,
    pub previous: Option<ClipTrack>,
    pub edit: ClipTrack,
    pub changes: Vec<ClipChange>,
    pub unsaved: Option<Unsaved>,
    pub edit_unreadable: bool,
    pub can_undo: bool,
    pub can_redo: bool,
    pub loop_note: Option<ClipLoopNote>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ClipAction {
    Move { frame: u32, to: usize },
    SetDuration { frame: u32, duration_ms: u32 },
    SetHidden { frame: u32, hidden: bool },
    Delete { frame: u32 },
    Repeat { frame: u32 },
    SetPivot { frame: u32, pivot: Point },
    PivotToAll { frame: u32 },
    SetRootOffset { frame: u32, root_offset: i32 },
    SetGround { y: i32 },
    ResetFrame { frame: u32 },
    SetPlays { plays: ClipPlays },
    SetLoopNote { note: Option<ClipLoopNote> },
    Undo,
    Redo,
    Discard,
    Save,
    DropUnsaved,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OpenClipInput {
    pub project_id: Uuid,
    pub target: ClipTarget,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revision_id: Option<Uuid>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EditClipInput {
    pub project_id: Uuid,
    pub target: ClipTarget,
    pub action: ClipAction,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum ApproveAs {
    /// The next Revision of an approved clip.
    Revision,
    /// A new Asset: the first approval, or one apart from this clip.
    Asset { name: String },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApproveClipInput {
    pub project_id: Uuid,
    pub target: ClipTarget,
    pub version: u32,
    #[serde(rename = "as")]
    pub approve_as: ApproveAs,
    pub operation_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reskin_review: Option<ReskinReview>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReskinReview {
    pub identity_approved: bool,
    pub motion_approved: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ActiveClipRevision {
    pub revision_id: Uuid,
    pub number: u32,
    /// Visible Frames only.
    pub frames: u32,
    pub length_ms: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipAsset {
    pub asset_id: Uuid,
    pub name: String,
    pub origin: ClipOrigin,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direction: Option<ClipDirection>,
    pub separate: bool,
    pub active: ActiveClipRevision,
    pub edited: bool,
    pub edit_unreadable: bool,
    /// The generated results approved as a Revision of this clip.
    pub approved_result_ids: Vec<Uuid>,
    /// The AI results those were made from on this Mac.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub made_from_result_ids: Vec<Uuid>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct ClipList {
    pub clips: Vec<ClipAsset>,
    pub damaged: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpriteSheetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    /// The approved Revision to pack; none for the active one.
    pub revision_id: Option<Uuid>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct SpriteSheetFile {
    pub name: String,
    /// Relative to the Project folder, with forward slashes.
    pub path: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpriteSheet {
    pub asset_id: Uuid,
    pub name: String,
    /// Absent for an effect.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_revision_id: Option<Uuid>,
    /// Oldest first. The last one is active.
    pub revisions: Vec<ClipRevisionId>,
    /// The packed Revision. Its canvas is one cell, and its visible Frames
    /// fill the cells from left to right in one row.
    pub track: ClipTrack,
    pub width: u32,
    pub height: u32,
    /// Distinct colours of the pixels that aren't fully clear.
    pub colours: u32,
    /// Whether every pixel is fully clear or fully solid.
    pub hard_edges: bool,
    pub file: SpriteSheetFile,
    /// Why the file isn't in the Project folder.
    pub failure: Option<WriteFailure>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ClipError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("This clip can't be read")]
    ClipUnavailable,
    #[error("This sprite sheet is too large to prepare")]
    SheetTooLarge,
    #[error("A frame of this clip has no picture yet")]
    ClipUnfinished,
    #[error("That change doesn't fit this clip")]
    EditInvalid,
    #[error("The working edit of this clip can't be read")]
    EditUnreadable,
    #[error("The clip changed since it was reviewed")]
    EditStale,
    #[error("Nothing changed since the last approval")]
    NothingToApprove,
    #[error("Enter a name with 1 to 80 characters")]
    NameInvalid,
    /// One direction of a character is first approved with the answers to its
    /// own questions.
    #[error("Check the direction of this clip first")]
    DirectionReviewRequired,
    #[error("Approve both the character identity and the motion first")]
    ReskinReviewRequired,
    #[error("The disk is full")]
    DiskFull,
    #[error("The project folder can't be written")]
    WriteFailed,
}

/// An opened clip and one PNG for every picture its document names.
#[derive(Clone, Debug)]
pub struct OpenedClip {
    pub document: ClipDocument,
    pub pictures: std::collections::BTreeMap<String, Vec<u8>>,
}
