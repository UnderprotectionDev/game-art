//! Four and eight direction views of one approved character: what a view
//! request asks for, the local preparation of its answer, and the review of
//! each direction on its own.

mod intent;
mod picture;
mod recipe;
mod views;

pub use intent::{CameraAngle, CarriedItem, Facing, Held, Side, ViewIntent, ViewPlan};
pub use picture::ViewChecks;
pub(crate) use recipe::ViewRecipe;
pub use views::{
    ApproveViewInput, CharacterPalette, CharacterView, CharacterViews, CharacterViewsInput,
    ProjectCharacters, RejectViewInput, ViewAnswers, ViewError, ViewPreview, ViewPreviewInput,
    ViewPreviewMetadata, ViewProblem, ViewRejection, prepare_characters,
};
pub(crate) use views::{check_facing, check_request};
