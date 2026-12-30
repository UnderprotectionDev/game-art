use crate::{
    assets::ProjectAssetsInput,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::ImageDecoder;
use serde::{Deserialize, Serialize};
use std::{path::Path, sync::Arc};
use uuid::Uuid;

/// Actual dimensions of the decoded delivery file, independent of Target Size.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportDimensions {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InspectedPng {
    #[serde(flatten)]
    pub dimensions: ExportDimensions,
    #[serde(skip)]
    pub png: Vec<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub receipt: Option<InspectedReceipt>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InspectedReceipt {
    pub export_id: Uuid,
    pub revision: crate::generation::RevisionReference,
    pub source_size: ExportDimensions,
    pub target_size: Option<ExportDimensions>,
}

impl InspectedPng {
    pub fn matches_sha256(&self, expected: &str) -> bool {
        project_files::png_hash(&self.png) == expected
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ExportInspectionError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Choose a PNG first")]
    FileRequired,
    #[error("Could not read the selected PNG")]
    FileUnreadable,
    #[error("The selected file is not a supported PNG")]
    InvalidPng,
}

pub struct ExportInspection {
    project: Arc<OwnedProject>,
}

pub fn prepare_png_inspection(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<ExportInspection, ExportInspectionError> {
    projects
        .lease()
        .filter(|project| project.project.id == input.project_id)
        .map(|project| ExportInspection { project })
        .ok_or(ExportInspectionError::ProjectRequired)
        .inspect_err(|error| {
            tracing::warn!(project_id = %input.project_id, ?error, "Export PNG inspection failed");
        })
}

impl ExportInspection {
    fn ensure_open(&self) -> Result<(), ExportInspectionError> {
        if self.project.cancellation.is_cancelled() {
            Err(ExportInspectionError::ProjectRequired)
        } else {
            Ok(())
        }
    }

    pub fn run_with_receipt(self, path: &Path) -> Result<InspectedPng, ExportInspectionError> {
        let project = Arc::clone(&self.project);
        let mut file = self.run(path)?;
        file.receipt = history::match_inspected_file(project, path, &file);
        Ok(file)
    }

    /// Decode all pixels of the external file outside the Projects mutex.
    pub fn run(self, path: &Path) -> Result<InspectedPng, ExportInspectionError> {
        let result = (|| {
            self.ensure_open()?;
            if !path.metadata().is_ok_and(|metadata| metadata.is_file()) {
                return Err(ExportInspectionError::FileUnreadable);
            }
            let png = project_files::read_bounded(path, project_files::MAX_PNG_BYTES)
                .map_err(|_| ExportInspectionError::FileUnreadable)?;
            self.ensure_open()?;
            let decoder = project_files::validate_png_stream(&png)
                .and_then(|()| project_files::bounded_png_decoder(&png))
                .map_err(|_| ExportInspectionError::InvalidPng)?;
            let (width, height) = decoder.dimensions();
            project_files::read_png_pixels(decoder)
                .map_err(|_| ExportInspectionError::InvalidPng)?;
            self.ensure_open()?;
            Ok(InspectedPng {
                dimensions: ExportDimensions { width, height },
                png,
                receipt: None,
            })
        })();
        result.inspect_err(|error| {
            tracing::warn!(project_id = %self.project.project.id, ?error, "Export PNG inspection failed");
        })
    }
}

/// Read the currently selected external file, not a Candidate or a historical receipt.
pub fn inspect_png(
    projects: &Projects,
    input: ProjectAssetsInput,
    path: &Path,
) -> Result<InspectedPng, ExportInspectionError> {
    prepare_png_inspection(projects, input)?.run_with_receipt(path)
}

pub(crate) mod file_name;
mod godot;
pub use godot::{
    DeliverToGodotInput, GodotDeliveryError, GodotDeliveryPlan, GodotDeliveryRefusal,
    GodotDeliveryState, GodotExports, GodotTarget, GodotTargetError, prepare_godot,
};

mod godot_files;
pub use godot_files::{
    GodotCheck, GodotCheckResult, GodotDeliveryFile, GodotDeliveryInput, GodotDeliveryStatus,
    GodotFileBefore, GodotFileFailure, GodotFileOnDisk, GodotFileState, GodotFilesTarget,
    GodotOpenFile, GodotPlannedFile, GodotScenes,
};

mod godot_clip;
pub use godot_clip::{
    GodotCheckResults, GodotClipContent, GodotClipDelivery, GodotClipDisk, GodotClipEditedTiming,
    GodotClipError, GodotClipFailure, GodotClipFrame, GodotClipInput, GodotClipTiming,
    GodotClipView, RecordGodotCheckInput, StartGodotClipInput,
};
/// The names the clip delivery knows the shared parts by.
pub use godot_files::{
    GodotDeliveryStatus as GodotClipStatus, GodotFileBefore as GodotClipFileBefore,
    GodotFileOnDisk as GodotClipFileOnDisk, GodotFileState as GodotClipFileState,
    GodotOpenFile as GodotClipOpenFile, GodotScenes as GodotClipScenes,
};

mod godot_clip_set;
pub use godot_clip_set::{
    GodotClipSetDelivery, GodotClipSetDeliveryFile, GodotClipSetDisk, GodotClipSetFile,
    GodotClipSetFolder, GodotClipSetFrame, GodotClipSetInput, GodotClipSetOpenFile,
    GodotClipSetPicture, GodotClipSetView, GodotDirectionChange, GodotDirectionClip,
    GodotDirectionPlan, GodotFileChange, StartGodotClipSetInput,
};

mod godot_tileset;
pub use godot_tileset::{
    GodotAtlasPlace, GodotTerrain, GodotTilesetCheckResults, GodotTilesetContent,
    GodotTilesetDelivery, GodotTilesetDisk, GodotTilesetError, GodotTilesetFailure,
    GodotTilesetInput, GodotTilesetPicture, GodotTilesetProblem, GodotTilesetRevision,
    GodotTilesetRules, GodotTilesetView, RecordGodotTilesetCheckInput, SentTileset,
    SentTilesetsInput, StartGodotTilesetInput,
};

mod godot_ui_kit;
pub use godot_ui_kit::{
    GodotUiKitDelivery, GodotUiKitDeliveryFile, GodotUiKitDisk, GodotUiKitError, GodotUiKitFailure,
    GodotUiKitFileInput, GodotUiKitFolder, GodotUiKitInput, GodotUiKitListedPicture,
    GodotUiKitManifest, GodotUiKitOpenFile, GodotUiKitPicture, GodotUiKitPieceView,
    GodotUiKitRevision, GodotUiKitView, StartGodotUiKitInput,
};

mod godot_inspection;
pub use godot_inspection::{
    GodotEntry, GodotEntryKind, GodotFolder, GodotTargetCheck, GodotTargetChecks,
    GodotTargetInspection, GodotWorkingFiles, InspectGodotTargetInput, SaveGodotTargetInput,
};

mod history;
pub use history::{
    ExportHistory, ExportHistoryError, ExportHistoryIssue, ExportHistoryIssueReason,
    ExportHistoryList, ExportReceiptDestination, ExportReceiptInput, ExportSaveFolder,
    ListExportsInput, list_exports, open_written_png, prepare_export_history,
};

mod staging;
mod write_png;
pub use write_png::{
    ExportAlpha, ExportValidation, PngExport, PngExportError, PreparedPng, WritePngInput,
    WrittenPng, prepare_png_export,
};
