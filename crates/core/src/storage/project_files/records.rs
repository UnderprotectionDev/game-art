use super::{MAX_JSON_BYTES, check_schema_version, read_bounded};
use crate::{
    assets::{Candidate, ImportError},
    editing::{PaletteLockError, PaletteLockResult, constrain_colors},
    generation::{ResolvedReference, RevisionReference, TargetSize},
    jobs::{AttemptRequest, GenerationAttempt, ObservedInputImage, TerminalOutcome},
    projects::{GenerationRecordEntry, Project, ProjectError},
    styles::{Palette, validate_palette},
};
use image::{DynamicImage, ImageDecoder, Limits, codecs::png::PngDecoder};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    io::{Cursor, Write},
    path::{Component, Path, PathBuf},
};
use uuid::Uuid;

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Reference {
    role: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    asset_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    revision_id: Option<Uuid>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    sent_references: Option<Vec<Reference>>,
    used_references: Option<Vec<Reference>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    observed_input_images: Option<Vec<ObservedInputImage>>,
    png_status: String,
    turn_status: String,
    error_reason: Option<String>,
    approval: String,
}

// Provider metadata is evidence only when the reported image matches the
// single sent Revision. An explicit empty report differs from no report.
fn verified_used_references(
    sent: &[Reference],
    observed: Option<&[ObservedInputImage]>,
) -> Option<Vec<Reference>> {
    observed.and_then(|images| match images {
        [] => Some(vec![]),
        [image]
            if sent.len() == 1
                && image.matches_sent_reference
                && image.sha256 == sent[0].sha256 =>
        {
            Some(sent.to_vec())
        }
        _ => None,
    })
}

