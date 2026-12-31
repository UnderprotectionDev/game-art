use super::{Recovery, asset_tags, clip_revisions, records, sprite_sheets};
use std::{
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
};
use uuid::Uuid;

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
const MANIFEST: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"id\": \"";
const STYLE_PROFILE: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"styleProfile\": {";
const GODOT_TARGET: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"godotRoot\": \"";
const PALETTE: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"palette\": {";
const TAGS: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"assetId\": \"";
const REFERENCE_SET: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"set\": {";
const REFERENCE_CHECKS: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"sourceId\": \"";
const RECORD: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"resultId\": \"";
const CLIP_EDIT: &[u8] = b"{\"schemaVersion\":1,\"clipId\":\"";
const REVISION_NOTE: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"revisionId\": \"";
const GODOT_DELIVERY: &[u8] = b"{\n  \"schemaVersion\": 1,\n  \"projectId\": \"";
const EXPORT_INTENT: &[u8] = b"{\"schemaVersion\":1,\"projectId\":\"";

struct TempName {
    prefix: &'static str,
    shape: TempShape,
}

enum TempShape {
    File(&'static [&'static [u8]]),
    ManifestOrPublishStage,
}

const FOLDER_TEMPS: &[(&str, TempName)] = &[
    (
        "",
        TempName {
            prefix: ".gameartcraft-",
            shape: TempShape::ManifestOrPublishStage,
        },
    ),
    (
        "",
        TempName {
            prefix: ".style-profile-",
            shape: TempShape::File(&[STYLE_PROFILE]),
        },
    ),
    (
        "",
        TempName {
            prefix: ".godot-target-",
            shape: TempShape::File(&[GODOT_TARGET]),
        },
    ),
    (
        "palettes",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[PALETTE]),
        },
    ),
    (
        "asset-tags",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[TAGS]),
        },
    ),
    (
        super::characters::DIRECTORY,
        TempName {
            prefix: ".",
            shape: TempShape::File(&[TAGS]),
        },
    ),
    (
        "asset-names",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[TAGS]),
        },
    ),
    (
        "set-aside",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[RECORD]),
        },
    ),
    (
        "reference-sets",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[REFERENCE_SET]),
        },
    ),
    (
        "reference-checks",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[REFERENCE_CHECKS]),
        },
    ),
    (
        "clip-edits",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[CLIP_EDIT]),
        },
    ),
    (
        super::nine_slice::DIRECTORY,
        TempName {
            prefix: ".",
            shape: TempShape::File(&[REVISION_NOTE]),
        },
    ),
    (
        "godot-clips",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[GODOT_DELIVERY]),
        },
    ),
    (
        "godot-clip-sets",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[GODOT_DELIVERY]),
        },
    ),
    (
        "godot-tilesets",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[GODOT_DELIVERY]),
        },
    ),
    (
        "godot-ui-kits",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[GODOT_DELIVERY]),
        },
    ),
    (
        "png-exports",
        TempName {
            prefix: ".",
            shape: TempShape::File(&[EXPORT_INTENT]),
        },
    ),
];

const PREPARED_TEMP: TempName = TempName {
    prefix: ".",
    shape: TempShape::File(&[PNG, RECORD]),
};
const SPRITE_SHEET_TEMP: TempName = TempName {
    prefix: ".",
    shape: TempShape::File(&[PNG]),
};
const ASSET_TEMPS: &[TempName] = &[
    PREPARED_TEMP,
    TempName {
        prefix: "source.generation.",
        shape: TempShape::File(&[RECORD]),
    },
    TempName {
        prefix: "result.generation.",
        shape: TempShape::File(&[RECORD]),
    },
];

pub(super) fn named_id(name: &str, prefix: &str, suffix: &str) -> Option<Uuid> {
    let name = name.strip_prefix(prefix)?.strip_suffix(suffix)?;
    let id = Uuid::parse_str(name).ok()?;
    (id.get_version_num() == 4
        && id.get_variant() == uuid::Variant::RFC4122
        && id.to_string() == name)
        .then_some(id)
}

fn has_name(path: &Path, prefix: &str) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| named_id(name, prefix, ".tmp").is_some())
}

pub(super) fn warn(error: io::Error) {
    tracing::warn!(kind = ?error.kind(), "Project staging cleanup failed");
}

fn entries(directory: &Path, mut handle: impl FnMut(PathBuf) -> io::Result<()>) -> io::Result<()> {
    match fs::symlink_metadata(directory) {
        Ok(metadata) if metadata.is_dir() => {}
        Ok(_) => return Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(error),
    }
    for entry in fs::read_dir(directory)? {
        if let Err(error) = entry.and_then(|entry| handle(entry.path())) {
            warn(error);
        }
    }
    Ok(())
}

