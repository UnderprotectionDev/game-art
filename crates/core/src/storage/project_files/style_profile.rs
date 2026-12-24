use super::{MAX_JSON_BYTES, read_bounded};
use crate::{
    projects::{OwnedProject, ProjectError},
    styles::{Palette, StyleProfile, StyleProfileError},
};
use serde::{Deserialize, Serialize};
use std::{fs, io, io::Write, path::Path};
use uuid::Uuid;

const FILE_NAME: &str = "style-profile.json";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StyleProfileRecord {
    schema_version: u32,
    style_profile: StyleProfile,
}

pub(crate) fn get_style_profile(folder: &Path) -> Result<Option<StyleProfile>, StyleProfileError> {
    let read = || -> io::Result<Option<StyleProfile>> {
        let path = folder.join(FILE_NAME);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.is_file() => {}
            Ok(_) => return Err(io::ErrorKind::InvalidData.into()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error),
        }
        let record: StyleProfileRecord =
            serde_json::from_slice(&read_bounded(&path, MAX_JSON_BYTES)?)?;
        if record.schema_version != 1 || !record.style_profile.valid() {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(Some(record.style_profile))
    };
    read().map_err(|_| StyleProfileError::ReadFailed)
}

pub(crate) fn validate_profile_budget(
    profile: &StyleProfile,
    palette: Option<&Palette>,
) -> Result<(), StyleProfileError> {
    // Reserve room for a maximum-length
    // escaped prompt (8192 UTF-16 units), request fields and snapshot formatting.
    if !super::generation_input_fits(&(profile, palette), 128 * 1024)
        .map_err(|_| StyleProfileError::WriteFailed)?
    {
        return Err(StyleProfileError::InputTooLarge);
    }
    Ok(())
}

pub(crate) fn save_style_profile(
    project: &OwnedProject,
    profile: &StyleProfile,
    palette: Option<&Palette>,
    replace: bool,
) -> Result<(), StyleProfileError> {
    validate_profile_budget(profile, palette)?;
    let folder = &project.project.folder;
    let write_error = |error: io::Error| {
        if error.kind() == io::ErrorKind::AlreadyExists {
            StyleProfileError::AlreadyExists
        } else {
            StyleProfileError::WriteFailed
        }
    };
    let bytes = serde_json::to_vec_pretty(&StyleProfileRecord {
        schema_version: 1,
        style_profile: profile.clone(),
    })
    .map_err(|_| StyleProfileError::WriteFailed)?;
    if bytes.len() as u64 > MAX_JSON_BYTES || !profile.valid() {
        return Err(StyleProfileError::WriteFailed);
    }
    let stage = folder.join(format!(".style-profile-{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&stage)
        .map_err(write_error)?;
    let result = (|| {
        file.write_all(&bytes).map_err(write_error)?;
        file.sync_all().map_err(write_error)?;
        let target = folder.join(FILE_NAME);
        if replace
            && !fs::symlink_metadata(&target)
                .map_err(write_error)?
                .is_file()
        {
            return Err(StyleProfileError::WriteFailed);
        }
        project
            .commit_publication(|| {
                Ok(if replace {
                    fs::rename(&stage, target)
                } else {
                    fs::hard_link(&stage, target)
                })
            })
            .map_err(|error| match error {
                ProjectError::RecordInvalid => StyleProfileError::ProjectRequired,
                _ => StyleProfileError::WriteFailed,
            })?
            .map_err(write_error)
    })();
    drop(file);
    if let Err(error) = fs::remove_file(stage)
        && error.kind() != io::ErrorKind::NotFound
    {
        tracing::warn!(kind = ?error.kind(), "Style Profile staging cleanup failed");
    }
    result?;
    if let Err(error) = fs::File::open(folder).and_then(|dir| dir.sync_all()) {
        tracing::warn!(style_profile_id = %profile.id, kind = ?error.kind(), "Style Profile directory sync failed");
    }
    Ok(())
}