impl AiGeneration {
    fn reference_evidence_valid(&self) -> bool {
        match &self.sent_references {
            Some(sent) => {
                sent == &self.references
                    && self.used_references
                        == verified_used_references(sent, self.observed_input_images.as_deref())
                    && self.observed_input_images.as_ref().is_none_or(|images| {
                        images.iter().all(|image| {
                            !image.matches_sent_reference
                                || (sent.len() == 1 && image.sha256 == sent[0].sha256)
                        })
                    })
            }
            // Pre-reference records did not persist sent/observed metadata.
            // An explicit empty used list was valid in those records.
            None => {
                self.observed_input_images.is_none()
                    && self.references.is_empty()
                    && self.used_references.as_ref().is_none_or(Vec::is_empty)
            }
        }
    }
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
    target_size: Option<TargetSize>,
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
    let (width, height, has_alpha, actual_hash) = inspect_png(&bytes)?;
    if actual_hash != hash || expected.is_some_and(|value| value != (width, height, has_alpha)) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

fn png_hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn bounded_png_decoder(bytes: &[u8]) -> Result<PngDecoder<Cursor<&[u8]>>, ProjectError> {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_PNG_DIMENSION);
    limits.max_image_height = Some(MAX_PNG_DIMENSION);
    limits.max_alloc = Some(MAX_PNG_DECODER_BYTES);
    // with_limits validates dimensions directly from the header, before
    // reading image data, and bounds the underlying png decoder allocations.
    let decoder = PngDecoder::with_limits(Cursor::new(bytes), limits).map_err(record_error)?;
    if decoder.total_bytes() > MAX_PNG_OUTPUT_BYTES {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(decoder)
}

fn inspect_png(bytes: &[u8]) -> Result<(u32, u32, bool, String), ProjectError> {
    let decoder = bounded_png_decoder(bytes)?;
    let (width, height) = decoder.dimensions();
    let has_alpha = decoder.color_type().has_alpha();
    read_png_pixels(decoder)?;
    Ok((width, height, has_alpha, png_hash(bytes)))
}

fn read_png_pixels(decoder: impl ImageDecoder) -> Result<(), ProjectError> {
    let size = usize::try_from(decoder.total_bytes()).map_err(record_error)?;
    let mut output = Vec::new();
    output.try_reserve_exact(size).map_err(record_error)?;
    output.resize(size, 0);
    decoder.read_image(&mut output).map_err(record_error)
}

fn read_record_metadata(folder: &Path, path: &Path) -> Result<GenerationRecord, ProjectError> {
    let bytes = read_bounded(path, MAX_JSON_BYTES).map_err(record_error)?;
    check_schema_version(&bytes, ProjectError::RecordInvalid)?;
    let record: GenerationRecord = serde_json::from_slice(&bytes).map_err(record_error)?;
    let valid_kind = match (&record.kind, &record.generation, &record.local) {
        (RecordKind::Ai, Some(ai), None) => {
            ai.png_status == "verified" && ai.reference_evidence_valid()
        }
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
    Ok(record)
}

fn read_record(folder: &Path, path: &Path) -> Result<GenerationRecord, ProjectError> {
    let record = read_record_metadata(folder, path)?;
    read_png(
        folder,
        &record.image_path,
        &record.sha256,
        Some((record.width, record.height, record.has_alpha)),
    )?;
    if record.source_path != record.image_path {
        read_png(folder, &record.source_path, &record.source_sha256, None)?;
    } else if record.source_sha256 != record.sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(record)
}

/// Every Generation Record entry below `assets`, without following links.
fn record_entries(folder: &Path) -> Result<Vec<(PathBuf, fs::FileType)>, ProjectError> {
    let assets = folder.join("assets");
    match fs::symlink_metadata(&assets) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Ok(metadata) if metadata.is_dir() => {}
        // The selected folder can contain unrelated files. Never follow links.
        Ok(_) => return Ok(Vec::new()),
        Err(_) => return Err(ProjectError::RecordInvalid),
    }

    let mut directories = vec![assets];
    let mut records = Vec::new();
    while let Some(directory) = directories.pop() {
        for entry in fs::read_dir(directory).map_err(record_error)? {
            let entry = entry.map_err(record_error)?;
            let kind = entry.file_type().map_err(record_error)?;
            if kind.is_dir() {
                directories.push(entry.path());
            } else if entry
                .file_name()
                .to_str()
                .is_some_and(|name| name.ends_with(".generation.json"))
            {
                records.push((entry.path(), kind));
            }
        }
    }
    Ok(records)
}

fn recover_records<T>(
    folder: &Path,
    map: impl Fn(GenerationRecord) -> Option<T>,
) -> Result<Vec<T>, ProjectError> {
    let mut results = Vec::new();
    let mut ids = HashSet::new();
    let mut source_hashes = HashMap::new();
    for (path, kind) in record_entries(folder)? {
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
        if let Some(result) = map(record) {
            results.push(result);
        }
    }
    Ok(results)
}

pub(crate) fn recover(folder: &Path) -> Result<Vec<GenerationRecordEntry>, ProjectError> {
    let mut results = recover_records(folder, |record| {
        Some(GenerationRecordEntry {
            approved_revision: approved_revision(&record),
            result_id: record.result_id,
            source_id: record.source_id,
            record_path: record.image_path.with_extension("generation.json"),
            image_path: record.image_path,
        })
    })?;
    results.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    Ok(results)
}

fn imported_candidate(record: GenerationRecord) -> Option<Candidate> {
    if !matches!(record.kind, RecordKind::Import)
        || record.asset_id.is_some()
        || record.source_path != record.image_path
        || record.source_sha256 != record.sha256
    {
        return None;
    }
    Some(Candidate {
        result_id: record.result_id,
        source_id: record.source_id,
        record_path: record.image_path.with_extension("generation.json"),
        image_path: record.image_path,
        width: record.width,
        height: record.height,
        has_alpha: record.has_alpha,
        sha256: record.sha256,
    })
}

/// Listing reads record metadata only. One damaged record or a missing PNG must
/// not hide the other imports; the preview verifies each Source separately.
pub(crate) fn list_imports(folder: &Path) -> Result<Vec<Candidate>, ProjectError> {
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        let record = if kind.is_file() {
            read_record_metadata(folder, &path)
        } else {
            Err(ProjectError::RecordInvalid)
        };
        match record {
            Ok(record) => results.extend(imported_candidate(record)),
            Err(error) => tracing::warn!(%error, "Skipped an unreadable Generation Record"),
        }
    }
    results.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    Ok(results)
}

fn imported_candidate_by_id(folder: &Path, result_id: Uuid) -> Result<Candidate, ProjectError> {
    let mut matches = list_imports(folder)?
        .into_iter()
        .filter(|candidate| candidate.result_id == result_id);
    match (matches.next(), matches.next()) {
        (Some(candidate), None) => Ok(candidate),
        _ => Err(ProjectError::RecordInvalid),
    }
}

