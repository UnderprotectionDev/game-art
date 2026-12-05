use super::{MAX_JSON_BYTES, read_bounded};
use crate::projects::{ProjectError, SavedResult};
use image::{ImageDecoder, Limits, codecs::png::PngDecoder};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    io::Cursor,
    path::{Component, Path, PathBuf},
};
use uuid::Uuid;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Size {
    width: u32,
    height: u32,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Reference {
    role: String,
    source_id: Uuid,
    source_version: String,
    sha256: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct AiGeneration {
    job_id: Uuid,
    slot_id: Uuid,
    attempt_id: Uuid,
    thread_id: Option<String>,
    turn_id: Option<String>,
    tool_id: Option<String>,
    provider: String,
    binary_version: String,
    protocol_version: String,
    prompt: String,
    requested_settings: BTreeMap<String, serde_json::Value>,
    sent_settings: BTreeMap<String, serde_json::Value>,
    actual_settings: BTreeMap<String, serde_json::Value>,
    references: Vec<Reference>,
    used_references: Option<Vec<Reference>>,
    png_status: String,
    turn_status: String,
    error_reason: Option<String>,
    approval: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct LocalGeneration {
    selection_id: Option<Uuid>,
    selection_sha256: Option<String>,
    operation: String,
    parameters: BTreeMap<String, serde_json::Value>,
    local_seed: Option<String>,
    algorithm_version: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
enum RecordKind {
    Ai,
    Local,
    Import,
}

/// Portable result history, never a device job queue.
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct GenerationRecord {
    schema_version: u32,
    result_id: Uuid,
    source_id: Uuid,
    source_path: PathBuf,
    source_sha256: String,
    asset_id: Option<Uuid>,
    revision_id: Option<Uuid>,
    linked_sources: Vec<Uuid>,
    lineage: Vec<Uuid>,
    image_path: PathBuf,
    width: u32,
    height: u32,
    has_alpha: bool,
    sha256: String,
    target_size: Option<Size>,
    kind: RecordKind,
    generation: Option<AiGeneration>,
    local: Option<LocalGeneration>,
}

fn record_error<T>(_: T) -> ProjectError {
    ProjectError::RecordInvalid
}

/// Only regular files within the canonical project root can be recovered.
fn project_file(folder: &Path, relative: &Path) -> Result<PathBuf, ProjectError> {
    if relative.as_os_str().is_empty()
        || relative
            .components()
            .any(|part| !matches!(part, Component::Normal(_)))
        || relative.to_str().is_none_or(|path| path.contains('\\'))
    {
        return Err(ProjectError::RecordInvalid);
    }
    let mut path = folder.to_path_buf();
    for part in relative.components() {
        path.push(part);
        if fs::symlink_metadata(&path)
            .map_err(record_error)?
            .is_symlink()
        {
            return Err(ProjectError::RecordInvalid);
        }
    }
    if !path.is_file() {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(path)
}

// Recovery validates one PNG at a time. Bound encoded input, decoder
// allocations, dimensions and the expanded output independently.
const MAX_PNG_BYTES: u64 = 128 * 1024 * 1024;
const MAX_PNG_DIMENSION: u32 = 16_384;
const MAX_PNG_OUTPUT_BYTES: u64 = 128 * 1024 * 1024;
const MAX_PNG_DECODER_BYTES: u64 = 64 * 1024 * 1024;

fn read_png(
    folder: &Path,
    relative: &Path,
    hash: &str,
    expected: Option<(u32, u32, bool)>,
) -> Result<(), ProjectError> {
    let path = project_file(folder, relative)?;
    let bytes = read_bounded(&path, MAX_PNG_BYTES).map_err(record_error)?;
    if Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>()
        != hash
    {
        return Err(ProjectError::RecordInvalid);
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_PNG_DIMENSION);
    limits.max_image_height = Some(MAX_PNG_DIMENSION);
    limits.max_alloc = Some(MAX_PNG_DECODER_BYTES);
    // with_limits validates dimensions directly from the header, before
    // reading image data, and bounds the underlying png decoder allocations.
    let decoder = PngDecoder::with_limits(Cursor::new(bytes), limits).map_err(record_error)?;
    let (width, height) = decoder.dimensions();
    if expected
        .is_some_and(|expected| expected != (width, height, decoder.color_type().has_alpha()))
        || decoder.total_bytes() > MAX_PNG_OUTPUT_BYTES
    {
        return Err(ProjectError::RecordInvalid);
    }
    let size = usize::try_from(decoder.total_bytes()).map_err(record_error)?;
    let mut output = Vec::new();
    output.try_reserve_exact(size).map_err(record_error)?;
    output.resize(size, 0);
    decoder.read_image(&mut output).map_err(record_error)
}

fn read_record(folder: &Path, path: &Path) -> Result<GenerationRecord, ProjectError> {
    let bytes = read_bounded(path, MAX_JSON_BYTES).map_err(record_error)?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).map_err(record_error)?;
    match value
        .get("schemaVersion")
        .and_then(serde_json::Value::as_u64)
    {
        Some(1) => {}
        Some(_) => return Err(ProjectError::UnsupportedVersion),
        None => return Err(ProjectError::RecordInvalid),
    }
    let record: GenerationRecord = serde_json::from_slice(&bytes).map_err(record_error)?;
    let valid_kind = match (&record.kind, &record.generation, &record.local) {
        (RecordKind::Ai, Some(ai), None) => ai.png_status == "verified",
        (RecordKind::Local, None, Some(local)) => local.local_seed.as_ref().is_none_or(|seed| {
            seed.parse::<u64>()
                .is_ok_and(|number| number.to_string() == *seed)
        }),
        (RecordKind::Import, None, None) => true,
        _ => false,
    };
    if !valid_kind
        || record.result_id.is_nil()
        || record.source_id.is_nil()
        || record.asset_id.is_some() != record.revision_id.is_some()
        || record
            .target_size
            .as_ref()
            .is_some_and(|size| size.width == 0 || size.height == 0)
        || folder
            .join(&record.image_path)
            .with_extension("generation.json")
            != path
    {
        return Err(ProjectError::RecordInvalid);
    }
    read_png(
        folder,
        &record.image_path,
        &record.sha256,
        Some((record.width, record.height, record.has_alpha)),
    )?;
    read_png(folder, &record.source_path, &record.source_sha256, None)?;
    Ok(record)
}

pub(crate) fn recover(folder: &Path) -> Result<Vec<SavedResult>, ProjectError> {
    let assets = folder.join("assets");
    match fs::symlink_metadata(&assets) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Ok(metadata) if metadata.is_dir() => {}
        // The selected folder can contain unrelated files. Never follow links.
        Ok(_) => return Ok(Vec::new()),
        Err(_) => return Err(ProjectError::RecordInvalid),
    }

    let mut directories = vec![assets];
    let mut results = Vec::new();
    let mut ids = HashSet::new();
    let mut source_hashes = HashMap::new();
    while let Some(directory) = directories.pop() {
        for entry in fs::read_dir(directory).map_err(record_error)? {
            let entry = entry.map_err(record_error)?;
            let kind = entry.file_type().map_err(record_error)?;
            let path = entry.path();
            if kind.is_dir() {
                directories.push(path);
            } else if entry
                .file_name()
                .to_str()
                .is_some_and(|name| name.ends_with(".generation.json"))
            {
                if !kind.is_file() {
                    return Err(ProjectError::RecordInvalid);
                }
                let record = read_record(folder, &path)?;
                if !ids.insert(record.result_id) {
                    return Err(ProjectError::RecordInvalid);
                }
                let hash = source_hashes
                    .entry(record.source_id)
                    .or_insert_with(|| record.source_sha256.clone());
                if *hash != record.source_sha256 {
                    return Err(ProjectError::RecordInvalid);
                }
                results.push(SavedResult {
                    result_id: record.result_id,
                    source_id: record.source_id,
                    image_path: record.image_path,
                    record_path: path
                        .strip_prefix(folder)
                        .map_err(record_error)?
                        .to_path_buf(),
                });
            }
        }
    }
    results.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    Ok(results)
}
