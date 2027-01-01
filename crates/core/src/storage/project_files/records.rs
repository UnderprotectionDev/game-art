mod approved_assets;
mod library_record;
pub(crate) use library_record::{library_record, library_source_preview};
mod recovery;
pub(crate) use recovery::{Quarantine, Recovery, recover};
mod terrain;
pub(crate) use terrain::{
    CurrentTexture, SourceFile, SourceTextures, publish_terrain, read_source_file,
    tileset_answer_is_gone,
};
mod tilesets;
pub(crate) use tilesets::{
    StoredTileset, load_tileset, publish_tileset_result, replaced_tileset_ordinal,
    tileset_approval_content, tileset_facts,
};
mod vfx_results;
pub(crate) use vfx_results::{all_vfx_result_ids, vfx_result_ids};
mod views;
pub(crate) use views::{
    ClipCandidate, StoredCharacter, StoredView, ViewCandidate, ViewSet, clip_candidates,
    load_character, load_view, view_approval_content, view_set,
};

use super::{
    MAX_JSON_BYTES, check_schema_version, leftovers, open_directory, read_bounded, relative_path,
    sync_directory,
};
use crate::library::{
    CandidateOperation, CandidateOrigin, GalleryCandidate, GalleryError, GalleryRecord,
};
use crate::storage::thumbnails::ThumbnailCache;
use crate::{
    ActionId,
    animations::{Motion, ReskinSend},
    assets::{
        Approval, Candidate, ExistingImport, ImportError, LocalInput, LocalInputStep,
        LocalOperation, ResultLineage, ResultMetadata, RevisionContent,
    },
    characters::ViewRecipe,
    editing::{
        AlphaInspection, AlphaThresholdInput, ApplyBackgroundInput, BackgroundRecipe,
        CleanupInputFacts, CleanupRecipe, ColorVariantInputFacts, ColorVariantRecipe, GridPreview,
        GridSource, HdResizeRecipe, IntegerScaleRecipe, IntegerScaleResult, PALETTE_LOCK_VERSION,
        PaletteLockRecipe, PaletteLockResult, PaletteRemapRecipe, PaletteRemapResult,
        PixelGridRecipe, PixelGridResult, ScaleRemovalRecipe,
        hd_resize::HdResizeLineage,
        threshold_lineage::{
            LineageStep, PreparationLineage, grid_recipe_with_version, threshold_ancestor,
            threshold_grid_recipe,
        },
    },
    generation::{ArtType, Grid, ResolvedReference, RevisionReference, TargetSize},
    jobs::{
        ArtDirection, AttemptRequest, GenerationAttempt, GenerationJob, JobError,
        ObservedInputImage, Preparation, StartJob, TerminalOutcome,
    },
    library::record::{PendingPreparation, RecordHdDelivery},
    projects::{GenerationRecordEntry, OwnedProject, Project, ProjectError},
    references::{JobReferences, PictureIdentity, ReferencePurpose, ResolvedPicture},
    styles::{Palette, StyleProfile},
    tilesets::TilesetRecipe,
    ui_kits,
    vfx::{self, VfxIntent},
};
use image::{
    DynamicImage, ImageDecoder, ImageError, Limits,
    codecs::png::PngDecoder,
    error::{LimitError, LimitErrorKind},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    cell::OnceCell,
    collections::{BTreeMap, BTreeSet, HashMap, HashSet},
    fs,
    io::{self, Cursor, Write},
    path::{Path, PathBuf},
    rc::Rc,
};
use time::OffsetDateTime;
use uuid::Uuid;

const CODEX_PROVIDER: &str = "codex-app-server";
const CODEX_PROTOCOL_VERSION: &str = "v2";
const EDIT_SOURCE_ROLE: &str = "editSource";
const JOB_REFERENCES: &str = "references";
const RESKIN_REFERENCES: &str = "reskinReferences";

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

#[derive(Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ReskinReferences {
    character: RevisionReference,
    motion: RevisionReference,
}

impl ReskinReferences {
    fn sent(&self, send: ReskinSend) -> Vec<Reference> {
        let mut sent = Vec::with_capacity(send.count());
        if send.character() {
            sent.push(Reference {
                role: "character".into(),
                ..Reference::sent(&self.character, false)
            });
        }
        if send.motion() {
            sent.push(Reference {
                role: "motion".into(),
                ..Reference::sent(&self.motion, false)
            });
        }
        sent
    }
}

#[derive(Clone, Deserialize, Serialize)]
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    palette_lock_algorithm_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    preparation: Option<Preparation>,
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

/// The sent References that Codex reports as used, in sent order. Provider
/// metadata is evidence only when every reported image is a different sent
/// one. An explicit empty report differs from no report. Parts that were sent
/// as one `joined` picture were used together or not at all.
fn verified_used_references(
    sent: &[Reference],
    joined: Option<&str>,
    observed: Option<&[ObservedInputImage]>,
) -> Option<Vec<Reference>> {
    let observed = observed?;
    if let Some(joined) = joined {
        return match observed {
            [] => Some(vec![]),
            [image] if image.matches_sent_reference && image.sha256 == joined => {
                Some(sent.to_vec())
            }
            _ => None,
        };
    }
    let used = observed
        .iter()
        .map(|image| {
            sent.iter().position(|reference| {
                image.matches_sent_reference && image.sha256 == reference.sha256
            })
        })
        .collect::<Option<BTreeSet<_>>>()?;
    (used.len() == observed.len()).then(|| used.iter().map(|&index| sent[index].clone()).collect())
}

impl AiGeneration {
    fn actual_settings_evidence_valid(&self) -> bool {
        // The App-server v2 image event does not report verified settings.
        self.provider != CODEX_PROVIDER
            || self.protocol_version != CODEX_PROTOCOL_VERSION
            || self
                .actual_settings
                .values()
                .all(serde_json::Value::is_null)
    }

    fn terminal_outcome(&self) -> Result<Option<TerminalOutcome>, ProjectError> {
        match (self.turn_status.as_str(), self.error_reason.as_deref()) {
            ("pending", None) => return Ok(None),
            ("pending", Some(_)) | ("completed", Some(_)) => {
                return Err(ProjectError::RecordInvalid);
            }
            _ => {}
        }
        let reason = self.error_reason.as_deref().unwrap_or(&self.turn_status);
        let terminal = serde_json::from_value(serde_json::Value::String(reason.into()))
            .map_err(record_error)?;
        if self.turn_status != Self::terminal_turn_status(terminal, reason) {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(Some(terminal))
    }

    fn terminal_turn_status(terminal: TerminalOutcome, reason: &str) -> &str {
        match terminal {
            TerminalOutcome::ToolUnavailable
            | TerminalOutcome::UsageLimit
            | TerminalOutcome::ReferenceLimitExceeded => "failed",
            _ => reason,
        }
    }

    fn palette_lock_evidence_valid(&self, record: &GenerationRecord) -> bool {
        let requested_lock = match self.requested_settings.get("paletteLock") {
            None => false,
            Some(serde_json::Value::Bool(lock)) => *lock,
            Some(_) => return false,
        };
        if !requested_lock || self.is_tileset() {
            // A tileset applies its lock to the cut tiles, never to this PNG.
            return self.preparation.is_none() && self.palette_lock_algorithm_version.is_none();
        }
        let palette_valid = self.requested_palette().is_some_and(|palette| {
            !palette.id.is_nil()
                && crate::styles::validate_palette(&palette.name, &palette.colors).is_ok()
        });
        palette_valid
            && if self.preparation.is_some_and(Preparation::incomplete) {
                self.palette_lock_algorithm_version.is_none()
                    && record.source_path == record.image_path
                    && record.source_sha256 == record.sha256
            } else {
                self.palette_lock_algorithm_version.as_deref() == Some(PALETTE_LOCK_VERSION)
                    && record.source_path != record.image_path
            }
    }

    fn requested_palette(&self) -> Option<crate::styles::Palette> {
        self.requested_settings
            .get("palette")
            .cloned()
            .and_then(|value| serde_json::from_value(value).ok())
    }

    fn locked_palette(&self) -> Option<crate::styles::Palette> {
        self.palette_lock_algorithm_version.as_ref()?;
        self.requested_palette()
    }

    fn edit_source(&self) -> Option<RevisionReference> {
        let [reference] = self.references.as_slice() else {
            return None;
        };
        if reference.role != EDIT_SOURCE_ROLE {
            return None;
        }
        let asset_id = reference.asset_id.filter(|id| !id.is_nil())?;
        let revision_id = reference.revision_id.filter(|id| !id.is_nil())?;
        if reference.source_id.is_nil()
            || reference.source_version != revision_id.to_string()
            || !valid_png_hash(&reference.sha256)
        {
            return None;
        }
        Some(RevisionReference {
            asset_id,
            revision_id,
            source_id: reference.source_id,
            sha256: reference.sha256.clone(),
        })
    }

    fn edit_evidence_valid(&self, record: &GenerationRecord) -> bool {
        !self
            .references
            .iter()
            .any(|reference| reference.role == EDIT_SOURCE_ROLE)
            || self.edit_source().is_some_and(|source| {
                record.source_id != source.source_id
                    && record.lineage == [source.revision_id]
                    && record.linked_sources == [source.source_id]
            })
    }

    /// The pictures the request picked with a purpose each.
    fn job_references(&self) -> Option<JobReferences> {
        JobReferences::deserialize(self.requested_settings.get(JOB_REFERENCES)?).ok()
    }

    /// Each picked picture that was sent has its own Reference, in order.
    fn job_references_valid(&self) -> bool {
        if !self.requested_settings.contains_key(JOB_REFERENCES) {
            return true;
        }
        self.job_references().is_some_and(|picked| {
            let hashes: HashSet<_> = self.references.iter().map(|sent| &sent.sha256).collect();
            picked.valid()
                && picked.sent.len() == self.references.len()
                && hashes.len() == self.references.len()
                && picked
                    .sent
                    .iter()
                    .zip(&self.references)
                    .all(|(item, sent)| {
                        let version = sent.revision_id.unwrap_or(item.result_id);
                        sent.role == item.purpose.role()
                            && sent.asset_id.is_some() == sent.revision_id.is_some()
                            && sent.source_version == version.to_string()
                    })
        })
    }

    fn vfx(&self) -> Option<VfxIntent> {
        VfxIntent::deserialize(self.requested_settings.get(vfx::INTENT)?).ok()
    }

    /// SHA-256 of the one picture an effect's parts were joined into.
    fn joined_parts(&self) -> Option<&str> {
        self.sent_settings.get(vfx::JOINED_PARTS)?["sha256"].as_str()
    }

    /// Each part of the joined picture has its own Reference, in order.
    fn vfx_evidence_valid(&self) -> bool {
        if !self.requested_settings.contains_key(vfx::INTENT) {
            return !self.sent_settings.contains_key(vfx::JOINED_PARTS);
        }
        self.vfx().is_some_and(|intent| {
            intent.parts.len() == self.references.len()
                && self.joined_parts().is_some_and(valid_png_hash) != intent.parts.is_empty()
                && intent
                    .parts
                    .iter()
                    .zip(&self.references)
                    .all(|(part, sent)| {
                        let version = sent.revision_id.unwrap_or(part.result_id);
                        sent.role == part.role.role()
                            && sent.asset_id.is_some() == sent.revision_id.is_some()
                            && sent.source_version == version.to_string()
                    })
        })
    }

    fn reference_evidence_valid(&self) -> bool {
        match &self.sent_references {
            Some(sent) => {
                let joined = self.joined_parts();
                let was_sent = |sha256: &str| match joined {
                    Some(joined) => joined == sha256,
                    None => sent.iter().any(|reference| reference.sha256 == sha256),
                };
                sent == &self.references
                    && self.used_references
                        == verified_used_references(
                            sent,
                            joined,
                            self.observed_input_images.as_deref(),
                        )
                    && self.observed_input_images.as_ref().is_none_or(|images| {
                        images
                            .iter()
                            .all(|image| !image.matches_sent_reference || was_sent(&image.sha256))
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

    fn reskin_references(&self) -> Option<ReskinReferences> {
        ReskinReferences::deserialize(self.requested_settings.get(RESKIN_REFERENCES)?).ok()
    }

    fn reskin_evidence_valid(&self) -> bool {
        let Some(settings) = self.requested_settings.get("motion") else {
            return !self.requested_settings.contains_key(RESKIN_REFERENCES);
        };
        let Ok(motion) = Motion::deserialize(settings) else {
            return false;
        };
        let Some((options, selection)) = motion.clip_options().and_then(|options| {
            options
                .reskin
                .as_ref()
                .map(|selection| (options, selection))
        }) else {
            return !self.requested_settings.contains_key(RESKIN_REFERENCES);
        };
        options.valid()
            && self.reskin_references().is_some_and(|picked| {
                picked.motion.asset_id == selection.frame.asset_id
                    && picked.motion.revision_id == selection.frame.revision_id
                    && [&picked.character, &picked.motion]
                        .into_iter()
                        .all(|identity| {
                            !identity.asset_id.is_nil()
                                && !identity.revision_id.is_nil()
                                && !identity.source_id.is_nil()
                                && valid_png_hash(&identity.sha256)
                        })
                    && (selection.send.count() == 1
                        || picked.character.sha256 != picked.motion.sha256)
                    && self.references == picked.sent(selection.send)
            })
    }
}

#[derive(Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct LocalGeneration {
    pub(crate) selection_id: Option<Uuid>,
    pub(crate) selection_sha256: Option<String>,
    pub(crate) operation: String,
    pub(crate) parameters: BTreeMap<String, serde_json::Value>,
    pub(crate) local_seed: Option<String>,
    pub(crate) algorithm_version: String,
}

impl LocalGeneration {
    /// The first version of an operation without a selection or a seed.
    /// `recipe` is written as a JSON object.
    pub(crate) fn unselected(operation: &str, recipe: &impl Serialize) -> Self {
        let parameters = serde_json::to_value(recipe)
            .and_then(serde_json::from_value)
            .expect("A recipe is a JSON object");
        Self {
            selection_id: None,
            selection_sha256: None,
            operation: operation.into(),
            parameters,
            local_seed: None,
            algorithm_version: "1".into(),
        }
    }
}

#[derive(Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
enum RecordKind {
    Ai,
    Local,
    Import,
    /// Joined on this computer from two approved textures.
    Terrain,
}

/// Portable result history, never a device job queue.
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct GenerationRecord {
    schema_version: u32,
    result_id: Uuid,
    source_id: Uuid,
    #[serde(with = "relative_path")]
    source_path: PathBuf,
    source_sha256: String,
    asset_id: Option<Uuid>,
    revision_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    correction_parent: Option<RevisionReference>,
    /// Display name of the Asset, copied unchanged onto each new Revision.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    asset_name: Option<String>,
    linked_sources: Vec<Uuid>,
    lineage: Vec<Uuid>,
    #[serde(with = "relative_path")]
    image_path: PathBuf,
    width: u32,
    height: u32,
    has_alpha: bool,
    sha256: String,
    target_size: Option<TargetSize>,
    kind: RecordKind,
    generation: Option<AiGeneration>,
    local: Option<LocalGeneration>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        with = "time::serde::rfc3339::option"
    )]
    created_at: Option<OffsetDateTime>,
    /// The chosen import mode, or the mode of a terrain. Imports saved before
    /// both modes were recorded name only HD. Generated records keep it in
    /// their settings.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    art_type: Option<ArtType>,
    /// Name of the imported file, without its folder. Imports only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    file_name: Option<String>,
}

impl AiGeneration {
    fn art_type(&self) -> Option<ArtType> {
        self.requested_settings
            .get("artType")
            .and_then(|value| ArtType::deserialize(value).ok())
    }
}

impl GenerationRecord {
    fn art_type(&self) -> Option<ArtType> {
        self.art_type
            .or_else(|| self.generation.as_ref().and_then(AiGeneration::art_type))
    }

    /// The mode of an origin that may still need a pixel grid. A terrain is
    /// drawn at its final size.
    fn unsized_art_type(&self) -> Option<ArtType> {
        self.art_type().filter(|_| !terrain::is_terrain(self))
    }

    fn is_import(&self) -> bool {
        matches!(self.kind, RecordKind::Import)
    }

    /// A display name only; a damaged one never reaches the interface.
    fn import_name(&self) -> Option<String> {
        self.file_name
            .clone()
            .filter(|name| self.is_import() && valid_file_name(name))
    }
}

const MAX_FILE_NAME_BYTES: usize = 255;

fn valid_file_name(name: &str) -> bool {
    !name.trim().is_empty()
        && name.len() <= MAX_FILE_NAME_BYTES
        && !name
            .chars()
            .any(|char| char.is_control() || matches!(char, '/' | '\\'))
}

fn record_error<T>(_: T) -> ProjectError {
    ProjectError::RecordInvalid
}

/// Only regular files within the canonical project root can be recovered.
fn project_file(folder: &Path, relative: &Path) -> Result<PathBuf, ProjectError> {
    checked_project_file(folder, relative).map_err(record_error)
}

/// A path that leaves the project or passes through a link. Unlike a missing
/// or changed file, it says the folder itself cannot be trusted.
#[derive(Debug, thiserror::Error)]
#[error("unsafe project path")]
struct UnsafeProjectPath;

fn is_unsafe_path(error: &io::Error) -> bool {
    error
        .get_ref()
        .is_some_and(|inner| inner.is::<UnsafeProjectPath>())
}

fn checked_project_file(folder: &Path, relative: &Path) -> io::Result<PathBuf> {
    if !relative_path::is_valid(relative) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            UnsafeProjectPath,
        ));
    }
    let mut path = folder.to_path_buf();
    for part in relative.components() {
        path.push(part);
        if fs::symlink_metadata(&path)?.is_symlink() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                UnsafeProjectPath,
            ));
        }
    }
    if !fs::metadata(&path)?.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "not a regular file",
        ));
    }
    Ok(path)
}

// Recovery validates one PNG at a time. Bound encoded input, decoder
// allocations, dimensions and the expanded output independently.
pub(crate) const MAX_PNG_BYTES: u64 = 128 * 1024 * 1024;
pub(crate) const MAX_PNG_DIMENSION: u32 = 16_384;
pub(crate) const MAX_PNG_OUTPUT_BYTES: u64 = 128 * 1024 * 1024;
pub(crate) const MAX_PNG_DECODER_BYTES: u64 = 64 * 1024 * 1024;