fn imported_bytes(folder: &Path, result_id: Uuid) -> Result<(Candidate, Vec<u8>), ProjectError> {
    let candidate = imported_candidate_by_id(folder, result_id)?;
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    Ok((candidate, bytes))
}

fn verified_candidate_decoder<'a>(
    candidate: &Candidate,
    bytes: &'a [u8],
) -> Result<PngDecoder<Cursor<&'a [u8]>>, ProjectError> {
    let decoder = bounded_png_decoder(bytes)?;
    if decoder.dimensions() != (candidate.width, candidate.height)
        || decoder.color_type().has_alpha() != candidate.has_alpha
        || png_hash(bytes) != candidate.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(decoder)
}

pub(crate) fn imported_source_preview(
    folder: &Path,
    result_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let (candidate, bytes) = imported_bytes(folder, result_id)?;
    let image = DynamicImage::from_decoder(verified_candidate_decoder(&candidate, &bytes)?)
        .map_err(record_error)?;
    // Always encode a bounded preview, including small images with large metadata.
    encode_preview(image)
}

pub(crate) fn import_png(folder: &Path, path: &Path) -> Result<Candidate, ImportError> {
    if !fs::metadata(path).is_ok_and(|metadata| metadata.is_file()) {
        return Err(ImportError::FileUnreadable);
    }
    let bytes = read_bounded(path, MAX_PNG_BYTES).map_err(|error| {
        if error.kind() == std::io::ErrorKind::InvalidData {
            ImportError::InvalidPng
        } else {
            ImportError::FileUnreadable
        }
    })?;
    inspect_png(&bytes).map_err(|_| ImportError::InvalidPng)?;
    let result_id = Uuid::new_v4();
    publish_result(
        folder,
        result_id,
        result_id,
        &bytes,
        AfterRename::Keep,
        None,
        |candidate| {
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: candidate.result_id,
                source_id: candidate.source_id,
                source_path: candidate.image_path.clone(),
                source_sha256: candidate.sha256.clone(),
                asset_id: None,
                revision_id: None,
                linked_sources: vec![],
                lineage: vec![],
                image_path: candidate.image_path.clone(),
                sha256: candidate.sha256.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                target_size: None,
                kind: RecordKind::Import,
                generation: None,
                local: None,
            })
        },
    )
    .map_err(|error| {
        if error == ProjectError::RecordInvalid {
            ImportError::InvalidPng
        } else {
            ImportError::CopyFailed
        }
    })
}

