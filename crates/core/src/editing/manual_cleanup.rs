//! Open cleanup drafts are replayed from the immutable selected result.
//! Undo drops exactly one complete stroke, not individual pointer samples.
use crate::{
    assets::{Candidate, ImportedSourceInput, PreparationFacts},
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{DynamicImage, ImageDecoder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CleanupPoint {
    pub x: u32,
    pub y: u32,
}

/// Separate in-image paths belonging to the same drag and Undo operation.
pub type CleanupStroke = Vec<Vec<CleanupPoint>>;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CleanupInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub strokes: Vec<CleanupStroke>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveCleanupInput {
    pub input: CleanupInput,
    pub expected_sha256: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CleanupPreviewMetadata {
    pub width: u32,
    pub height: u32,
    pub sha256: String,
    pub stroke_count: usize,
}

pub struct CleanupPreview {
    pub metadata: CleanupPreviewMetadata,
    pub png: Vec<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CleanupError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved input is unavailable or requires target-size preparation")]
    ArtifactUnavailable,
    #[error("A stroke is empty or outside the image")]
    InvalidStroke,
    #[error("There is no stroke to undo")]
    NothingToUndo,
    #[error("The image or draft exceeds the local processing budget")]
    ProcessingLimit,
    #[error("The preview changed; review it again")]
    StalePreview,
    #[error("Could not save the cleanup result")]
    WriteFailed,
}

/// Cleanup starts with a verified exact result, not unprepared pixel art.
pub(crate) struct CleanupInputFacts {
    pub(crate) approved: bool,
    pub(crate) incomplete_preparation: bool,
    pub(crate) preparation: PreparationFacts,
    pub(crate) width: u32,
    pub(crate) height: u32,
}

impl CleanupInputFacts {
    pub(crate) fn eligible(&self) -> bool {
        self.approved
            || (!self.incomplete_preparation
                && !self.preparation.requires_grid(self.width, self.height))
    }
}

const MAX_STROKES: usize = 256;
const MAX_POINTS: usize = 4096;
const MAX_VISITS: u64 = 4 * 1024 * 1024;

fn validate_strokes(
    strokes: &[CleanupStroke],
    width: u32,
    height: u32,
) -> Result<(), CleanupError> {
    if strokes.len() > MAX_STROKES
        || strokes.iter().flatten().map(Vec::len).sum::<usize>() > MAX_POINTS
    {
        return Err(CleanupError::ProcessingLimit);
    }
    if strokes.iter().any(Vec::is_empty) {
        return Err(CleanupError::InvalidStroke);
    }
    let mut visits = 0;
    for path in strokes.iter().flatten() {
        if path.is_empty() || path.iter().any(|p| p.x >= width || p.y >= height) {
            return Err(CleanupError::InvalidStroke);
        }
        visits += 1;
        for pair in path.windows(2) {
            visits += u64::from(
                pair[0]
                    .x
                    .abs_diff(pair[1].x)
                    .max(pair[0].y.abs_diff(pair[1].y)),
            ) + 1;
        }
    }
    if visits > MAX_VISITS {
        return Err(CleanupError::ProcessingLimit);
    }
    Ok(())
}

/// Bresenham interpolation keeps a fast pointer drag contiguous in image space.
fn line(a: CleanupPoint, b: CleanupPoint, mut erase: impl FnMut(u32, u32)) {
    let (mut x, mut y) = (i64::from(a.x), i64::from(a.y));
    let (end_x, end_y) = (i64::from(b.x), i64::from(b.y));
    let dx = (end_x - x).abs();
    let dy = -(end_y - y).abs();
    let sx = if x < end_x { 1 } else { -1 };
    let sy = if y < end_y { 1 } else { -1 };
    let mut error = dx + dy;
    loop {
        erase(x as u32, y as u32);
        if x == end_x && y == end_y {
            break;
        }
        let twice = error * 2;
        if twice >= dy {
            error += dy;
            x += sx;
        }
        if twice <= dx {
            error += dx;
            y += sy;
        }
    }
}

fn lease(projects: &Projects, id: Uuid) -> Result<Arc<OwnedProject>, CleanupError> {
    projects
        .lease()
        .filter(|p| p.project.id == id)
        .ok_or(CleanupError::ProjectRequired)
}

pub struct CleanupOperation {
    project: Arc<OwnedProject>,
    input: CleanupInput,
}

pub fn prepare_cleanup(
    projects: &Projects,
    input: CleanupInput,
) -> Result<CleanupOperation, CleanupError> {
    Ok(CleanupOperation {
        project: lease(projects, input.project_id)?,
        input,
    })
}

pub fn preview_cleanup(
    projects: &Projects,
    input: CleanupInput,
) -> Result<CleanupPreview, CleanupError> {
    prepare_cleanup(projects, input)?.preview()
}

pub fn undo_cleanup(
    projects: &Projects,
    input: CleanupInput,
) -> Result<CleanupPreview, CleanupError> {
    prepare_cleanup(projects, input)?.undo()
}

pub fn apply_cleanup(
    projects: &Projects,
    input: SaveCleanupInput,
) -> Result<Candidate, CleanupError> {
    prepare_cleanup(projects, input.input)?.apply(&input.expected_sha256)
}

impl CleanupOperation {
    fn check(&self) -> Result<(), CleanupError> {
        if self.project.cancellation.is_cancelled() {
            Err(CleanupError::ProjectRequired)
        } else {
            Ok(())
        }
    }

    fn compute(&self, undo: bool) -> Result<(Candidate, CleanupPreview), CleanupError> {
        self.check()?;
        let token = &self.project.cancellation;
        let result =
            project_files::cleanup_input(&self.project.project.folder, self.input.result_id, token);
        self.check()?;
        let (candidate, original) = result.map_err(|_| CleanupError::ArtifactUnavailable)?;
        let (width, height) = (candidate.width, candidate.height);
        validate_strokes(&self.input.strokes, width, height)?;
        let strokes = if undo {
            self.input
                .strokes
                .split_last()
                .ok_or(CleanupError::NothingToUndo)?
                .1
        } else {
            &self.input.strokes
        };
        if strokes.is_empty() {
            return Ok((
                candidate.clone(),
                CleanupPreview {
                    metadata: CleanupPreviewMetadata {
                        width,
                        height,
                        sha256: candidate.sha256.clone(),
                        stroke_count: 0,
                    },
                    png: original,
                },
            ));
        }
        let decoder = project_files::verified_candidate_decoder(&candidate, &original)
            .map_err(|_| CleanupError::ArtifactUnavailable)?;
        let sixteen = decoder.color_type().bytes_per_pixel() > decoder.color_type().channel_count();
        let bytes_per_pixel = if sixteen { 8 } else { 4 };
        if u64::from(width) * u64::from(height) * bytes_per_pixel
            > project_files::MAX_PNG_OUTPUT_BYTES
        {
            return Err(CleanupError::ProcessingLimit);
        }
        let image =
            DynamicImage::from_decoder(decoder).map_err(|_| CleanupError::ArtifactUnavailable)?;
        let mut image = if sixteen {
            DynamicImage::ImageRgba16(image.into_rgba16())
        } else {
            DynamicImage::ImageRgba8(image.into_rgba8())
        };
        for path in strokes.iter().flatten() {
            self.check()?;
            let mut erase = |x, y| match &mut image {
                DynamicImage::ImageRgba8(rgba) => rgba.get_pixel_mut(x, y)[3] = 0,
                DynamicImage::ImageRgba16(rgba) => rgba.get_pixel_mut(x, y)[3] = 0,
                _ => unreachable!(),
            };
            erase(path[0].x, path[0].y);
            for pair in path.windows(2) {
                self.check()?;
                line(pair[0], pair[1], &mut erase);
            }
        }
        let png = super::encode_verified_png(&image).map_err(|_| CleanupError::WriteFailed)?;
        self.check()?;
        let metadata = CleanupPreviewMetadata {
            width,
            height,
            sha256: project_files::png_hash(&png),
            stroke_count: strokes.len(),
        };
        Ok((candidate, CleanupPreview { metadata, png }))
    }

    pub fn preview(self) -> Result<CleanupPreview, CleanupError> {
        self.compute(false).map(|(_, preview)| preview).inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Cleanup preview failed"))
    }

    pub fn undo(self) -> Result<CleanupPreview, CleanupError> {
        self.compute(true).map(|(_, preview)| preview).inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Cleanup undo failed"))
    }

    pub fn apply(self, expected_sha256: &str) -> Result<Candidate, CleanupError> {
        let result = (|| {
            if self.input.strokes.is_empty() {
                return Err(CleanupError::InvalidStroke);
            }
            let (input, preview) = self.compute(false)?;
            if preview.metadata.sha256 != expected_sha256 {
                return Err(CleanupError::StalePreview);
            }
            let recipe = CleanupRecipe {
                input_result_id: input.result_id,
                input_sha256: input.sha256.clone(),
                strokes: self.input.strokes.clone(),
            };
            let saved = project_files::publish_cleanup(
                &self.project,
                &input,
                &preview.png,
                recipe.to_record(),
            );
            saved.map_err(|_| {
                if self.project.cancellation.is_cancelled() {
                    CleanupError::ProjectRequired
                } else {
                    CleanupError::WriteFailed
                }
            })
        })();
        match &result {
            Ok(candidate) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %candidate.result_id, "Cleanup candidate saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Cleanup save failed")
            }
        }
        result
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CleanupRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) input_sha256: String,
    strokes: Vec<CleanupStroke>,
}

impl CleanupRecipe {
    pub(crate) fn is_operation(local: &project_files::LocalGeneration) -> bool {
        local.operation == "manualCleanup"
    }
    pub(crate) fn from_record(local: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(local)
            || local.algorithm_version != "1"
            || local.selection_id.is_some()
            || local.selection_sha256.is_some()
            || local.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(local.parameters)).ok()?;
        (!recipe.input_result_id.is_nil() && !recipe.strokes.is_empty()).then_some(recipe)
    }
    pub(crate) fn valid_for(&self, width: u32, height: u32) -> bool {
        validate_strokes(&self.strokes, width, height).is_ok()
    }
    fn to_record(&self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            operation: "manualCleanup".into(),
            algorithm_version: "1".into(),
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable recipe"),
        }
    }
}

pub struct CleanupList {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_cleanup_list(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<CleanupList, CleanupError> {
    Ok(CleanupList {
        project: lease(projects, input.project_id)?,
        input,
    })
}

impl CleanupList {
    pub fn run(self) -> Result<Vec<Candidate>, CleanupError> {
        let token = &self.project.cancellation;
        let result = project_files::list_cleanup_results(
            &self.project.project.folder,
            self.input.result_id,
            token,
        );
        if token.is_cancelled() {
            return Err(CleanupError::ProjectRequired);
        }
        result.map_err(|_| CleanupError::ArtifactUnavailable)
    }
}
