//! Effects edited on this Mac. Each is one folder with `effect.json` and a PNG
//! for every frame, published by a single rename and never changed again. The
//! Job that drew the first effect stays its Job; no request was made.
use super::{
    ClipWriteError, MAX_JSON_BYTES, MAX_PNG_BYTES,
    clip_edits::{existing_directory, writable_directory},
    clip_revisions::{SavedPicture, picture_name, publish_clip_folder, read_file},
    leftovers, png_hash,
};
use crate::{
    projects::OwnedProject,
    vfx::{VfxCandidate, VfxIntent, VfxRecipe},
};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use time::OffsetDateTime;
use uuid::Uuid;

const DIRECTORY: &str = "vfx-candidates";
const DOCUMENT: &str = "effect.json";

/// What an edit did to one frame and its saved picture can't show.
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SavedVfxEdit {
    pub own_colour_lost: u32,
    pub transparency_changed: u32,
    pub broken_lines: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct VfxCandidateRecord {
    // The first two fields identify interrupted staging; keep their order.
    pub schema_version: u32,
    pub result_id: Uuid,
    /// The Job that drew the first effect.
    pub job_id: Uuid,
    pub operation_id: Uuid,
    pub parent_result_id: Uuid,
    /// The effect the AI drew, whose PNG is never changed.
    pub source_result_id: Uuid,
    pub ai_requests: u32,
    pub algorithm_version: u32,
    pub recipe: VfxRecipe,
    pub intent: VfxIntent,
    /// One for each frame, in order.
    pub edits: Vec<SavedVfxEdit>,
    pub pictures: Vec<SavedPicture>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

impl VfxCandidateRecord {
    pub(crate) const SCHEMA_VERSION: u32 = 1;
    pub(crate) const ALGORITHM_VERSION: u32 = 1;

    fn valid(&self, result_id: Uuid) -> bool {
        let frames = usize::from(self.intent.frames);
        self.schema_version == Self::SCHEMA_VERSION
            && self.algorithm_version == Self::ALGORITHM_VERSION
            && self.result_id == result_id
            && self.ai_requests == 0
            && self.recipe.valid()
            && self.edits.len() == frames
            && self.pictures.iter().map(|p| p.pose).eq(0..frames)
    }

    pub(crate) fn candidate(&self) -> VfxCandidate {
        VfxCandidate {
            result_id: self.result_id,
            parent_result_id: Some(self.parent_result_id),
            recipe: Some(self.recipe),
        }
    }
}

/// A saved effect with the PNG of every frame, checked against its hash.
pub(crate) struct SavedVfx {
    pub record: VfxCandidateRecord,
    pub frames: Vec<Vec<u8>>,
}

fn candidate_directory(folder: &Path, result_id: Uuid) -> io::Result<Option<PathBuf>> {
    Ok(existing_directory(folder, DIRECTORY)?
        .map(|directory| directory.join(result_id.to_string()))
        .filter(|directory| fs::symlink_metadata(directory).is_ok_and(|entry| entry.is_dir())))
}

fn read_record(directory: &Path, result_id: Uuid) -> io::Result<VfxCandidateRecord> {
    let bytes = read_file(&directory.join(DOCUMENT), MAX_JSON_BYTES)?;
    serde_json::from_slice::<VfxCandidateRecord>(&bytes)
        .ok()
        .filter(|record| record.valid(result_id))
        .ok_or_else(|| io::ErrorKind::InvalidData.into())
}

/// `None` for an effect that was not saved by an edit.
pub(crate) fn read_vfx_candidate(
    folder: &Path,
    result_id: Uuid,
) -> io::Result<Option<VfxCandidateRecord>> {
    candidate_directory(folder, result_id)?
        .map(|directory| read_record(&directory, result_id))
        .transpose()
}

/// `None` for an effect that was not saved by an edit.
pub(crate) fn saved_frames(folder: &Path, result_id: Uuid) -> io::Result<Option<SavedVfx>> {
    let Some(directory) = candidate_directory(folder, result_id)? else {
        return Ok(None);
    };
    let record = read_record(&directory, result_id)?;
    let frames = record
        .pictures
        .iter()
        .map(|picture| {
            let bytes = read_file(&directory.join(picture_name(picture.pose)), MAX_PNG_BYTES)?;
            if png_hash(&bytes) == picture.sha256 {
                Ok(bytes)
            } else {
                Err(io::ErrorKind::InvalidData.into())
            }
        })
        .collect::<io::Result<_>>()?;
    Ok(Some(SavedVfx { record, frames }))
}

/// Oldest first. A Candidate whose record can't be read is left out.
pub(crate) fn read_vfx_candidates(folder: &Path) -> io::Result<Vec<VfxCandidateRecord>> {
    let Some(directory) = existing_directory(folder, DIRECTORY)? else {
        return Ok(vec![]);
    };
    let mut records = Vec::new();
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let Some(result_id) = entry
            .file_name()
            .to_str()
            .and_then(|name| leftovers::named_id(name, "", ""))
        else {
            continue;
        };
        match read_record(&entry.path(), result_id) {
            Ok(record) => records.push(record),
            Err(error) => {
                tracing::warn!(%result_id, kind = ?error.kind(), "Edited effect unavailable");
            }
        }
    }
    records.sort_by_key(|record| (record.created_at, record.result_id));
    Ok(records)
}

pub(crate) fn publish_vfx_candidate(
    project: &OwnedProject,
    record: &VfxCandidateRecord,
    frames: &[Vec<u8>],
) -> Result<(), ClipWriteError> {
    let target =
        writable_directory(&project.project.folder, DIRECTORY)?.join(record.result_id.to_string());
    let bytes = serde_json::to_vec_pretty(record).map_err(io::Error::from)?;
    let pictures: Vec<_> = frames.iter().map(Vec::as_slice).enumerate().collect();
    publish_clip_folder(project, &target, (DOCUMENT, &bytes), &pictures)
}