pub(crate) fn apply_palette_lock(
    folder: &Path,
    result_id: Uuid,
    palette: Option<Palette>,
) -> Result<PaletteLockResult, PaletteLockError> {
    let (source, original) =
        imported_bytes(folder, result_id).map_err(|_| PaletteLockError::ArtifactUnavailable)?;
    let decoder = verified_candidate_decoder(&source, &original)
        .map_err(|_| PaletteLockError::ArtifactUnavailable)?;
    if palette.is_some() {
        let rgba_bytes =
            if decoder.color_type().bytes_per_pixel() > decoder.color_type().channel_count() {
                8
            } else {
                4
            };
        if u64::from(source.width) * u64::from(source.height) * rgba_bytes > MAX_PNG_OUTPUT_BYTES {
            return Err(PaletteLockError::WriteFailed);
        }
    }
    let image =
        DynamicImage::from_decoder(decoder).map_err(|_| PaletteLockError::ArtifactUnavailable)?;
    let bytes = if let Some(palette) = &palette {
        let constrained = constrain_colors(image, palette).ok_or(PaletteLockError::WriteFailed)?;
        let mut encoded = Cursor::new(Vec::new());
        constrained
            .write_to(&mut encoded, image::ImageFormat::Png)
            .map_err(|_| PaletteLockError::WriteFailed)?;
        let bytes = encoded.into_inner();
        // Verify the lossless encoded result before publishing the PNG and its
        // record; the staging file is decoded and hashed again at publication.
        if bytes.len() as u64 > MAX_PNG_BYTES {
            return Err(PaletteLockError::WriteFailed);
        }
        let decoded = DynamicImage::from_decoder(
            bounded_png_decoder(&bytes).map_err(|_| PaletteLockError::WriteFailed)?,
        )
        .map_err(|_| PaletteLockError::WriteFailed)?;
        if (decoded.width(), decoded.height()) != (constrained.width(), constrained.height())
            || decoded.color() != constrained.color()
            || decoded.as_bytes() != constrained.as_bytes()
        {
            return Err(PaletteLockError::WriteFailed);
        }
        bytes
    } else {
        original
    };
    let expected_hash = png_hash(&bytes);
    let id = Uuid::new_v4();
    let candidate = publish_result(
        folder,
        id,
        id,
        &bytes,
        AfterRename::Keep,
        Some(source.source_id),
        |candidate| {
            if candidate.sha256 != expected_hash {
                return Err(ProjectError::RecordInvalid);
            }
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: candidate.result_id,
                source_id: source.source_id,
                source_path: source.image_path.clone(),
                source_sha256: source.sha256.clone(),
                asset_id: None,
                revision_id: None,
                linked_sources: vec![],
                lineage: vec![source.result_id],
                image_path: candidate.image_path.clone(),
                sha256: candidate.sha256.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                target_size: None,
                kind: RecordKind::Local,
                generation: None,
                local: Some(LocalGeneration {
                    selection_id: None,
                    selection_sha256: None,
                    operation: "paletteLock".into(),
                    parameters: BTreeMap::from([
                        ("inputResultId".into(), serde_json::json!(source.result_id)),
                        ("palette".into(), serde_json::json!(palette)),
                    ]),
                    local_seed: None,
                    algorithm_version: "1".into(),
                }),
            })
        },
    )
    .map_err(|_| PaletteLockError::WriteFailed)?;
    Ok(PaletteLockResult {
        candidate,
        input_result_id: source.result_id,
        palette,
    })
}

fn palette_lock_result(record: GenerationRecord) -> Option<PaletteLockResult> {
    let local = record.local.as_ref()?;
    if !matches!(record.kind, RecordKind::Local)
        || local.operation != "paletteLock"
        || record.asset_id.is_some()
    {
        return None;
    }
    let input_result_id: Uuid =
        serde_json::from_value(local.parameters.get("inputResultId")?.clone()).ok()?;
    let palette: Option<Palette> =
        serde_json::from_value(local.parameters.get("palette")?.clone()).ok()?;
    if palette
        .as_ref()
        .is_some_and(|p| p.id.is_nil() || validate_palette(&p.name, &p.colors).is_err())
    {
        return None;
    }
    Some(PaletteLockResult {
        input_result_id,
        palette,
        candidate: Candidate {
            result_id: record.result_id,
            source_id: record.source_id,
            record_path: record.image_path.with_extension("generation.json"),
            image_path: record.image_path,
            sha256: record.sha256,
            width: record.width,
            height: record.height,
            has_alpha: record.has_alpha,
        },
    })
}

pub(crate) fn list_palette_lock_results(
    folder: &Path,
) -> Result<Vec<PaletteLockResult>, ProjectError> {
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        if kind.is_file() {
            match read_record_metadata(folder, &path) {
                Ok(record) => results.extend(palette_lock_result(record)),
                Err(error) => tracing::warn!(%error, "Skipped an unreadable Generation Record"),
            }
        }
    }
    results.sort_by(|a, b| a.candidate.record_path.cmp(&b.candidate.record_path));
    Ok(results)
}

pub(crate) fn palette_lock_preview(
    folder: &Path,
    result_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let mut matches = list_palette_lock_results(folder)?
        .into_iter()
        .filter(|result| result.candidate.result_id == result_id);
    let candidate = match (matches.next(), matches.next()) {
        (Some(result), None) => result.candidate,
        _ => return Err(ProjectError::RecordInvalid),
    };
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    let image = DynamicImage::from_decoder(verified_candidate_decoder(&candidate, &bytes)?)
        .map_err(record_error)?;
    encode_preview(image)
}

fn approved_revision(record: &GenerationRecord) -> Option<RevisionReference> {
    if record
        .generation
        .as_ref()
        .is_some_and(|ai| ai.approval != "approved")
    {
        return None;
    }
    let asset_id = record.asset_id.filter(|id| !id.is_nil())?;
    let revision_id = record.revision_id.filter(|id| !id.is_nil())?;
    Some(RevisionReference {
        asset_id,
        revision_id,
        source_id: record.source_id,
        sha256: record.sha256.clone(),
    })
}

