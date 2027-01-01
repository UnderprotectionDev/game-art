mod export_receipts;
pub(crate) use export_receipts::{
    ExportReceiptScan, ExportReceipts, ExportRecord, ExportStaging, PublicationIdentity,
};

mod leftovers;
pub(crate) use leftovers::clean as clean_leftovers;

mod asset_tags;
pub(crate) mod characters;
pub(crate) use asset_tags::{FirstApprovalTags, read_asset_tags, save_asset_tags};

mod clip_edits;
pub(crate) use clip_edits::{ClipWriteError, clear_clip_edit, read_clip_edit, save_clip_edit};
mod sprite_sheets;
pub(crate) use sprite_sheets::{sprite_sheet_path, write_sprite_sheet};

mod clip_revisions;
pub(crate) use clip_revisions::{
    ClipRevision, SavedPicture, UnreadableRevision, publish_clip_revision, read_clip_names,
    read_clip_revisions, read_revision_pictures,
};

mod clip_matches;
pub(crate) use clip_matches::{
    ClipMatchRecipe, ClipMatchRecord, ClipMaterialRecipe, publish_clip_match, read_clip_match,
    read_clip_matches, read_match_pictures,
};

mod vfx_candidates;
pub(crate) use vfx_candidates::{
    SavedVfx, SavedVfxEdit, VfxCandidateRecord, publish_vfx_candidate, read_vfx_candidate,
    read_vfx_candidates, saved_frames,
};

mod clip_review;
pub(crate) use clip_review::{read_clip_review, save_clip_review};

mod library_notes;
pub(crate) use library_notes::{
    save_asset_name, save_set_aside, save_view_rejection, set_aside_notes, set_aside_results,
};

mod godot_target;
pub(crate) use godot_target::{get_chosen_godot_roots, get_godot_root, save_godot_root};

mod godot_deliveries;
pub(crate) use godot_deliveries::{
    GODOT_RECORD_VERSION, GodotCheckedRecord, GodotFileBytes, GodotFileNames, GodotRecord,
    GodotRecordChange, GodotRecordFile, GodotRecordView, RecordOf, keep_godot_file,
    kept_godot_file, read_godot_records, save_godot_record,
};

mod reference_checks;
pub(crate) use reference_checks::{read_reference_checks, save_reference_checks};
mod nine_slice;
pub(crate) use nine_slice::{read_nine_slice, save_nine_slice};

mod reference_sets;
pub(crate) use reference_sets::{
    StoredItem, StoredSet, delete_reference_set, get_reference_set, list_reference_sets,
    save_reference_set,
};

mod style_profile;
pub(crate) use style_profile::{get_style_profile, save_style_profile, validate_profile_budget};

mod palettes;
mod records;
pub(crate) use records::{
    MotionArtifact, PublishError, RecordLookup, all_vfx_result_ids, motion_artifact,
    picked_for_source, publish_scale_removal, scale_removal_input, staged_export_source,
    vfx_result_ids,
};
pub(crate) mod relative_path;
pub(crate) use palettes::{get_palette, list_palettes, save_palette};

use crate::projects::ProjectError;

fn is_storage_full(error: &io::Error) -> bool {
    // ERROR_HANDLE_DISK_FULL, ERROR_DISK_FULL and ERROR_DISK_QUOTA_EXCEEDED.
    (cfg!(windows) && matches!(error.raw_os_error(), Some(39 | 112 | 1295)))
        || matches!(
            error.kind(),
            io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded
        )
}

#[cfg(not(windows))]
pub(crate) fn open_directory(path: &Path) -> io::Result<fs::File> {
    fs::File::open(path)
}

#[cfg(windows)]
pub(crate) fn open_directory(path: &Path) -> io::Result<fs::File> {
    use std::os::windows::fs::OpenOptionsExt;

    const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
    fs::File::options()
        .read(true)
        .write(true)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
        .open(path)
}

pub(crate) fn sync_directory(path: &Path) -> io::Result<()> {
    open_directory(path)?.sync_all()
}

pub(crate) use records::{
    ApprovalContent, CurrentTexture, SourceFile, SourceTextures, StoredTileset, load_tileset,
    publish_terrain, publish_tileset_result, read_source_file, replaced_tileset_ordinal,
    tileset_answer_is_gone, tileset_approval_content, tileset_facts,
};
pub(crate) use records::{
    ApprovedGridStart, GalleryRecordFiles, GalleryRecords, LocalGeneration, MAX_PNG_BYTES,
    MAX_PNG_DECODER_BYTES, MAX_PNG_DIMENSION, MAX_PNG_OUTPUT_BYTES, Quarantine, Recovery,
    StoredBackground, alpha_threshold_source, approved_entries, background_ancestor_image,
    background_ancestor_recipe, background_input_image, background_origin_image,
    bounded_png_decoder, candidate_preview, encode_editor_image, encode_preview, existing_approval,
    finish_candidate, gallery_preview, generation_source_preview, grid_input_bytes,
    grid_result_preview, grid_source_mode, import_png, imported_bytes, imported_source_preview,
    inspect_import_png, list_background_results, list_grid_results, list_imports,
    list_palette_lock_results, list_palette_remap_results, list_scale_results,
    load_approval_candidate, mark_preparation, origin_art_type, png_hash, prepare_approval_content,
    previous_revision, publish_approved_revision, publish_background_result, publish_candidate,
    publish_grid_result, publish_local_result, publish_palette_remap, publish_prepared_candidate,
    publish_scaled_result, publish_threshold_result, read_palette_lock_result,
    read_palette_remap_result, read_png_pixels, read_provider_artifact, read_scale_candidate,
    read_verified_candidate_png, recover, recover_candidate, reference_preview, resolve_grid_guide,
    resolve_picture, resolve_reference, resolve_revision_png, scale_result_preview,
    validate_effective_input, validate_png_stream, verified_candidate_decoder, vfx_artifact,
};
pub(crate) use records::{
    ClipCandidate, StoredCharacter, StoredView, ViewCandidate, ViewSet, clip_candidates,
    load_character, load_view, view_approval_content, view_set,
};
pub(crate) use records::{
    ExportRevision, export_revision, hd_resize_input, hd_resize_preview, library_record,
    library_source_preview, publish_hd_resize,
};
pub(crate) use records::{
    color_variant_input, color_variant_saved_png, list_cleanup_results, list_color_variants,
    prepared_edit_input, publish_cleanup, publish_color_variant,
};
pub(crate) use records::{discard_results, pending_preparation, recover_trash, restore_discarded};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Read, Write},
    path::Path,
};
use uuid::Uuid;

