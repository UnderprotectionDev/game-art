use crate::{
    assets::ProjectAssetsInput,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::ImageDecoder;
use serde::{Deserialize, Serialize};
use std::{path::Path, sync::Arc};

/// Actual dimensions of the decoded delivery file, independent of Target Size.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportDimensions {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug)]
pub struct InspectedPng {
    pub dimensions: ExportDimensions,
    pub png: Vec<u8>,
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
            let decoder = project_files::bounded_png_decoder(&png)
                .map_err(|_| ExportInspectionError::InvalidPng)?;
            let (width, height) = decoder.dimensions();
            project_files::read_png_pixels(decoder)
                .map_err(|_| ExportInspectionError::InvalidPng)?;
            self.ensure_open()?;
            Ok(InspectedPng {
                dimensions: ExportDimensions { width, height },
                png,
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
    prepare_png_inspection(projects, input)?.run(path)
}

mod history;
pub use history::{
    ExportHistory, ExportHistoryEntry, ExportHistoryError, ExportReceiptDestination,
    ExportReceiptInput, ListExportsInput, list_exports, open_written_png, prepare_export_history,
};

mod write_png;
pub use write_png::{
    ExportAlpha, ExportValidation, PngExport, PngExportError, PreparedPng, WritePngInput,
    WrittenPng, prepare_png_export,
};
