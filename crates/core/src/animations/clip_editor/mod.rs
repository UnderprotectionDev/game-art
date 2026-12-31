//! Clip editing: the document a generated or approved clip opens as, the
//! edits that change it, and its approval as an immutable Revision.
mod catalog;
mod changes;
mod model;
mod picture;
mod session;
pub(crate) mod sprite_sheet;
mod state;
mod track;

pub(crate) use catalog::Catalog;
pub use model::*;
pub(crate) use picture::{MAX_PICTURES, Pictures};
pub use session::ClipEditor;
pub(crate) use session::{ClipSessions, SeenClip, WorkingEdit, read_poses};
pub(crate) use sprite_sheet::{ApprovedDirections, ApprovedSheet};
pub(crate) use state::{ClipState, DEFAULT_DURATION_MS, Replacements};
pub(crate) use track::track;