fn read_png(
    folder: &Path,
    relative: &Path,
    hash: &str,
    expected: Option<(u32, u32, bool)>,
    palette: Option<&crate::styles::Palette>,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<(), ProjectError> {
    check_png(
        folder,
        relative,
        hash,
        expected,
        palette,
        cancellation,
        None,
    )
    .map_err(record_error)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum PngProblem {
    Missing,
    Unsafe,
    Invalid,
}

fn png_invalid<T>(_: T) -> PngProblem {
    PngProblem::Invalid
}

fn check_png(
    folder: &Path,
    relative: &Path,
    hash: &str,
    expected: Option<(u32, u32, bool)>,
    palette: Option<&crate::styles::Palette>,
    cancellation: &tokio_util::sync::CancellationToken,
    decoded: Option<&mut HashSet<String>>,
) -> Result<(), PngProblem> {
    if cancellation.is_cancelled() {
        return Err(PngProblem::Invalid);
    }
    let bytes = checked_project_file(folder, relative)
        .and_then(|path| read_bounded(&path, MAX_PNG_BYTES))
        .map_err(|error| {
            if is_unsafe_path(&error) {
                PngProblem::Unsafe
            } else if error.kind() == io::ErrorKind::NotFound {
                PngProblem::Missing
            } else {
                PngProblem::Invalid
            }
        })?;
    let decoder = bounded_png_decoder(&bytes).map_err(png_invalid)?;
    let (width, height) = decoder.dimensions();
    let has_alpha = decoder.color_type().has_alpha();
    let digest = png_hash(&bytes);
    if digest != hash || expected.is_some_and(|value| value != (width, height, has_alpha)) {
        return Err(PngProblem::Invalid);
    }
    if let Some(palette) = palette {
        let image = DynamicImage::from_decoder(decoder).map_err(png_invalid)?;
        crate::editing::verify_membership(&image, palette, cancellation).map_err(png_invalid)?;
    } else if decoded.as_ref().is_some_and(|seen| seen.contains(&digest)) {
        return Ok(());
    } else {
        read_png_pixels(decoder).map_err(png_invalid)?;
    }
    if let Some(decoded) = decoded {
        decoded.insert(digest);
    }
    Ok(())
}

pub(crate) fn png_hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

pub(crate) fn bounded_png_decoder(bytes: &[u8]) -> Result<PngDecoder<Cursor<&[u8]>>, ProjectError> {
    limited_png_decoder(bytes).map_err(record_error)
}

fn limited_png_decoder(bytes: &[u8]) -> image::ImageResult<PngDecoder<Cursor<&[u8]>>> {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_PNG_DIMENSION);
    limits.max_image_height = Some(MAX_PNG_DIMENSION);
    limits.max_alloc = Some(MAX_PNG_DECODER_BYTES);
    // with_limits validates dimensions directly from the header, before
    // reading image data, and bounds the underlying png decoder allocations.
    let decoder = PngDecoder::with_limits(Cursor::new(bytes), limits)?;
    if decoder.total_bytes() > MAX_PNG_OUTPUT_BYTES {
        return Err(ImageError::Limits(LimitError::from_kind(
            LimitErrorKind::InsufficientMemory,
        )));
    }
    Ok(decoder)
}

// Validate new inputs and deliveries, without changing which existing
// hash-verified Sources and Revisions can be reopened.
pub(crate) fn validate_png_stream(bytes: &[u8]) -> Result<(), ProjectError> {
    // image stops after the frame. Walk the actual chunks to the first
    // IEND, including its CRC, without inflating the pixels a second time.
    let mut stream = png::Decoder::new_with_limits(
        Cursor::new(bytes),
        png::Limits {
            bytes: MAX_PNG_DECODER_BYTES as usize,
        },
    );
    stream.set_ignore_text_chunk(true);
    stream.set_ignore_iccp_chunk(true);
    stream
        .read_info()
        .and_then(|mut reader| reader.finish())
        .map_err(record_error)
}

fn inspect_png(bytes: &[u8]) -> Result<(u32, u32, bool, String), ProjectError> {
    let decoder = bounded_png_decoder(bytes)?;
    let (width, height) = decoder.dimensions();
    let has_alpha = decoder.color_type().has_alpha();
    read_png_pixels(decoder)?;
    Ok((width, height, has_alpha, png_hash(bytes)))
}

pub(crate) fn read_png_pixels(decoder: impl ImageDecoder) -> Result<(), ProjectError> {
    let size = usize::try_from(decoder.total_bytes()).map_err(record_error)?;
    let mut output = Vec::new();
    output.try_reserve_exact(size).map_err(record_error)?;
    output.resize(size, 0);
    decoder.read_image(&mut output).map_err(record_error)
}

fn valid_png_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

fn read_record_metadata(folder: &Path, path: &Path) -> Result<GenerationRecord, ProjectError> {
    let bytes = read_bounded(path, MAX_JSON_BYTES).map_err(record_error)?;
    parse_record_metadata(folder, path, &bytes)
}

fn parse_record_metadata(
    folder: &Path,
    path: &Path,
    bytes: &[u8],
) -> Result<GenerationRecord, ProjectError> {
    let record: GenerationRecord = match serde_json::from_slice(bytes) {
        Ok(record) => record,
        Err(_) => {
            check_schema_version(bytes, ProjectError::RecordInvalid)?;
            return Err(ProjectError::RecordInvalid);
        }
    };
    if record.schema_version != 1 {
        return Err(ProjectError::UnsupportedVersion);
    }
    let valid_kind = match (&record.kind, &record.generation, &record.local) {
        (RecordKind::Ai, Some(ai), None) => {
            ai.png_status == "verified"
                && ai.terminal_outcome().is_ok()
                && ai.actual_settings_evidence_valid()
                && ai.reference_evidence_valid()
                && ai.job_references_valid()
                && ai.vfx_evidence_valid()
                && ai.reskin_evidence_valid()
                && ai.edit_evidence_valid(&record)
                && ai.palette_lock_evidence_valid(&record)
                && ai.tileset_evidence_valid(&record)
                && ai.view_evidence_valid(&record)
        }
        (RecordKind::Local, None, Some(local)) => local.local_seed.as_ref().is_none_or(|seed| {
            seed.parse::<u64>()
                .is_ok_and(|number| number.to_string() == *seed)
        }),
        (RecordKind::Import, None, None) => true,
        // Checked with the tilesets below.
        (RecordKind::Terrain, None, Some(_)) => true,
        _ => false,
    };
    let palette_lock_valid = record.local.as_ref().is_none_or(|local| {
        if !PaletteLockRecipe::is_operation(local) {
            return true;
        }
        PaletteLockRecipe::from_record(local).is_some_and(|recipe| {
            record.lineage == [recipe.input_result_id]
                && recipe.input_result_id != record.result_id
                && record.source_path != record.image_path
                && (recipe.palette.is_some() || record.source_sha256 == record.sha256)
        })
    });
    let palette_remap_valid = record.local.as_ref().is_none_or(|local| {
        if !PaletteRemapRecipe::is_operation(local) {
            return true;
        }
        PaletteRemapRecipe::from_record(local).is_some_and(|recipe| {
            record.lineage == [recipe.input_result_id]
                && recipe.input_result_id != record.result_id
                && record.asset_id.is_none()
                && record.source_path != record.image_path
                && record.has_alpha
        })
    });
    let background_valid = record.local.as_ref().is_none_or(|local| {
        if !BackgroundRecipe::is_operation(local) {
            return true;
        }
        BackgroundRecipe::from_record(local).is_some_and(|recipe| {
            record.lineage == [recipe.input_result_id]
                && recipe.input_result_id != record.result_id
                && record.asset_id.is_none()
                && record.source_path != record.image_path
                && record.has_alpha
                && recipe.preserved_path == record.image_path.with_file_name("pre-threshold.png")
        })
    });
    let grid_valid = record.local.as_ref().is_none_or(|local| {
        if !PixelGridRecipe::is_operation(local) {
            return true;
        }
        PixelGridRecipe::from_record(local).is_some_and(|recipe| {
            (record.lineage == [recipe.input_result_id]
                || (approved_revision(&record).is_some()
                    && matches!(record.lineage.as_slice(), [selected] if *selected != record.result_id)))
                && recipe.input_result_id != record.result_id
                && record.source_path != record.image_path
                && record.target_size == Some(recipe.target_size)
                && (record.width, record.height)
                    == (recipe.target_size.width, recipe.target_size.height)
        })
    });
    let scale_valid = record.local.as_ref().is_none_or(|local| {
        if !IntegerScaleRecipe::is_operation(local) {
            return true;
        }
        IntegerScaleRecipe::from_record(local).is_some_and(|recipe| {
            matches!(record.lineage.as_slice(), [parent] if *parent != record.result_id)
                && record.asset_id.is_none()
                && recipe.input_result_id != record.result_id
                && record.source_path != record.image_path
                && recipe.target_size() == record.target_size
                && record.target_size
                    == Some(TargetSize {
                        width: record.width,
                        height: record.height,
                    })
                && record.has_alpha
        })
    });
    let scale_removal_valid = record.local.as_ref().is_none_or(|local| {
        !ScaleRemovalRecipe::is_operation(local)
            || ScaleRemovalRecipe::from_record(local).is_some_and(|recipe| {
                record.lineage == [recipe.input_result_id]
                    && recipe.input_result_id != record.result_id
                    && record.asset_id.is_none()
                    && record.has_alpha
                    && record.target_size == Some(recipe.target_size)
                    && (record.width, record.height)
                        == (recipe.target_size.width, recipe.target_size.height)
            })
    });
    let hd_resize_valid = record.local.as_ref().is_none_or(|local| {
        !HdResizeRecipe::is_operation(local)
            || HdResizeRecipe::from_record(local).is_some_and(|recipe| {
                record.lineage == [recipe.input_result_id]
                    && recipe.input_result_id != record.result_id
                    && record.asset_id.is_none()
                    && record.source_path != record.image_path
                    && record.target_size == Some(recipe.target_size)
                    && (record.width, record.height)
                        == (recipe.target_size.width, recipe.target_size.height)
            })
    });
    let color_variant_valid = record.local.as_ref().is_none_or(|local| {
        if !ColorVariantRecipe::is_operation(local) {
            return true;
        }
        ColorVariantRecipe::from_record(local).is_some_and(|recipe| {
            record.lineage == [recipe.input_result_id]
                && recipe.input_result_id != record.result_id
                && record.asset_id.is_none()
                && record.source_path != record.image_path
                && (record.width, record.height) == (recipe.width, recipe.height)
                && record.has_alpha
        })
    });
    let tileset_valid = tilesets::tileset_metadata_valid(&record);
    let view_valid = views::view_metadata_valid(&record);
    let cleanup_valid = record.local.as_ref().is_none_or(|local| {
        !CleanupRecipe::is_operation(local)
            || CleanupRecipe::from_record(local).is_some_and(|recipe| {
                record.lineage == [recipe.input_result_id]
                    && recipe.input_result_id != record.result_id
                    && record.asset_id.is_none()
                    && record.source_path != record.image_path
                    && record.has_alpha
                    && recipe.valid_for(record.width, record.height)
            })
    });
    // A revision publication remains identifiable by its directory even
    // if approval fields have been damaged. Legacy valid records remain
    // readable from their original paths.
    let marked_revision = path
        .parent()
        .and_then(Path::file_name)
        .and_then(|name| name.to_str())
        .and_then(|name| name.strip_prefix("revision-"));
    let approval_valid = if let Some(id) = marked_revision {
        Uuid::parse_str(id).is_ok_and(|id| id == record.result_id)
            && record
                .image_path
                .file_name()
                .is_some_and(|name| name == "result.png")
            && approved_revision(&record).is_some()
    } else {
        record.asset_id.is_none() || approved_revision(&record).is_some()
    };
    if !approval_valid
        || !background_valid
        || !scale_valid
        || !scale_removal_valid
        || !hd_resize_valid
        || !valid_kind
        || !grid_valid
        || !palette_lock_valid
        || !cleanup_valid
        || !tileset_valid
        || !view_valid
        || !color_variant_valid
        || !palette_remap_valid
        || record.result_id.is_nil()
        || record.source_id.is_nil()
        || !valid_png_hash(&record.sha256)
        || !valid_png_hash(&record.source_sha256)
        || !(1..=MAX_PNG_DIMENSION).contains(&record.width)
        || !(1..=MAX_PNG_DIMENSION).contains(&record.height)
        || (record.source_path == record.image_path && record.source_sha256 != record.sha256)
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

fn validate_palette_lock_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| PaletteLockRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = PaletteLockRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    validate_palette_input_lineage(records, record, recipe.input_result_id)
}

fn validate_palette_remap_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| PaletteRemapRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = PaletteRemapRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(record.result_id, cancellation)?;
    validate_palette_remap_parent(record, &recipe, &lineage)?;
    let input = &lineage[1];
    media.verify_png(
        records.folder,
        &input.image_path,
        &input.sha256,
        Some((input.width, input.height, input.has_alpha)),
        cancellation,
    )
}

fn validate_palette_remap_parent(
    record: &GenerationRecord,
    recipe: &PaletteRemapRecipe,
    lineage: &[Rc<GenerationRecord>],
) -> Result<(), ProjectError> {
    let input = lineage.get(1).ok_or(ProjectError::RecordInvalid)?;
    if input.result_id != recipe.input_result_id
        || input.target_size != record.target_size
        || (input.width, input.height) != (record.width, record.height)
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

fn validate_palette_input_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    input_result_id: Uuid,
) -> Result<(), ProjectError> {
    // Confirm the lineage points to the actual imported Source record, not
    // just a UUID copied into two fields of the local recipe.
    let input_path = project_file(
        records.folder,
        &record.source_path.with_extension("generation.json"),
    )?;
    let input = records.at_path(&input_path)?;
    if !matches!(input.kind, RecordKind::Import)
        || input.result_id != input_result_id
        || input.source_id != record.source_id
        || input.image_path != record.source_path
        || input.source_path != input.image_path
        || input.sha256 != record.source_sha256
        || input.source_sha256 != input.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

fn read_record(folder: &Path, path: &Path) -> Result<GenerationRecord, ProjectError> {
    read_record_cancellable(folder, path, &tokio_util::sync::CancellationToken::new())
}

fn read_record_cancellable(
    folder: &Path,
    path: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<GenerationRecord, ProjectError> {
    let record = read_record_metadata(folder, path)?;
    validate_record_with_media(
        &RecordLookup::disk(folder),
        &record,
        cancellation,
        RecordMedia::Required,
    )?;
    Ok(record)
}

fn validate_record_with_media(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    validate_record_lineage(records, record, cancellation, media)?;
    if media == RecordMedia::SavedMetadata {
        return Ok(());
    }
    let folder = records.folder;
    read_png(
        folder,
        &record.image_path,
        &record.sha256,
        Some((record.width, record.height, record.has_alpha)),
        record_palette(record).as_ref(),
        cancellation,
    )?;
    if record.source_path != record.image_path {
        read_png(
            folder,
            &record.source_path,
            &record.source_sha256,
            None,
            None,
            cancellation,
        )?;
    }
    Ok(())
}

/// The palette every pixel of the record's PNG must belong to, if any.
fn record_palette(record: &GenerationRecord) -> Option<crate::styles::Palette> {
    let local = record.local.as_ref();
    record
        .generation
        .as_ref()
        .and_then(AiGeneration::locked_palette)
        .or_else(|| local.and_then(PixelGridRecipe::from_record)?.palette)
        .or_else(|| {
            local
                .and_then(PaletteRemapRecipe::from_record)
                .map(|recipe| recipe.palette)
        })
        .or_else(|| local.and_then(TilesetRecipe::from_record)?.palette)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum RecordMedia {
    Required,
    SavedMetadata,
}

impl RecordMedia {
    fn verify_png(
        self,
        folder: &Path,
        relative: &Path,
        hash: &str,
        expected: Option<(u32, u32, bool)>,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<(), ProjectError> {
        match self {
            Self::Required => read_png(folder, relative, hash, expected, None, cancellation),
            Self::SavedMetadata if relative_path::is_valid(relative) && valid_png_hash(hash) => {
                Ok(())
            }
            Self::SavedMetadata => Err(ProjectError::RecordInvalid),
        }
    }
}

fn validate_record_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    validate_background_lineage(records, record, cancellation, media)?;
    validate_palette_lock_lineage(records, record)?;
    validate_palette_remap_lineage(records, record, cancellation, media)?;
    validate_grid_lineage(records, record, cancellation, media)?;
    validate_scale_lineage(records, record, cancellation, media)?;
    validate_scale_removal_lineage(records, record, cancellation, media)?;
    validate_hd_resize_lineage(records, record, cancellation, media)?;
    validate_color_variant_lineage(records, record, cancellation, media)?;
    validate_cleanup_lineage(records, record, cancellation, media)?;
    tilesets::validate_tileset_lineage(records, record, cancellation, media)?;
    views::validate_view_lineage(records, record)?;
    validate_approval_lineage(records, record)?;
    let parent = record.correction_parent.as_ref();
    let approval_input = if let Some(parent) = parent {
        if record.asset_id != Some(parent.asset_id)
            || record.revision_id == Some(parent.revision_id)
        {
            return Err(ProjectError::RecordInvalid);
        }
        let [input_id] = record.lineage.as_slice() else {
            return Err(ProjectError::RecordInvalid);
        };
        Some(*input_id)
    } else {
        approved_candidate_result_id(record)
    };
    if let Some(input_id) = approval_input {
        let input = ApprovalCandidate {
            record: records.get(input_id)?,
        };
        if !local_input(records, &input.record, cancellation)?.matches_approval_parent(
            parent,
            parent.is_some_and(|parent| input.references_revision(parent)),
        ) {
            return Err(ProjectError::RecordInvalid);
        }
    }
    Ok(())
}

mod trash;
pub(crate) use trash::{discard_results, recover_trash, restore_discarded};

/// Every Generation Record entry below `assets`, without following links.
fn record_entries(folder: &Path) -> Result<Vec<(PathBuf, fs::FileType)>, ProjectError> {
    record_entries_cancellable(folder, None)
}

fn record_entries_cancellable(
    folder: &Path,
    cancellation: Option<&tokio_util::sync::CancellationToken>,
) -> Result<Vec<(PathBuf, fs::FileType)>, ProjectError> {
    let mut records = all_record_entries(folder, cancellation)?;
    recovery::exclude_quarantined(folder, &mut records);
    Ok(records)
}

/// Includes records found damaged at open, which can still need a file.
fn all_record_entries(
    folder: &Path,
    cancellation: Option<&tokio_util::sync::CancellationToken>,
) -> Result<Vec<(PathBuf, fs::FileType)>, ProjectError> {
    scan_record_entries(folder, cancellation, |_, _| {})
}

fn scan_record_entries(
    folder: &Path,
    cancellation: Option<&tokio_util::sync::CancellationToken>,
    mut observe: impl FnMut(&Path, &fs::DirEntry),
) -> Result<Vec<(PathBuf, fs::FileType)>, ProjectError> {
    let check = || match cancellation {
        Some(token) if token.is_cancelled() => Err(ProjectError::RecordInvalid),
        _ => Ok(()),
    };
    check()?;
    let assets = folder.join("assets");
    match fs::symlink_metadata(&assets) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Ok(metadata) if metadata.is_dir() => {}
        // The selected folder can contain unrelated files. Never follow links.
        Ok(_) => return Ok(Vec::new()),
        Err(_) => return Err(ProjectError::RecordInvalid),
    }

    let mut directories = vec![assets.clone()];
    let mut records = Vec::new();
    while let Some(directory) = directories.pop() {
        check()?;
        for entry in fs::read_dir(&directory).map_err(record_error)? {
            check()?;
            let entry = entry.map_err(record_error)?;
            let kind = entry.file_type().map_err(record_error)?;
            // The atomically published revision directory is durable
            // approval evidence even if its record is deleted or unreadable.
            // Report the missing record under the directory's own type so
            // every reader sees it as an entry that is not a readable file.
            if directory == assets
                && entry
                    .file_name()
                    .to_str()
                    .is_some_and(|name| name.starts_with("revision-"))
                && (!kind.is_dir()
                    || !fs::symlink_metadata(entry.path().join("result.generation.json"))
                        .is_ok_and(|metadata| metadata.is_file()))
            {
                records.push((entry.path().join("result.generation.json"), kind));
                continue;
            }
            if kind.is_dir() {
                directories.push(entry.path());
            } else if entry
                .file_name()
                .to_str()
                .is_some_and(|name| name.ends_with(".generation.json"))
            {
                let path = entry.path();
                observe(&path, &entry);
                records.push((path, kind));
            }
        }
    }
    Ok(records)
}

/// A process may stop after the prepared record was published but before
/// removing its provisional raw record. Both must remain readable; expose the
/// committed result only, without deleting evidence during portable recovery.
fn superseded_preparation(
    folder: &Path,
    record: &GenerationRecord,
    read: impl FnOnce(&Path) -> Result<Rc<GenerationRecord>, ProjectError>,
) -> Result<bool, ProjectError> {
    let Some(ai) = record
        .generation
        .as_ref()
        .filter(|ai| ai.preparation == Some(Preparation::Pending))
    else {
        return Ok(false);
    };
    let path = record.source_path.with_file_name("result.generation.json");
    match fs::symlink_metadata(folder.join(&path)) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(_) => return Err(ProjectError::RecordInvalid),
        Ok(_) => {}
    }
    let prepared = read(&project_file(folder, &path)?)?;
    let prepared_ai = prepared
        .generation
        .as_ref()
        .ok_or(ProjectError::RecordInvalid)?;
    if prepared_ai.preparation != Some(Preparation::Locked)
        || prepared_ai.job_id != ai.job_id
        || prepared_ai.slot_id != ai.slot_id
        || prepared_ai.attempt_id != ai.attempt_id
        || prepared_ai.requested_settings != ai.requested_settings
        || prepared_ai.references != ai.references
        || prepared.source_id != record.source_id
        || prepared.source_path != record.source_path
        || prepared.source_sha256 != record.source_sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(true)
}

fn result_directory_id(folder: &Path, record_path: &Path) -> Option<Uuid> {
    let directory = record_path.parent()?;
    if directory.parent()? != folder.join("assets") {
        return None;
    }
    Uuid::parse_str(directory.file_name()?.to_str()?).ok()
}

pub(crate) struct GalleryRecordFiles {
    entries: Vec<(PathBuf, fs::FileType)>,
    // On Windows, directory enumeration already returns file metadata.
    // Keep it only for this scan, never across Library searches.
    #[cfg(windows)]
    versions: HashMap<PathBuf, crate::storage::file_version::FileVersion>,
}

impl GalleryRecordFiles {
    pub(crate) fn scan(project: &OwnedProject) -> Result<Self, ProjectError> {
        let folder = &project.project.folder;
        #[cfg(windows)]
        let mut versions = HashMap::new();
        #[cfg(windows)]
        let observe = |path: &Path, entry: &fs::DirEntry| {
            if let Ok(metadata) = entry.metadata()
                && let Some(version) = crate::storage::file_version::FileVersion::of(&metadata)
            {
                versions.insert(path.to_owned(), version);
            }
        };
        #[cfg(not(windows))]
        let observe = |_: &Path, _: &fs::DirEntry| {};
        let mut records = scan_record_entries(folder, Some(&project.cancellation), observe)?;
        recovery::exclude_quarantined(folder, &mut records);
        // A partial Undo may already have renamed a folder into assets.
        // Keep it out of the catalog until the journal is fully restored.
        records.retain(|(path, _)| {
            !result_directory_id(folder, path).is_some_and(|id| project.any_discarded(&[id]))
        });
        Ok(Self {
            entries: records,
            #[cfg(windows)]
            versions,
        })
    }

    pub(crate) fn fingerprint(
        &self,
        folder: &Path,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Option<[u8; 32]> {
        use crate::storage::file_version::FileVersion;

        let tag_paths = super::asset_tags::tag_record_paths(folder).ok()?;
        let name_paths = super::library_notes::name_paths(folder).ok()?;
        let clip_paths = super::clip_revisions::clip_document_paths(folder).ok()?;
        let mut paths: Vec<_> = self
            .entries
            .iter()
            .map(|(path, _)| path)
            .chain(&tag_paths)
            .chain(&name_paths)
            .chain(&clip_paths)
            .collect();
        paths.sort_unstable();
        let mut digest = Sha256::new();
        // Entries saved before they told tilesets apart are read again.
        digest.update(b"tilesets");
        digest.update(b"ui-kit-asset-origins");
        digest.update(b"no-effect-sheets");
        #[cfg(windows)]
        digest.update(b"portable-search-paths");
        for path in paths {
            if cancellation.is_cancelled() {
                return None;
            }
            let name = path
                .strip_prefix(folder)
                .ok()?
                .as_os_str()
                .as_encoded_bytes();
            digest.update((name.len() as u64).to_le_bytes());
            digest.update(name);
            #[cfg(windows)]
            if let Some(version) = self.versions.get(path) {
                version.update_digest(&mut digest);
                continue;
            }
            FileVersion::of(&fs::symlink_metadata(path).ok()?)?.update_digest(&mut digest);
        }
        Some(digest.finalize().into())
    }

    /// Use saved metadata so rows survive a missing PNG in an open session.
    pub(crate) fn read(
        self,
        folder: &Path,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<GalleryRecords, ProjectError> {
        gallery_records(folder, self.entries, cancellation)
    }
}

pub(crate) struct GalleryRecords {
    pub(crate) records: Vec<GalleryRecord>,
    pub(crate) unreadable: u32,
    pub(crate) cacheable: bool,
}

fn gallery_records(
    folder: &Path,
    files: Vec<(PathBuf, fs::FileType)>,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<GalleryRecords, ProjectError> {
    let mut results = Vec::new();
    let mut unreadable = 0;
    let mut preparation_pending = false;
    let mut ids = HashSet::new();
    let mut hd_origins = HashSet::new();
    let mut pixel_results = HashSet::new();
    let mut tileset_steps = HashSet::new();
    let mut ui_kits = UiKitOrigins::default();
    for (path, kind) in files {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        let record = match read_entry_metadata(folder, &path, kind) {
            Ok(record) => record,
            Err(_) if !is_revision_record(&path) => {
                tracing::warn!("Skipped an unreadable Generation Record in the Library");
                unreadable += 1;
                continue;
            }
            Err(error) => return Err(error),
        };
        if !ids.insert(record.result_id) {
            return Err(ProjectError::RecordInvalid);
        }
        let preparation = record.generation.as_ref().and_then(|ai| ai.preparation);
        preparation_pending |= preparation == Some(Preparation::Pending);
        if superseded_preparation(folder, &record, |path| {
            read_record_metadata(folder, path).map(Rc::new)
        })? {
            continue;
        }
        // A sheet of effect frames is reviewed as a clip, not as one picture.
        if record
            .generation
            .as_ref()
            .is_some_and(|ai| ai.requested_settings.contains_key(vfx::INTENT))
        {
            continue;
        }
        ui_kits.remember(&record);
        let origin = match record.kind {
            RecordKind::Ai => CandidateOrigin::Ai,
            RecordKind::Import => CandidateOrigin::Import,
            RecordKind::Local | RecordKind::Terrain => CandidateOrigin::Local,
        };
        if leaves_hd(&record) {
            pixel_results.insert(record.result_id);
        }
        let mut art_type = record.art_type();
        if art_type == Some(ArtType::Hd) {
            hd_origins.insert(record.source_id);
        } else if record
            .local
            .as_ref()
            .is_some_and(HdResizeRecipe::is_operation)
        {
            art_type = Some(ArtType::Hd);
        }
        if tilesets::is_tileset_step(&record) {
            tileset_steps.insert(record.result_id);
        }
        let lineage = result_lineage(&record);
        results.push(GalleryRecord {
            // Edits of a tileset are found below, once every row is known.
            tileset: tilesets::is_uncut_tileset(&record),
            candidate: GalleryCandidate {
                result: result_metadata(&record),
                origin,
                target_size: record.target_size,
                art_type,
                source_only: preparation.is_some_and(Preparation::incomplete),
                parent_result_id: lineage.parent_result_id,
                file_name: record.import_name(),
                operation: candidate_operation(&record),
            },
            approval: approved_revision(&record).map(|_| named_entry(folder, &record)),
            lineage,
            // The provisional Source record can disappear when preparation
            // commits. A failed or cancelled preparation stays reachable.
            preparation_pending: preparation == Some(Preparation::Pending),
            generation_prompt: record.generation.map(|ai| ai.prompt),
            published: record.created_at,
        });
    }
    // Descendants of a pixel grid have left HD too.
    loop {
        let before = pixel_results.len();
        for entry in &results {
            if entry
                .lineage
                .parent_result_id
                .is_some_and(|parent| pixel_results.contains(&parent))
            {
                pixel_results.insert(entry.candidate.result.result_id);
            }
        }
        if pixel_results.len() == before {
            break;
        }
    }
    let tilesets: HashSet<_> = {
        let rows: HashMap<_, _> = results
            .iter()
            .map(|entry| (entry.candidate.result.result_id, entry))
            .collect();
        rows.values()
            .filter(|entry| {
                let parent =
                    |entry: &&GalleryRecord| rows.get(&entry.lineage.parent_result_id?).copied();
                // A damaged lineage can name itself.
                let lineage = std::iter::successors(Some(**entry), parent).take(rows.len());
                tilesets::latest_step(lineage, |entry| {
                    let result = &entry.candidate.result;
                    let size = (result.width, result.height);
                    (size, tileset_steps.contains(&result.result_id))
                })
                .is_some()
            })
            .map(|entry| entry.candidate.result.result_id)
            .collect()
    };
    for entry in &mut results {
        if let Some(approval) = &mut entry.approval {
            approval.ui_kit = ui_kits.get(
                entry.lineage.source_id,
                &entry.lineage.source_path,
                &entry.lineage.source_sha256,
            );
        }
        entry.tileset |= tilesets.contains(&entry.candidate.result.result_id);
        if pixel_results.contains(&entry.candidate.result.result_id) {
            entry.candidate.art_type = None;
        } else if entry.candidate.art_type.is_none()
            && hd_origins.contains(&entry.lineage.source_id)
        {
            entry.candidate.art_type = Some(ArtType::Hd);
        }
    }
    Ok(GalleryRecords {
        records: results,
        unreadable,
        // A provisional Source can depend on a prepared record outside the scan.
        cacheable: unreadable == 0 && !preparation_pending,
    })
}

fn result_lineage(record: &GenerationRecord) -> ResultLineage {
    ResultLineage {
        source_id: record.source_id,
        source_path: record.source_path.clone(),
        source_sha256: record.source_sha256.clone(),
        parent_result_id: match (&record.kind, record.lineage.as_slice()) {
            (RecordKind::Local, [id]) => Some(*id),
            _ => None,
        },
        approved: record.asset_id.is_some(),
    }
}

pub(crate) fn gallery_preview(
    folder: &Path,
    record_path: &Path,
    result_id: Uuid,
    thumbnails: &ThumbnailCache,
) -> Result<Vec<u8>, GalleryError> {
    if !record_path.starts_with("assets") {
        return Err(GalleryError::RecordInvalid);
    }
    let record = project_file(folder, record_path)
        .and_then(|path| read_record_metadata(folder, &path))
        .map_err(|_| GalleryError::RecordInvalid)?;
    if record.result_id != result_id {
        return Err(GalleryError::RecordInvalid);
    }
    let candidate = result_metadata(&record);
    let bytes = checked_project_file(folder, &candidate.image_path)
        .and_then(|path| read_bounded(&path, MAX_PNG_BYTES))
        .map_err(|error| match error.kind() {
            io::ErrorKind::NotFound => GalleryError::MediaMissing,
            io::ErrorKind::InvalidData => GalleryError::MediaInvalid,
            _ => GalleryError::ArtifactUnavailable,
        })?;
    let decoder = bounded_png_decoder(&bytes).map_err(|_| GalleryError::MediaDecodeFailed)?;
    if !matches_candidate_png(&candidate, &bytes, &decoder) {
        return Err(GalleryError::MediaInvalid);
    }
    if let Some(preview) = thumbnails.read(&candidate.sha256, PREVIEW_DIMENSION) {
        return Ok(preview);
    }
    let image = DynamicImage::from_decoder(decoder).map_err(|_| GalleryError::MediaDecodeFailed)?;
    let preview = encode_preview(image).map_err(|_| GalleryError::ArtifactUnavailable)?;
    thumbnails.write(&candidate.sha256, PREVIEW_DIMENSION, &preview);
    Ok(preview)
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

/// Newest publication first. Records written before `createdAt` come last.
fn newest_first<T>(mut results: Vec<(Option<OffsetDateTime>, PathBuf, T)>) -> Vec<T> {
    results.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    results.into_iter().map(|(_, _, result)| result).collect()
}

/// Listing reads record metadata only. One damaged record or a missing PNG must
/// not hide the other imports; the preview verifies each Source separately.
pub(crate) fn list_imports(folder: &Path) -> Result<Vec<Candidate>, ProjectError> {
    Ok(import_records(folder)?
        .into_iter()
        .map(|import| import.result)
        .collect())
}

fn import_records(folder: &Path) -> Result<Vec<ExistingImport>, ProjectError> {
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        let record = if kind.is_file() {
            read_record_metadata(folder, &path)
        } else {
            Err(ProjectError::RecordInvalid)
        };
        match record {
            Ok(record) => {
                let created_at = record.created_at;
                let file_name = record.import_name();
                results.extend(imported_candidate(record).map(|result| {
                    (
                        created_at,
                        result.record_path.clone(),
                        ExistingImport { result, file_name },
                    )
                }));
            }
            Err(error) => tracing::warn!(%error, "Skipped an unreadable Generation Record"),
        }
    }
    Ok(newest_first(results))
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

pub(crate) fn imported_bytes(
    folder: &Path,
    result_id: Uuid,
) -> Result<(Candidate, Vec<u8>), ProjectError> {
    let candidate = imported_candidate_by_id(folder, result_id)?;
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    Ok((candidate, bytes))
}

pub(crate) fn verified_candidate_decoder<'a>(
    candidate: &Candidate,
    bytes: &'a [u8],
) -> Result<PngDecoder<Cursor<&'a [u8]>>, ProjectError> {
    let decoder = bounded_png_decoder(bytes)?;
    if !matches_candidate_png(candidate, bytes, &decoder) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(decoder)
}

fn matches_candidate_png(candidate: &Candidate, bytes: &[u8], decoder: &impl ImageDecoder) -> bool {
    decoder.dimensions() == (candidate.width, candidate.height)
        && decoder.color_type().has_alpha() == candidate.has_alpha
        && png_hash(bytes) == candidate.sha256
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

fn read_import_png(path: &Path, expected_hash: Option<&str>) -> Result<Vec<u8>, ImportError> {
    if !fs::metadata(path).is_ok_and(|metadata| metadata.is_file()) {
        return Err(ImportError::FileUnreadable);
    }
    let bytes = read_bounded(path, MAX_PNG_BYTES).map_err(|error| {
        if error.kind() == std::io::ErrorKind::InvalidData {
            ImportError::PngTooLarge
        } else {
            ImportError::FileUnreadable
        }
    })?;
    // A replacement may itself be malformed. Report the changed selection first.
    if expected_hash.is_some_and(|hash| hash != png_hash(&bytes)) {
        return Err(ImportError::FileChanged);
    }
    validate_png_stream(&bytes).map_err(|_| ImportError::InvalidPng)?;
    Ok(bytes)
}

fn import_decode_error(error: ImageError) -> ImportError {
    if matches!(error, ImageError::Limits(_)) {
        ImportError::PngTooLarge
    } else {
        ImportError::InvalidPng
    }
}

fn decode_import_png(bytes: &[u8]) -> Result<DynamicImage, ImportError> {
    let decoder = limited_png_decoder(bytes).map_err(import_decode_error)?;
    let image = DynamicImage::from_decoder(decoder).map_err(import_decode_error)?;
    // Inspect the decoded samples at their native depth, including tRNS
    // expanded by the decoder. Preserve every nonzero alpha value.
    let visible = match &image {
        DynamicImage::ImageLumaA8(image) => image.pixels().any(|pixel| pixel[1] != 0),
        DynamicImage::ImageLumaA16(image) => image.pixels().any(|pixel| pixel[1] != 0),
        DynamicImage::ImageRgba8(image) => image.pixels().any(|pixel| pixel[3] != 0),
        DynamicImage::ImageRgba16(image) => image.pixels().any(|pixel| pixel[3] != 0),
        _ => true,
    };
    if !visible {
        return Err(ImportError::PngNoVisiblePixels);
    }
    Ok(image)
}

pub(crate) fn inspect_import_png(
    folder: &Path,
    path: &Path,
) -> Result<crate::assets::ImportInspection, ImportError> {
    let bytes = read_import_png(path, None)?;
    let image = decode_import_png(&bytes)?;
    let (width, height) = (image.width(), image.height());
    let pixel_art_eligible = crate::editing::grid_source_within_budget(width, height);
    let sprite_size = pixel_art_eligible
        .then(|| crate::editing::detect_import_sprite_size(&image))
        .flatten();
    let preview = encode_preview(image).map_err(|_| ImportError::InvalidPng)?;
    let sha256 = png_hash(&bytes);
    // Only a hint for the user, so unreadable records never stop an import.
    let existing = import_records(folder)
        .unwrap_or_default()
        .into_iter()
        .find(|existing| existing.result.sha256 == sha256);
    Ok(crate::assets::ImportInspection {
        metadata: crate::assets::ImportMetadata {
            width,
            height,
            byte_length: bytes.len() as u64,
            pixel_art_eligible,
            sha256,
            sprite_size,
            existing,
        },
        preview,
    })
}

pub(crate) fn import_png(
    project: &OwnedProject,
    path: &Path,
    expected_hash: Option<&str>,
    art_type: Option<ArtType>,
    target_size: Option<TargetSize>,
    action_id: ActionId,
) -> Result<Candidate, ImportError> {
    let bytes = read_import_png(path, expected_hash)?;
    let image = decode_import_png(&bytes)?;
    if art_type == Some(ArtType::PixelArt)
        && !crate::editing::grid_source_within_budget(image.width(), image.height())
    {
        return Err(ImportError::PixelArtSourceTooLarge);
    }
    drop(image);
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| valid_file_name(name))
        .map(str::to_owned);
    let result_id = action_id.get();
    publish(
        &project.project.folder,
        result_id,
        result_id,
        &bytes,
        Publication::Action(project),
        ResultSource::Original,
        |candidate| {
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: candidate.result_id,
                source_id: candidate.source_id,
                source_path: candidate.image_path.clone(),
                source_sha256: candidate.sha256.clone(),
                asset_id: None,
                revision_id: None,
                correction_parent: None,
                asset_name: None,
                linked_sources: vec![],
                lineage: vec![],
                image_path: candidate.image_path.clone(),
                sha256: candidate.sha256.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                // The source's own size is no separate target.
                target_size: target_size.filter(|size| {
                    (size.width, size.height) != (candidate.width, candidate.height)
                }),
                kind: RecordKind::Import,
                generation: None,
                local: None,
                created_at: None,
                art_type,
                file_name,
            })
        },
    )
    .map_err(|error| {
        if error == PublishError::ActionConflict {
            ImportError::ActionConflict
        } else if project.cancellation.is_cancelled() {
            ImportError::ProjectRequired
        } else if error == PublishError::Project(ProjectError::RecordInvalid) {
            ImportError::InvalidPng
        } else {
            ImportError::CopyFailed
        }
    })
}

/// Publish a local result without altering the imported Source. The editing
/// owner supplies the versioned recipe and already verified PNG bytes.
pub(crate) fn publish_local_result(
    project: &OwnedProject,
    source: &Candidate,
    bytes: &[u8],
    local: LocalGeneration,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    publish_derived_result(
        project,
        &GridSource::from(source.clone()),
        source.result_id,
        bytes,
        local,
        None,
        action_id,
    )
}

pub(crate) fn publish_palette_remap(
    project: &OwnedProject,
    input: &Candidate,
    bytes: &[u8],
    recipe: &PaletteRemapRecipe,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    let folder = &project.project.folder;
    let records = RecordLookup::disk(folder);
    let parent = load_approval_candidate(&records, input.result_id, &project.cancellation)?;
    if parent.identity() != *input
        || !prepared_edit_eligible(&records, &parent.record, &project.cancellation)?
        || recipe.input_result_id != input.result_id
    {
        return Err(ProjectError::RecordInvalid.into());
    }
    let (source, _) = grid_source_for_record(folder, &parent.record)?;
    drop(records);
    publish_derived_result(
        project,
        &source,
        input.result_id,
        bytes,
        recipe.to_record(),
        parent.record.target_size,
        action_id,
    )
}

pub(crate) fn publish_grid_result(
    project: &OwnedProject,
    input: &ResultMetadata,
    source: &GridSource,
    bytes: &[u8],
    local: LocalGeneration,
    target: TargetSize,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    if input.source_id != source.source_id {
        return Err(ProjectError::RecordInvalid.into());
    }
    let folder = &project.project.folder;
    let record = RecordLookup::disk(folder).get(input.result_id)?;
    let (original, _) = grid_source_for_record(folder, &record)?;
    publish_derived_result(
        project,
        &original,
        input.result_id,
        bytes,
        local,
        Some(target),
        action_id,
    )
}

fn publish_derived_result(
    project: &OwnedProject,
    source: &GridSource,
    input_result_id: Uuid,
    bytes: &[u8],
    local: LocalGeneration,
    target_size: Option<TargetSize>,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    publish_derived_from(
        project,
        source,
        ResultSource::Local(source.source_id),
        input_result_id,
        bytes,
        local,
        target_size,
        action_id,
    )
}

#[allow(
    clippy::too_many_arguments,
    reason = "One record, named field by field"
)]
fn publish_derived_from(
    project: &OwnedProject,
    source: &GridSource,
    files: ResultSource<'_>,
    input_result_id: Uuid,
    bytes: &[u8],
    local: LocalGeneration,
    target_size: Option<TargetSize>,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    tilesets::refuse_uncut_tileset(
        &RecordLookup::disk(&project.project.folder),
        input_result_id,
        &local,
    )?;
    let expected_hash = png_hash(bytes);
    let id = action_id.get();
    publish(
        &project.project.folder,
        id,
        id,
        bytes,
        Publication::Action(project),
        files,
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
                correction_parent: None,
                asset_name: None,
                linked_sources: vec![],
                lineage: vec![input_result_id],
                image_path: candidate.image_path.clone(),
                sha256: candidate.sha256.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                target_size,
                kind: RecordKind::Local,
                generation: None,
                local: Some(local),
                created_at: None,
                art_type: None,
                file_name: None,
            })
        },
    )
}

