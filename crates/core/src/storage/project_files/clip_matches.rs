//! Clips recolored on this computer to match the approved directions of their
//! action. Each is one folder with `match.json` and its pose PNGs, published by
//! a single rename and never changed again. The Job that drew the source clip
//! stays its Job; no request was made for the match.
use super::{
    ClipWriteError, MAX_JSON_BYTES,
    clip_edits::{existing_directory, writable_directory},
    clip_revisions::{SavedPicture, publish_clip_folder, read_file, read_pictures},
    leftovers,
};
use crate::{
    animations::{
        Motion,
        clip_editor::{ClipLoopNote, ClipOrigin, ClipState, MAX_PICTURES},
    },
    editing::{ColorFamily, ColorMapping, deserialize_seed},
    projects::OwnedProject,
    styles::Palette,
};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use time::OffsetDateTime;
use uuid::Uuid;

const DIRECTORY: &str = "clip-matches";
const DOCUMENT: &str = "match.json";

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipMaterialRecipe {
    pub family: ColorFamily,
    /// What the user calls the material.
    pub name: Option<String>,
    pub mappings: Vec<ColorMapping>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipMatchRecipe {
    pub algorithm_version: u32,
    /// The clip that was recolored; its Revision when it was approved.
    pub source_result_id: Uuid,
    pub source_revision_id: Option<Uuid>,
    #[serde(deserialize_with = "deserialize_seed")]
    pub local_seed: String,
    pub materials: Vec<ClipMaterialRecipe>,
    /// The approved Revisions the colors come from.
    pub reference_revision_ids: Vec<Uuid>,
}

impl ClipMatchRecipe {
    pub(crate) const ALGORITHM_VERSION: u32 = 1;
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipMatchRecord {
    // The first two fields identify interrupted staging; keep their order.
    pub schema_version: u32,
    pub result_id: Uuid,
    /// The Job that drew the source clip.
    pub job_id: Uuid,
    pub operation_id: Uuid,
    pub motion: Motion,
    pub reference_revision_id: Uuid,
    /// The palette the source clip was drawn with.
    pub palette: Option<Palette>,
    pub recipe: ClipMatchRecipe,
    pub state: ClipState,
    pub pictures: Vec<SavedPicture>,
    pub loop_note: Option<ClipLoopNote>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

impl ClipMatchRecord {
    pub(crate) const SCHEMA_VERSION: u32 = 1;

    pub(crate) fn name(&self) -> &str {
        self.motion
            .clip_options()
            .map_or("Clip", |options| &options.name)
    }

    pub(crate) fn origin(&self) -> ClipOrigin {
        ClipOrigin {
            job_id: self.job_id,
            result_id: self.result_id,
            reference_revision_id: Some(self.reference_revision_id),
        }
    }

    fn valid(&self, result_id: Uuid) -> bool {
        self.schema_version == Self::SCHEMA_VERSION
            && self.result_id == result_id
            && self.recipe.algorithm_version == ClipMatchRecipe::ALGORITHM_VERSION
            && self.motion.clip_direction().is_some()
            && self.pictures.iter().all(|picture| picture.pose < 4)
            && self
                .state
                .valid(|pose| self.pictures.iter().any(|picture| picture.pose == pose))
    }
}

fn read_match(directory: &Path, result_id: Uuid) -> io::Result<ClipMatchRecord> {
    let bytes = read_file(&directory.join(DOCUMENT), MAX_JSON_BYTES)?;
    serde_json::from_slice::<ClipMatchRecord>(&bytes)
        .ok()
        .filter(|matched| matched.valid(result_id))
        .ok_or_else(|| io::ErrorKind::InvalidData.into())
}

/// A match that can't be read is left out, so its source clip shows again.
pub(crate) fn read_clip_matches(folder: &Path) -> io::Result<Vec<ClipMatchRecord>> {
    let Some(directory) = existing_directory(folder, DIRECTORY)? else {
        return Ok(vec![]);
    };
    let mut matches = Vec::new();
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let Some(result_id) = entry
            .file_name()
            .to_str()
            .and_then(|name| leftovers::named_id(name, "", ""))
        else {
            continue;
        };
        let read = read_match(&entry.path(), result_id).and_then(|matched| {
            read_pictures(&entry.path(), &matched.pictures)?;
            Ok(matched)
        });
        match read {
            Ok(matched) => matches.push(matched),
            Err(error) => {
                tracing::warn!(%result_id, kind = ?error.kind(), "Matched clip unavailable");
            }
        }
    }
    Ok(matches)
}

/// `None` for a clip that is not a match.
pub(crate) fn read_clip_match(
    folder: &Path,
    job_id: Uuid,
    result_id: Uuid,
) -> io::Result<Option<ClipMatchRecord>> {
    let Some(directory) = match_directory(folder, result_id)? else {
        return Ok(None);
    };
    let matched = read_match(&directory, result_id)?;
    if matched.job_id == job_id {
        Ok(Some(matched))
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

fn match_directory(folder: &Path, result_id: Uuid) -> io::Result<Option<PathBuf>> {
    Ok(existing_directory(folder, DIRECTORY)?
        .map(|directory| directory.join(result_id.to_string()))
        .filter(|directory| fs::symlink_metadata(directory).is_ok_and(|entry| entry.is_dir())))
}

pub(crate) fn read_match_pictures(
    folder: &Path,
    matched: &ClipMatchRecord,
) -> io::Result<[Option<Vec<u8>>; MAX_PICTURES]> {
    let directory = match_directory(folder, matched.result_id)?.ok_or(io::ErrorKind::NotFound)?;
    read_pictures(&directory, &matched.pictures)
}

pub(crate) fn publish_clip_match(
    project: &OwnedProject,
    matched: &ClipMatchRecord,
    pictures: &[(usize, &[u8])],
) -> Result<(), ClipWriteError> {
    let target =
        writable_directory(&project.project.folder, DIRECTORY)?.join(matched.result_id.to_string());
    let bytes = serde_json::to_vec_pretty(matched).map_err(io::Error::from)?;
    publish_clip_folder(project, &target, (DOCUMENT, &bytes), pictures)
}
