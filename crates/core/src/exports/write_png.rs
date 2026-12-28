use super::{ExportDimensions, staging::StagedFile};
use crate::{
    editing::{HdResizeRecipe, inspect_background, verify_membership},
    generation::RevisionReference,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{DynamicImage, ImageBuffer, Pixel};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, Metadata},
    io::{self, Read, Seek, Write},
    path::{Path, PathBuf},
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WritePngInput {
    pub project_id: Uuid,
    pub revision_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PngExportError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Choose a destination for this Revision first")]
    DestinationRequired,
    #[error("Choose a valid file destination")]
    InvalidDestination,
    #[error("Choose a filename ending in .png")]
    InvalidDestinationExtension,
    #[error("The destination folder does not exist")]
    DestinationFolderMissing,
    #[error("Choose a destination outside the project folder")]
    DestinationInsideProject,
    #[error("Permission denied writing to the PNG destination")]
    DestinationPermissionDenied,
    #[error("The destination already exists or changed after confirmation")]
    DestinationChanged,
    #[error("The approved Revision is unavailable")]
    RevisionUnavailable,
    #[error("The approved Revision contains an invalid PNG stream")]
    InvalidRevisionPng,
    #[error("Could not write the PNG")]
    WriteFailed,
    #[error("The destination does not support safe publication of a new PNG")]
    UnsupportedDestination,
    #[error(
        "The receipt could not be saved in the project's png-exports folder, so the PNG was not written"
    )]
    ReceiptUnavailable,
    #[error("No write access to the project's png-exports folder, so the PNG was not written")]
    ReceiptPermissionDenied,
    #[error("The PNG may have been written, but the receipt could not be confirmed")]
    ReceiptUncertain,
    #[error("The written PNG did not decode to the approved Revision")]
    ValidationFailed,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportAlpha {
    pub has_transparent_pixels: bool,
    pub has_partial_alpha: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportValidation {
    pub alpha: ExportAlpha,
    pub block_factor: Option<u32>,
    pub palette_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hd_resize: Option<HdResizeRecipe>,
}

/// The verified write result for one action. The path may be changed later.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WrittenPng {
    pub export_id: Uuid,
    #[serde(with = "time::serde::rfc3339")]
    pub exported_at: time::OffsetDateTime,
    pub revision: RevisionReference,
    pub source_size: ExportDimensions,
    pub target_size: Option<ExportDimensions>,
    pub actual_size: ExportDimensions,
    pub validation: ExportValidation,
    pub path: PathBuf,
    /// The path Godot knows the file by, when this was a Godot delivery.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub res_path: Option<String>,
}

pub(super) struct GodotFile {
    pub(super) res_path: String,
    /// The delivery whose bytes are being replaced, and the time of its file.
    /// Godot 4.8 skips a changed file whose whole-second time is the same.
    pub(super) replaces: Option<(Uuid, SystemTime)>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedPng {
    source_size: ExportDimensions,
    target_size: Option<ExportDimensions>,
    actual_size: ExportDimensions,
    hd: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    hd_resize: Option<HdResizeRecipe>,
    palette: Option<crate::styles::Palette>,
    block_factor: Option<u32>,
}

pub struct PngExport {
    pub(super) project: Arc<OwnedProject>,
    pub(super) revision_id: Uuid,
}

pub fn prepare_png_export(
    projects: &Projects,
    input: WritePngInput,
) -> Result<PngExport, PngExportError> {
    let project = projects
        .lease()
        .filter(|project| project.project.id == input.project_id)
        .ok_or(PngExportError::ProjectRequired)?;
    Ok(PngExport {
        project,
        revision_id: input.revision_id,
    })
}

impl PngExport {
    pub fn preparation(&self) -> Result<PreparedPng, PngExportError> {
        let content = self.revision()?;
        Ok(PreparedPng {
            source_size: content.source_size,
            target_size: content.target_size,
            actual_size: content.approved_size,
            hd: content.hd,
            hd_resize: content.hd_resize,
            palette: content.palette,
            block_factor: content.scale.map(|(factor, _)| factor),
        })
    }

