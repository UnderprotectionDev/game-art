//! The two approved textures a terrain is made from: what the user saw, what the
//! atlas remembers, and what the project holds now.

use crate::{generation::RevisionReference, storage::project_files::relative_path};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use time::OffsetDateTime;

/// A texture as the user saw it. `sha256` is of the PNG on disk.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainSourceRef {
    pub revision: RevisionReference,
    pub sha256: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainSources {
    /// Lies on top; its edge is drawn over the other one.
    pub upper: TerrainSourceRef,
    pub lower: TerrainSourceRef,
}

/// A texture in the record of an atlas. `name` and `path` are the Asset name
/// and the PNG at the time the atlas was made.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RecordedSource {
    pub(crate) revision: RevisionReference,
    pub(crate) sha256: String,
    pub(crate) name: String,
    #[serde(with = "relative_path")]
    pub(crate) path: PathBuf,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RecordedSources {
    pub(crate) upper: RecordedSource,
    pub(crate) lower: RecordedSource,
}

impl RecordedSources {
    pub(crate) fn both(&self) -> [&RecordedSource; 2] {
        [&self.upper, &self.lower]
    }
}

/// Why a rebuild can't use a texture.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SourceProblem {
    Missing,
    Unreadable,
    Size,
    Seams,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum SourceNow {
    Same {},
    Changed {
        revision: RevisionReference,
        sha256: String,
        #[serde(with = "time::serde::rfc3339")]
        saved_at: OffsetDateTime,
    },
    Unusable {
        reason: SourceProblem,
        /// Of the file, when there is one.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        sha256: Option<String>,
    },
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainSource {
    pub revision: RevisionReference,
    pub sha256: String,
    pub name: String,
    #[serde(with = "relative_path")]
    pub path: PathBuf,
    /// The same Asset now.
    pub now: SourceNow,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainOrigin {
    pub upper: TerrainSource,
    pub lower: TerrainSource,
}

impl TerrainSource {
    pub(super) fn recorded(&self) -> RecordedSource {
        RecordedSource {
            revision: self.revision.clone(),
            sha256: self.sha256.clone(),
            name: self.name.clone(),
            path: self.path.clone(),
        }
    }
}

impl TerrainOrigin {
    pub(super) fn both_mut(&mut self) -> [&mut TerrainSource; 2] {
        [&mut self.upper, &mut self.lower]
    }

    pub(crate) fn new(sources: RecordedSources, [upper, lower]: [SourceNow; 2]) -> Self {
        let source = |recorded: RecordedSource, now| TerrainSource {
            revision: recorded.revision,
            sha256: recorded.sha256,
            name: recorded.name,
            path: recorded.path,
            now,
        };
        Self {
            upper: source(sources.upper, upper),
            lower: source(sources.lower, lower),
        }
    }
}
