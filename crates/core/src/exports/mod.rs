use crate::{assets::ProjectAssetsInput, projects::Projects, storage::project_files};
use image::ImageDecoder;
use serde::{Deserialize, Serialize};
use std::path::Path;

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

/// Read the currently selected external file, not a Candidate or a historical
/// receipt. Decode all pixels before returning the exact inspected PNG bytes.
pub fn inspect_png(
    projects: &Projects,
    input: ProjectAssetsInput,
    path: &Path,
) -> Result<InspectedPng, ExportInspectionError> {
    let result = (|| {
        if !projects
            .current()
            .is_some_and(|project| project.id == input.project_id)
        {
            return Err(ExportInspectionError::ProjectRequired);
        }
        if !path.metadata().is_ok_and(|metadata| metadata.is_file()) {
            return Err(ExportInspectionError::FileUnreadable);
        }
        let png = project_files::read_bounded(path, project_files::MAX_PNG_BYTES)
            .map_err(|_| ExportInspectionError::FileUnreadable)?;
        let decoder = project_files::bounded_png_decoder(&png)
            .map_err(|_| ExportInspectionError::InvalidPng)?;
        let (width, height) = decoder.dimensions();
        project_files::read_png_pixels(decoder).map_err(|_| ExportInspectionError::InvalidPng)?;
        Ok(InspectedPng {
            dimensions: ExportDimensions { width, height },
            png,
        })
    })();
    result.inspect_err(|error| {
        tracing::warn!(project_id = %input.project_id, ?error, "Export PNG inspection failed");
    })
}