// Per-file bounds also apply to reads when a file grows after metadata was checked.
const MAX_JSON_BYTES: u64 = 8 * 1024 * 1024;

/// Allow for effective settings plus the sent prompt in the same record,
/// reserving space for provider evidence and record formatting.
fn generation_input_fits(
    value: &impl Serialize,
    reserved_input_bytes: u64,
) -> Result<bool, serde_json::Error> {
    let size =
        (serde_json::to_vec_pretty(value)?.len() as u64).saturating_add(reserved_input_bytes);
    Ok(size.saturating_mul(2).saturating_add(1024 * 1024) <= MAX_JSON_BYTES)
}

pub(crate) fn read_bounded(path: &Path, limit: u64) -> io::Result<Vec<u8>> {
    read_file_bounded(&fs::File::open(path)?, limit)
}

pub(crate) fn read_file_bounded(file: &fs::File, limit: u64) -> io::Result<Vec<u8>> {
    let metadata = file.metadata()?;
    if !metadata.is_file() || metadata.len() > limit {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut bytes = Vec::new();
    file.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(bytes)
}

/// Reject unsupported project file versions before strict deserialization.
fn check_schema_version(bytes: &[u8], invalid: ProjectError) -> Result<(), ProjectError> {
    let value: serde_json::Value = serde_json::from_slice(bytes).map_err(|_| invalid)?;
    match value
        .get("schemaVersion")
        .and_then(serde_json::Value::as_u64)
    {
        Some(1) => Ok(()),
        Some(_) => Err(ProjectError::UnsupportedVersion),
        None => Err(invalid),
    }
}

const MANIFEST_NAME: &str = "gameartcraft.json";

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Manifest {
    pub schema_version: u32,
    pub id: Uuid,
    pub name: String,
}

/// Publish a complete manifest without replacing any existing directory entry.
/// A failed write never leaves a partially written manifest at its final path.
pub(crate) fn create(folder: &Path, manifest: &Manifest) -> Result<Recovery, ProjectError> {
    let target = folder.join(MANIFEST_NAME);
    match fs::symlink_metadata(&target) {
        Ok(_) => return Err(ProjectError::ProjectExists),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {}
        Err(_) => return Err(ProjectError::WriteFailed),
    }
    // Create and Open must agree on the same existing Generation Records.
    let recovery = recover(
        folder,
        &std::collections::HashSet::new(),
        &tokio_util::sync::CancellationToken::new(),
    )?;
    publish_manifest(folder, manifest).map_err(|error| {
        if error.kind() == io::ErrorKind::AlreadyExists {
            ProjectError::ProjectExists
        } else {
            ProjectError::WriteFailed
        }
    })?;
    Ok(recovery)
}

fn publish_manifest(folder: &Path, manifest: &Manifest) -> io::Result<()> {
    let target = folder.join(MANIFEST_NAME);
    let bytes = serde_json::to_vec_pretty(manifest)?;
    if bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let staging = folder.join(format!(".gameartcraft-{}.tmp", Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&staging)?;
    let result = (|| {
        file.write_all(&bytes)?;
        file.sync_all()?;
        fs::hard_link(&staging, target)
    })();
    drop(file);
    if let Err(error) = fs::remove_file(&staging) {
        tracing::warn!(kind = ?error.kind(), "Project manifest staging cleanup failed");
    }
    result
}

pub(crate) fn read_manifest(folder: &Path) -> Result<Manifest, ProjectError> {
    let path = folder.join(MANIFEST_NAME);
    let metadata = fs::symlink_metadata(&path).map_err(|error| {
        if error.kind() == io::ErrorKind::NotFound {
            ProjectError::ManifestMissing
        } else {
            ProjectError::ManifestInvalid
        }
    })?;
    if !metadata.is_file() {
        return Err(ProjectError::ManifestInvalid);
    }
    let bytes = read_bounded(&path, MAX_JSON_BYTES).map_err(|_| ProjectError::ManifestInvalid)?;
    check_schema_version(&bytes, ProjectError::ManifestInvalid)?;
    let manifest: Manifest =
        serde_json::from_slice(&bytes).map_err(|_| ProjectError::ManifestInvalid)?;
    if manifest.name.trim().is_empty() || manifest.id.is_nil() {
        return Err(ProjectError::ManifestInvalid);
    }
    Ok(manifest)
}
