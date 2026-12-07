pub mod providers;
mod settings;
pub use settings::{ArtType, GenerationSettings, Grid, TargetSize};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Immutable identity of the approved image, not a renderer-supplied path.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RevisionReference {
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    pub source_id: Uuid,
    pub sha256: String,
}

/// A verified snapshot of the Revision PNG for one provider attempt.
pub struct ResolvedReference {
    pub identity: RevisionReference,
    pub bytes: Vec<u8>,
}