    pub(super) fn revision(&self) -> Result<project_files::ExportRevision, PngExportError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let revision =
            project_files::export_revision(&self.project.project, self.revision_id, token)
                .map_err(|_| {
                    if token.is_cancelled() {
                        PngExportError::ProjectRequired
                    } else {
                        PngExportError::RevisionUnavailable
                    }
                })?;
        ensure_open(token)?;
        Ok(revision)
    }

    pub fn run(
        self,
        path: &Path,
        confirmed_version: Option<&str>,
    ) -> Result<WrittenPng, PngExportError> {
        let result = self.write(path, confirmed_version);
        let project_id = self.project.project.id;
        let revision_id = self.revision_id;
        match &result {
            Ok(written) => {
                tracing::info!(%project_id, %revision_id, export_id = %written.export_id, width = written.actual_size.width, height = written.actual_size.height, "PNG export published")
            }
            Err(error) => tracing::warn!(%project_id, %revision_id, ?error, "PNG export failed"),
        }
        result
    }

    fn write(
        &self,
        path: &Path,
        confirmed_version: Option<&str>,
    ) -> Result<WrittenPng, PngExportError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let folder = &self.project.project.folder;
        let destination = external_destination(path, folder)?;
        check_destination(&destination, confirmed_version)?;
        let content = self.revision()?;
        self.finish_write(content, &destination, confirmed_version, None)
    }

    pub(super) fn finish_write(
        &self,
        content: project_files::ExportRevision,
        destination: &Path,
        confirmed_version: Option<&str>,
        godot: Option<GodotFile>,
    ) -> Result<WrittenPng, PngExportError> {
        let token = &self.project.cancellation;
        let parent = destination
            .parent()
            .ok_or(PngExportError::InvalidDestination)?;
        let export_id = Uuid::new_v4();
        let mut staging = {
            let _gate = self
                .project
                .export_receipts
                .lock()
                .map_err(|_| PngExportError::ReceiptUnavailable)?;
            ensure_open(token)?;
            let store = project_files::ExportReceipts::new(
                &self.project.project.folder,
                self.project.project.id,
            );
            let trace = store
                .stage_trace(export_id, parent, &content.image_path)
                .map_err(receipt_error)?;
            StagedFile::begin(parent, export_id, Some(trace)).map_err(write_error)?
        };
        staging
            .file
            .write_all(&content.bytes)
            .and_then(|_| staging.file.sync_all())
            .map_err(write_error)?;
        let replaces = godot.as_ref().and_then(|file| file.replaces);
        if let Some((_, previous)) = replaces {
            advance_modified(&staging.file, previous).map_err(publication_error)?;
        }
        let metadata = staging.file.metadata().map_err(write_error)?;

        // Windows enforces the staging lock against reads through a second handle.
        staging.file.rewind().map_err(write_error)?;
        let bytes = project_files::read_file_bounded(&staging.file, project_files::MAX_PNG_BYTES)
            .map_err(|error| permission_or(error, PngExportError::ValidationFailed))?;
        let (actual_size, validation) = validate_png(&bytes, &content, token)?;
        let _gate = self
            .project
            .export_receipts
            .lock()
            .map_err(|_| PngExportError::ReceiptUnavailable)?;
        ensure_open(token)?;
        let (records, view) = super::history::recover_receipts(&self.project, Some(export_id))
            .map_err(receipt_error)?;
        // Replacing this file would destroy the evidence for the waiting receipt.
        if view
            .intents
            .iter()
            .any(|intent| intent.record.receipt.path == destination)
        {
            return Err(PngExportError::ReceiptUncertain);
        }
        let sequence = view.next_sequence();
        let receipt = WrittenPng {
            export_id,
            exported_at: time::OffsetDateTime::now_utc(),
            revision: content.revision,
            source_size: content.source_size,
            target_size: content.target_size,
            actual_size,
            validation,
            path: destination.to_path_buf(),
            res_path: godot.map(|file| file.res_path),
        };
        records
            .stage(
                &receipt,
                sequence,
                project_files::PublicationIdentity::of(&metadata),
                replaces.map(|(export_id, _)| export_id),
            )
            .map_err(receipt_error)?;
        let intent = records.intent_path(export_id);
        let publication = self
            .project
            .commit_publication(|| {
                Ok(publish_destination(
                    &staging.path,
                    &metadata,
                    destination,
                    &self.project.project.folder,
                    confirmed_version,
                ))
            })
            .map_err(|_| {
                if token.is_cancelled() {
                    PngExportError::ProjectRequired
                } else {
                    PngExportError::WriteFailed
                }
            })
            .and_then(std::convert::identity);
        if let Err(error) = publication {
            // The destination operation failed. Leave the intent recoverable
            // if cleaning up the Project file itself fails.
            if let Err(cleanup) = records.discard(&intent) {
                tracing::warn!(%export_id, kind = ?cleanup.kind(), "PNG export receipt cleanup failed");
            }
            return Err(error);
        }
        drop(staging);
        project_files::sync_directory(parent)
            .and_then(|_| records.commit(&intent, export_id))
            .map_err(|_| PngExportError::ReceiptUncertain)?;
        Ok(receipt)
    }
}