/// Resolve only an approved Revision recovered in the owned Project. Validate
/// the record and the exact bytes independently on every attempt.
pub(crate) fn resolve_reference(
    project: &Project,
    revision_id: Uuid,
) -> Result<ResolvedReference, ProjectError> {
    resolve_reference_with_dimensions(project, revision_id).map(|(reference, _, _)| reference)
}

fn resolve_reference_with_dimensions(
    project: &Project,
    revision_id: Uuid,
) -> Result<(ResolvedReference, u32, u32), ProjectError> {
    let mut matches = project.generation_records.iter().filter(|entry| {
        entry
            .approved_revision
            .as_ref()
            .is_some_and(|revision| revision.revision_id == revision_id)
    });
    let entry = matches.next().ok_or(ProjectError::RecordInvalid)?;
    if matches.next().is_some() {
        return Err(ProjectError::RecordInvalid);
    }
    let record_path = project_file(&project.folder, &entry.record_path)?;
    let record = read_record(&project.folder, &record_path)?;
    let identity = approved_revision(&record).ok_or(ProjectError::RecordInvalid)?;
    if entry.approved_revision.as_ref() != Some(&identity)
        || entry.result_id != record.result_id
        || entry.image_path != record.image_path
    {
        return Err(ProjectError::RecordInvalid);
    }
    let bytes = read_bounded(
        &project_file(&project.folder, &record.image_path)?,
        MAX_PNG_BYTES,
    )
    .map_err(record_error)?;
    if inspect_png(&bytes)?
        != (
            record.width,
            record.height,
            record.has_alpha,
            identity.sha256.clone(),
        )
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok((
        ResolvedReference { identity, bytes },
        record.width,
        record.height,
    ))
}

impl From<&RevisionReference> for Reference {
    fn from(reference: &RevisionReference) -> Self {
        Self {
            role: "reference".into(),
            asset_id: Some(reference.asset_id),
            revision_id: Some(reference.revision_id),
            source_id: reference.source_id,
            source_version: reference.revision_id.to_string(),
            sha256: reference.sha256.clone(),
        }
    }
}

/// What a directory sync failure after the publishing rename means.
#[derive(Clone, Copy)]
enum AfterRename {
    /// AI attempts report a write failure and are reconciled by attempt ID.
    Fail,
    /// Imports have no journal; a retry would publish a second Candidate.
    Keep,
}

