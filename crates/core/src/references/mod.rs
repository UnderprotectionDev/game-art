//! Pictures kept for a purpose, and what a request sends of them.
mod checks;
mod sets;
pub use checks::{
    AnswerCheckInput, CheckAnswer, CheckError, ListChecksInput, ProjectChecks, ReferenceCheck,
    prepare_checks,
};
pub(crate) use checks::{answered_checks, checks_passed};
pub use sets::*;

use crate::generation::RevisionReference;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

/// Pictures one request sends unless Codex is known to take fewer. More need a
/// recorded acceptance with a real session (ticket 30.02).
pub const REFERENCE_LIMIT: usize = 2;

/// What Codex should take from a picture.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum ReferencePurpose {
    Character,
    Pose,
    Style,
}

impl ReferencePurpose {
    /// The role a Generation Record saves.
    pub(crate) fn role(self) -> &'static str {
        match self {
            Self::Character => "character",
            Self::Pose => "pose",
            Self::Style => "style",
        }
    }

    fn direction(self) -> &'static str {
        match self {
            Self::Character => {
                "is the character: keep its face, armour and colours. Do not copy its pose when another image or the request gives one."
            }
            Self::Pose => {
                "is the pose: copy only the position of the body and limbs. Do not copy its face, clothes, colours or drawing style."
            }
            Self::Style => {
                "is the style: copy only its line, shading and mood. Do not copy its subject."
            }
        }
    }
}

/// A saved picture picked for one purpose. The result ID pins the exact
/// Revision, Candidate or imported PNG.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PickedReference {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expected_sha256: Option<String>,
}

pub fn are_distinct<'a>(items: impl IntoIterator<Item = &'a PickedReference>) -> bool {
    distinct_pictures(items.into_iter().map(|item| item.result_id))
}

pub(crate) fn distinct_pictures(result_ids: impl IntoIterator<Item = Uuid>) -> bool {
    let mut seen = HashSet::new();
    result_ids
        .into_iter()
        .all(|result_id| seen.insert(result_id))
}

/// `kept` names the pictures the user picked but chose not to send.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct JobReferences {
    pub sent: Vec<PickedReference>,
    pub kept: Vec<PickedReference>,
}

impl JobReferences {
    pub(crate) fn picked(&self) -> impl Iterator<Item = &PickedReference> {
        self.sent.iter().chain(&self.kept)
    }

    pub(crate) fn valid(&self) -> bool {
        !self.sent.is_empty() && are_distinct(self.picked())
    }

    /// Each sent picture's job, in the order the images are attached.
    pub(crate) fn prompt_direction(&self) -> String {
        let mut direction =
            String::from("Each attached image has one job. Create a new independent image.");
        for (index, item) in self.sent.iter().enumerate() {
            direction.push_str(&format!(
                " Image {} {}",
                index + 1,
                item.purpose.direction()
            ));
        }
        direction
    }
}

/// Immutable identity of a saved picture, approved or not.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PictureIdentity {
    pub result_id: Uuid,
    pub source_id: Uuid,
    pub sha256: String,
    pub revision: Option<RevisionReference>,
}

/// A verified snapshot of a saved picture's PNG.
pub struct ResolvedPicture {
    pub identity: PictureIdentity,
    pub width: u32,
    pub height: u32,
    pub bytes: Vec<u8>,
}

/// The pictures of one Attempt. `pictures` follows the order of `request.sent`.
pub struct ResolvedReferences {
    pub request: JobReferences,
    pub pictures: Vec<ResolvedPicture>,
}