fn ensure_open(token: &CancellationToken) -> Result<(), PngExportError> {
    if token.is_cancelled() {
        return Err(PngExportError::ProjectRequired);
    }
    Ok(())
}

fn receipt_error(error: io::Error) -> PngExportError {
    match error.kind() {
        io::ErrorKind::PermissionDenied | io::ErrorKind::ReadOnlyFilesystem => {
            PngExportError::ReceiptPermissionDenied
        }
        _ => PngExportError::ReceiptUnavailable,
    }
}

fn write_error(error: io::Error) -> PngExportError {
    permission_or(error, PngExportError::WriteFailed)
}

fn destination_access_error(error: io::Error) -> PngExportError {
    permission_or(error, PngExportError::InvalidDestination)
}

fn permission_or(error: io::Error, fallback: PngExportError) -> PngExportError {
    if error.kind() == io::ErrorKind::PermissionDenied {
        PngExportError::DestinationPermissionDenied
    } else {
        fallback
    }
}

fn folder_access_error(error: io::Error) -> PngExportError {
    match error.kind() {
        io::ErrorKind::NotFound | io::ErrorKind::NotADirectory => {
            PngExportError::DestinationFolderMissing
        }
        _ => destination_access_error(error),
    }
}

pub(super) fn external_folder(path: &Path, project: &Path) -> Result<PathBuf, PngExportError> {
    if !path.is_absolute() {
        return Err(PngExportError::InvalidDestination);
    }
    let folder = path.canonicalize().map_err(folder_access_error)?;
    if folder.starts_with(project) {
        return Err(PngExportError::DestinationInsideProject);
    }
    if !folder.metadata().map_err(folder_access_error)?.is_dir() {
        return Err(PngExportError::DestinationFolderMissing);
    }
    Ok(folder)
}

pub(super) fn external_destination(path: &Path, project: &Path) -> Result<PathBuf, PngExportError> {
    let parent = external_folder(
        path.parent().ok_or(PngExportError::InvalidDestination)?,
        project,
    )?;
    if !path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("png"))
    {
        return Err(PngExportError::InvalidDestinationExtension);
    }
    let chosen = parent.join(path.file_name().ok_or(PngExportError::InvalidDestination)?);
    // Resolve existing filename aliases so receipt identity follows the
    // directory entry on case-insensitive volumes. Never resolve a symlink.
    let destination = match fs::symlink_metadata(&chosen) {
        Ok(metadata) if metadata.is_file() => {
            chosen.canonicalize().map_err(destination_access_error)?
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => chosen,
        Err(error) => return Err(destination_access_error(error)),
        _ => return Err(PngExportError::InvalidDestination),
    };
    if destination.parent() != Some(parent.as_path()) || destination.to_str().is_none() {
        return Err(PngExportError::InvalidDestination);
    }
    Ok(destination)
}

fn publish_destination(
    staged: &Path,
    staged_metadata: &Metadata,
    destination: &Path,
    project: &Path,
    confirmed_version: Option<&str>,
) -> Result<(), PngExportError> {
    if external_destination(destination, project)? != destination {
        return Err(PngExportError::InvalidDestination);
    }
    let current = fs::symlink_metadata(staged).map_err(write_error)?;
    if !current.is_file() || file_version(&current) != file_version(staged_metadata) {
        return Err(PngExportError::ValidationFailed);
    }
    check_destination(destination, confirmed_version)?;
    if confirmed_version.is_some() {
        fs::rename(staged, destination)
    } else {
        publish_new(staged, destination)
    }
    .map_err(publication_error)
}