/// Publish a verified Source and its initial Candidate record together. The
/// temporary directory is outside assets, so incomplete writes are not visible
/// to project recovery. A fresh attempt directory is never reused.
pub(crate) fn publish_candidate(
    folder: &Path,
    artifact_root: &Path,
    path: &Path,
    request: &AttemptRequest,
    attempt: &GenerationAttempt,
    binary_version: &str,
    observed_input_images: Option<Vec<ObservedInputImage>>,
) -> Result<Candidate, ProjectError> {
    if !path.is_absolute() || path.extension().and_then(|part| part.to_str()) != Some("png") {
        return Err(ProjectError::RecordInvalid);
    }
    if !fs::symlink_metadata(artifact_root).is_ok_and(|metadata| metadata.is_dir()) {
        return Err(ProjectError::RecordInvalid);
    }
    let root = fs::canonicalize(artifact_root).map_err(record_error)?;
    let candidate_path = fs::canonicalize(path).map_err(record_error)?;
    let relative = candidate_path.strip_prefix(&root).map_err(record_error)?;
    // Reject path components which could point outside the expected tool output
    // directory, including symlink aliases for other files.
    let reported_relative = path
        .strip_prefix(artifact_root)
        .or_else(|_| path.strip_prefix(&root))
        .map_err(record_error)?;
    if reported_relative != relative || project_file(&root, relative)? != candidate_path {
        return Err(ProjectError::RecordInvalid);
    }
    let bytes = read_bounded(&candidate_path, MAX_PNG_BYTES).map_err(record_error)?;
    publish_result(
        folder,
        request.attempt_id,
        Uuid::new_v4(),
        &bytes,
        AfterRename::Fail,
        None,
        |candidate| {
            let mut requested_settings = BTreeMap::from([(
                "candidateCount".into(),
                serde_json::json!(request.candidate_count),
            )]);
            if let Some(settings) = request.settings {
                let fields: BTreeMap<String, serde_json::Value> =
                    serde_json::from_value(serde_json::to_value(settings).map_err(record_error)?)
                        .map_err(record_error)?;
                requested_settings.extend(fields);
            }
            let references: Vec<Reference> = request
                .reference
                .iter()
                .map(|reference| Reference::from(&reference.identity))
                .collect();
            let used_references =
                verified_used_references(&references, observed_input_images.as_deref());
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: candidate.result_id,
                source_id: candidate.source_id,
                source_path: candidate.image_path.clone(),
                source_sha256: candidate.sha256.clone(),
                asset_id: None,
                revision_id: None,
                linked_sources: references
                    .iter()
                    .map(|reference| reference.source_id)
                    .collect(),
                lineage: references
                    .iter()
                    .filter_map(|reference| reference.revision_id)
                    .collect(),
                image_path: candidate.image_path.clone(),
                sha256: candidate.sha256.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                target_size: request.settings.and_then(|settings| settings.target_size),
                kind: RecordKind::Ai,
                generation: Some(AiGeneration {
                    job_id: request.job_id,
                    slot_id: request.slot_id,
                    attempt_id: request.attempt_id,
                    thread_id: attempt.thread_id.clone(),
                    turn_id: attempt.turn_id.clone(),
                    tool_id: attempt.tool_id.clone(),
                    provider: "codex-app-server".into(),
                    binary_version: binary_version.into(),
                    protocol_version: "v2".into(),
                    prompt: request.prompt.clone(),
                    requested_settings,
                    sent_settings: BTreeMap::from([(
                        "prompt".into(),
                        serde_json::Value::String(request.provider_prompt()),
                    )]),
                    actual_settings: BTreeMap::from([
                        ("quality".into(), serde_json::Value::Null),
                        ("seed".into(), serde_json::Value::Null),
                        ("exactSourceSize".into(), serde_json::Value::Null),
                        ("mask".into(), serde_json::Value::Null),
                        ("partialImages".into(), serde_json::Value::Null),
                        ("artType".into(), serde_json::Value::Null),
                        ("transparentBackground".into(), serde_json::Value::Null),
                    ]),
                    sent_references: Some(references.clone()),
                    references,
                    used_references,
                    observed_input_images,
                    png_status: "verified".into(),
                    turn_status: "pending".into(),
                    error_reason: None,
                    approval: "pending".into(),
                }),
                local: None,
            })
        },
    )
}