/// Select the current immutable result, not the original Source, so existing
/// local preparation and approved Revision pixels are retained.
pub(crate) fn background_input_image(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<DynamicImage, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(id)?;
    validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)?;
    decode_background_image(folder, &record)
}

fn decode_background_image(
    folder: &Path,
    record: &GenerationRecord,
) -> Result<DynamicImage, ProjectError> {
    if record
        .generation
        .as_ref()
        .is_some_and(|ai| ai.preparation.is_some_and(Preparation::incomplete))
    {
        return Err(ProjectError::RecordInvalid);
    }
    let bytes = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    DynamicImage::from_decoder(verified_candidate_decoder(
        &result_metadata(record),
        &bytes,
    )?)
    .map_err(record_error)
}

pub(crate) fn background_ancestor_recipe(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<BackgroundRecipe>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(id)?;
    Ok(
        background_ancestor(&records, &record, cancellation)?.and_then(|record| {
            record
                .local
                .as_ref()
                .and_then(BackgroundRecipe::from_record)
        }),
    )
}

/// The image of the cutout or cutoff that this result was made from.
pub(crate) fn background_ancestor_image(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<DynamicImage>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(id)?;
    background_ancestor(&records, &record, cancellation)?
        .map(|record| decode_background_image(folder, &record))
        .transpose()
}

pub(crate) fn origin_art_type(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<ArtType>, ProjectError> {
    RecordLookup::disk(folder).origin_art_type(id, cancellation)
}

pub(crate) fn background_origin_image(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<DynamicImage, ProjectError> {
    let lineage = RecordLookup::disk(folder).walk(id, cancellation)?;
    let origin = lineage.last().ok_or(ProjectError::RecordInvalid)?;
    decode_background_image(folder, origin)
}

fn lineage_steps(
    records: &RecordLookup<'_>,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<LineageStep>, ProjectError> {
    Ok(records
        .walk(id, cancellation)?
        .iter()
        .map(|record| lineage_step(record))
        .collect())
}

fn lineage_step(record: &GenerationRecord) -> LineageStep {
    LineageStep {
        local: record.local.clone(),
        art_type: record.unsized_art_type(),
        imported: record.is_import(),
        target_size: record.target_size,
        size: TargetSize {
            width: record.width,
            height: record.height,
        },
        approved: approved_revision(record).is_some(),
    }
}

pub(crate) struct StoredBackground {
    pub(crate) candidate: Candidate,
    pub(crate) settings: BackgroundRecipe,
    pub(crate) alpha: AlphaInspection,
    pub(crate) preparation: PreparationLineage,
}

pub(crate) fn publish_background_result(
    project: &OwnedProject,
    input: ApplyBackgroundInput,
    bytes: &[u8],
    preserved: &[u8],
    alpha: AlphaInspection,
    action_id: ActionId,
) -> Result<StoredBackground, PublishError> {
    publish_background(project, input, None, bytes, preserved, alpha, action_id)
}

pub(crate) fn publish_threshold_result(
    project: &OwnedProject,
    input: AlphaThresholdInput,
    method: crate::editing::BackgroundMethod,
    bytes: &[u8],
    preserved: &[u8],
    alpha: AlphaInspection,
    action_id: ActionId,
) -> Result<StoredBackground, PublishError> {
    publish_background(
        project,
        ApplyBackgroundInput {
            project_id: input.project_id,
            result_id: input.result_id,
            method,
            profile: crate::editing::AlphaProfile::SingleObject,
        },
        Some(input.threshold),
        bytes,
        preserved,
        alpha,
        action_id,
    )
}

fn publish_background(
    project: &OwnedProject,
    input: ApplyBackgroundInput,
    threshold: Option<u8>,
    bytes: &[u8],
    preserved: &[u8],
    alpha: AlphaInspection,
    action_id: ActionId,
) -> Result<StoredBackground, PublishError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let records = RecordLookup::disk(folder);
    let parent = records.get(input.result_id)?;
    let preparation = PreparationLineage::Background {
        input: lineage_steps(&records, parent.result_id, cancellation)?,
    };
    let id = action_id.get();
    let decoder = bounded_png_decoder(preserved)?;
    let dimensions = decoder.dimensions();
    if dimensions != (parent.width, parent.height) {
        return Err(ProjectError::RecordInvalid.into());
    }
    if tilesets::is_uncut_tileset(&parent) {
        return Err(ProjectError::RecordInvalid.into());
    }
    let settings = BackgroundRecipe {
        input_result_id: input.result_id,
        method: input.method,
        profile: input.profile,
        threshold,
        preserved_path: PathBuf::from("assets")
            .join(id.to_string())
            .join("pre-threshold.png"),
        preserved_sha256: png_hash(preserved),
    };
    if cancellation.is_cancelled() {
        return Err(ProjectError::RecordInvalid.into());
    }
    drop(records);
    let candidate = publish(
        folder,
        id,
        id,
        bytes,
        Publication::Action(project),
        ResultSource::Background(parent.source_id, preserved),
        |candidate| {
            if candidate.sha256 != png_hash(bytes)
                || (candidate.width, candidate.height) != dimensions
            {
                return Err(ProjectError::RecordInvalid);
            }
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: id,
                source_id: parent.source_id,
                source_path: parent.source_path.clone(),
                source_sha256: parent.source_sha256.clone(),
                asset_id: None,
                revision_id: None,
                correction_parent: None,
                asset_name: None,
                linked_sources: parent.linked_sources.clone(),
                lineage: vec![input.result_id],
                image_path: candidate.image_path.clone(),
                width: candidate.width,
                height: candidate.height,
                has_alpha: candidate.has_alpha,
                sha256: candidate.sha256.clone(),
                target_size: parent.target_size,
                kind: RecordKind::Local,
                generation: None,
                local: Some(settings.to_record()),
                created_at: None,
                art_type: None,
                file_name: None,
            })
        },
    )?;
    Ok(StoredBackground {
        candidate,
        settings,
        alpha,
        preparation,
    })
}

fn validate_background_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| BackgroundRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = BackgroundRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let parent = records.get(recipe.input_result_id)?;
    if parent.source_id != record.source_id
        || parent.source_path != record.source_path
        || parent.source_sha256 != record.source_sha256
        || parent.target_size != record.target_size
        || (recipe.threshold.is_none()
            && (parent.width, parent.height) != (record.width, record.height))
    {
        return Err(ProjectError::RecordInvalid);
    }
    grid_origin(records, record, cancellation, true)?;
    if recipe.threshold.is_some() && !matches!(local.algorithm_version.as_str(), "1" | "2") {
        let (origin, evidence) = alpha_threshold_origin(records, &parent, cancellation)?;
        let expected = evidence
            .as_ref()
            .map_or(origin.sha256.as_str(), |recipe| &recipe.preserved_sha256);
        let expected_method = evidence
            .as_ref()
            .map_or(crate::editing::BackgroundMethod::NativeAlpha, |recipe| {
                recipe.method
            });
        if (parent.width, parent.height) != (record.width, record.height)
            || (origin.width, origin.height) != (record.width, record.height)
            || expected != recipe.preserved_sha256
            || expected_method != recipe.method
            || evidence
                .as_ref()
                .is_some_and(|recipe| recipe.profile != crate::editing::AlphaProfile::SingleObject)
        {
            return Err(ProjectError::RecordInvalid);
        }
        if origin.result_id != parent.result_id {
            media.verify_png(
                records.folder,
                &origin.image_path,
                &origin.sha256,
                Some((origin.width, origin.height, origin.has_alpha)),
                cancellation,
            )?;
        }
        if let Some(evidence) = evidence {
            media.verify_png(
                records.folder,
                &evidence.preserved_path,
                &evidence.preserved_sha256,
                Some((origin.width, origin.height, true)),
                cancellation,
            )?;
        }
    } else if recipe.threshold.is_some() {
        if approved_revision(&parent).is_none()
            && !parent
                .local
                .as_ref()
                .is_some_and(BackgroundRecipe::is_operation)
        {
            return Err(ProjectError::RecordInvalid);
        }
        let lineage = records.walk(parent.result_id, cancellation)?;
        let steps: Vec<_> = lineage.iter().map(|record| lineage_step(record)).collect();
        let origin = &lineage[threshold_ancestor(&steps).ok_or(ProjectError::RecordInvalid)?];
        let original = origin
            .local
            .as_ref()
            .and_then(BackgroundRecipe::from_record)
            .ok_or(ProjectError::RecordInvalid)?;
        if original.preserved_sha256 != recipe.preserved_sha256
            || original.method != recipe.method
            || original.profile != recipe.profile
            || (origin.width, origin.height) != (record.width, record.height)
        {
            return Err(ProjectError::RecordInvalid);
        }
        media.verify_png(
            records.folder,
            &original.preserved_path,
            &original.preserved_sha256,
            Some((origin.width, origin.height, true)),
            cancellation,
        )?;
    }
    media.verify_png(
        records.folder,
        &parent.image_path,
        &parent.sha256,
        Some((parent.width, parent.height, parent.has_alpha)),
        cancellation,
    )?;
    media.verify_png(
        records.folder,
        &recipe.preserved_path,
        &recipe.preserved_sha256,
        Some((record.width, record.height, true)),
        cancellation,
    )?;
    Ok(())
}