fn publication_error(error: io::Error) -> PngExportError {
    match error.kind() {
        io::ErrorKind::AlreadyExists => PngExportError::DestinationChanged,
        io::ErrorKind::Unsupported => PngExportError::UnsupportedDestination,
        _ => write_error(error),
    }
}

/// Reads back what the volume stored: FAT keeps times in two-second steps.
pub(super) fn advance_modified(file: &File, previous: SystemTime) -> io::Result<()> {
    let second = |time: SystemTime| {
        time.duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs()
    };
    let previous = second(previous);
    for step in 1..=2 {
        if second(file.metadata()?.modified()?) > previous {
            return Ok(());
        }
        file.set_modified(UNIX_EPOCH + Duration::from_secs(previous + step))?;
        file.sync_all()?;
    }
    if second(file.metadata()?.modified()?) > previous {
        Ok(())
    } else {
        Err(io::ErrorKind::Unsupported.into())
    }
}

pub(super) fn publish_new(staged: &Path, destination: &Path) -> io::Result<()> {
    let Err(error) = fs::hard_link(staged, destination) else {
        return Ok(());
    };
    if error.kind() == io::ErrorKind::AlreadyExists {
        return Err(error);
    }
    #[cfg(target_os = "macos")]
    {
        rename_exclusive(staged, destination)
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err(error)
    }
}

#[cfg(target_os = "macos")]
fn rename_exclusive(staged: &Path, destination: &Path) -> io::Result<()> {
    use std::{
        ffi::{CString, c_char, c_int, c_uint},
        os::unix::ffi::OsStrExt,
    };

    unsafe extern "C" {
        fn renamex_np(from: *const c_char, to: *const c_char, flags: c_uint) -> c_int;
    }
    const RENAME_EXCL: c_uint = 0x0000_0004;
    let staged = CString::new(staged.as_os_str().as_bytes())?;
    let destination = CString::new(destination.as_os_str().as_bytes())?;
    // Both pointers are valid, NUL-terminated strings for the duration of the call.
    if unsafe { renamex_np(staged.as_ptr(), destination.as_ptr(), RENAME_EXCL) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

pub(super) fn check_destination(
    path: &Path,
    confirmed_version: Option<&str>,
) -> Result<(), PngExportError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if !metadata.is_file() => Err(PngExportError::InvalidDestination),
        Ok(metadata)
            if confirmed_version == file_version(&metadata).as_deref()
                && confirmed_version.is_some() =>
        {
            Ok(())
        }
        Ok(_) => Err(PngExportError::DestinationChanged),
        Err(error) if error.kind() == io::ErrorKind::NotFound && confirmed_version.is_none() => {
            Ok(())
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            Err(PngExportError::DestinationChanged)
        }
        Err(error) => Err(destination_access_error(error)),
    }
}

pub(super) fn verified_destination_version(
    path: &Path,
    identity: project_files::PublicationIdentity,
    sha256: &str,
) -> Option<String> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if !project_files::PublicationIdentity::of(&metadata)
        .is_some_and(|current| identity.matches_file(current))
    {
        return None;
    }
    let (version, bytes) = read_unchanged(path, &metadata)?;
    if project_files::png_hash(&bytes) != sha256
        || project_files::bounded_png_decoder(&bytes).is_err()
    {
        return None;
    }
    Some(version)
}

/// The bytes at `path` and the version they belong to, or nothing when the
/// file changes during the read.
pub(super) fn read_unchanged(path: &Path, metadata: &Metadata) -> Option<(String, Vec<u8>)> {
    let size = metadata.len();
    if !metadata.is_file() || size > project_files::MAX_PNG_BYTES {
        return None;
    }
    let version = file_version(metadata)?;
    let file = File::open(path).ok()?;
    let unchanged = || {
        file.metadata()
            .ok()
            .and_then(|current| file_version(&current))
            .as_deref()
            == Some(version.as_str())
    };
    if !unchanged() {
        return None;
    }
    let mut bytes = Vec::new();
    (&file).take(size + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 == size && unchanged()).then_some((version, bytes))
}

