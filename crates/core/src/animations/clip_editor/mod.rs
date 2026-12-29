//! Clip editing: the document a generated or approved clip opens as, the
//! edits that change it, and its approval as an immutable Revision.
mod catalog;
mod changes;
mod model;
mod palette;
mod picture;
mod session;
pub(crate) mod sprite_sheet;
mod state;
mod track;

pub(crate) use catalog::Catalog;
pub use model::*;
pub use palette::*;
pub use session::ClipEditor;
pub(crate) use session::{ClipSessions, WorkingEdit};
pub(crate) use sprite_sheet::{ApprovedDirections, ApprovedSheet};
pub(crate) use state::{ClipState, Replacements};
