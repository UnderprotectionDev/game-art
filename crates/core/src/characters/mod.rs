//! Character Cards and the generation and review of direction views.

mod card;
mod clip_match;
mod clips;
mod intent;
mod picture;
mod recipe;
mod views;

pub use card::{
    CharacterCard, CharacterCards, CharacterError, CharacterLink, CharacterLinkKind,
    LinkCharacterAssetInput, OpenCharacters, UnlinkCharacterAssetInput, link, list, prepare,
    unlink,
};
pub(crate) use card::{MAX_LINKS, normalize_note};
pub use clip_match::{
    ClipMatch, ClipMatchChecks, ClipMatchGroup, ClipMatchInput, ClipMatchPreview,
    ClipMatchReference, ClipMaterialName, SaveClipMatchInput, SavedClipMatch,
};
pub use clips::{
    ActionClips, ApproveDirectionClipInput, ApprovedClip, CharacterClips, ClipDirectionError,
    ClipRequest, DirectionClip, PendingClip, RejectDirectionClipInput, ReplacedClip,
};
pub(crate) use clips::{check_clip_request, resolve_clip_reference};
pub(crate) use intent::valid_view_size;
pub use intent::{CameraAngle, CarriedItem, Facing, Held, SavedView, Side, ViewIntent, ViewPlan};
pub use picture::ViewChecks;
pub(crate) use recipe::ViewRecipe;
pub use views::{
    ApproveViewInput, CharacterPalette, CharacterView, CharacterViews, CharacterViewsInput,
    ProjectCharacters, RejectViewInput, ViewAnswers, ViewError, ViewPreview, ViewPreviewInput,
    ViewPreviewMetadata, ViewProblem, ViewRejection, prepare_characters,
};
pub(crate) use views::{check_request, check_retry};
