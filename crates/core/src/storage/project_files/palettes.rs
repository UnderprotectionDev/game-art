use super::{MAX_JSON_BYTES, check_schema_version, read_bounded};
use crate::{
    projects::{OwnedProject, ProjectError},
    styles::{
        DamagedPalette, Palette, PaletteDamageReason, PaletteError, PaletteList, validate_palette,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    io::Write,
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct PaletteRecord {
    schema_version: u32,
    palette: Palette,
}

fn directory(folder: &Path, create: bool) -> io::Result<Option<PathBuf>> {
    let directory = folder.join("palettes");
    if create {
        match fs::create_dir(&directory) {
            Ok(()) => fs::File::open(folder)?.sync_all()?,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    match fs::symlink_metadata(&directory) {
        Ok(metadata) if metadata.is_dir() => Ok(Some(directory)),
        Ok(_) => Err(io::ErrorKind::InvalidData.into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

pub(crate) fn save_palette(
    project: &OwnedProject,
    palette: &Palette,
    replace: bool,
) -> Result<Palette, PaletteError> {
    let folder = &project.project.folder;
    let write_error = |_| PaletteError::WriteFailed;
    let directory = directory(folder, true)
        .map_err(write_error)?
        .ok_or(PaletteError::WriteFailed)?;
    let target = directory.join(format!("{}.json", palette.id));
    let existing = || {
        read_palette(&target, palette.id)
            .ok()
            .flatten()
            .filter(|stored| stored == palette)
            .ok_or(PaletteError::ActionConflict)
    };
    if !replace && fs::symlink_metadata(&target).is_ok() {
        return existing();
    }
    let bytes = serde_json::to_vec_pretty(&PaletteRecord {
        schema_version: 1,
        palette: palette.clone(),
    })
    .map_err(|_| PaletteError::WriteFailed)?;
    if bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(PaletteError::WriteFailed);
    }
    let stage = directory.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&stage)
        .map_err(write_error)?;
    let result = (|| {
        file.write_all(&bytes).map_err(write_error)?;
        file.sync_all().map_err(write_error)?;
        if replace
            && !fs::symlink_metadata(&target)
                .map_err(write_error)?
                .is_file()
        {
            return Err(PaletteError::WriteFailed);
        }
        project
            .commit_publication(|| {
                Ok(if replace {
                    fs::rename(&stage, &target)
                } else {
                    fs::hard_link(&stage, &target)
                })
            })
            .map_err(|error| match error {
                ProjectError::RecordInvalid => PaletteError::ProjectRequired,
                _ => PaletteError::WriteFailed,
            })?
            .map_err(|error| {
                if !replace && error.kind() == io::ErrorKind::AlreadyExists {
                    PaletteError::ActionConflict
                } else {
                    PaletteError::WriteFailed
                }
            })
    })();
    drop(file);
    if let Err(error) = fs::remove_file(stage)
        && error.kind() != io::ErrorKind::NotFound
    {
        tracing::warn!(kind = ?error.kind(), "Palette staging cleanup failed");
    }
    match result {
        Err(PaletteError::ActionConflict) => return existing(),
        result => result?,
    }
    // A visible publication is successful; don't encourage duplicate saves
    // if a post-publication durability check fails.
    if let Err(error) = fs::File::open(&directory).and_then(|dir| dir.sync_all()) {
        tracing::warn!(palette_id = %palette.id, kind = ?error.kind(), "Palette directory sync failed");
    }
    Ok(palette.clone())
}

fn read_palette(path: &Path, id: Uuid) -> Result<Option<Palette>, PaletteDamageReason> {
    use PaletteDamageReason::{InvalidRecord, UnsupportedVersion};

    let read = || {
        if !fs::symlink_metadata(path)?.is_file() {
            return Err(io::ErrorKind::InvalidData.into());
        }
        read_bounded(path, MAX_JSON_BYTES)
    };
    let bytes = match read() {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(InvalidRecord),
    };
    check_schema_version(&bytes, ProjectError::RecordInvalid).map_err(|error| match error {
        ProjectError::UnsupportedVersion => UnsupportedVersion,
        _ => InvalidRecord,
    })?;
    let record: PaletteRecord = serde_json::from_slice(&bytes).map_err(|_| InvalidRecord)?;
    if record.schema_version != 1
        || record.palette.id != id
        || id.is_nil()
        || validate_palette(&record.palette.name, &record.palette.colors).is_err()
    {
        return Err(InvalidRecord);
    }
    Ok(Some(record.palette))
}

pub(crate) fn get_palette(folder: &Path, id: Uuid) -> Result<Option<Palette>, PaletteError> {
    let Some(directory) = directory(folder, false).map_err(|_| PaletteError::ReadFailed)? else {
        return Ok(None);
    };
    read_palette(&directory.join(format!("{id}.json")), id).map_err(|reason| {
        tracing::warn!(palette_id = %id, ?reason, "Palette unavailable");
        PaletteError::ReadFailed
    })
}

pub(crate) fn list_palettes(folder: &Path) -> Result<PaletteList, PaletteError> {
    let mut result = PaletteList {
        palettes: Vec::new(),
        damaged: Vec::new(),
    };
    let Some(directory) = directory(folder, false).map_err(|_| PaletteError::ReadFailed)? else {
        return Ok(result);
    };
    for entry in fs::read_dir(directory).map_err(|_| PaletteError::ReadFailed)? {
        let path = entry.map_err(|_| PaletteError::ReadFailed)?.path();
        // Unrelated user files and incomplete staging writes are not records.
        let Some(id) = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .and_then(|stem| Uuid::parse_str(stem).ok())
        else {
            continue;
        };
        if path.file_name().and_then(|name| name.to_str()) != Some(&format!("{id}.json")) {
            continue;
        }
        match read_palette(&path, id) {
            Ok(Some(palette)) => result.palettes.push(palette),
            Ok(None) => {}
            Err(reason) => {
                tracing::warn!(palette_id = %id, ?reason, "Palette unavailable");
                result.damaged.push(DamagedPalette {
                    palette_id: id,
                    record_path: PathBuf::from(format!("palettes/{id}.json")),
                    reason,
                });
            }
        }
    }
    result
        .palettes
        .sort_by(|a, b| a.name.cmp(&b.name).then(a.id.cmp(&b.id)));
    result.damaged.sort_by_key(|damage| damage.palette_id);
    Ok(result)
}
