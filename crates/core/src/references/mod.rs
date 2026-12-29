//! Pictures kept for a purpose, and what a request sends of them.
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

/// A saved picture picked for one purpose. The result ID pins the exact
/// Revision, Candidate or imported PNG.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PickedReference {
    pub result_id: Uuid,
    pub purpose: ReferencePurpose,
}

pub fn are_distinct<'a>(items: impl IntoIterator<Item = &'a PickedReference>) -> bool {
    let mut seen = HashSet::new();
    items.into_iter().all(|item| seen.insert(item.result_id))
}

/// `kept` names the pictures the user picked but chose not to send.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct JobReferences {
    pub sent: Vec<PickedReference>,
    pub kept: Vec<PickedReference>,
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

mod sets;
pub use sets::*;