fn publish_result(
    folder: &Path,
    directory_id: Uuid,
    result_id: Uuid,
    bytes: &[u8],
    after_rename: AfterRename,
    original_source: Option<Uuid>,
    record: impl FnOnce(&Candidate) -> Result<GenerationRecord, ProjectError>,
) -> Result<Candidate, ProjectError> {
    let assets = folder.join("assets");
    match fs::create_dir(&assets) {
        Ok(()) => {}
        Err(error)
            if error.kind() == std::io::ErrorKind::AlreadyExists
                && fs::symlink_metadata(&assets).is_ok_and(|metadata| metadata.is_dir()) => {}
        Err(_) => return Err(ProjectError::WriteFailed),
    }
    // Open both parent directories before publication, and persist the assets
    // directory entry before publishing a Candidate in it.
    let asset_directory = fs::File::open(&assets).map_err(|_| ProjectError::WriteFailed)?;
    let project_directory = fs::File::open(folder).map_err(|_| ProjectError::WriteFailed)?;
    project_directory
        .sync_all()
        .map_err(|_| ProjectError::WriteFailed)?;
    let relative_directory = PathBuf::from("assets").join(directory_id.to_string());
    let final_directory = folder.join(&relative_directory);
    let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&staging).map_err(|_| ProjectError::WriteFailed)?;
    let result = (|| {
        let filename = if original_source.is_some() {
            "result.png"
        } else {
            "source.png"
        };
        let temporary_png = staging.join(filename);
        write_new(&temporary_png, bytes)?;
        let (width, height, has_alpha, sha256) = inspect_png(
            &read_bounded(&temporary_png, MAX_PNG_BYTES).map_err(|_| ProjectError::WriteFailed)?,
        )?;
        let image_path = relative_directory.join(filename);
        let candidate = Candidate {
            result_id,
            source_id: original_source.unwrap_or_else(Uuid::new_v4),
            record_path: image_path.with_extension("generation.json"),
            image_path,
            sha256,
            width,
            height,
            has_alpha,
        };
        let record = record(&candidate)?;
        let record_bytes = serde_json::to_vec_pretty(&record).map_err(record_error)?;
        if record_bytes.len() as u64 > MAX_JSON_BYTES {
            return Err(ProjectError::WriteFailed);
        }
        write_new(
            &temporary_png.with_extension("generation.json"),
            &record_bytes,
        )?;
        fs::File::open(&staging)
            .and_then(|file| file.sync_all())
            .map_err(|_| ProjectError::WriteFailed)?;
        // The OS Project lock serializes all writers. Never replace an entry.
        if fs::symlink_metadata(&final_directory).is_ok() {
            return Err(ProjectError::WriteFailed);
        }
        fs::rename(&staging, &final_directory).map_err(|_| ProjectError::WriteFailed)?;
        // Rename is the visibility/commit point: both validated files are now
        // published together. A later sync error leaves durability uncertain.
        match after_rename {
            AfterRename::Fail => asset_directory
                .sync_all()
                .map_err(|_| ProjectError::WriteFailed)?,
            AfterRename::Keep => {
                for (directory, parent) in [
                    (&asset_directory, "assets"),
                    (&project_directory, "project"),
                ] {
                    if let Err(error) = directory.sync_all() {
                        tracing::warn!(
                            result_id = %candidate.result_id,
                            source_id = %candidate.source_id,
                            parent,
                            kind = ?error.kind(),
                            "Published Candidate directory durability unconfirmed"
                        );
                    }
                }
            }
        }
        Ok(candidate)
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(&staging);
    }
    result
}

fn write_new(path: &Path, bytes: &[u8]) -> Result<(), ProjectError> {
    let mut file = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(path)
        .map_err(|_| ProjectError::WriteFailed)?;
    file.write_all(bytes)
        .and_then(|()| file.sync_all())
        .map_err(|_| ProjectError::WriteFailed)
}

/// Update portable history without touching the immutable PNG or approval.
pub(crate) fn finish_candidate(
    folder: &Path,
    candidate: &Candidate,
    attempt_id: Uuid,
    terminal: TerminalOutcome,
) -> Result<(), ProjectError> {
    let path = project_file(folder, &candidate.record_path)?;
    let mut record = read_record(folder, &path)?;
    let ai = record
        .generation
        .as_mut()
        .ok_or(ProjectError::RecordInvalid)?;
    if ai.attempt_id != attempt_id
        || record.result_id != candidate.result_id
        || record.sha256 != candidate.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    let status = serde_json::to_value(terminal).map_err(record_error)?;
    let reason = status.as_str().ok_or(ProjectError::RecordInvalid)?;
    ai.turn_status = match terminal {
        TerminalOutcome::ToolUnavailable | TerminalOutcome::UsageLimit => "failed",
        _ => reason,
    }
    .into();
    ai.error_reason = (terminal != TerminalOutcome::Completed).then(|| reason.to_owned());
    let staging = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let result = (|| {
        write_new(
            &staging,
            &serde_json::to_vec_pretty(&record).map_err(record_error)?,
        )?;
        fs::rename(&staging, &path).map_err(record_error)?;
        fs::File::open(path.parent().ok_or(ProjectError::RecordInvalid)?)
            .and_then(|file| file.sync_all())
            .map_err(record_error)
    })();
    if result.is_err() {
        let _ = fs::remove_file(staging);
    }
    result
}

const PREVIEW_DIMENSION: u32 = 256;

fn fits_preview(width: u32, height: u32) -> bool {
    width <= PREVIEW_DIMENSION && height <= PREVIEW_DIMENSION
}