pub(crate) fn clean(folder: &Path, recovery: &Recovery) {
    for (directory, rule) in FOLDER_TEMPS {
        if let Err(error) = entries(&folder.join(directory), |path| clean_matching(&path, rule)) {
            warn(error);
        }
    }
    if let Err(error) = entries(&folder.join("assets"), |path| clean_asset(folder, &path)) {
        warn(error);
    }
    if let Err(error) = entries(&folder.join("asset-tags"), |path| {
        asset_tags::recover_first_approval(&path, recovery)
    }) {
        warn(error);
    }
    if let Err(error) = entries(&folder.join(sprite_sheets::DIRECTORY), |path| {
        if path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(clip_revisions::named_revision)
            .is_some()
        {
            entries(&path, |file| clean_matching(&file, &SPRITE_SHEET_TEMP))?;
        }
        Ok(())
    }) {
        warn(error);
    }
}

pub(super) fn clean_publish_stage(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_dir() => {}
        Ok(_) => return Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(error),
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let file = entry.path();
        let head = match entry.file_name().to_str() {
            Some("source.png" | "result.png" | "pre-threshold.png") => PNG,
            Some("upper.png" | "lower.png") => PNG,
            Some("pose-1.png" | "pose-2.png" | "pose-3.png" | "pose-4.png") => PNG,
            Some("pose-5.png" | "pose-6.png" | "pose-7.png" | "pose-8.png") => PNG,
            Some("clip.json") => REVISION_NOTE,
            Some(
                "match.json" | "effect.json" | "source.generation.json" | "result.generation.json",
            ) => RECORD,
            _ => return Ok(()),
        };
        if !matches_head(&file, &[head])? {
            return Ok(());
        }
        files.push(file);
    }
    let mut removed = true;
    for file in files {
        if let Err(error) = fs::remove_file(file) {
            warn(error);
            removed = false;
        }
    }
    if removed {
        fs::remove_dir(path)?;
    }
    Ok(())
}

fn clean_asset(folder: &Path, path: &Path) -> io::Result<()> {
    if !path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| named_id(name, "", "").is_some())
        || !fs::symlink_metadata(path)?.is_dir()
    {
        return Ok(());
    }
    let source = path.join("source.generation.json");
    let result = path.join("result.generation.json");
    let result_record = existing_metadata(&result)?;
    if !result_record.as_ref().is_some_and(fs::Metadata::is_file)
        && !existing_metadata(&source)?.is_some_and(|record| record.is_file())
    {
        return Ok(());
    }
    if result_record.is_none() {
        // The staged record remains available if removing the unrecorded PNG fails.
        records::clean_unrecorded_preparation(folder, &source, &path.join("result.png"))?;
    }
    entries(path, |file| {
        for rule in ASSET_TEMPS {
            if has_name(&file, rule.prefix) {
                return clean_matching(&file, rule);
            }
        }
        Ok(())
    })
}

fn existing_metadata(path: &Path) -> io::Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
        Ok(metadata) => Ok(Some(metadata)),
    }
}

pub(super) fn prepared_record_temp(path: &Path) -> io::Result<bool> {
    Ok(has_name(path, PREPARED_TEMP.prefix) && matches_head(path, &[RECORD])?)
}

fn clean_matching(path: &Path, rule: &TempName) -> io::Result<()> {
    if !has_name(path, rule.prefix) {
        return Ok(());
    }
    let heads = match rule.shape {
        TempShape::File(heads) => heads,
        TempShape::ManifestOrPublishStage if fs::symlink_metadata(path)?.is_dir() => {
            return clean_publish_stage(path);
        }
        TempShape::ManifestOrPublishStage => &[MANIFEST],
    };
    if matches_head(path, heads)? {
        fs::remove_file(path)?;
    }
    Ok(())
}

pub(super) fn agrees_with_head(bytes: &[u8], head: &[u8]) -> bool {
    let len = bytes.len().min(head.len());
    bytes[..len] == head[..len]
}

fn matches_head(path: &Path, heads: &[&[u8]]) -> io::Result<bool> {
    if !fs::symlink_metadata(path)?.is_file() {
        return Ok(false);
    }
    let limit = heads
        .iter()
        .map(|head| head.len())
        .max()
        .unwrap_or_default();
    let mut bytes = Vec::new();
    File::open(path)?
        .take(limit as u64)
        .read_to_end(&mut bytes)?;
    Ok(heads.iter().any(|head| agrees_with_head(&bytes, head)))
}