/// Only exact approval copies can share an earlier result's cutoff input.
fn alpha_threshold_origin(
    records: &RecordLookup<'_>,
    selected: &Rc<GenerationRecord>,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<(Rc<GenerationRecord>, Option<BackgroundRecipe>), ProjectError> {
    for step in records.walk(selected.result_id, cancellation)? {
        if let Some(recipe) = step.local.as_ref().and_then(BackgroundRecipe::from_record) {
            return Ok((step, Some(recipe)));
        }
        if !step
            .local
            .as_ref()
            .is_some_and(|local| local.operation == "approveCandidate")
        {
            break;
        }
        validate_approval_lineage(records, &step)?;
    }
    Ok((Rc::clone(selected), None))
}

pub(crate) fn alpha_threshold_source(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<(Option<BackgroundRecipe>, Vec<u8>), ProjectError> {
    let records = RecordLookup::disk(folder);
    let selected = records.get(id)?;
    validate_record_with_media(&records, &selected, cancellation, RecordMedia::Required)?;
    if selected
        .generation
        .as_ref()
        .is_some_and(|ai| ai.preparation.is_some_and(Preparation::incomplete))
    {
        return Err(ProjectError::RecordInvalid);
    }
    let (origin, recipe) = alpha_threshold_origin(&records, &selected, cancellation)?;
    if origin.result_id != selected.result_id {
        validate_record_with_media(&records, &origin, cancellation, RecordMedia::Required)?;
    }
    let (path, sha256) = recipe
        .as_ref()
        .map_or((&origin.image_path, &origin.sha256), |recipe| {
            (&recipe.preserved_path, &recipe.preserved_sha256)
        });
    let png = read_bounded(&project_file(folder, path)?, MAX_PNG_BYTES).map_err(record_error)?;
    if png_hash(&png) != *sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok((recipe, png))
}

pub(crate) fn list_background_results(
    folder: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<StoredBackground>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        if !kind.is_file() {
            continue;
        }
        let Ok(record) = read_record_metadata(folder, &path) else {
            continue;
        };
        let Some(settings) = record
            .local
            .as_ref()
            .and_then(BackgroundRecipe::from_record)
        else {
            continue;
        };
        let selected = records.get(record.result_id)?;
        validate_record_with_media(&records, &selected, cancellation, RecordMedia::Required)?;
        let image = decode_background_image(folder, &selected)?;
        let parent = records.get(settings.input_result_id)?;
        let preparation = PreparationLineage::Background {
            input: lineage_steps(&records, parent.result_id, cancellation)?,
        };
        let candidate = result_metadata(&record);
        results.push((
            record.created_at,
            candidate.record_path.clone(),
            StoredBackground {
                candidate,
                settings,
                alpha: crate::editing::inspect_background(&image),
                preparation,
            },
        ));
    }
    Ok(newest_first(results))
}

fn is_palette_lock_candidate(record: &GenerationRecord) -> bool {
    record.asset_id.is_none()
        && record
            .local
            .as_ref()
            .is_some_and(PaletteLockRecipe::is_operation)
}

/// Resolve a Grid input. Palette Lock Candidates use the preserved Source
/// pixels with their saved palette inherited through lineage.
fn grid_input_record(
    records: &RecordLookup<'_>,
    id: Uuid,
) -> Result<Rc<GenerationRecord>, ProjectError> {
    let record = records.get(id)?;
    if (!matches!(record.kind, RecordKind::Import | RecordKind::Ai)
        && approved_revision(&record).is_none()
        && !is_palette_lock_candidate(&record)
        && !is_grid_preparation(&record, true, true))
        || record
            .generation
            .as_ref()
            .is_some_and(|ai| ai.preparation == Some(Preparation::Pending))
        || (matches!(record.kind, RecordKind::Import)
            && (record.source_path != record.image_path || record.source_sha256 != record.sha256))
    {
        return Err(ProjectError::RecordInvalid);
    }
    validate_palette_lock_lineage(records, &record)?;
    Ok(record)
}

fn grid_base_index(lineage: &[Rc<GenerationRecord>]) -> Result<usize, ProjectError> {
    lineage
        .iter()
        .position(|record| {
            approved_revision(record).is_some()
                || !matches!(
                    local_operation(record),
                    LocalOperation::Grid | LocalOperation::Scale
                )
        })
        .ok_or(ProjectError::RecordInvalid)
}

fn grid_origin(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    include_remap: bool,
) -> Result<(Rc<GenerationRecord>, Option<Palette>), ProjectError> {
    let mut lineage = records.walk(record.result_id, cancellation)?;
    let origin = lineage.pop().ok_or(ProjectError::RecordInvalid)?;
    let palette = lineage
        .iter()
        .find_map(|record| {
            record.local.as_ref().and_then(|local| {
                if include_remap
                    && (PaletteRemapRecipe::is_operation(local)
                        || ColorVariantRecipe::is_operation(local))
                {
                    return Some(None);
                }
                PixelGridRecipe::from_record(local)
                    .map(|recipe| recipe.palette)
                    .or_else(|| PaletteLockRecipe::from_record(local).map(|recipe| recipe.palette))
            })
        })
        .unwrap_or_else(|| {
            origin
                .generation
                .as_ref()
                .and_then(AiGeneration::locked_palette)
        });
    Ok((origin, palette))
}

/// `None` means HD, which has no pixel grid. `Some(Grid::None)` preserves
/// explicit no-grid generation intent in review; older records and imports
/// default to `Some(Grid::Auto)`.
pub(crate) fn grid_source_mode(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<Grid>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let lineage = records.walk(id, cancellation)?;
    let origin = lineage.last().ok_or(ProjectError::RecordInvalid)?;
    if is_palette_lock_candidate(&lineage[grid_base_index(&lineage)?])
        && origin.art_type() == Some(ArtType::Hd)
    {
        return Ok(None);
    }
    let Some(ai) = &origin.generation else {
        return Ok(Some(Grid::Auto));
    };
    if ai.art_type() == Some(ArtType::Hd) {
        return Ok(None);
    }
    let grid = ai
        .requested_settings
        .get("grid")
        .and_then(|value| Grid::deserialize(value).ok());
    Ok(Some(grid.unwrap_or(Grid::Auto)))
}

pub(crate) struct GridInputData {
    pub(crate) result: ResultMetadata,
    pub(crate) source: GridSource,
    pub(crate) preparation_input: Option<Candidate>,
    pub(crate) bytes: Vec<u8>,
    pub(crate) inherited_palette: Option<Palette>,
    pub(crate) starting: Option<ApprovedGridStart>,
    pub(crate) algorithm_version: &'static str,
}

pub(crate) struct ApprovedGridStart {
    pub(crate) settings: PixelGridRecipe,
    pub(crate) algorithm_version: String,
    // Only an untouched approved Revision has reusable result bytes. A
    // threshold correction inherits measurement/settings, never old pixels.
    pub(crate) png: Option<Vec<u8>>,
}

fn approved_grid_recipe(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<(PixelGridRecipe, String)>, ProjectError> {
    if approved_revision(record).is_none() {
        return Ok(None);
    }
    if let Some(recipe) = record.local.as_ref().and_then(grid_recipe_with_version) {
        return Ok(Some(recipe));
    }
    if let Some(candidate_id) = approved_candidate_result_id(record) {
        let candidate = records.get(candidate_id)?;
        validate_grid_lineage(records, &candidate, cancellation, RecordMedia::Required)?;
        return Ok(candidate.local.as_ref().and_then(grid_recipe_with_version));
    }
    Ok(None)
}

pub(crate) fn grid_input_bytes(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<GridInputData, ProjectError> {
    let records = RecordLookup::disk(folder);
    let lineage = records.walk(id, cancellation)?;
    let base_index = grid_base_index(&lineage)?;
    let record = grid_input_record(&records, lineage[base_index].result_id)?;
    for skipped in &lineage[..base_index] {
        validate_record_with_media(&records, skipped, cancellation, RecordMedia::Required)?;
    }
    if approved_revision(&record).is_some() || is_grid_preparation(&record, true, true) {
        validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)?;
    }
    let starting = if let Some((settings, algorithm_version)) = lineage[..base_index]
        .iter()
        .find_map(|step| step.local.as_ref().and_then(grid_recipe_with_version))
    {
        Some(ApprovedGridStart {
            settings,
            algorithm_version,
            png: None,
        })
    } else if let Some((settings, algorithm_version)) =
        approved_grid_recipe(&records, &record, cancellation)?
    {
        let png = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
            .map_err(record_error)?;
        if png_hash(&png) != record.sha256 {
            return Err(ProjectError::RecordInvalid);
        }
        Some(ApprovedGridStart {
            settings,
            algorithm_version,
            png: Some(png),
        })
    } else if record.local.as_ref().is_some_and(|local| {
        BackgroundRecipe::from_record(local).is_some_and(|recipe| recipe.threshold.is_some())
            && matches!(local.algorithm_version.as_str(), "1" | "2")
    }) {
        threshold_grid_recipe(
            &lineage[base_index..]
                .iter()
                .map(|step| lineage_step(step))
                .collect::<Vec<_>>(),
        )
        .map(|(settings, algorithm_version)| ApprovedGridStart {
            settings,
            algorithm_version,
            png: None,
        })
    } else {
        None
    };
    let replay = starting.as_ref().filter(|start| start.png.is_some());
    let include_remap =
        replay.is_none_or(|start| PixelGridRecipe::includes_remap(&start.algorithm_version));
    let include_color_variant = replay
        .is_none_or(|start| PixelGridRecipe::includes_color_variant(&start.algorithm_version));
    let (_, inherited_palette) = grid_origin(&records, &record, cancellation, include_remap)?;
    let palette = starting
        .as_ref()
        .map_or(inherited_palette, |start| start.settings.palette.clone());
    // A valid base may still have a missing prepared PNG.
    if record.image_path != record.source_path {
        read_png(
            folder,
            &record.image_path,
            &record.sha256,
            Some((record.width, record.height, record.has_alpha)),
            record_palette(&record).as_ref(),
            cancellation,
        )?;
    }
    let GridSourcePixels {
        source,
        preparation_input,
        bytes,
        algorithm_version,
    } = effective_grid_source(
        &records,
        &record,
        cancellation,
        include_remap,
        include_color_variant,
    )?;
    Ok(GridInputData {
        result: result_metadata(&record),
        source,
        preparation_input,
        bytes,
        inherited_palette: palette,
        starting,
        algorithm_version,
    })
}

fn background_ancestor(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<Rc<GenerationRecord>>, ProjectError> {
    for current in records.walk(record.result_id, cancellation)? {
        if current
            .local
            .as_ref()
            .is_some_and(BackgroundRecipe::is_operation)
        {
            validate_background_lineage(records, &current, cancellation, RecordMedia::Required)?;
            return Ok(Some(current));
        }
    }
    Ok(None)
}

fn is_grid_preparation(
    record: &GenerationRecord,
    include_remap: bool,
    include_color_variant: bool,
) -> bool {
    record.local.as_ref().is_some_and(|local| {
        BackgroundRecipe::is_operation(local)
            || ScaleRemovalRecipe::is_operation(local)
            || CleanupRecipe::is_operation(local)
            || (include_remap && PaletteRemapRecipe::is_operation(local))
            || (include_color_variant && ColorVariantRecipe::is_operation(local))
    })
}

struct GridSourcePixels {
    source: GridSource,
    preparation_input: Option<Candidate>,
    bytes: Vec<u8>,
    algorithm_version: &'static str,
}

fn effective_grid_source(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    include_remap: bool,
    include_color_variant: bool,
) -> Result<GridSourcePixels, ProjectError> {
    let (source, bytes) = grid_source_for_record(records.folder, record)?;
    // Re-grid the newest local pixel edit, so erased or removed pixels stay so.
    let lineage = records.walk(record.result_id, cancellation)?;
    let remapped = include_remap
        && lineage.iter().any(|step| {
            step.local
                .as_ref()
                .is_some_and(PaletteRemapRecipe::is_operation)
        });
    let variant = include_color_variant
        && lineage.iter().any(|step| {
            step.local
                .as_ref()
                .is_some_and(ColorVariantRecipe::is_operation)
        });
    let version = PixelGridRecipe::latest_version(remapped, variant);
    let edited = lineage
        .into_iter()
        .find(|step| is_grid_preparation(step, include_remap, include_color_variant));
    if let Some(edited) = edited {
        validate_background_lineage(records, &edited, cancellation, RecordMedia::Required)?;
        validate_cleanup_lineage(records, &edited, cancellation, RecordMedia::Required)?;
        validate_palette_remap_lineage(records, &edited, cancellation, RecordMedia::Required)?;
        validate_color_variant_lineage(records, &edited, cancellation, RecordMedia::Required)?;
        let candidate = result_metadata(&edited);
        let bytes = read_bounded(
            &project_file(records.folder, &candidate.image_path)?,
            MAX_PNG_BYTES,
        )
        .map_err(record_error)?;
        verified_candidate_decoder(&candidate, &bytes)?;
        return Ok(GridSourcePixels {
            source,
            preparation_input: Some(candidate),
            bytes,
            algorithm_version: version,
        });
    }
    Ok(GridSourcePixels {
        source,
        preparation_input: None,
        bytes,
        algorithm_version: version,
    })
}

fn grid_source_for_record(
    folder: &Path,
    record: &GenerationRecord,
) -> Result<(GridSource, Vec<u8>), ProjectError> {
    let bytes = read_bounded(&project_file(folder, &record.source_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    let decoder = bounded_png_decoder(&bytes)?;
    let (width, height) = decoder.dimensions();
    let has_alpha = decoder.color_type().has_alpha();
    if png_hash(&bytes) != record.source_sha256
        || (record.source_path == record.image_path
            && (record.sha256 != record.source_sha256
                || (width, height, has_alpha) != (record.width, record.height, record.has_alpha)))
    {
        return Err(ProjectError::RecordInvalid);
    }
    let source = GridSource {
        source_id: record.source_id,
        image_path: record.source_path.clone(),
        sha256: record.source_sha256.clone(),
        width,
        height,
        has_alpha,
    };
    Ok((source, bytes))
}

fn validate_grid_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| PixelGridRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let settings = PixelGridRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    if let Some(selected) = approved_candidate_result_id(record)
        && selected != settings.input_result_id
    {
        let lineage = records.walk(selected, cancellation)?;
        if lineage[grid_base_index(&lineage)?].result_id != settings.input_result_id {
            return Err(ProjectError::RecordInvalid);
        }
    }
    let include_remap = PixelGridRecipe::includes_remap(&local.algorithm_version);
    let include_color_variant = PixelGridRecipe::includes_color_variant(&local.algorithm_version);
    if media == RecordMedia::Required {
        validated_grid_source(
            records,
            record,
            &settings,
            cancellation,
            &local.algorithm_version,
        )?;
        return Ok(());
    }

    let input = grid_input_record(records, settings.input_result_id)?;
    let lineage = records.walk(input.result_id, cancellation)?;
    let edited = lineage
        .iter()
        .find(|step| is_grid_preparation(step, include_remap, include_color_variant));
    let dimensions = edited
        .or_else(|| lineage.last())
        .ok_or(ProjectError::RecordInvalid)?;
    validate_grid_geometry(
        &settings,
        dimensions.width,
        dimensions.height,
        edited.is_some(),
    )
}

fn validated_grid_source(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    settings: &PixelGridRecipe,
    cancellation: &tokio_util::sync::CancellationToken,
    algorithm_version: &str,
) -> Result<GridSource, ProjectError> {
    let input = grid_input_record(records, settings.input_result_id)?;
    if input.source_id != record.source_id
        || input.source_path != record.source_path
        || input.source_sha256 != record.source_sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    let GridSourcePixels {
        source,
        preparation_input,
        ..
    } = effective_grid_source(
        records,
        &input,
        cancellation,
        PixelGridRecipe::includes_remap(algorithm_version),
        PixelGridRecipe::includes_color_variant(algorithm_version),
    )?;
    let (width, height) = preparation_input
        .as_ref()
        .map_or((source.width, source.height), |input| {
            (input.width, input.height)
        });
    validate_grid_geometry(settings, width, height, preparation_input.is_some())?;
    Ok(source)
}

fn validate_grid_geometry(
    settings: &PixelGridRecipe,
    width: u32,
    height: u32,
    edited: bool,
) -> Result<(), ProjectError> {
    if !settings.valid_for(width, height) || (edited && settings.alpha_threshold.is_some()) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

pub(crate) fn list_grid_results(
    folder: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<PixelGridResult>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        if !kind.is_file() {
            continue;
        }
        let Ok(record) = read_record_metadata(folder, &path) else {
            continue;
        };
        let Some(local) = record
            .local
            .as_ref()
            .filter(|local| PixelGridRecipe::is_operation(local))
        else {
            continue;
        };
        if record.asset_id.is_some() {
            continue;
        }
        let settings = PixelGridRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
        validate_grid_lineage(&records, &record, cancellation, RecordMedia::Required)?;
        results.push(PixelGridResult {
            candidate: result_metadata(&record),
            settings,
        });
    }
    results.sort_by(|a, b| a.candidate.record_path.cmp(&b.candidate.record_path));
    Ok(results)
}

pub(crate) fn grid_result_preview(
    folder: &Path,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<u8>, ProjectError> {
    let records = RecordLookup::disk(folder);
    local_record_by_id(&records, result_id, PixelGridRecipe::is_operation)?;
    let (_, image) = scale_candidate(&records, result_id, cancellation)?;
    encode_preview(image)
}

// A scale operation must consume the corrected Candidate rather than the
// original Source. Both remain immutable and lineage retains both identities.
fn local_record_by_id(
    records: &RecordLookup<'_>,
    id: Uuid,
    matches_operation: fn(&LocalGeneration) -> bool,
) -> Result<Rc<GenerationRecord>, ProjectError> {
    let record = records.get(id)?;
    if record.asset_id.is_some() || !record.local.as_ref().is_some_and(matches_operation) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(record)
}

#[derive(Default)]
struct RecordIndex {
    by_id: HashMap<Uuid, Option<Rc<GenerationRecord>>>,
    by_path: HashMap<PathBuf, Rc<GenerationRecord>>,
    ui_kits: UiKitOrigins,
}

impl RecordIndex {
    fn insert(&mut self, path: PathBuf, record: Rc<GenerationRecord>) {
        self.ui_kits.remember(&record);
        self.by_id
            .entry(record.result_id)
            .and_modify(|entry| *entry = None)
            .or_insert_with(|| Some(Rc::clone(&record)));
        self.by_path.insert(path, record);
    }

    fn get(&self, id: Uuid) -> Result<Rc<GenerationRecord>, ProjectError> {
        self.by_id
            .get(&id)
            .and_then(Option::as_ref)
            .cloned()
            .ok_or(ProjectError::RecordInvalid)
    }
}

#[derive(Default)]
struct UiKitOrigins(HashMap<Uuid, (PathBuf, String, ui_kits::UiKitIntent)>);

impl UiKitOrigins {
    fn remember(&mut self, record: &GenerationRecord) {
        if let Some(intent) = record.generation.as_ref().and_then(AiGeneration::ui_kit) {
            self.0.insert(
                record.source_id,
                (
                    record.source_path.clone(),
                    record.source_sha256.clone(),
                    intent,
                ),
            );
        }
    }

    fn get(&self, source_id: Uuid, path: &Path, sha256: &str) -> Option<ui_kits::UiKitIntent> {
        let (origin_path, origin_hash, intent) = self.0.get(&source_id)?;
        (origin_path == path && origin_hash == sha256).then(|| intent.clone())
    }
}

pub(crate) struct RecordLookup<'a> {
    folder: &'a Path,
    index: OnceCell<RecordIndex>,
}

impl<'a> RecordLookup<'a> {
    pub(crate) fn disk(folder: &'a Path) -> Self {
        Self {
            folder,
            index: OnceCell::new(),
        }
    }

    fn from_records(
        folder: &'a Path,
        records: impl IntoIterator<Item = (PathBuf, Rc<GenerationRecord>)>,
    ) -> Self {
        let mut index = RecordIndex::default();
        for (path, record) in records {
            index.insert(path, record);
        }
        Self {
            folder,
            index: OnceCell::from(index),
        }
    }

    fn index(
        &self,
        cancellation: Option<&tokio_util::sync::CancellationToken>,
    ) -> Result<&RecordIndex, ProjectError> {
        if let Some(index) = self.index.get() {
            return Ok(index);
        }
        let mut index = RecordIndex::default();
        for (path, kind) in record_entries_cancellable(self.folder, cancellation)? {
            if cancellation.is_some_and(|token| token.is_cancelled()) {
                return Err(ProjectError::RecordInvalid);
            }
            if let Ok(record) = read_entry_metadata(self.folder, &path, kind) {
                index.insert(path, Rc::new(record));
            }
        }
        if cancellation.is_some_and(|token| token.is_cancelled()) {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(self.index.get_or_init(|| index))
    }

    fn all(
        &self,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<Vec<Rc<GenerationRecord>>, ProjectError> {
        let index = self.index(Some(cancellation))?;
        Ok(index.by_id.values().flatten().cloned().collect())
    }

    fn get(&self, id: Uuid) -> Result<Rc<GenerationRecord>, ProjectError> {
        self.index(None)?.get(id)
    }

    fn at_path(&self, path: &Path) -> Result<Rc<GenerationRecord>, ProjectError> {
        match self.index.get() {
            Some(index) => index
                .by_path
                .get(path)
                .cloned()
                .ok_or(ProjectError::RecordInvalid),
            None => read_record_metadata(self.folder, path).map(Rc::new),
        }
    }

    fn project_entry(&self, record: &GenerationRecord) -> GenerationRecordEntry {
        let mut entry = named_entry(self.folder, record);
        entry.ui_kit = self.ui_kit(record);
        entry
    }

    fn ui_kit(&self, record: &GenerationRecord) -> Option<ui_kits::UiKitIntent> {
        self.index
            .get()?
            .ui_kits
            .get(record.source_id, &record.source_path, &record.source_sha256)
    }

    pub(crate) fn origin_art_type(
        &self,
        id: Uuid,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<Option<ArtType>, ProjectError> {
        Ok(self
            .walk(id, cancellation)?
            .last()
            .and_then(|record| record.art_type()))
    }

    fn walk(
        &self,
        id: Uuid,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<Vec<Rc<GenerationRecord>>, ProjectError> {
        let index = self.index(Some(cancellation))?;
        let mut visited = HashSet::new();
        let mut path: Vec<Rc<GenerationRecord>> = Vec::new();
        let mut id = id;
        loop {
            if cancellation.is_cancelled() || !visited.insert(id) {
                return Err(ProjectError::RecordInvalid);
            }
            let record = index.get(id)?;
            if path.last().is_some_and(|child| {
                child.source_id != record.source_id
                    || child.source_path != record.source_path
                    || child.source_sha256 != record.source_sha256
            }) {
                return Err(ProjectError::RecordInvalid);
            }
            let parent = if matches!(record.kind, RecordKind::Local) {
                let [parent] = record.lineage.as_slice() else {
                    return Err(ProjectError::RecordInvalid);
                };
                Some(*parent)
            } else {
                None
            };
            path.push(record);
            match parent {
                Some(parent) => id = parent,
                None => return Ok(path),
            }
        }
    }
}

fn result_metadata(record: &GenerationRecord) -> ResultMetadata {
    ResultMetadata {
        result_id: record.result_id,
        source_id: record.source_id,
        record_path: record.image_path.with_extension("generation.json"),
        image_path: record.image_path.clone(),
        sha256: record.sha256.clone(),
        width: record.width,
        height: record.height,
        has_alpha: record.has_alpha,
    }
}

// The pixels being enlarged are those of the selected Candidate. A grid
// preparation can be followed by size-preserving edits or an approval.
struct ScaleStart {
    base: usize,
    applied: Option<(usize, IntegerScaleRecipe)>,
}

fn scale_start(lineage: &[Rc<GenerationRecord>]) -> Result<ScaleStart, ProjectError> {
    let applied = lineage
        .iter()
        .position(|step| {
            !step
                .local
                .as_ref()
                .is_some_and(|local| local.operation == "approveCandidate")
        })
        .filter(|&index| matches!(local_operation(&lineage[index]), LocalOperation::Scale));
    let Some(index) = applied else {
        return Ok(ScaleStart {
            base: 0,
            applied: None,
        });
    };
    let recipe = lineage[index]
        .local
        .as_ref()
        .and_then(IntegerScaleRecipe::from_record)
        .ok_or(ProjectError::RecordInvalid)?;
    let base = lineage
        .iter()
        .enumerate()
        .skip(index + 1)
        .find(|(_, record)| record.result_id == recipe.input_result_id)
        .map(|(index, _)| index)
        .ok_or(ProjectError::RecordInvalid)?;
    Ok(ScaleStart {
        base,
        applied: Some((index, recipe)),
    })
}

fn check_scale_input_lineage(
    records: &RecordLookup<'_>,
    lineage: &[Rc<GenerationRecord>],
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<Option<ScaleStart>, ProjectError> {
    let start = scale_start(lineage)?;
    if let Some((index, _)) = &start.applied {
        for skipped in &lineage[..=*index] {
            validate_record_with_media(records, skipped, cancellation, media)?;
        }
    }
    let lineage = &lineage[start.base..];
    let input = lineage.first().ok_or(ProjectError::RecordInvalid)?;
    if input.asset_id.is_some() && approved_revision(input).is_none() {
        return Err(ProjectError::RecordInvalid);
    }
    for step in lineage {
        if (step.width, step.height) != (input.width, input.height) {
            break;
        }
        let native_size = TargetSize {
            width: step.width,
            height: step.height,
        };
        if step.is_import()
            && step.art_type == Some(ArtType::PixelArt)
            && step.target_size.unwrap_or(native_size) == native_size
            && crate::editing::valid_pixel_grid_target(native_size)
        {
            validate_record_with_media(records, step, cancellation, media)?;
            return Ok(Some(start));
        }
        match local_operation(step) {
            LocalOperation::Grid => {
                validate_grid_lineage(records, step, cancellation, media)?;
                return Ok(Some(start));
            }
            LocalOperation::ScaleRemoved => {
                validate_scale_removal_lineage(records, step, cancellation, media)?;
                return Ok(Some(start));
            }
            LocalOperation::Cleanup | LocalOperation::Background | LocalOperation::Palette => {
                validate_record_lineage(records, step, cancellation, media)?;
            }
            LocalOperation::Other
                if step
                    .local
                    .as_ref()
                    .is_some_and(|local| local.operation == "approveCandidate") =>
            {
                validate_approval_lineage(records, step)?;
            }
            _ => break,
        }
    }
    Ok(None)
}

pub(crate) fn read_scale_candidate(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<(Candidate, DynamicImage)>, ProjectError> {
    scale_candidate_if_prepared(&RecordLookup::disk(folder), id, cancellation)
}

fn scale_candidate(
    records: &RecordLookup<'_>,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<(Candidate, DynamicImage), ProjectError> {
    scale_candidate_if_prepared(records, id, cancellation)?.ok_or(ProjectError::RecordInvalid)
}

fn scale_candidate_if_prepared(
    records: &RecordLookup<'_>,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<(Candidate, DynamicImage)>, ProjectError> {
    let folder = records.folder;
    let lineage = records.walk(id, cancellation)?;
    let start = check_scale_input_lineage(records, &lineage, cancellation, RecordMedia::Required)?;
    let Some(start) = start else {
        validate_record_with_media(records, &lineage[0], cancellation, RecordMedia::Required)?;
        return Ok(None);
    };
    let lineage = &lineage[start.base..];
    let candidate = result_metadata(&lineage[0]);
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    let image = DynamicImage::from_decoder(verified_candidate_decoder(&candidate, &bytes)?)
        .map_err(record_error)?;
    if let Some(palette) = effective_palette_lock(lineage.iter().map(Rc::as_ref)) {
        crate::editing::verify_membership(&image, &palette, cancellation).map_err(record_error)?;
    }
    Ok(Some((candidate, image)))
}

pub(crate) fn publish_scaled_result(
    project: &OwnedProject,
    selected_id: Uuid,
    input: &Candidate,
    bytes: &[u8],
    local: LocalGeneration,
    target: TargetSize,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let records = RecordLookup::disk(folder);
    let lineage = records.walk(selected_id, cancellation)?;
    let start = check_scale_input_lineage(&records, &lineage, cancellation, RecordMedia::Required)?
        .ok_or(ProjectError::RecordInvalid)?;
    let record = &lineage[start.base];
    if result_metadata(record) != *input {
        return Err(ProjectError::RecordInvalid.into());
    }
    // Pixel input belongs to the recipe. The lineage also retains the
    // Revision the user edited when resolving an older unscaled input.
    let parent = lineage[..start.base]
        .iter()
        .find(|step| approved_revision(step).is_some())
        .unwrap_or(record);
    let (source, _) = grid_source_for_record(folder, record)?;
    publish_derived_result(
        project,
        &source,
        parent.result_id,
        bytes,
        local,
        Some(target),
        action_id,
    )
}

fn validate_scale_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| IntegerScaleRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let settings = IntegerScaleRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let [parent_id] = record.lineage.as_slice() else {
        return Err(ProjectError::RecordInvalid);
    };
    let lineage = records.walk(*parent_id, cancellation)?;
    let parent = &lineage[0];
    let base = if *parent_id == settings.input_result_id {
        0
    } else {
        approved_revision(parent).ok_or(ProjectError::RecordInvalid)?;
        validate_approval_lineage(records, parent)?;
        scale_start(&lineage)?.base
    };
    let base_lineage = &lineage[base..];
    let input = &base_lineage[0];
    if input.result_id != settings.input_result_id
        || !check_scale_input_lineage(records, base_lineage, cancellation, media)?
            .is_some_and(|start| start.base == 0)
        || input.source_id != record.source_id
        || input.source_path != record.source_path
        || input.source_sha256 != record.source_sha256
        || (input.width, input.height) != (settings.input_size.width, settings.input_size.height)
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

fn scale_removal_recipe(lineage: &[Rc<GenerationRecord>]) -> Option<ScaleRemovalRecipe> {
    let selected = lineage.first()?;
    let scale = lineage
        .iter()
        .take_while(|step| {
            (step.width, step.height) == (selected.width, selected.height)
                && !matches!(
                    local_operation(step),
                    LocalOperation::Grid | LocalOperation::ScaleRemoved
                )
        })
        .find_map(|step| {
            step.local
                .as_ref()
                .and_then(IntegerScaleRecipe::from_record)
        })?;
    let size = scale.target_size()?;
    (size.width == selected.width && size.height == selected.height).then_some(ScaleRemovalRecipe {
        input_result_id: selected.result_id,
        target_size: scale.input_size,
        factor: scale.factor,
    })
}

pub(crate) fn scale_removal_input(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<(ScaleRemovalRecipe, DynamicImage)>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let lineage = records.walk(id, cancellation)?;
    let record = &lineage[0];
    validate_record_with_media(&records, record, cancellation, RecordMedia::Required)?;
    let Some(recipe) = scale_removal_recipe(&lineage) else {
        return Ok(None);
    };
    Ok(Some((recipe, decode_background_image(folder, record)?)))
}

pub(crate) fn publish_scale_removal(
    project: &OwnedProject,
    recipe: ScaleRemovalRecipe,
    bytes: &[u8],
    local: LocalGeneration,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    let folder = &project.project.folder;
    let records = RecordLookup::disk(folder);
    let input = records.get(recipe.input_result_id)?;
    let (source, _) = grid_source_for_record(folder, &input)?;
    publish_derived_result(
        project,
        &source,
        recipe.input_result_id,
        bytes,
        local,
        Some(recipe.target_size),
        action_id,
    )
}

fn validate_scale_removal_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| ScaleRemovalRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = ScaleRemovalRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(recipe.input_result_id, cancellation)?;
    let input = &lineage[0];
    if scale_removal_recipe(&lineage) != Some(recipe)
        || input.source_id != record.source_id
        || input.source_path != record.source_path
        || input.source_sha256 != record.source_sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    media.verify_png(
        records.folder,
        &input.image_path,
        &input.sha256,
        Some((input.width, input.height, input.has_alpha)),
        cancellation,
    )
}

pub(crate) struct HdResizeSource {
    pub(crate) candidate: Candidate,
    pub(crate) source: GridSource,
    pub(crate) bytes: Vec<u8>,
    pub(crate) lineage: HdResizeLineage,
    pub(crate) approved: bool,
    pub(crate) preparation: Option<Preparation>,
    pub(crate) palette: Option<Palette>,
}

fn hd_resize_lineage_facts(
    lineage: &[Rc<GenerationRecord>],
    origin: &GenerationRecord,
) -> HdResizeLineage {
    HdResizeLineage {
        origin_art_type: origin.art_type(),
        has_grid_or_scale: lineage.iter().any(|step| {
            matches!(
                local_operation(step),
                LocalOperation::Grid | LocalOperation::Scale | LocalOperation::ScaleRemoved
            )
        }),
    }
}

pub(crate) fn hd_resize_input(
    project: &OwnedProject,
    result_id: Uuid,
) -> Result<HdResizeSource, ProjectError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let records = RecordLookup::disk(folder);
    let selected = load_approval_candidate(&records, result_id, cancellation)?;
    let lineage = records.walk(result_id, cancellation)?;
    let origin = lineage.last().ok_or(ProjectError::RecordInvalid)?;
    let (source, _) = grid_source_for_record(folder, &selected.record)?;
    let candidate = selected.identity();
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    verified_candidate_decoder(&candidate, &bytes)?;
    Ok(HdResizeSource {
        candidate,
        source,
        bytes,
        lineage: hd_resize_lineage_facts(&lineage, origin),
        approved: selected.approved(),
        preparation: selected.preparation(),
        palette: effective_palette_lock(lineage.iter().map(Rc::as_ref)),
    })
}

pub(crate) fn publish_hd_resize(
    project: &OwnedProject,
    source: &GridSource,
    bytes: &[u8],
    recipe: HdResizeRecipe,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    publish_derived_result(
        project,
        source,
        recipe.input_result_id,
        bytes,
        recipe.to_record(),
        Some(recipe.target_size),
        action_id,
    )
}

pub(crate) fn hd_resize_preview(
    project: &OwnedProject,
    result_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let folder = &project.project.folder;
    let records = RecordLookup::disk(folder);
    let record = local_record_by_id(&records, result_id, HdResizeRecipe::is_operation)?;
    validate_hd_resize_lineage(
        &records,
        &record,
        &project.cancellation,
        RecordMedia::SavedMetadata,
    )?;
    read_verified_candidate_png(folder, &result_metadata(&record))
}

fn validate_hd_resize_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| HdResizeRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = HdResizeRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(record.result_id, cancellation)?;
    let input = lineage.get(1).ok_or(ProjectError::RecordInvalid)?;
    let origin = lineage.last().ok_or(ProjectError::RecordInvalid)?;
    if !hd_resize_lineage_facts(&lineage, origin).supports_hd_resize()
        || input.asset_id.is_some()
        || input.result_id != recipe.input_result_id
        || (input.width, input.height) != (recipe.input_size.width, recipe.input_size.height)
        || (origin.width, origin.height) != (recipe.source_size.width, recipe.source_size.height)
            && origin.image_path == origin.source_path
        || recipe.input_size == recipe.target_size && input.sha256 != record.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    if matches!(media, RecordMedia::Required) {
        let (source, _) = grid_source_for_record(records.folder, record)?;
        if (source.width, source.height) != (recipe.source_size.width, recipe.source_size.height) {
            return Err(ProjectError::RecordInvalid);
        }
    }
    media.verify_png(
        records.folder,
        &input.image_path,
        &input.sha256,
        Some((input.width, input.height, input.has_alpha)),
        cancellation,
    )
}

pub(crate) fn list_scale_results(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<IntegerScaleResult>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        if !kind.is_file() {
            continue;
        }
        let Ok(record) = read_record_metadata(folder, &path) else {
            continue;
        };
        let Some(settings) = record
            .local
            .as_ref()
            .and_then(IntegerScaleRecipe::from_record)
        else {
            continue;
        };
        if record.asset_id.is_some() || settings.input_result_id != id {
            continue;
        }
        validate_scale_lineage(&records, &record, cancellation, RecordMedia::Required)?;
        results.push(IntegerScaleResult {
            candidate: result_metadata(&record),
            settings,
        });
    }
    results.sort_by(|a, b| a.candidate.record_path.cmp(&b.candidate.record_path));
    Ok(results)
}

pub(crate) fn scale_result_preview(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<u8>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = local_record_by_id(&records, id, IntegerScaleRecipe::is_operation)?;
    validate_scale_lineage(&records, &record, cancellation, RecordMedia::Required)?;
    read_verified_candidate_png(folder, &result_metadata(&record))
}

fn palette_lock_result(record: GenerationRecord) -> Option<PaletteLockResult> {
    let local = record.local.as_ref()?;
    if !matches!(record.kind, RecordKind::Local)
        || !PaletteLockRecipe::is_operation(local)
        || record.asset_id.is_some()
    {
        return None;
    }
    // The shared metadata reader already checked this recipe.
    let recipe = PaletteLockRecipe::from_record(local)?;
    Some(PaletteLockResult {
        input_result_id: recipe.input_result_id,
        palette: recipe.palette,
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
    let records = RecordLookup::disk(folder);
    let mut results = Vec::new();
    for (path, kind) in record_entries(folder)? {
        if !kind.is_file() {
            return Err(ProjectError::RecordInvalid);
        }
        let record = read_record_metadata(folder, &path)?;
        validate_palette_lock_lineage(&records, &record)?;
        results.extend(palette_lock_result(record));
    }
    results.sort_by(|a, b| a.candidate.record_path.cmp(&b.candidate.record_path));
    Ok(results)
}

pub(crate) fn read_palette_lock_result(
    folder: &Path,
    result_id: Uuid,
) -> Result<(PaletteLockResult, DynamicImage), ProjectError> {
    let mut matches = list_palette_lock_results(folder)?
        .into_iter()
        .filter(|result| result.candidate.result_id == result_id);
    let result = match (matches.next(), matches.next()) {
        (Some(result), None) => result,
        _ => return Err(ProjectError::RecordInvalid),
    };
    let candidate = &result.candidate;
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    let image = DynamicImage::from_decoder(verified_candidate_decoder(candidate, &bytes)?)
        .map_err(record_error)?;
    Ok((result, image))
}

pub(crate) fn list_palette_remap_results(
    folder: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<PaletteRemapResult>, ProjectError> {
    let records = RecordLookup::disk(folder);
    records.index(Some(cancellation))?;
    let mut results = Vec::new();
    for (path, kind) in record_entries_cancellable(folder, Some(cancellation))? {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        let record = if kind.is_file() {
            read_record_metadata(folder, &path)
        } else {
            Err(ProjectError::RecordInvalid)
        };
        let record = match record {
            Ok(record) => record,
            Err(error) => {
                tracing::warn!(%error, "Skipped an unreadable Generation Record");
                continue;
            }
        };
        if let Some(local) = record
            .local
            .as_ref()
            .filter(|local| PaletteRemapRecipe::is_operation(local))
        {
            let recipe =
                PaletteRemapRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
            let lineage = records.walk(record.result_id, cancellation)?;
            validate_palette_remap_parent(&record, &recipe, &lineage)?;
            results.push((
                record.created_at,
                path,
                PaletteRemapResult {
                    candidate: result_metadata(&record),
                    input_result_id: recipe.input_result_id,
                    palette: recipe.palette,
                },
            ));
        }
    }
    Ok(newest_first(results))
}

pub(crate) fn read_palette_remap_result(
    folder: &Path,
    result_id: Uuid,
) -> Result<(PaletteRemapResult, DynamicImage), ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = local_record_by_id(&records, result_id, PaletteRemapRecipe::is_operation)?;
    validate_palette_remap_lineage(
        &records,
        &record,
        &tokio_util::sync::CancellationToken::new(),
        RecordMedia::Required,
    )?;
    let recipe =
        PaletteRemapRecipe::from_record(record.local.as_ref().ok_or(ProjectError::RecordInvalid)?)
            .ok_or(ProjectError::RecordInvalid)?;
    let candidate = result_metadata(&record);
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    let image = DynamicImage::from_decoder(verified_candidate_decoder(&candidate, &bytes)?)
        .map_err(record_error)?;
    Ok((
        PaletteRemapResult {
            candidate,
            input_result_id: recipe.input_result_id,
            palette: recipe.palette,
        },
        image,
    ))
}

fn approved_candidate_result_id(record: &GenerationRecord) -> Option<Uuid> {
    if approved_revision(record).is_some()
        && record.lineage.len() == 1
        && record.local.as_ref().is_some_and(|local| {
            PixelGridRecipe::is_operation(local)
                || TilesetRecipe::is_operation(local)
                || ViewRecipe::is_operation(local)
                || local.operation == "approveCandidate"
        })
    {
        Some(record.lineage[0])
    } else {
        None
    }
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
    resolve_revision_png(project, revision_id, &Default::default()).map(|picture| picture.reference)
}

/// Resolve any saved result of the Project as a picture. Validate the record
/// and the exact bytes independently on every call.
pub(crate) fn resolve_picture(
    project: &Project,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<ResolvedPicture, ProjectError> {
    RecordLookup::disk(&project.folder).resolve_picture(result_id, cancellation)
}

impl RecordLookup<'_> {
    pub(crate) fn scan_pictures(
        &self,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<(), ProjectError> {
        self.index(Some(cancellation)).map(|_| ())
    }

    pub(crate) fn picture_identity(
        &self,
        result_id: Uuid,
    ) -> Result<PictureIdentity, ProjectError> {
        let record = self.get(result_id)?;
        Ok(PictureIdentity {
            result_id: record.result_id,
            source_id: record.source_id,
            sha256: record.sha256.clone(),
            revision: approved_revision(&record),
        })
    }

    pub(crate) fn resolve_picture(
        &self,
        result_id: Uuid,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<ResolvedPicture, ProjectError> {
        let record = self.index(Some(cancellation))?.get(result_id)?;
        validate_record_with_media(self, &record, cancellation, RecordMedia::Required)?;
        let bytes = read_bounded(
            &project_file(self.folder, &record.image_path)?,
            MAX_PNG_BYTES,
        )
        .map_err(record_error)?;
        if png_hash(&bytes) != record.sha256 {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(ResolvedPicture {
            identity: self.picture_identity(result_id)?,
            width: record.width,
            height: record.height,
            bytes,
        })
    }
}

pub(crate) fn resolve_grid_guide(
    project: &OwnedProject,
    revision_id: Uuid,
) -> Result<crate::editing::GridGuide, ProjectError> {
    let (records, record, revision) = reference_record(
        &project.project,
        revision_id,
        &project.cancellation,
        RecordMedia::Required,
    )?;
    let lineage = records.walk(record.result_id, &project.cancellation)?;
    if lineage.last().and_then(|record| record.art_type()) == Some(ArtType::Hd) {
        return Err(ProjectError::RecordInvalid);
    }
    let logical_size = lineage
        .iter()
        .find_map(|step| {
            step.local
                .as_ref()
                .and_then(PixelGridRecipe::from_record)
                .map(|recipe| recipe.target_size)
        })
        .unwrap_or(TargetSize {
            width: record.width,
            height: record.height,
        });
    if !crate::editing::valid_pixel_grid_target(logical_size) {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(crate::editing::GridGuide {
        revision,
        logical_size,
    })
}

pub(crate) struct VerifiedRevisionPng {
    pub(crate) reference: ResolvedReference,
    pub(crate) width: u32,
    pub(crate) height: u32,
    pub(crate) parent: Option<RevisionReference>,
}

pub(crate) fn resolve_revision_png(
    project: &Project,
    revision_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<VerifiedRevisionPng, ProjectError> {
    let (_, record, identity) =
        reference_record(project, revision_id, cancellation, RecordMedia::Required)?;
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
    Ok(VerifiedRevisionPng {
        reference: ResolvedReference { identity, bytes },
        width: record.width,
        height: record.height,
        parent: record.correction_parent.clone(),
    })
}

pub(crate) fn previous_revision(
    project: &Project,
    revision: &RevisionReference,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<RevisionReference>, ProjectError> {
    let (_, record, identity) = reference_record(
        project,
        revision.revision_id,
        cancellation,
        RecordMedia::SavedMetadata,
    )?;
    if identity != *revision {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(record.correction_parent.clone())
}

fn reference_record<'a>(
    project: &'a Project,
    revision_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(RecordLookup<'a>, Rc<GenerationRecord>, RevisionReference), ProjectError> {
    // Keep the identity pinned at open for existing Revisions. Newly
    // committed approvals are immediately discoverable without closing.
    let folder = &project.folder;
    let (records, entries) = if project.generation_records.iter().any(|entry| {
        entry
            .approved_revision
            .as_ref()
            .is_some_and(|revision| revision.revision_id == revision_id)
    }) {
        (
            RecordLookup::disk(folder),
            project.generation_records.clone(),
        )
    } else {
        let (records, mut entries) = approved_entries_with_media(folder, cancellation, media)?;
        crate::assets::mark_active_revisions(&mut entries)?;
        (records, entries)
    };
    let mut matches = entries.iter().filter(|entry| {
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
    let record = records.at_path(&record_path)?;
    validate_record_with_media(&records, &record, cancellation, media)?;
    let identity = approved_revision(&record).ok_or(ProjectError::RecordInvalid)?;
    if entry.approved_revision.as_ref() != Some(&identity)
        || entry.result_id != record.result_id
        || entry.image_path != record.image_path
        || entry.record_path != result_metadata(&record).record_path
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok((records, record, identity))
}

impl Reference {
    fn sent(reference: &RevisionReference, edit: bool) -> Self {
        Self {
            role: if edit { EDIT_SOURCE_ROLE } else { "reference" }.into(),
            asset_id: Some(reference.asset_id),
            revision_id: Some(reference.revision_id),
            source_id: reference.source_id,
            source_version: reference.revision_id.to_string(),
            sha256: reference.sha256.clone(),
        }
    }

    fn step(frame: &RevisionReference) -> Self {
        Self {
            role: ReferencePurpose::Pose.role().into(),
            ..Self::sent(frame, false)
        }
    }

    fn picture(role: &str, picture: &PictureIdentity) -> Self {
        let revision = picture.revision.as_ref();
        Self {
            role: role.into(),
            asset_id: revision.map(|revision| revision.asset_id),
            revision_id: revision.map(|revision| revision.revision_id),
            source_id: picture.source_id,
            source_version: revision
                .map_or(picture.result_id, |revision| revision.revision_id)
                .to_string(),
            sha256: picture.sha256.clone(),
        }
    }
}

/// Publication policy: commit ordering and post-rename durability handling.
#[derive(Clone, Copy)]
enum Publication<'a> {
    /// AI attempts report a write failure and are reconciled by attempt ID.
    Fail,
    /// A local result commits only while its Project session is open.
    WhileOpen(&'a OwnedProject),
    Action(&'a OwnedProject),
}

/// Resolve only a regular, bounded PNG reported within the provider output directory.
pub(crate) fn read_provider_artifact(
    artifact_root: &Path,
    path: &Path,
) -> Result<Vec<u8>, ProjectError> {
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
    read_bounded(&candidate_path, MAX_PNG_BYTES).map_err(record_error)
}

/// The effective direction is stored both as structured settings and in the
/// sent prompt. Measure JSON escaping as well as bulk palette/name/rules data;
/// reserve space for provider evidence, identifiers and record formatting.
pub(crate) fn validate_effective_input(
    input: &StartJob,
    direction: Option<&ArtDirection>,
) -> Result<(), JobError> {
    if !super::generation_input_fits(&(input, direction), 0)
        .map_err(|_| JobError::InvalidRequest)?
    {
        return Err(JobError::InputTooLarge);
    }
    Ok(())
}

/// Publish the verified Source and its initial record before local preparation.
pub(crate) fn publish_candidate(
    folder: &Path,
    bytes: &[u8],
    request: &AttemptRequest,
    attempt: &GenerationAttempt,
    binary_version: &str,
    observed_input_images: Option<Vec<ObservedInputImage>>,
    preparation: Option<Preparation>,
) -> Result<Candidate, ProjectError> {
    validate_png_stream(bytes)?;
    publish_result(
        folder,
        request.attempt_id,
        Uuid::new_v4(),
        bytes,
        Publication::Fail,
        ResultSource::Original,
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
            if let Some(motion) = &request.motion {
                requested_settings.insert("motion".into(), serde_json::json!(motion));
            }
            if let Some(references) = &request.references {
                requested_settings
                    .insert(JOB_REFERENCES.into(), serde_json::json!(references.request));
            }
            if let Some(view) = &request.view {
                requested_settings.insert(views::INTENT.into(), serde_json::json!(view));
            }
            if let Some(intent) = &request.ui_kit {
                requested_settings.insert(ui_kits::INTENT.into(), serde_json::json!(intent));
            }
            let mut sent_settings = BTreeMap::from([(
                "prompt".into(),
                serde_json::Value::String(request.provider_prompt()),
            )]);
            if let Some(vfx) = &request.vfx {
                requested_settings.insert(vfx::INTENT.into(), serde_json::json!(vfx.intent));
                if let Some(image) = &vfx.image {
                    sent_settings.insert(
                        vfx::JOINED_PARTS.into(),
                        serde_json::json!({ "version": 1, "sha256": image.sha256 }),
                    );
                }
            }
            if let Some(tileset) = &request.tileset {
                requested_settings
                    .insert(tilesets::INTENT.into(), serde_json::json!(tileset.intent));
                requested_settings
                    .insert(tilesets::ORDINAL.into(), serde_json::json!(tileset.ordinal));
                if let Some(guide) = &tileset.guide {
                    sent_settings.insert(
                        tilesets::GUIDE.into(),
                        serde_json::json!({ "version": 1, "sha256": png_hash(guide) }),
                    );
                }
            }
            if let Some(direction) = &request.art_direction {
                requested_settings
                    .insert("styleProfile".into(), serde_json::json!(direction.profile));
                requested_settings.insert("palette".into(), serde_json::json!(direction.palette));
                requested_settings.insert(
                    "paletteLock".into(),
                    serde_json::json!(direction.palette_lock),
                );
            }
            let references = if let Some(reskin) = request.motion.as_ref().and_then(Motion::reskin)
            {
                let picked = ReskinReferences {
                    character: request
                        .reference
                        .as_ref()
                        .ok_or(ProjectError::RecordInvalid)?
                        .identity
                        .clone(),
                    motion: request
                        .step
                        .as_ref()
                        .ok_or(ProjectError::RecordInvalid)?
                        .identity
                        .clone(),
                };
                requested_settings.insert(RESKIN_REFERENCES.into(), serde_json::json!(picked));
                picked.sent(reskin.send)
            } else {
                request
                    .reference
                    .iter()
                    .map(|reference| Reference::sent(&reference.identity, request.edit))
                    .chain(
                        request
                            .step
                            .iter()
                            .map(|step| Reference::step(&step.identity)),
                    )
                    .chain(request.references.iter().flat_map(|references| {
                        references
                            .request
                            .sent
                            .iter()
                            .zip(&references.pictures)
                            .map(|(item, picture)| {
                                Reference::picture(item.purpose.role(), &picture.identity)
                            })
                    }))
                    .chain(request.vfx.iter().flat_map(|vfx| {
                        vfx.intent
                            .parts
                            .iter()
                            .zip(&vfx.parts)
                            .map(|(part, picture)| {
                                Reference::picture(part.role.role(), &picture.identity)
                            })
                    }))
                    .collect::<Vec<_>>()
            };
            let joined = request.vfx.as_ref().and_then(|vfx| vfx.image.as_ref());
            let used_references = verified_used_references(
                &references,
                joined.map(|image| image.sha256.as_str()),
                observed_input_images.as_deref(),
            );
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: candidate.result_id,
                source_id: candidate.source_id,
                source_path: candidate.image_path.clone(),
                source_sha256: candidate.sha256.clone(),
                asset_id: None,
                revision_id: None,
                correction_parent: None,
                asset_name: None,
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
                    provider: CODEX_PROVIDER.into(),
                    binary_version: binary_version.into(),
                    protocol_version: CODEX_PROTOCOL_VERSION.into(),
                    prompt: request.prompt.clone(),
                    requested_settings,
                    sent_settings,
                    actual_settings: BTreeMap::from([
                        ("quality".into(), serde_json::Value::Null),
                        ("seed".into(), serde_json::Value::Null),
                        ("exactSourceSize".into(), serde_json::Value::Null),
                        ("mask".into(), serde_json::Value::Null),
                        ("partialImages".into(), serde_json::Value::Null),
                        ("artType".into(), serde_json::Value::Null),
                        ("transparentBackground".into(), serde_json::Value::Null),
                    ]),
                    palette_lock_algorithm_version: None,
                    preparation,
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
                created_at: None,
                art_type: None,
                file_name: None,
            })
        },
    )
}

/// The raw record remains recoverable until both the prepared PNG and its
/// separate record have been durably published. A crash before publication
/// leaves the verified Source; after publication recovery prefers the prepared
/// record. Distinct result IDs make the brief overlap valid portable history.
pub(crate) fn publish_prepared_candidate(
    folder: &Path,
    source: &Candidate,
    bytes: &[u8],
) -> Result<Candidate, ProjectError> {
    let source_record = project_file(folder, &source.record_path)?;
    let mut record = read_record(folder, &source_record)?;
    let ai = record
        .generation
        .as_mut()
        .ok_or(ProjectError::RecordInvalid)?;
    if ai.preparation != Some(Preparation::Pending) {
        return Err(ProjectError::RecordInvalid);
    }
    ai.preparation = Some(Preparation::Locked);
    ai.palette_lock_algorithm_version = Some(PALETTE_LOCK_VERSION.into());
    let (width, height, has_alpha, sha256) = inspect_png(bytes)?;
    record.result_id = Uuid::new_v4();
    record.image_path = source.image_path.with_file_name("result.png");
    record.width = width;
    record.height = height;
    record.has_alpha = has_alpha;
    record.sha256 = sha256.clone();
    let image_path = folder.join(&record.image_path);
    let record_path = image_path.with_extension("generation.json");
    let parent = image_path.parent().ok_or(ProjectError::WriteFailed)?;
    let directory = open_directory(parent).map_err(|_| ProjectError::WriteFailed)?;
    let png_temp = parent.join(format!(".{}.tmp", Uuid::new_v4()));
    let record_temp = parent.join(format!(".{}.tmp", Uuid::new_v4()));
    let mut image_linked = false;
    let mut record_linked = false;
    let result = (|| {
        write_new(&png_temp, bytes)?;
        let staged =
            read_bounded(&png_temp, MAX_PNG_BYTES).map_err(|_| ProjectError::WriteFailed)?;
        if png_hash(&staged) != sha256 {
            return Err(ProjectError::WriteFailed);
        }
        let record_bytes = serde_json::to_vec_pretty(&record).map_err(record_error)?;
        if record_bytes.len() as u64 > MAX_JSON_BYTES {
            return Err(ProjectError::WriteFailed);
        }
        write_new(&record_temp, &record_bytes)?;
        fs::hard_link(&png_temp, &image_path).map_err(|_| ProjectError::WriteFailed)?;
        image_linked = true;
        directory
            .sync_all()
            .map_err(|_| ProjectError::WriteFailed)?;
        fs::hard_link(&record_temp, &record_path).map_err(|_| ProjectError::WriteFailed)?;
        record_linked = true;
        directory
            .sync_all()
            .map_err(|_| ProjectError::WriteFailed)?;
        // Only the provisional record is removed; the original PNG never changes.
        fs::remove_file(&source_record).map_err(|_| ProjectError::WriteFailed)?;
        directory
            .sync_all()
            .map_err(|_| ProjectError::WriteFailed)?;
        Ok(Candidate {
            result_id: record.result_id,
            source_id: source.source_id,
            record_path: record.image_path.with_extension("generation.json"),
            image_path: record.image_path,
            sha256,
            width,
            height,
            has_alpha,
        })
    })();
    let _ = fs::remove_file(png_temp);
    if image_linked
        && !record_linked
        && let Err(error) = fs::remove_file(&image_path).and_then(|()| directory.sync_all())
        && error.kind() != io::ErrorKind::NotFound
    {
        leftovers::warn(error);
        return result;
    }
    let _ = fs::remove_file(record_temp);
    result
}

pub(super) fn clean_unrecorded_preparation(
    folder: &Path,
    source_path: &Path,
    image: &Path,
) -> io::Result<()> {
    match fs::symlink_metadata(image) {
        Ok(metadata) if metadata.is_file() => {}
        Ok(_) => return Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(error),
    }
    if !fs::symlink_metadata(source_path)?.is_file() {
        return Ok(());
    }
    let source_bytes = read_bounded(source_path, MAX_JSON_BYTES)?;
    let Ok(source) = parse_record_metadata(folder, source_path, &source_bytes) else {
        return Ok(());
    };
    let Some(attempt) = source
        .generation
        .filter(|ai| ai.preparation.is_some_and(Preparation::incomplete))
    else {
        return Ok(());
    };
    let relative = image.strip_prefix(folder).map_err(io::Error::other)?;
    let directory = image.parent().ok_or(io::ErrorKind::InvalidData)?;
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let temp = entry.path();
        if !leftovers::prepared_record_temp(&temp)?
            || fs::symlink_metadata(&temp)?.len() > MAX_JSON_BYTES
        {
            continue;
        }
        let bytes = read_bounded(&temp, MAX_JSON_BYTES)?;
        // The staged bytes describe the final record path.
        let Ok(record) =
            parse_record_metadata(folder, &image.with_extension("generation.json"), &bytes)
        else {
            continue;
        };
        if record.image_path == relative
            && source.image_path == relative.with_file_name("source.png")
            && record.source_path == source.image_path
            && record.source_id == source.source_id
            && record.source_sha256 == source.source_sha256
            && record.result_id != source.result_id
            && record.generation.is_some_and(|ai| {
                ai.preparation == Some(Preparation::Locked)
                    && ai.attempt_id == attempt.attempt_id
                    && ai.job_id == attempt.job_id
                    && ai.slot_id == attempt.slot_id
            })
            && png_hash(&read_bounded(image, MAX_PNG_BYTES)?) == record.sha256
        {
            fs::remove_file(image)?;
            return super::sync_directory(directory);
        }
    }
    Ok(())
}

pub(crate) fn mark_preparation(
    folder: &Path,
    source: &Candidate,
    preparation: Preparation,
) -> Result<(), ProjectError> {
    let path = project_file(folder, &source.record_path)?;
    let mut record = read_record(folder, &path)?;
    let ai = record
        .generation
        .as_mut()
        .ok_or(ProjectError::RecordInvalid)?;
    if ai.preparation != Some(Preparation::Pending) || !preparation.incomplete() {
        return Err(ProjectError::RecordInvalid);
    }
    ai.preparation = Some(preparation);
    replace_record(&path, &record)
}

enum ResultSource<'a> {
    Original,
    Local(Uuid),
    Revision(Uuid),
    Background(Uuid, &'a [u8]),
    /// With copies of its two textures. A new terrain is its own source.
    Terrain(Option<Uuid>, [&'a [u8]; 2]),
}

fn publish_result(
    folder: &Path,
    directory_id: Uuid,
    result_id: Uuid,
    bytes: &[u8],
    publication: Publication<'_>,
    source: ResultSource<'_>,
    record: impl FnOnce(&ResultMetadata) -> Result<GenerationRecord, ProjectError>,
) -> Result<ResultMetadata, ProjectError> {
    publish(
        folder,
        directory_id,
        result_id,
        bytes,
        publication,
        source,
        record,
    )
    .map_err(|error| match error {
        PublishError::Project(error) => error,
        PublishError::ActionConflict | PublishError::StorageFull { .. } => {
            ProjectError::WriteFailed
        }
    })
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub(crate) enum PublishError {
    #[error(transparent)]
    Project(#[from] ProjectError),
    #[error("Action already published with different content")]
    ActionConflict,
    #[error("The disk has no room for the result")]
    StorageFull { needed_bytes: u64 },
}

fn replay_result(
    project: &OwnedProject,
    metadata: &ResultMetadata,
    expected: &[u8],
    import: bool,
) -> Result<ResultMetadata, PublishError> {
    let read = || -> Result<ResultMetadata, ProjectError> {
        let folder = &project.project.folder;
        let path = project_file(folder, &metadata.record_path)?;
        let bytes = read_bounded(&path, MAX_JSON_BYTES).map_err(record_error)?;
        let comparable = |bytes: &[u8]| {
            let mut value: serde_json::Map<String, serde_json::Value> =
                serde_json::from_slice(bytes).map_err(record_error)?;
            value.remove("createdAt");
            if import {
                value.remove("sourceId");
            }
            Ok::<_, ProjectError>(value)
        };
        // Parse both serialized records the same way, including recipe floats.
        if comparable(&bytes)? != comparable(expected)? {
            return Err(ProjectError::RecordInvalid);
        }
        let stored = parse_record_metadata(folder, &path, &bytes)?;
        validate_record_with_media(
            &RecordLookup::disk(folder),
            &stored,
            &project.cancellation,
            RecordMedia::Required,
        )?;
        Ok(result_metadata(&stored))
    };
    read().map_err(|_| PublishError::ActionConflict)
}

fn publish(
    folder: &Path,
    directory_id: Uuid,
    result_id: Uuid,
    bytes: &[u8],
    publication: Publication<'_>,
    source: ResultSource<'_>,
    record: impl FnOnce(&ResultMetadata) -> Result<GenerationRecord, ProjectError>,
) -> Result<ResultMetadata, PublishError> {
    let directory_name = match source {
        ResultSource::Revision(_) => format!("revision-{directory_id}"),
        _ => directory_id.to_string(),
    };
    let relative_directory = PathBuf::from("assets").join(directory_name);
    let final_directory = folder.join(&relative_directory);
    let (filename, source_id) = match source {
        ResultSource::Original => ("source.png", Uuid::new_v4()),
        ResultSource::Local(id) | ResultSource::Revision(id) | ResultSource::Background(id, _) => {
            ("result.png", id)
        }
        ResultSource::Terrain(id, _) => ("result.png", id.unwrap_or_else(Uuid::new_v4)),
    };
    let (width, height, has_alpha, sha256) = inspect_png(bytes)?;
    let image_path = relative_directory.join(filename);
    let metadata = ResultMetadata {
        result_id,
        source_id,
        record_path: image_path.with_extension("generation.json"),
        image_path,
        sha256,
        width,
        height,
        has_alpha,
    };
    let mut record = record(&metadata)?;
    record.created_at = Some(OffsetDateTime::now_utc());
    let record_bytes = serde_json::to_vec_pretty(&record).map_err(record_error)?;
    if record_bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(ProjectError::WriteFailed.into());
    }
    let replay = |metadata: &ResultMetadata| match publication {
        Publication::Action(project) => replay_result(
            project,
            metadata,
            &record_bytes,
            matches!(
                source,
                ResultSource::Original | ResultSource::Terrain(None, _)
            ),
        ),
        _ => Err(ProjectError::WriteFailed.into()),
    };
    if let Publication::Action(project) = publication
        && project.any_discarded(&[result_id])
    {
        return Err(PublishError::ActionConflict);
    }
    if fs::symlink_metadata(&final_directory).is_ok() {
        return replay(&metadata);
    }
    let extra_files: Vec<(&str, &[u8])> = match source {
        ResultSource::Background(_, preserved) => vec![("pre-threshold.png", preserved)],
        ResultSource::Terrain(_, snapshots) => {
            terrain::SNAPSHOTS.into_iter().zip(snapshots).collect()
        }
        _ => Vec::new(),
    };
    let needed_bytes = [bytes, &record_bytes]
        .into_iter()
        .chain(extra_files.iter().map(|(_, bytes)| *bytes))
        .map(|bytes| bytes.len() as u64)
        .sum();
    let write_error = |error: io::Error| {
        if super::is_storage_full(&error) {
            PublishError::StorageFull { needed_bytes }
        } else {
            ProjectError::WriteFailed.into()
        }
    };
    let assets = folder.join("assets");
    match fs::create_dir(&assets) {
        Ok(()) => {}
        Err(error)
            if error.kind() == std::io::ErrorKind::AlreadyExists
                && fs::symlink_metadata(&assets).is_ok_and(|metadata| metadata.is_dir()) => {}
        Err(error) => return Err(write_error(error)),
    }
    // Open both parent directories before publication, and persist the assets
    // directory entry before publishing an image result in it.
    let asset_directory = open_directory(&assets).map_err(write_error)?;
    let project_directory = open_directory(folder).map_err(write_error)?;
    project_directory.sync_all().map_err(write_error)?;
    let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    fs::create_dir(&staging).map_err(write_error)?;
    let result = (|| {
        let temporary_png = staging.join(filename);
        create_file(&temporary_png, bytes).map_err(write_error)?;
        if read_bounded(&temporary_png, MAX_PNG_BYTES).map_err(|_| ProjectError::WriteFailed)?
            != bytes
        {
            return Err(ProjectError::RecordInvalid.into());
        }
        for (name, extra) in &extra_files {
            let path = staging.join(name);
            create_file(&path, extra).map_err(write_error)?;
            let verified = read_bounded(&path, MAX_PNG_BYTES).map_err(record_error)?;
            let (w, h, alpha, hash) = inspect_png(&verified)?;
            if hash != png_hash(extra)
                || (matches!(source, ResultSource::Background(..))
                    && (w, h, alpha) != (width, height, true))
            {
                return Err(ProjectError::RecordInvalid.into());
            }
        }
        create_file(
            &temporary_png.with_extension("generation.json"),
            &record_bytes,
        )
        .map_err(write_error)?;
        sync_directory(&staging).map_err(write_error)?;
        let rename = || -> Result<bool, PublishError> {
            // A retry cannot recreate an Action ID reserved by the trash.
            if let Publication::Action(project) = publication
                && project.any_discarded(&[result_id])
            {
                return Err(PublishError::ActionConflict);
            }
            // The input can be removed while this result was calculated.
            if let Publication::WhileOpen(project) | Publication::Action(project) = publication
                && project.any_discarded(&record.lineage)
            {
                return Err(ProjectError::RecordInvalid.into());
            }
            if fs::symlink_metadata(&final_directory).is_ok() {
                return Ok(false);
            }
            match fs::rename(&staging, &final_directory) {
                Ok(()) => Ok(true),
                Err(_) if fs::symlink_metadata(&final_directory).is_ok() => Ok(false),
                Err(error) => Err(write_error(error)),
            }
        };
        let committed = match publication {
            Publication::WhileOpen(project) | Publication::Action(project) => {
                project.commit_publication(|| Ok(rename()))??
            }
            Publication::Fail => rename()?,
        };
        if !committed {
            return replay(&metadata);
        }
        // Rename is the visibility/commit point: both validated files are now
        // published together. A later sync error leaves durability uncertain.
        match publication {
            Publication::Fail => asset_directory
                .sync_all()
                .map_err(|_| ProjectError::WriteFailed)?,
            Publication::WhileOpen(_) | Publication::Action(_) => {
                for (directory, parent) in [
                    (&asset_directory, "assets"),
                    (&project_directory, "project"),
                ] {
                    if let Err(error) = directory.sync_all() {
                        tracing::warn!(
                            result_id = %metadata.result_id,
                            source_id = %metadata.source_id,
                            parent,
                            kind = ?error.kind(),
                            "Published result directory durability unconfirmed"
                        );
                    }
                }
            }
        }
        Ok(metadata)
    })();
    if let Err(error) = leftovers::clean_publish_stage(&staging) {
        leftovers::warn(error);
    }
    result
}

fn write_new(path: &Path, bytes: &[u8]) -> Result<(), ProjectError> {
    create_file(path, bytes).map_err(|_| ProjectError::WriteFailed)
}

fn create_file(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = fs::File::create_new(path)?;
    #[cfg(test)]
    disk_full_tests::write_what_fits(&mut file, bytes)?;
    file.write_all(bytes)?;
    file.sync_all()
}

/// A disk with a set amount of room left for the files of one test.
#[cfg(test)]
pub(crate) mod disk_full_tests {
    use std::{
        cell::Cell,
        fs,
        io::{self, Write},
    };

    thread_local! {
        static FREE: Cell<Option<usize>> = const { Cell::new(None) };
    }

    pub(crate) fn set_free_bytes(free: Option<usize>) {
        FREE.set(free);
    }

    pub(super) fn write_what_fits(file: &mut fs::File, bytes: &[u8]) -> io::Result<()> {
        let Some(free) = FREE.get() else {
            return Ok(());
        };
        if bytes.len() > free {
            file.write_all(&bytes[..free])?;
            return Err(io::ErrorKind::StorageFull.into());
        }
        FREE.set(Some(free - bytes.len()));
        Ok(())
    }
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
    ai.turn_status = AiGeneration::terminal_turn_status(terminal, reason).into();
    ai.error_reason = (terminal != TerminalOutcome::Completed).then(|| reason.to_owned());
    replace_record(&path, &record)
}

fn replace_record(path: &Path, record: &GenerationRecord) -> Result<(), ProjectError> {
    let staging = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let result = (|| {
        let bytes = serde_json::to_vec_pretty(record).map_err(record_error)?;
        if bytes.len() as u64 > MAX_JSON_BYTES {
            return Err(ProjectError::WriteFailed);
        }
        write_new(&staging, &bytes)?;
        fs::rename(&staging, path).map_err(record_error)?;
        sync_directory(path.parent().ok_or(ProjectError::RecordInvalid)?).map_err(record_error)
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

pub(crate) fn read_verified_candidate_png(
    folder: &Path,
    candidate: &Candidate,
) -> Result<Vec<u8>, ProjectError> {
    let bytes = read_bounded(&project_file(folder, &candidate.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    read_png_pixels(verified_candidate_decoder(candidate, &bytes)?)?;
    Ok(bytes)
}

pub(crate) fn generation_source_preview(
    folder: &Path,
    candidate: &Candidate,
) -> Result<Vec<u8>, ProjectError> {
    let record = RecordLookup::disk(folder).get(candidate.result_id)?;
    if result_metadata(&record) != *candidate {
        return Err(ProjectError::RecordInvalid);
    }
    let (source, bytes) = grid_source_for_record(folder, &record)?;
    preview_png(bytes, source.width, source.height)
}

pub(crate) fn reference_preview(
    project: &Project,
    revision_id: Uuid,
) -> Result<Vec<u8>, ProjectError> {
    let picture = resolve_revision_png(project, revision_id, &Default::default())?;
    preview_png(picture.reference.bytes, picture.width, picture.height)
}

fn preview_png(bytes: Vec<u8>, width: u32, height: u32) -> Result<Vec<u8>, ProjectError> {
    if fits_preview(width, height) {
        return Ok(bytes);
    }
    let image = DynamicImage::from_decoder(bounded_png_decoder(&bytes)?).map_err(record_error)?;
    encode_preview(image)
}

pub(crate) fn encode_preview(image: DynamicImage) -> Result<Vec<u8>, ProjectError> {
    let preview = if fits_preview(image.width(), image.height()) {
        image
    } else {
        image.resize(
            PREVIEW_DIMENSION,
            PREVIEW_DIMENSION,
            image::imageops::FilterType::Nearest,
        )
    };
    encode_editor_image(preview)
}

/// Editor images keep their native dimensions; gallery previews remain bounded.
pub(crate) fn encode_editor_image(image: DynamicImage) -> Result<Vec<u8>, ProjectError> {
    let mut output = Cursor::new(Vec::new());
    image
        .write_to(&mut output, image::ImageFormat::Png)
        .map_err(record_error)?;
    Ok(output.into_inner())
}

pub(crate) struct RecoveredCandidate {
    pub(crate) candidate: Candidate,
    pub(crate) terminal: Option<TerminalOutcome>,
    pub(crate) preparation: Option<Preparation>,
    pub(crate) thread_id: Option<String>,
    pub(crate) turn_id: Option<String>,
    pub(crate) tool_id: Option<String>,
}

/// Only an atomically published record matching the journal's intent qualifies.
/// A record published before the journal update is recoverable by attempt ID.
pub(crate) fn recover_candidate(
    folder: &Path,
    job: &GenerationJob,
    slot_id: Uuid,
    attempt: &GenerationAttempt,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<RecoveredCandidate>, ProjectError> {
    let direction = job.art_direction.as_ref();
    let tileset = job.request.tileset.as_ref();
    let locked = tileset.is_none() && direction.and_then(ArtDirection::locked_palette).is_some();
    let source_path = PathBuf::from("assets")
        .join(attempt.id.to_string())
        .join("source.png");
    let prepared_path = source_path.with_file_name("result.png");
    let prepared_record = prepared_path.with_extension("generation.json");
    let prepared = locked
        && (attempt
            .candidate
            .as_ref()
            .is_some_and(|candidate| candidate.record_path == prepared_record)
            || folder
                .join(&prepared_record)
                .try_exists()
                .map_err(record_error)?);
    let image_path = if prepared {
        prepared_path
    } else {
        source_path.clone()
    };
    let record_path = image_path.with_extension("generation.json");
    let path = match checked_project_file(folder, &record_path) {
        Ok(path) => path,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(record_error(error)),
    };
    let record = read_record_cancellable(folder, &path, cancellation)?;
    let ai = record.generation.ok_or(ProjectError::RecordInvalid)?;
    if job
        .request
        .motion
        .as_ref()
        .and_then(Motion::reskin)
        .is_some()
    {
        let picked = ai.reskin_references().ok_or(ProjectError::RecordInvalid)?;
        if Some(&picked.character) != job.reference.as_ref()
            || Some(&picked.motion) != job.step.as_ref()
        {
            return Err(ProjectError::RecordInvalid);
        }
    } else if let Some((reference, edit)) = job.reference_evidence() {
        let mut expected = Reference::sent(reference, edit);
        // Earlier records used the character role for the same Revision identity.
        if !edit
            && ai
                .references
                .first()
                .is_some_and(|reference| reference.role == "character")
        {
            expected.role = "character".into();
        }
        let expected: Vec<_> = std::iter::once(expected)
            .chain(job.step.as_ref().map(Reference::step))
            .collect();
        if ai.references != expected || ai.sent_references.as_ref() != Some(&expected) {
            return Err(ProjectError::RecordInvalid);
        }
    } else if let Some(picked) = &job.request.references {
        let expected: Vec<_> = picked
            .sent
            .iter()
            .zip(&job.pictures)
            .map(|(item, picture)| Reference::picture(item.purpose.role(), picture))
            .collect();
        if ai.references != expected || ai.sent_references.as_ref() != Some(&expected) {
            return Err(ProjectError::RecordInvalid);
        }
    } else if let Some(intent) = &job.request.vfx {
        let expected: Vec<_> = intent
            .parts
            .iter()
            .zip(&job.pictures)
            .map(|(part, picture)| Reference::picture(part.role.role(), picture))
            .collect();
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
    if ai.job_id != job.id
        || ai.slot_id != slot_id
        || ai.attempt_id != attempt.id
        || ai.requested_settings.get("motion")
            != job
                .request
                .motion
                .as_ref()
                .map(|motion| serde_json::json!(motion))
                .as_ref()
        || ai.requested_settings.get(JOB_REFERENCES)
            != job
                .request
                .references
                .as_ref()
                .map(|references| serde_json::json!(references))
                .as_ref()
        || ai.requested_settings.get(tilesets::INTENT)
            != tileset.map(|tileset| serde_json::json!(tileset)).as_ref()
        || ai.requested_settings.get(ui_kits::INTENT)
            != job
                .request
                .ui_kit
                .as_ref()
                .map(|intent| serde_json::json!(intent))
                .as_ref()
        || ai.requested_settings.get(vfx::INTENT)
            != job
                .request
                .vfx
                .as_ref()
                .map(|intent| serde_json::json!(intent))
                .as_ref()
        || ai.requested_settings.get(views::INTENT)
            != job
                .request
                .view
                .as_ref()
                .map(|view| serde_json::json!(view))
                .as_ref()
        || (attempt.thread_id.is_some() && ai.thread_id != attempt.thread_id)
        || (attempt.turn_id.is_some() && ai.turn_id != attempt.turn_id)
        || (attempt.tool_id.is_some() && ai.tool_id != attempt.tool_id)
        || record.image_path != image_path
        || record.source_path != source_path
        || (!prepared && record.source_sha256 != record.sha256)
        || ai.palette_lock_algorithm_version.as_deref() != prepared.then_some(PALETTE_LOCK_VERSION)
        || (locked && !prepared && !ai.preparation.is_some_and(Preparation::incomplete))
        || direction.is_some_and(|direction| {
            ai.requested_settings.get("styleProfile") != Some(&serde_json::json!(direction.profile))
                || ai.requested_settings.get("palette")
                    != Some(&serde_json::json!(direction.palette))
                || ai.requested_settings.get("paletteLock")
                    != Some(&serde_json::json!(direction.palette_lock))
        })
        || (direction.is_none()
            && ["styleProfile", "palette", "paletteLock"]
                .iter()
                .any(|key| ai.requested_settings.contains_key(*key)))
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
    let terminal = ai.terminal_outcome()?;
    let preparation = if locked && prepared {
        // Legacy successfully locked records predate the preparation field.
        Some(Preparation::Locked)
    } else {
        ai.preparation
    };
    Ok(Some(RecoveredCandidate {
        candidate,
        terminal,
        preparation,
        thread_id: ai.thread_id,
        turn_id: ai.turn_id,
        tool_id: ai.tool_id,
    }))
}

fn is_revision_record(path: &Path) -> bool {
    path.parent()
        .and_then(Path::file_name)
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.starts_with("revision-"))
}

fn read_entry_metadata(
    folder: &Path,
    path: &Path,
    kind: fs::FileType,
) -> Result<GenerationRecord, ProjectError> {
    if kind.is_file() {
        read_record_metadata(folder, path)
    } else {
        Err(ProjectError::RecordInvalid)
    }
}

/// Only approval records are refreshed; a missing unrelated Candidate
/// must not hide a valid approved Revision from the reference selector.
pub(crate) fn approved_entries(
    folder: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<GenerationRecordEntry>, ProjectError> {
    approved_entries_with_media(folder, cancellation, RecordMedia::Required)
        .map(|(_, entries)| entries)
}

fn approved_entries_with_media<'a>(
    folder: &'a Path,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(RecordLookup<'a>, Vec<GenerationRecordEntry>), ProjectError> {
    let mut parsed = Vec::new();
    let mut approved = Vec::new();
    for (path, kind) in record_entries_cancellable(folder, Some(cancellation))? {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        let published_revision = is_revision_record(&path);
        let record = match read_entry_metadata(folder, &path, kind) {
            Ok(record) => Rc::new(record),
            // An unreadable record elsewhere is not approval evidence. A lost
            // approval that was already seen is caught by KnownApprovals.
            Err(_) if !published_revision => continue,
            Err(error) => return Err(error),
        };
        if published_revision || record.asset_id.is_some() || record.revision_id.is_some() {
            if approved_revision(&record).is_none() {
                return Err(ProjectError::RecordInvalid);
            }
            approved.push(Rc::clone(&record));
        }
        parsed.push((path, record));
    }
    let records = RecordLookup::from_records(folder, parsed);
    let mut entries = Vec::with_capacity(approved.len());
    for record in approved {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        validate_record_with_media(&records, &record, cancellation, media)?;
        entries.push(records.project_entry(&record));
    }
    entries.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    Ok((records, entries))
}

pub(crate) struct VfxArtifact {
    pub(crate) intent: VfxIntent,
    /// What the user asked for.
    pub(crate) title: String,
    /// Side of one frame.
    pub(crate) size: u32,
    pub(crate) candidate: Candidate,
}

/// None when the result was not asked for as an effect.
pub(crate) fn vfx_artifact(
    project: &OwnedProject,
    job_id: Uuid,
    result_id: Uuid,
) -> Result<Option<VfxArtifact>, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let record = records.index(Some(&project.cancellation))?.get(result_id)?;
    let Some((ai, intent)) = record
        .generation
        .as_ref()
        .and_then(|ai| Some((ai, ai.vfx()?)))
    else {
        return Ok(None);
    };
    let size = record.target_size.ok_or(ProjectError::RecordInvalid)?;
    if ai.job_id != job_id || record.asset_id.is_some() {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(Some(VfxArtifact {
        intent,
        title: ai.prompt.clone(),
        size: size.width,
        candidate: result_metadata(&record),
    }))
}

pub(crate) struct MotionArtifact {
    pub(crate) motion: crate::animations::Motion,
    /// The clip's name, or what the user asked for.
    pub(crate) title: String,
    pub(crate) completed: bool,
    /// The side of one pose.
    pub(crate) size: u32,
    pub(crate) reference: RevisionReference,
    pub(crate) direction: Option<ArtDirection>,
    pub(crate) candidate: Candidate,
}

pub(crate) fn motion_artifact(
    project: &OwnedProject,
    job_id: Uuid,
    result_id: Uuid,
) -> Result<MotionArtifact, ProjectError> {
    let records = RecordLookup::disk(&project.project.folder);
    let record = records.index(Some(&project.cancellation))?.get(result_id)?;
    let ai = record
        .generation
        .as_ref()
        .ok_or(ProjectError::RecordInvalid)?;
    let motion: crate::animations::Motion = serde_json::from_value(
        ai.requested_settings
            .get("motion")
            .ok_or(ProjectError::RecordInvalid)?
            .clone(),
    )
    .map_err(record_error)?;
    let size = crate::animations::Motion::cell_of(record.target_size)
        .ok_or(ProjectError::RecordInvalid)?;
    if ai.job_id != job_id
        || record.asset_id.is_some()
        || record.source_path != record.image_path
        || record.source_sha256 != record.sha256
    {
        return Err(ProjectError::RecordInvalid);
    }
    let reference = if motion.reskin().is_some() {
        ai.reskin_references()
            .ok_or(ProjectError::RecordInvalid)?
            .character
    } else {
        let reference = match (ai.references.as_slice(), motion.step()) {
            ([reference], None) => reference,
            ([reference, step], Some(frame))
                if step.role == ReferencePurpose::Pose.role()
                    && step.revision_id == Some(frame.revision_id) =>
            {
                reference
            }
            _ => return Err(ProjectError::RecordInvalid),
        };
        if !matches!(reference.role.as_str(), "character" | "reference") {
            return Err(ProjectError::RecordInvalid);
        }
        RevisionReference {
            asset_id: reference.asset_id.ok_or(ProjectError::RecordInvalid)?,
            revision_id: reference.revision_id.ok_or(ProjectError::RecordInvalid)?,
            source_id: reference.source_id,
            sha256: reference.sha256.clone(),
        }
    };
    let palette = match ai.requested_settings.get("palette") {
        Some(value) if !value.is_null() => Some(
            ai.requested_palette()
                .filter(|palette| {
                    !palette.id.is_nil()
                        && crate::styles::validate_palette(&palette.name, &palette.colors).is_ok()
                })
                .ok_or(ProjectError::RecordInvalid)?,
        ),
        _ => None,
    };
    if ai
        .requested_settings
        .get("styleProfile")
        .is_some_and(|value| {
            !value.is_null()
                && (motion.reskin().is_none()
                    || !StyleProfile::deserialize(value).is_ok_and(|profile| {
                        profile.valid()
                            && profile.art_type == ArtType::PixelArt
                            && profile.palette_id.is_none_or(|id| {
                                palette.as_ref().is_some_and(|palette| palette.id == id)
                            })
                    }))
        })
        || ai
            .requested_settings
            .get("paletteLock")
            .is_some_and(|value| value.as_bool() != Some(false))
    {
        return Err(ProjectError::RecordInvalid);
    }
    validate_record_lineage(
        &records,
        &record,
        &project.cancellation,
        RecordMedia::Required,
    )?;
    let title = motion
        .clip_options()
        .map_or_else(|| ai.prompt.clone(), |options| options.name.clone());
    Ok(MotionArtifact {
        motion,
        title,
        completed: ai.terminal_outcome()? == Some(TerminalOutcome::Completed),
        size,
        reference,
        direction: palette.map(|palette| ArtDirection {
            profile: None,
            palette: Some(palette),
            palette_lock: false,
        }),
        candidate: result_metadata(&record),
    })
}

impl AiGeneration {
    fn completed_motion(&self) -> Option<crate::animations::Motion> {
        (self.terminal_outcome().ok().flatten() == Some(TerminalOutcome::Completed))
            .then_some(())?;
        serde_json::from_value(self.requested_settings.get("motion")?.clone()).ok()
    }

    fn ui_kit(&self) -> Option<crate::ui_kits::UiKitIntent> {
        let intent = crate::ui_kits::UiKitIntent::deserialize(
            self.requested_settings.get(crate::ui_kits::INTENT)?,
        )
        .ok()?;
        let reference = if intent.piece.uses_ready() {
            self.references.first()?.revision_id
        } else {
            None
        };
        intent.admits(reference).then_some(intent)
    }
}

/// The entry with the Asset's current name. The approval record keeps the
/// name it was approved with.
fn named_entry(folder: &Path, record: &GenerationRecord) -> GenerationRecordEntry {
    let mut entry = record_entry(record);
    if let Some(revision) = &entry.approved_revision
        && let Some(name) = super::library_notes::changed_asset_name(folder, revision.asset_id)
    {
        entry.asset_name = Some(name);
    }
    entry
}

fn record_entry(record: &GenerationRecord) -> GenerationRecordEntry {
    let revision = approved_revision(record);
    GenerationRecordEntry {
        ui_kit: record.generation.as_ref().and_then(AiGeneration::ui_kit),
        view: views::saved_view(record),
        revision_result: revision.as_ref().map(|_| result_metadata(record)),
        active_revision: None,
        correction_parent: record.correction_parent.clone(),
        asset_name: revision.as_ref().and(record.asset_name.clone()),
        tileset: revision.is_some() && tilesets::is_tileset_step(record),
        approved_revision: revision,
        approved_candidate_result_id: approved_candidate_result_id(record),
        result_id: record.result_id,
        clip: record.generation.as_ref().and_then(|ai| {
            let motion = ai.completed_motion()?;
            let options = motion.clip_options().filter(|options| options.valid());
            (record.asset_id.is_none()
                && matches!(
                    &motion,
                    crate::animations::Motion::Walk
                        | crate::animations::Motion::Custom
                        | crate::animations::Motion::Clip(_)
                ))
            .then(|| crate::animations::SavedClip {
                job_id: ai.job_id,
                title: options.map_or_else(|| ai.prompt.clone(), |options| options.name.clone()),
                reference_revision_id: ai
                    .references
                    .first()
                    .and_then(|reference| reference.revision_id),
                frames: options.map(|options| options.frames),
                plays: options.map(|options| options.plays),
            })
        }),
        source_id: record.source_id,
        record_path: record.image_path.with_extension("generation.json"),
        image_path: record.image_path.clone(),
    }
}

/// What the last local step did, for titles and the list of earlier steps.
fn candidate_operation(record: &GenerationRecord) -> Option<CandidateOperation> {
    let local = record.local.as_ref()?;
    match local_operation(record) {
        LocalOperation::Grid => Some(CandidateOperation::PixelGrid),
        LocalOperation::Scale => Some(CandidateOperation::IntegerScale),
        LocalOperation::ScaleRemoved => Some(CandidateOperation::ScaleRemoved),
        LocalOperation::HdResize => Some(CandidateOperation::HdResize),
        LocalOperation::Cleanup => Some(CandidateOperation::Cleanup),
        LocalOperation::Background => Some(
            if BackgroundRecipe::from_record(local).is_some_and(|recipe| recipe.threshold.is_some())
            {
                CandidateOperation::AlphaThreshold
            } else {
                CandidateOperation::Background
            },
        ),
        LocalOperation::Palette => Some(CandidateOperation::Palette),
        LocalOperation::Tileset => None,
        LocalOperation::Other => {
            ColorVariantRecipe::is_operation(local).then_some(CandidateOperation::ColorVariant)
        }
    }
}

fn local_operation(record: &GenerationRecord) -> LocalOperation {
    match record.local.as_ref() {
        Some(local) if HdResizeRecipe::is_operation(local) => LocalOperation::HdResize,
        Some(local) if CleanupRecipe::is_operation(local) => LocalOperation::Cleanup,
        Some(local) if IntegerScaleRecipe::is_operation(local) => LocalOperation::Scale,
        Some(local) if ScaleRemovalRecipe::is_operation(local) => LocalOperation::ScaleRemoved,
        Some(local) if PixelGridRecipe::is_operation(local) => LocalOperation::Grid,
        Some(local) if BackgroundRecipe::is_operation(local) => LocalOperation::Background,
        Some(local) if TilesetRecipe::is_operation(local) => LocalOperation::Tileset,
        Some(local)
            if PaletteLockRecipe::is_operation(local)
                || PaletteRemapRecipe::is_operation(local) =>
        {
            LocalOperation::Palette
        }
        _ => LocalOperation::Other,
    }
}

fn local_input(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<LocalInput, ProjectError> {
    if matches!(local_operation(record), LocalOperation::Other) {
        return Ok(LocalInput(vec![local_input_step(record)]));
    }
    let lineage = records.walk(record.result_id, cancellation)?;
    for step in lineage.iter().skip(1) {
        validate_scale_lineage(records, step, cancellation, RecordMedia::SavedMetadata)?;
    }
    Ok(LocalInput(
        lineage
            .iter()
            .map(|record| local_input_step(record))
            .collect(),
    ))
}

fn local_input_step(record: &GenerationRecord) -> LocalInputStep {
    LocalInputStep {
        operation: local_operation(record),
        revision: approved_revision(record),
        edit_source: record
            .generation
            .as_ref()
            .and_then(AiGeneration::edit_source),
    }
}

/// A verified portable Candidate record. Approval policy is owned by assets;
/// storage exposes the record's evidence and publishes immutable revisions.
pub(crate) struct ApprovalCandidate {
    record: Rc<GenerationRecord>,
}

impl ApprovalCandidate {
    pub(crate) fn local_input(
        &self,
        records: &RecordLookup<'_>,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<LocalInput, ProjectError> {
        local_input(records, &self.record, cancellation)
    }
    pub(crate) fn references_revision(&self, parent: &RevisionReference) -> bool {
        self.record
            .generation
            .as_ref()
            .is_some_and(|ai| ai.references.contains(&Reference::sent(parent, false)))
    }
    pub(crate) fn ui_kit(&self) -> Option<crate::ui_kits::UiKitIntent> {
        self.record
            .generation
            .as_ref()
            .and_then(AiGeneration::ui_kit)
    }
    pub(crate) fn identity(&self) -> Candidate {
        result_metadata(&self.record)
    }
    pub(crate) fn source(&self) -> (&Path, &str) {
        (&self.record.source_path, &self.record.source_sha256)
    }
    pub(crate) fn approved(&self) -> bool {
        self.record.asset_id.is_some()
    }
    pub(crate) fn is_tileset(
        &self,
        records: &RecordLookup<'_>,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<bool, ProjectError> {
        tilesets::is_unapproved_tileset(records, &self.record, cancellation)
    }
    /// Only the answer itself. An edited copy is an ordinary picture.
    pub(crate) fn is_view_answer(&self) -> bool {
        self.record
            .generation
            .as_ref()
            .is_some_and(AiGeneration::is_view)
    }
    pub(crate) fn preparation(&self) -> Option<Preparation> {
        self.record
            .generation
            .as_ref()
            .and_then(|ai| ai.preparation)
    }
}

fn preparation_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<PreparationLineage, ProjectError> {
    if cancellation.is_cancelled() {
        return Err(ProjectError::RecordInvalid);
    }
    let Some(recipe) = record
        .local
        .as_ref()
        .and_then(BackgroundRecipe::from_record)
    else {
        return Ok(PreparationLineage::Direct {
            art_type: record.unsized_art_type(),
            imported: record.is_import(),
        });
    };
    let parent = records.get(recipe.input_result_id)?;
    Ok(PreparationLineage::Background {
        input: records
            .walk(parent.result_id, cancellation)?
            .iter()
            .map(|record| lineage_step(record))
            .collect(),
    })
}

/// A pixel-art import needs a Grid step at its chosen sprite size.
fn pending_import_target(lineage: &[Rc<GenerationRecord>]) -> Option<TargetSize> {
    let origin = lineage.last()?;
    let target = origin.target_size.filter(|_| origin.is_import())?;
    if (origin.width, origin.height) == (target.width, target.height)
        || lineage.iter().any(|step| step.asset_id.is_some())
    {
        return None;
    }
    let settled = if origin.art_type() == Some(ArtType::Hd) {
        lineage.iter().any(|step| leaves_hd(step))
            || lineage
                .first()
                .is_some_and(|step| (step.width, step.height) == (target.width, target.height))
    } else {
        lineage.iter().any(|step| {
            matches!(local_operation(step), LocalOperation::Grid)
                && (step.width, step.height) == (target.width, target.height)
        })
    };
    (!settled).then_some(target)
}

/// Why this result cannot be approved as it is. Approval and the interface
/// read the same answer, so a panel never offers what the save would refuse.
pub(crate) fn pending_preparation(
    records: &RecordLookup<'_>,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<PendingPreparation>, ProjectError> {
    let record = records.get(result_id)?;
    if record.asset_id.is_some() {
        return Ok(None);
    }
    let lineage = records.walk(result_id, cancellation)?;
    let facts = preparation_lineage(records, &record, cancellation)?.facts();
    let import_target = pending_import_target(&lineage);
    if import_target.is_some() || facts.requires_grid(record.width, record.height) {
        return Ok(Some(PendingPreparation {
            target_size: import_target
                .or(facts.threshold_target)
                .or_else(|| lineage.iter().find_map(|step| step.target_size)),
            hd: false,
        }));
    }
    let hd = lineage.last().and_then(|origin| origin.art_type()) == Some(ArtType::Hd);
    Ok(record
        .target_size
        .filter(|target| hd && (target.width, target.height) != (record.width, record.height))
        .filter(|_| !approved_at_current_size(&lineage))
        .map(|target| PendingPreparation {
            target_size: Some(target),
            hd: true,
        }))
}

pub(crate) fn load_approval_candidate(
    records: &RecordLookup<'_>,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<ApprovalCandidate, ProjectError> {
    let record = records.get(result_id)?;
    validate_record_with_media(records, &record, cancellation, RecordMedia::Required)?;
    Ok(ApprovalCandidate { record })
}

pub(crate) struct ApprovalContent {
    record: Rc<GenerationRecord>,
    bytes: Vec<u8>,
    target: Option<TargetSize>,
    local: LocalGeneration,
    correction_parent: Option<RevisionReference>,
    asset_name: Option<String>,
}

pub(crate) fn prepare_approval_content(
    folder: &Path,
    candidate: ApprovalCandidate,
    preview: Option<GridPreview>,
    correction_parent: Option<RevisionReference>,
) -> Result<ApprovalContent, ProjectError> {
    let record = candidate.record;
    if record
        .generation
        .as_ref()
        .is_some_and(|generation| generation.requested_settings.contains_key("motion"))
    {
        return Err(ProjectError::RecordInvalid);
    }
    let (bytes, target, local) = if let Some(preview) = preview {
        (
            preview.target_png,
            Some(preview.metadata.settings.target_size),
            preview
                .metadata
                .settings
                .to_record(&preview.algorithm_version),
        )
    } else {
        let bytes = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
            .map_err(record_error)?;
        if png_hash(&bytes) != record.sha256 {
            return Err(ProjectError::RecordInvalid);
        }
        (
            bytes,
            record.target_size,
            LocalGeneration {
                selection_id: None,
                selection_sha256: None,
                operation: "approveCandidate".into(),
                parameters: BTreeMap::new(),
                local_seed: None,
                algorithm_version: "1".into(),
            },
        )
    };
    Ok(ApprovalContent {
        record,
        bytes,
        target,
        local,
        correction_parent,
        asset_name: None,
    })
}

impl ApprovalContent {
    pub(crate) fn ui_kit(&self, records: &RecordLookup<'_>) -> Option<ui_kits::UiKitIntent> {
        records.ui_kit(&self.record)
    }

    pub(crate) fn with_asset_name(mut self, name: Option<String>) -> Self {
        self.asset_name = name;
        self
    }

    pub(crate) fn correction_parent(&self) -> Option<&RevisionReference> {
        self.correction_parent.as_ref()
    }

    pub(crate) fn candidate_result_id(&self) -> Uuid {
        self.record.result_id
    }

    pub(crate) fn validate_png(&self) -> Result<(), ProjectError> {
        validate_png_stream(&self.bytes)
    }

    pub(crate) fn revision_content(&self) -> RevisionContent {
        RevisionContent {
            sha256: png_hash(&self.bytes),
            local: Some(self.local.clone()),
            correction_parent: self.correction_parent.clone(),
        }
    }
}

/// The pictures picked for the generation a result comes from, with the
/// Source that every step of that result shares.
pub(crate) struct PickedForSource {
    pub(crate) source_id: Uuid,
    pub(crate) references: Option<JobReferences>,
}

pub(crate) fn picked_for_source(
    records: &RecordLookup<'_>,
    result_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<PickedForSource, ProjectError> {
    let lineage = records.walk(result_id, cancellation)?;
    let origin = lineage.last().ok_or(ProjectError::RecordInvalid)?;
    Ok(PickedForSource {
        source_id: origin.source_id,
        references: origin
            .generation
            .as_ref()
            .and_then(AiGeneration::job_references),
    })
}

pub(crate) struct ExistingApproval {
    pub(crate) approval: Approval,
    pub(crate) content: RevisionContent,
}

pub(crate) fn existing_approval(
    records: &RecordLookup<'_>,
    entries: &[GenerationRecordEntry],
    content: &ApprovalContent,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<ExistingApproval>, ProjectError> {
    let mut matches = entries
        .iter()
        .filter(|entry| entry.approved_candidate_result_id == Some(content.record.result_id));
    let Some(entry) = matches.next() else {
        return Ok(None);
    };
    if matches.next().is_some() {
        return Err(ProjectError::RecordInvalid);
    }
    let identity = entry
        .approved_revision
        .as_ref()
        .ok_or(ProjectError::RecordInvalid)?;
    let approved = records.at_path(&records.folder.join(&entry.record_path))?;
    validate_record_with_media(records, &approved, cancellation, RecordMedia::Required)?;
    Ok(Some(ExistingApproval {
        approval: Approval {
            asset_id: identity.asset_id,
            revision_id: identity.revision_id,
            candidate_result_id: content.record.result_id,
            revision: result_metadata(&approved),
        },
        content: RevisionContent {
            sha256: approved.sha256.clone(),
            local: approved.local.clone(),
            correction_parent: approved.correction_parent.clone(),
        },
    }))
}

/// The publishing rename exposes the immutable PNG and its record with
/// both identities at once. No Asset or Revision exists before this point.
pub(crate) fn publish_approved_revision(
    project: &OwnedProject,
    content: ApprovalContent,
    asset_id: Uuid,
    revision_id: Uuid,
    action_id: Option<ActionId>,
) -> Result<Approval, PublishError> {
    let ApprovalContent {
        record,
        bytes,
        target,
        local,
        correction_parent,
        asset_name,
    } = content;
    let expected_hash = png_hash(&bytes);
    let candidate_result_id = record.result_id;
    let (result_id, publication) = match action_id {
        Some(action_id) => (action_id.get(), Publication::Action(project)),
        None => (Uuid::new_v4(), Publication::WhileOpen(project)),
    };
    let revision = publish(
        &project.project.folder,
        result_id,
        result_id,
        &bytes,
        publication,
        ResultSource::Revision(record.source_id),
        |result| {
            if result.sha256 != expected_hash {
                return Err(ProjectError::RecordInvalid);
            }
            Ok(GenerationRecord {
                schema_version: 1,
                result_id,
                source_id: record.source_id,
                source_path: record.source_path.clone(),
                source_sha256: record.source_sha256.clone(),
                asset_id: Some(asset_id),
                revision_id: Some(revision_id),
                correction_parent,
                asset_name,
                linked_sources: record.linked_sources.clone(),
                lineage: vec![candidate_result_id],
                image_path: result.image_path.clone(),
                width: result.width,
                height: result.height,
                has_alpha: result.has_alpha,
                sha256: result.sha256.clone(),
                target_size: target,
                kind: RecordKind::Local,
                generation: None,
                local: Some(local),
                created_at: None,
                art_type: None,
                file_name: None,
            })
        },
    )?;
    Ok(Approval {
        asset_id,
        revision_id,
        candidate_result_id,
        revision,
    })
}

/// New direct approvals preserve the selected Candidate's exact bytes and
/// immutable Source. Its real Generation Attempt (if any) remains on that
/// Candidate record and is never copied with a synthetic terminal outcome.
fn validate_approval_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| local.operation == "approveCandidate")
    else {
        return Ok(());
    };
    let [parent_id] = record.lineage.as_slice() else {
        return Err(ProjectError::RecordInvalid);
    };
    if record.asset_id.is_none()
        || record.revision_id.is_none()
        || *parent_id == record.result_id
        || local.algorithm_version != "1"
        || local.selection_id.is_some()
        || local.selection_sha256.is_some()
        || local.local_seed.is_some()
        || !local.parameters.is_empty()
    {
        return Err(ProjectError::RecordInvalid);
    }
    let parent = records.get(*parent_id)?;
    if parent.asset_id.is_some()
        || parent.source_id != record.source_id
        || parent.source_path != record.source_path
        || parent.source_sha256 != record.source_sha256
        || parent.sha256 != record.sha256
        || parent.width != record.width
        || parent.height != record.height
        || parent.has_alpha != record.has_alpha
        || parent.target_size != record.target_size
    {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

fn color_variant_input_facts(record: &GenerationRecord) -> ColorVariantInputFacts {
    ColorVariantInputFacts {
        approved: approved_revision(record).is_some(),
        imported: record.is_import(),
        operation: local_operation(record),
    }
}

pub(crate) fn color_variant_input(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<(Candidate, DynamicImage), ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = records.get(id)?;
    if !color_variant_input_facts(&record).eligible() {
        return Err(ProjectError::RecordInvalid);
    }
    validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)?;
    let image = decode_background_image(folder, &record)?;
    Ok((result_metadata(&record), image))
}

pub(crate) fn publish_color_variant(
    project: &OwnedProject,
    input: &Candidate,
    bytes: &[u8],
    local: LocalGeneration,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let records = RecordLookup::disk(folder);
    let parent = records.get(input.result_id)?;
    let recipe = ColorVariantRecipe::from_record(&local).ok_or(ProjectError::RecordInvalid)?;
    if !color_variant_input_facts(&parent).eligible()
        || result_metadata(&parent) != *input
        || recipe.input_result_id != input.result_id
        || recipe.input_sha256 != input.sha256
        || (recipe.width, recipe.height) != (input.width, input.height)
    {
        return Err(ProjectError::RecordInvalid.into());
    }
    // Validate the same parent bytes and preserved original before publishing.
    validate_record_with_media(&records, &parent, cancellation, RecordMedia::Required)?;
    let (source, _) = grid_source_for_record(folder, &parent)?;
    if cancellation.is_cancelled() {
        return Err(ProjectError::RecordInvalid.into());
    }
    drop(records);
    publish_derived_result(
        project,
        &source,
        input.result_id,
        bytes,
        local,
        parent.target_size,
        action_id,
    )
}

fn validate_color_variant_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| ColorVariantRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = ColorVariantRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(record.result_id, cancellation)?;
    let parent = lineage.get(1).ok_or(ProjectError::RecordInvalid)?;
    if !color_variant_input_facts(parent).eligible()
        || parent.result_id != recipe.input_result_id
        || parent.sha256 != recipe.input_sha256
        || parent.target_size != record.target_size
        || (parent.width, parent.height) != (record.width, record.height)
    {
        return Err(ProjectError::RecordInvalid);
    }
    media.verify_png(
        records.folder,
        &parent.image_path,
        &parent.sha256,
        Some((parent.width, parent.height, parent.has_alpha)),
        cancellation,
    )
}

pub(crate) fn list_color_variants(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<Candidate>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let mut results = Vec::new();
    for (path, kind) in record_entries_cancellable(folder, Some(cancellation))? {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        if !kind.is_file() {
            continue;
        }
        let record = match read_record_metadata(folder, &path) {
            Ok(record) => record,
            Err(error) => {
                tracing::warn!(%error, "Skipped an unreadable Generation Record");
                continue;
            }
        };
        let Some(recipe) = record
            .local
            .as_ref()
            .and_then(ColorVariantRecipe::from_record)
        else {
            continue;
        };
        if recipe.input_result_id != id {
            continue;
        }
        if let Err(error) =
            validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)
        {
            if cancellation.is_cancelled() {
                return Err(error);
            }
            tracing::warn!(%error, result_id = %record.result_id, "Skipped an unreadable color variant");
            continue;
        }
        results.push((record.created_at, path, result_metadata(&record)));
    }
    Ok(newest_first(results))
}

pub(crate) fn color_variant_saved_png(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<u8>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let record = local_record_by_id(&records, id, ColorVariantRecipe::is_operation)?;
    validate_record_with_media(&records, &record, cancellation, RecordMedia::Required)?;
    // Use the recorded original bytes, not a replay of the recipe.
    let bytes = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    if png_hash(&bytes) != record.sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(bytes)
}

/// Local pixel edits consume the current verified image at its saved dimensions.
/// None means the image still needs its target size.
pub(crate) fn prepared_edit_input(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Option<(Candidate, Vec<u8>)>, ProjectError> {
    let records = RecordLookup::disk(folder);
    let candidate = load_approval_candidate(&records, id, cancellation)?;
    if !prepared_edit_eligible(&records, &candidate.record, cancellation)? {
        return Ok(None);
    }
    let identity = candidate.identity();
    let bytes = read_bounded(&project_file(folder, &identity.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;
    if png_hash(&bytes) != identity.sha256 {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(Some((identity, bytes)))
}

fn prepared_edit_eligible(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<bool, ProjectError> {
    Ok(CleanupInputFacts {
        approved: approved_revision(record).is_some(),
        incomplete_preparation: record
            .generation
            .as_ref()
            .and_then(|ai| ai.preparation)
            .is_some_and(Preparation::incomplete),
        preparation: preparation_lineage(records, record, cancellation)?.facts(),
        width: record.width,
        height: record.height,
    }
    .eligible())
}

pub(crate) fn publish_cleanup(
    project: &OwnedProject,
    input: &Candidate,
    bytes: &[u8],
    local: LocalGeneration,
    action_id: ActionId,
) -> Result<Candidate, PublishError> {
    let folder = &project.project.folder;
    let cancellation = &project.cancellation;
    let records = RecordLookup::disk(folder);
    let parent = load_approval_candidate(&records, input.result_id, cancellation)?;
    let recipe = CleanupRecipe::from_record(&local).ok_or(ProjectError::RecordInvalid)?;
    if parent.identity() != *input
        || !prepared_edit_eligible(&records, &parent.record, cancellation)?
        || recipe.input_result_id != input.result_id
        || recipe.input_sha256 != input.sha256
        || !recipe.valid_for(input.width, input.height)
    {
        return Err(ProjectError::RecordInvalid.into());
    }
    let (source, _) = grid_source_for_record(folder, &parent.record)?;
    drop(records);
    publish_derived_result(
        project,
        &source,
        input.result_id,
        bytes,
        local,
        parent.record.target_size,
        action_id,
    )
}

fn validate_cleanup_lineage(
    records: &RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    let Some(local) = record
        .local
        .as_ref()
        .filter(|local| CleanupRecipe::is_operation(local))
    else {
        return Ok(());
    };
    let recipe = CleanupRecipe::from_record(local).ok_or(ProjectError::RecordInvalid)?;
    let lineage = records.walk(record.result_id, cancellation)?;
    let parent = lineage.get(1).ok_or(ProjectError::RecordInvalid)?;
    if !prepared_edit_eligible(records, parent, cancellation)?
        || parent.result_id != recipe.input_result_id
        || parent.sha256 != recipe.input_sha256
        || parent.target_size != record.target_size
        || (parent.width, parent.height) != (record.width, record.height)
    {
        return Err(ProjectError::RecordInvalid);
    }
    media.verify_png(
        records.folder,
        &parent.image_path,
        &parent.sha256,
        Some((parent.width, parent.height, parent.has_alpha)),
        cancellation,
    )
}

pub(crate) fn list_cleanup_results(
    folder: &Path,
    id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<Candidate>, ProjectError> {
    let mut results = Vec::new();
    for (path, kind) in record_entries_cancellable(folder, Some(cancellation))? {
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        if !kind.is_file() {
            continue;
        }
        let Ok(record) = read_record_metadata(folder, &path) else {
            continue;
        };
        let Some(recipe) = record.local.as_ref().and_then(CleanupRecipe::from_record) else {
            continue;
        };
        if recipe.input_result_id == id {
            let record = read_record_cancellable(folder, &path, cancellation)?;
            results.push((record.created_at, path, result_metadata(&record)));
        }
    }
    Ok(newest_first(results))
}

#[cfg(all(test, unix))]
mod publication_tests {
    use super::*;
    use crate::projects::Projects;

    #[test]
    fn closing_project_during_staging_does_not_publish_a_candidate() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("art");
        fs::create_dir(&folder).unwrap();
        let mut projects = Projects::default();
        projects.create(&folder, "Cancelled publication").unwrap();
        let owner = projects.lease().unwrap();
        let id = Uuid::new_v4();
        let png = include_bytes!("../../../tests/fixtures/palette-lock.png");
        let result = publish_result(
            &folder,
            id,
            id,
            png,
            Publication::WhileOpen(&owner),
            ResultSource::Original,
            |candidate| {
                // Real staging and PNG validation are done. Close before the
                // record is returned to the atomic publisher, without timing races.
                projects.close();
                Ok(GenerationRecord {
                    schema_version: 1,
                    result_id: candidate.result_id,
                    source_id: candidate.source_id,
                    source_path: candidate.image_path.clone(),
                    source_sha256: candidate.sha256.clone(),
                    asset_id: None,
                    revision_id: None,
                    correction_parent: None,
                    asset_name: None,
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
                    created_at: None,
                    art_type: None,
                    file_name: None,
                })
            },
        );
        assert!(result.is_err());
        assert!(!folder.join("assets").join(id.to_string()).exists());
        assert!(fs::read_dir(&folder).unwrap().all(|entry| {
            !entry
                .unwrap()
                .file_name()
                .to_string_lossy()
                .ends_with(".tmp")
        }));
        drop(owner);
        assert!(
            projects
                .open(&folder)
                .unwrap()
                .generation_records
                .is_empty()
        );
    }
}

pub(crate) struct ExportRevision {
    pub(crate) revision: RevisionReference,
    pub(crate) asset_name: Option<String>,
    pub(crate) source_size: crate::exports::ExportDimensions,
    pub(crate) target_size: Option<crate::exports::ExportDimensions>,
    pub(crate) approved_size: crate::exports::ExportDimensions,
    pub(crate) bytes: Vec<u8>,
    pub(crate) image_path: PathBuf,
    pub(crate) palette: Option<Palette>,
    pub(crate) scale: Option<(u32, DynamicImage)>,
    pub(crate) hd: bool,
    pub(crate) hd_resize: Option<HdResizeRecipe>,
}

pub(crate) fn staged_export_source(folder: &Path, relative: &Path) -> io::Result<Vec<u8>> {
    let record_path = checked_project_file(folder, &relative.with_extension("generation.json"))?;
    let record = read_record_metadata(folder, &record_path).map_err(io::Error::other)?;
    if record.image_path != relative || approved_revision(&record).is_none() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let bytes = read_bounded(&checked_project_file(folder, relative)?, MAX_PNG_BYTES)?;
    if png_hash(&bytes) != record.sha256 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(bytes)
}

/// Supply verified immutable Revision data and the effective recipes used to
/// prepare it. Export checks the delivery bytes against this saved evidence.
pub(crate) fn export_revision(
    project: &Project,
    revision_id: Uuid,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<ExportRevision, ProjectError> {
    use crate::exports::ExportDimensions;

    let (records, record, revision) =
        reference_record(project, revision_id, cancellation, RecordMedia::Required)?;
    let folder = &project.folder;
    let (source, _) = grid_source_for_record(folder, &record)?;
    let bytes = read_bounded(&project_file(folder, &record.image_path)?, MAX_PNG_BYTES)
        .map_err(record_error)?;

    let lineage = records.walk(record.result_id, cancellation)?;
    let mut steps = lineage.iter().peekable();
    // Direct Approval copies the Candidate bytes unchanged. Older records or
    // an Approval that prepared a grid carry the effective recipe themselves.
    if record
        .local
        .as_ref()
        .is_some_and(|local| local.operation == "approveCandidate")
    {
        steps.next();
    }
    let scale = steps
        .peek()
        .and_then(|step| step.local.as_ref())
        .and_then(IntegerScaleRecipe::from_record)
        .map(|scale| {
            let (_, input) = scale_candidate(&records, scale.input_result_id, cancellation)?;
            Ok((scale.factor, input))
        })
        .transpose()?;
    let delivery = hd_delivery(&lineage)?;
    let hd_resize = delivery.and_then(|delivery| delivery.resize);
    if hd_resize.is_some() {
        let step = lineage
            .iter()
            .find(|step| {
                step.local
                    .as_ref()
                    .is_some_and(HdResizeRecipe::is_operation)
            })
            .ok_or(ProjectError::RecordInvalid)?;
        validate_hd_resize_lineage(&records, step, cancellation, RecordMedia::Required)?;
    }
    let palette = effective_palette_lock(steps.map(Rc::as_ref));

    Ok(ExportRevision {
        asset_name: super::library_notes::changed_asset_name(folder, revision.asset_id)
            .or_else(|| record.asset_name.clone()),
        revision,
        source_size: ExportDimensions {
            width: source.width,
            height: source.height,
        },
        target_size: delivery
            .map(|delivery| delivery.target_size)
            .or(record.target_size)
            .map(|target| ExportDimensions {
                width: target.width,
                height: target.height,
            }),
        approved_size: ExportDimensions {
            width: record.width,
            height: record.height,
        },
        bytes,
        image_path: record.image_path.clone(),
        palette,
        scale,
        hd: delivery.is_some(),
        hd_resize,
    })
}

fn leaves_hd(record: &GenerationRecord) -> bool {
    matches!(
        local_operation(record),
        LocalOperation::Grid | LocalOperation::Scale | LocalOperation::ScaleRemoved
    )
}

/// HD rules cover an HD origin or a prepared HD delivery, until the user opts
/// into a pixel grid. The lineage starts with the selected result.
fn hd_delivery(lineage: &[Rc<GenerationRecord>]) -> Result<Option<RecordHdDelivery>, ProjectError> {
    let (Some(selected), Some(origin)) = (lineage.first(), lineage.last()) else {
        return Err(ProjectError::RecordInvalid);
    };
    if lineage.iter().any(|record| leaves_hd(record)) {
        return Ok(None);
    }
    let resize = lineage
        .iter()
        .filter_map(|step| step.local.as_ref())
        .find(|local| HdResizeRecipe::is_operation(local))
        .map(|local| HdResizeRecipe::from_record(local).ok_or(ProjectError::RecordInvalid))
        .transpose()?;
    if resize.is_none() && origin.art_type() != Some(ArtType::Hd) {
        return Ok(None);
    }
    let source_size = resize.map_or(
        TargetSize {
            width: origin.width,
            height: origin.height,
        },
        |recipe| recipe.source_size,
    );
    let selected_size = TargetSize {
        width: selected.width,
        height: selected.height,
    };
    // An approved Revision is delivered at its own size. Older ones can still
    // record a framing-only Target Size that was never applied.
    let target_size = if selected.asset_id.is_some() {
        selected_size
    } else {
        selected.target_size.unwrap_or(source_size)
    };
    Ok(Some(RecordHdDelivery {
        source_size,
        target_size,
        resize,
    }))
}

/// Whether an approved Revision behind this result already has its size, which
/// makes an inherited Target Size historical rather than pending.
fn approved_at_current_size(lineage: &[Rc<GenerationRecord>]) -> bool {
    let Some(selected) = lineage.first() else {
        return false;
    };
    lineage.iter().skip(1).any(|step| {
        step.asset_id.is_some() && (step.width, step.height) == (selected.width, selected.height)
    })
}

fn retains_colors(step: &GenerationRecord) -> bool {
    step.local.as_ref().is_some_and(|local| {
        IntegerScaleRecipe::is_operation(local)
            || ScaleRemovalRecipe::is_operation(local)
            || HdResizeRecipe::is_operation(local)
            || CleanupRecipe::is_operation(local)
            || BackgroundRecipe::is_operation(local)
            || local.operation == "approveCandidate"
    })
}

/// The palette behind the colors of a result: its lock, or the remap that gave
/// it its colors.
fn character_palette(lineage: &[Rc<GenerationRecord>]) -> Option<Palette> {
    effective_palette_lock(lineage.iter().map(Rc::as_ref)).or_else(|| {
        let step = lineage.iter().find(|step| !retains_colors(step))?;
        PaletteRemapRecipe::from_record(step.local.as_ref()?).map(|remap| remap.palette)
    })
}

/// Walk through operations that retain a lock. The first other operation
/// determines the constraint, including an explicitly unlocked recipe.
fn effective_palette_lock<'a>(
    mut steps: impl Iterator<Item = &'a GenerationRecord>,
) -> Option<Palette> {
    steps.find(|step| !retains_colors(step)).and_then(|step| {
        if let Some(local) = &step.local {
            if let Some(grid) = PixelGridRecipe::from_record(local) {
                return grid.palette;
            }
            if let Some(tileset) = TilesetRecipe::from_record(local) {
                return tileset.palette;
            }
            return PaletteLockRecipe::from_record(local).and_then(|lock| lock.palette);
        }
        step.generation
            .as_ref()
            .and_then(AiGeneration::locked_palette)
    })
}

#[cfg(test)]
mod record_path_tests {
    use super::*;

    const SAVED_RECORD: &str = include_str!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/fixtures/populated-project/assets/knight/candidate.generation.json"
    ));

    #[test]
    fn serializes_generation_record_paths_from_components() {
        let mut record: GenerationRecord = serde_json::from_str(SAVED_RECORD).unwrap();
        record.source_path = PathBuf::from("assets//").join("knight").join("source.png");
        record.image_path = PathBuf::from("assets").join("knight").join("candidate.png");

        let json = serde_json::to_value(&record).unwrap();
        assert_eq!(json["sourcePath"], "assets/knight/source.png");
        assert_eq!(json["imagePath"], "assets/knight/candidate.png");

        let restored: GenerationRecord = serde_json::from_value(json).unwrap();
        assert_eq!(restored.source_path, record.source_path);
        assert_eq!(restored.image_path, record.image_path);
    }

    #[test]
    fn rejects_invalid_stored_generation_record_paths() {
        for field in ["sourcePath", "imagePath"] {
            for invalid in [
                r"assets\knight\source.png",
                "assets/../source.png",
                "/assets/knight/source.png",
                "C:/assets/knight/source.png",
                "assets/C:source.png",
            ] {
                let mut json: serde_json::Value = serde_json::from_str(SAVED_RECORD).unwrap();
                json[field] = serde_json::json!(invalid);
                assert!(
                    serde_json::from_value::<GenerationRecord>(json).is_err(),
                    "accepted {field} = {invalid:?}"
                );
            }
        }
    }

    #[test]
    fn serializes_preserved_path_in_the_background_recipe() {
        let record: GenerationRecord = serde_json::from_str(SAVED_RECORD).unwrap();
        let recipe = BackgroundRecipe {
            input_result_id: record.result_id,
            method: crate::editing::BackgroundMethod::Auto,
            profile: crate::editing::AlphaProfile::SingleObject,
            preserved_path: PathBuf::from("assets//")
                .join("knight")
                .join("pre-threshold.png"),
            preserved_sha256: record.source_sha256,
            threshold: None,
        };

        let local = recipe.to_record();
        assert_eq!(
            local.parameters["preservedPath"],
            "assets/knight/pre-threshold.png"
        );
        assert_eq!(BackgroundRecipe::from_record(&local), Some(recipe));
    }
}