/// A bounded, real PNG preview of a persisted Candidate. Resolve only its
/// validated journal-owned relative path; never accept arbitrary renderer paths.
pub(crate) fn candidate_preview(
    folder: &Path,
    candidate: &Candidate,
) -> Result<Vec<u8>, ProjectError> {
    let path = project_file(folder, &candidate.image_path)?;
    let bytes = read_bounded(&path, MAX_PNG_BYTES).map_err(record_error)?;
    let decoder = verified_candidate_decoder(candidate, &bytes)?;
    if fits_preview(candidate.width, candidate.height) {
        read_png_pixels(decoder)?;
        return Ok(bytes);
    }
    let image = DynamicImage::from_decoder(decoder).map_err(record_error)?;
    encode_preview(image)
}

pub(crate) fn reference_preview(
    project: &Project,
    revision_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let (reference, width, height) = resolve_reference_with_dimensions(project, revision_id)?;
    preview_png(reference.bytes, width, height)
}

fn preview_png(bytes: Vec<u8>, width: u32, height: u32) -> Result<Vec<u8>, ProjectError> {
    if fits_preview(width, height) {
        return Ok(bytes);
    }
    let image = DynamicImage::from_decoder(bounded_png_decoder(&bytes)?).map_err(record_error)?;
    encode_preview(image)
}

fn encode_preview(image: DynamicImage) -> Result<Vec<u8>, ProjectError> {
    let preview = if fits_preview(image.width(), image.height()) {
        image
    } else {
        image.resize(
            PREVIEW_DIMENSION,
            PREVIEW_DIMENSION,
            image::imageops::FilterType::Nearest,
        )
    };
    let mut output = Cursor::new(Vec::new());
    preview
        .write_to(&mut output, image::ImageFormat::Png)
        .map_err(record_error)?;
    Ok(output.into_inner())
}

/// Only an atomically published record matching the journal's intent qualifies.
/// A record published before the journal update is recoverable by attempt ID.
pub(crate) fn recover_candidate(
    folder: &Path,
    job_id: Uuid,
    slot_id: Uuid,
    attempt: &GenerationAttempt,
    reference: Option<&RevisionReference>,
) -> Result<Option<(Candidate, Option<TerminalOutcome>)>, ProjectError> {
    let image_path = PathBuf::from("assets")
        .join(attempt.id.to_string())
        .join("source.png");
    let record_path = image_path.with_extension("generation.json");
    if !folder.join(&record_path).exists() {
        return Ok(None);
    }
    let path = project_file(folder, &record_path)?;
    let record = read_record(folder, &path)?;
    let ai = record.generation.ok_or(ProjectError::RecordInvalid)?;
    if let Some(reference) = reference {
        let mut expected = Reference::from(reference);
        // Earlier records used the character role for the same Revision identity.
        if ai
            .references
            .first()
            .is_some_and(|reference| reference.role == "character")
        {
            expected.role = "character".into();
        }
        let expected = vec![expected];
        if ai.references != expected || ai.sent_references.as_ref() != Some(&expected) {
            return Err(ProjectError::RecordInvalid);
        }
    } else if !ai.references.is_empty()
        || ai
            .sent_references
            .as_ref()
            .is_some_and(|sent| !sent.is_empty())
        || ai
            .used_references
            .as_ref()
            .is_some_and(|used| !used.is_empty())
    {
        return Err(ProjectError::RecordInvalid);
    }
    if ai.job_id != job_id
        || ai.slot_id != slot_id
        || ai.attempt_id != attempt.id
        || ai.thread_id != attempt.thread_id
        || ai.turn_id != attempt.turn_id
        || ai.tool_id != attempt.tool_id
        || record.image_path != image_path
        || record.source_path != image_path
        || record.source_sha256 != record.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    let candidate = Candidate {
        result_id: record.result_id,
        source_id: record.source_id,
        image_path,
        record_path,
        sha256: record.sha256,
        width: record.width,
        height: record.height,
        has_alpha: record.has_alpha,
    };
    if attempt
        .candidate
        .as_ref()
        .is_some_and(|saved| saved != &candidate)
    {
        return Err(ProjectError::RecordInvalid);
    }
    let terminal = if ai.turn_status == "pending" {
        None
    } else {
        Some(
            serde_json::from_value(serde_json::Value::String(
                ai.error_reason.unwrap_or(ai.turn_status),
            ))
            .map_err(record_error)?,
        )
    };
    Ok(Some((candidate, terminal)))
}
