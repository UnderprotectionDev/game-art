//! Approved clip Revisions. Each is one folder with `clip.json` and the pose
//! PNGs it pins, published by a single rename and never changed again.
use super::{
    MAX_JSON_BYTES, MAX_PNG_BYTES,
    clip_edits::{ClipWriteError, commit, existing_directory, writable_directory},
    leftovers,
    library_notes::changed_asset_name,
    open_directory, png_hash, read_bounded, sync_directory,
};
use crate::{
    animations::clip_editor::{
        ClipDirection, ClipLoopNote, ClipOrigin, ClipState, MAX_PICTURES, Replacements,
    },
    assets::valid_asset_name,
    projects::OwnedProject,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use time::OffsetDateTime;
use uuid::Uuid;

const DIRECTORY: &str = "clips";
const DOCUMENT: &str = "clip.json";
const SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClipRevision {
    // The first two fields identify interrupted staging; keep their order.
    pub schema_version: u32,
    pub revision_id: Uuid,
    pub asset_id: Uuid,
    pub number: u32,
    pub parent_revision_id: Option<Uuid>,
    /// The approval that made this Revision, so a repeated request finds it.
    pub operation_id: Uuid,
    /// The working edit this Revision was approved from.
    pub edit_id: Uuid,
    pub name: String,
    pub separate: bool,
    pub origin: ClipOrigin,
    /// Absent from a clip that belongs to no direction.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direction: Option<ClipDirection>,
    pub state: ClipState,
    pub pictures: Vec<SavedPicture>,
    /// The review choices the pictures include.
    pub replacements: Replacements,
    pub loop_note: Option<ClipLoopNote>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SavedPicture {
    pub pose: usize,
    pub sha256: String,
}

impl ClipRevision {
    pub(crate) const SCHEMA_VERSION: u32 = SCHEMA_VERSION;

    fn valid(&self, asset_id: Uuid, revision_id: Uuid) -> bool {
        let mut poses: Vec<_> = self.pictures.iter().map(|picture| picture.pose).collect();
        poses.sort_unstable();
        poses.dedup();
        self.schema_version == SCHEMA_VERSION
            && self.asset_id == asset_id
            && self.revision_id == revision_id
            && (self.number == 1) == self.parent_revision_id.is_none()
            && self.number >= 1
            && valid_asset_name(Some(&self.name)).ok().as_ref() == Some(&self.name)
            && poses.len() == self.pictures.len()
            && poses.iter().all(|pose| *pose < MAX_PICTURES)
            && self
                .state
                .valid(|pose| self.pictures.iter().any(|picture| picture.pose == pose))
    }
}

/// What a Revision that cannot be used still says about itself.
#[derive(Clone, Debug)]
pub(crate) struct UnreadableRevision {
    pub asset_id: Uuid,
    /// The generated clip it came from.
    pub result_id: Option<Uuid>,
    pub direction: Option<ClipDirection>,
    pub separate: bool,
}

/// The folder name repeats the Asset, so a Revision whose `clip.json` is
/// unreadable still stops its Asset from falling back to an older one.
fn revision_directory(clips: &Path, asset_id: Uuid, revision_id: Uuid) -> PathBuf {
    clips.join(format!("{asset_id}.{revision_id}"))
}

pub(super) fn named_revision(name: &str) -> Option<(Uuid, Uuid)> {
    let (asset_id, revision_id) = name.split_once('.')?;
    Some((
        leftovers::named_id(asset_id, "", "")?,
        leftovers::named_id(revision_id, "", "")?,
    ))
}

fn picture_name(pose: usize) -> String {
    format!("pose-{}.png", pose + 1)
}

pub(super) fn read_file(path: &Path, limit: u64) -> io::Result<Vec<u8>> {
    if fs::symlink_metadata(path)?.is_file() {
        read_bounded(path, limit)
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

struct RevisionDirectory {
    path: PathBuf,
    asset_id: Uuid,
    revision_id: Uuid,
}

fn revision_directories(folder: &Path) -> io::Result<Vec<RevisionDirectory>> {
    let mut directories = Vec::new();
    let Some(clips) = existing_directory(folder, DIRECTORY)? else {
        return Ok(directories);
    };
    for entry in fs::read_dir(clips)? {
        let entry = entry?;
        if let Some((asset_id, revision_id)) = entry.file_name().to_str().and_then(named_revision) {
            directories.push(RevisionDirectory {
                path: entry.path(),
                asset_id,
                revision_id,
            });
        }
    }
    Ok(directories)
}

/// The saved documents, so the Library notices a new Revision.
pub(super) fn clip_document_paths(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let documents = revision_directories(folder)?
        .into_iter()
        .map(|directory| directory.path.join(DOCUMENT));
    Ok(documents.filter(|path| path.is_file()).collect())
}

pub(crate) struct ClipName {
    pub name: String,
    /// The character Revision the clip was drawn from. None for an effect.
    pub reference_revision_id: Option<Uuid>,
}

/// The name each approved clip Asset has now. Like the Library's other rows
/// it comes from saved metadata, without checking the PNGs.
pub(crate) fn read_clip_names(folder: &Path) -> io::Result<Vec<ClipName>> {
    let mut active: HashMap<Uuid, ClipRevision> = HashMap::new();
    for directory in revision_directories(folder)? {
        let Some(revision) = read_file(&directory.path.join(DOCUMENT), MAX_JSON_BYTES)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<ClipRevision>(&bytes).ok())
            .filter(|revision| revision.valid(directory.asset_id, directory.revision_id))
        else {
            continue;
        };
        let newest = active.get(&revision.asset_id);
        if newest.is_none_or(|newest| newest.number < revision.number) {
            active.insert(revision.asset_id, revision);
        }
    }
    Ok(active
        .into_values()
        .map(|revision| ClipName {
            name: changed_asset_name(folder, revision.asset_id).unwrap_or(revision.name),
            reference_revision_id: revision.origin.reference_revision_id,
        })
        .collect())
}

/// Reads every saved Revision and checks its PNGs against their hashes. Each
/// carries the name its Asset has now, which may have changed after approval.
pub(crate) fn read_clip_revisions(
    folder: &Path,
) -> io::Result<(Vec<ClipRevision>, Vec<UnreadableRevision>)> {
    let (mut revisions, mut unreadable) = (Vec::new(), Vec::new());
    for RevisionDirectory {
        path,
        asset_id,
        revision_id,
    } in revision_directories(folder)?
    {
        match read_revision(&path, asset_id, revision_id) {
            Ok(revision) => revisions.push(revision),
            Err(revision) => {
                tracing::warn!(%revision_id, %asset_id, "Clip Revision unavailable");
                unreadable.push(*revision);
            }
        }
    }
    let mut names = HashMap::new();
    for revision in &mut revisions {
        let changed = names
            .entry(revision.asset_id)
            .or_insert_with(|| changed_asset_name(folder, revision.asset_id));
        if let Some(name) = changed {
            revision.name.clone_from(name);
        }
    }
    Ok((revisions, unreadable))
}

fn read_revision(
    directory: &Path,
    asset_id: Uuid,
    revision_id: Uuid,
) -> Result<ClipRevision, Box<UnreadableRevision>> {
    let bytes = fs::symlink_metadata(directory)
        .and_then(|metadata| {
            if metadata.is_dir() {
                read_file(&directory.join(DOCUMENT), MAX_JSON_BYTES)
            } else {
                Err(io::ErrorKind::InvalidData.into())
            }
        })
        .unwrap_or_default();
    serde_json::from_slice::<ClipRevision>(&bytes)
        .ok()
        .filter(|revision| {
            revision.valid(asset_id, revision_id)
                && read_pictures(directory, &revision.pictures).is_ok()
        })
        .ok_or_else(|| {
            let value: serde_json::Value = serde_json::from_slice(&bytes).unwrap_or_default();
            let id = |value: &serde_json::Value| value.as_str()?.parse().ok();
            Box::new(UnreadableRevision {
                asset_id,
                result_id: id(&value["origin"]["resultId"]),
                direction: ClipDirection::deserialize(&value["direction"]).ok(),
                separate: value["separate"] == true,
            })
        })
}

/// One saved PNG, checked against its hash.
pub(super) fn read_picture(directory: &Path, picture: &SavedPicture) -> io::Result<Vec<u8>> {
    let bytes = read_file(&directory.join(picture_name(picture.pose)), MAX_PNG_BYTES)?;
    if png_hash(&bytes) == picture.sha256 {
        Ok(bytes)
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

pub(super) fn read_pictures(
    directory: &Path,
    pictures: &[SavedPicture],
) -> io::Result<[Option<Vec<u8>>; MAX_PICTURES]> {
    let mut poses = [const { None }; MAX_PICTURES];
    for picture in pictures {
        poses[picture.pose] = Some(read_picture(directory, picture)?);
    }
    Ok(poses)
}

pub(crate) fn read_revision_pictures(
    folder: &Path,
    revision: &ClipRevision,
) -> io::Result<[Option<Vec<u8>>; MAX_PICTURES]> {
    let directory = revision_directory(
        &folder.join(DIRECTORY),
        revision.asset_id,
        revision.revision_id,
    );
    if !fs::symlink_metadata(folder.join(DIRECTORY))?.is_dir()
        || !fs::symlink_metadata(&directory)?.is_dir()
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    read_pictures(&directory, &revision.pictures)
}

fn write_new(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = fs::File::create_new(path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    if fs::read(path)? == bytes {
        Ok(())
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

pub(crate) fn publish_clip_revision(
    project: &OwnedProject,
    revision: &ClipRevision,
    pictures: &[(usize, &[u8])],
) -> Result<(), ClipWriteError> {
    let clips = writable_directory(&project.project.folder, DIRECTORY)?;
    let target = revision_directory(&clips, revision.asset_id, revision.revision_id);
    let bytes = serde_json::to_vec_pretty(revision).map_err(io::Error::from)?;
    publish_clip_folder(project, &target, (DOCUMENT, &bytes), pictures)
}

/// The rename is the only step that shows the clip; a write that stops earlier
/// leaves staging the next Project open removes.
pub(super) fn publish_clip_folder(
    project: &OwnedProject,
    target: &Path,
    (document, bytes): (&str, &[u8]),
    pictures: &[(usize, &[u8])],
) -> Result<(), ClipWriteError> {
    let folder = &project.project.folder;
    let parent = open_directory(
        target
            .parent()
            .ok_or_else(|| io::Error::from(io::ErrorKind::NotFound))?,
    )?;
    if bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(io::Error::from(io::ErrorKind::InvalidData).into());
    }
    let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&staging)?;
    let published = (|| {
        for (pose, png) in pictures {
            write_new(&staging.join(picture_name(*pose)), png)?;
        }
        write_new(&staging.join(document), bytes)?;
        sync_directory(&staging)?;
        commit(project, || {
            if fs::symlink_metadata(target).is_ok() {
                return Err(io::ErrorKind::AlreadyExists.into());
            }
            fs::rename(&staging, target)
        })
    })();
    if published.is_err()
        && let Err(error) = leftovers::clean_publish_stage(&staging)
    {
        leftovers::warn(error);
    }
    published?;
    for directory in [parent.sync_all(), sync_directory(folder)] {
        if let Err(error) = directory {
            tracing::warn!(kind = ?error.kind(), document, "Clip folder durability unconfirmed");
        }
    }
    Ok(())
}