// Electron Main captures the same version from lstat before asking to replace.
// Distinguish a replacement entry from a modified version of the same file.
#[cfg(unix)]
fn file_version(metadata: &Metadata) -> Option<String> {
    use std::os::unix::fs::MetadataExt;
    let nanos = |seconds: i64, nanoseconds: i64| {
        i128::from(seconds) * 1_000_000_000 + i128::from(nanoseconds)
    };
    Some(format!(
        "{}:{}:{}:{}:{}",
        metadata.dev(),
        metadata.ino(),
        metadata.len(),
        nanos(metadata.mtime(), metadata.mtime_nsec()),
        nanos(metadata.ctime(), metadata.ctime_nsec())
    ))
}

#[cfg(not(unix))]
fn file_version(metadata: &Metadata) -> Option<String> {
    let modified = metadata
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?;
    Some(format!("{}:{}", metadata.len(), modified.as_nanos()))
}

fn validate_png(
    bytes: &[u8],
    content: &project_files::ExportRevision,
    token: &CancellationToken,
) -> Result<(ExportDimensions, ExportValidation), PngExportError> {
    if project_files::validate_png_stream(bytes).is_err() {
        return Err(if bytes == content.bytes {
            PngExportError::InvalidRevisionPng
        } else {
            PngExportError::ValidationFailed
        });
    }
    let decoder =
        project_files::bounded_png_decoder(bytes).map_err(|_| PngExportError::ValidationFailed)?;
    let image =
        DynamicImage::from_decoder(decoder).map_err(|_| PngExportError::ValidationFailed)?;
    let actual = ExportDimensions {
        width: image.width(),
        height: image.height(),
    };
    if actual != content.approved_size || content.target_size.is_some_and(|target| target != actual)
    {
        return Err(PngExportError::ValidationFailed);
    }
    // An exact match preserves every approved channel, including hidden RGB
    // and the original precision of partial alpha samples.
    if project_files::png_hash(bytes) != content.revision.sha256 {
        return Err(PngExportError::ValidationFailed);
    }
    ensure_open(token)?;
    if let Some(palette) = &content.palette {
        verify_membership(&image, palette, token).map_err(|_| {
            if token.is_cancelled() {
                PngExportError::ProjectRequired
            } else {
                PngExportError::ValidationFailed
            }
        })?;
    }
    if let Some((factor, input)) = &content.scale {
        match (&image, input) {
            (DynamicImage::ImageRgba8(pixels), DynamicImage::ImageRgba8(corrected)) => {
                validate_blocks(pixels, corrected, *factor, token)?;
            }
            (DynamicImage::ImageRgba16(pixels), DynamicImage::ImageRgba16(corrected)) => {
                validate_blocks(pixels, corrected, *factor, token)?;
            }
            _ => return Err(PngExportError::ValidationFailed),
        }
    }
    if content.hd_resize.is_some_and(|resize| {
        (resize.target_size.width, resize.target_size.height) != (actual.width, actual.height)
            || (resize.source_size.width, resize.source_size.height)
                != (content.source_size.width, content.source_size.height)
    }) {
        return Err(PngExportError::ValidationFailed);
    }
    let alpha = inspect_background(&image);
    Ok((
        actual,
        ExportValidation {
            alpha: ExportAlpha {
                has_transparent_pixels: alpha.has_transparency,
                has_partial_alpha: alpha.has_partial_alpha,
            },
            block_factor: content.scale.as_ref().map(|(factor, _)| *factor),
            palette_id: content.palette.as_ref().map(|palette| palette.id),
            hd_resize: content.hd_resize,
        },
    ))
}

fn validate_blocks<P: Pixel + PartialEq>(
    pixels: &ImageBuffer<P, Vec<P::Subpixel>>,
    input: &ImageBuffer<P, Vec<P::Subpixel>>,
    factor: u32,
    token: &CancellationToken,
) -> Result<(), PngExportError> {
    if input.width().checked_mul(factor) != Some(pixels.width())
        || input.height().checked_mul(factor) != Some(pixels.height())
    {
        return Err(PngExportError::ValidationFailed);
    }
    for (x, y, pixel) in pixels.enumerate_pixels() {
        if x == 0 {
            ensure_open(token)?;
        }
        if pixel != input.get_pixel(x / factor, y / factor) {
            return Err(PngExportError::ValidationFailed);
        }
    }
    Ok(())
}
