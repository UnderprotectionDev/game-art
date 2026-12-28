//! Local enlargement of a corrected Candidate, not a resampling of its Source.
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput},
    generation::TargetSize,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{DynamicImage, ImageBuffer, Pixel};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyIntegerScaleInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub factor: u32,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum IntegerScaleError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The corrected Candidate is unavailable")]
    ArtifactUnavailable,
    #[error("Prepare the pixel grid before scaling this Candidate")]
    PreparationRequired,
    #[error("Enter a whole-number scale factor of at least two")]
    InvalidFactor,
    #[error("The preview changed. Review it again.")]
    PreviewChanged,
    #[error("The scaled result exceeds the local processing budget")]
    ProcessingLimit,
    #[error("Could not save and verify the scaled Candidate")]
    WriteFailed,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct IntegerScaleResult {
    pub candidate: Candidate,
    pub settings: IntegerScaleRecipe,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct IntegerScaleRecipe {
    pub input_result_id: Uuid,
    pub input_size: TargetSize,
    pub factor: u32,
}

impl IntegerScaleRecipe {
    const OPERATION: &str = "integerScale";
    const VERSION: &str = "1";

    pub(crate) fn is_operation(record: &project_files::LocalGeneration) -> bool {
        record.operation == Self::OPERATION
    }

    pub(crate) fn target_size(self) -> Option<TargetSize> {
        let width = self.input_size.width.checked_mul(self.factor)?;
        let height = self.input_size.height.checked_mul(self.factor)?;
        ((2..=project_files::MAX_PNG_DIMENSION).contains(&self.factor)
            && (1..=128).contains(&self.input_size.width)
            && (1..=128).contains(&self.input_size.height)
            && !self.input_result_id.is_nil()
            && (1..=project_files::MAX_PNG_DIMENSION).contains(&width)
            && (1..=project_files::MAX_PNG_DIMENSION).contains(&height))
        .then_some(TargetSize { width, height })
    }

    pub(crate) fn from_record(record: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(record)
            || record.algorithm_version != Self::VERSION
            || record.selection_id.is_some()
            || record.selection_sha256.is_some()
            || record.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(record.parameters)).ok()?;
        recipe.target_size()?;
        Some(recipe)
    }

    fn to_record(self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            operation: Self::OPERATION.into(),
            algorithm_version: Self::VERSION.into(),
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable integer scale recipe"),
        }
    }
}

fn lease(projects: &Projects, project_id: Uuid) -> Result<Arc<OwnedProject>, IntegerScaleError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .ok_or(IntegerScaleError::ProjectRequired)
        .inspect_err(
            |error| tracing::warn!(%project_id, ?error, "Integer scaling requires an open Project"),
        )
}

fn ensure_open(token: &CancellationToken) -> Result<(), IntegerScaleError> {
    if token.is_cancelled() {
        Err(IntegerScaleError::ProjectRequired)
    } else {
        Ok(())
    }
}

pub struct IntegerScaleOperation {
    project: Arc<OwnedProject>,
    input: ApplyIntegerScaleInput,
}

pub fn prepare_integer_scale(
    projects: &Projects,
    input: ApplyIntegerScaleInput,
) -> Result<IntegerScaleOperation, IntegerScaleError> {
    Ok(IntegerScaleOperation {
        project: lease(projects, input.project_id)?,
        input,
    })
}

pub fn apply_integer_scale(
    projects: &Projects,
    input: ApplyIntegerScaleInput,
) -> Result<IntegerScaleResult, IntegerScaleError> {
    prepare_integer_scale(projects, input)?.run(ActionId::new())
}

impl IntegerScaleOperation {
    pub fn run(self, action_id: ActionId) -> Result<IntegerScaleResult, IntegerScaleError> {
        let result = self.apply(action_id);
        match &result {
            Ok(result) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %result.candidate.result_id, factor = self.input.factor, "Integer scale result saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Integer scaling failed")
            }
        }
        result
    }

    fn apply(&self, action_id: ActionId) -> Result<IntegerScaleResult, IntegerScaleError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        if !(2..=project_files::MAX_PNG_DIMENSION).contains(&self.input.factor) {
            return Err(IntegerScaleError::InvalidFactor);
        }
        let folder = &self.project.project.folder;
        let source = project_files::read_scale_candidate(folder, self.input.result_id, token);
        ensure_open(token)?;
        let (candidate, image) = source
            .map_err(|_| IntegerScaleError::ArtifactUnavailable)?
            .ok_or(IntegerScaleError::PreparationRequired)?;
        let settings = IntegerScaleRecipe {
            input_result_id: candidate.result_id,
            input_size: TargetSize {
                width: candidate.width,
                height: candidate.height,
            },
            factor: self.input.factor,
        };
        let target = settings
            .target_size()
            .ok_or(IntegerScaleError::ProcessingLimit)?;
        // The grid result can be RGBA8 or RGBA16. Bound the expanded allocation
        // before creating it, conservatively within the PNG decoder budget.
        let bytes_per_pixel = if image.color().bytes_per_pixel() > image.color().channel_count() {
            8
        } else {
            4
        };
        if u64::from(target.width) * u64::from(target.height) * bytes_per_pixel
            > project_files::MAX_PNG_DECODER_BYTES
        {
            return Err(IntegerScaleError::ProcessingLimit);
        }
        let output = if bytes_per_pixel == 8 {
            DynamicImage::ImageRgba16(repeat_pixels(
                &image.into_rgba16(),
                target,
                settings.factor,
                token,
            )?)
        } else {
            DynamicImage::ImageRgba8(repeat_pixels(
                &image.into_rgba8(),
                target,
                settings.factor,
                token,
            )?)
        };
        // Shared lossless encoder decodes again and compares dimensions, color
        // type and every channel, including zero-alpha pixels and 16-bit values.
        let bytes =
            super::encode_verified_png(&output).map_err(|_| IntegerScaleError::WriteFailed)?;
        ensure_open(token)?;
        let candidate = project_files::publish_scaled_result(
            &self.project,
            self.input.result_id,
            &candidate,
            &bytes,
            settings.to_record(),
            target,
            action_id,
        )
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                IntegerScaleError::ActionConflict
            } else if token.is_cancelled() {
                IntegerScaleError::ProjectRequired
            } else {
                IntegerScaleError::WriteFailed
            }
        })?;
        Ok(IntegerScaleResult {
            candidate,
            settings,
        })
    }
}

fn repeat_pixels<P: Pixel + 'static>(
    input: &ImageBuffer<P, Vec<P::Subpixel>>,
    target: TargetSize,
    factor: u32,
    token: &CancellationToken,
) -> Result<ImageBuffer<P, Vec<P::Subpixel>>, IntegerScaleError> {
    let mut output = ImageBuffer::new(target.width, target.height);
    for (x, y, pixel) in output.enumerate_pixels_mut() {
        if x == 0 {
            ensure_open(token)?;
        }
        *pixel = *input.get_pixel(x / factor, y / factor);
    }
    Ok(output)
}

pub struct IntegerScaleRead {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_integer_scale_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<IntegerScaleRead, IntegerScaleError> {
    Ok(IntegerScaleRead {
        project: lease(projects, input.project_id)?,
        input,
    })
}

pub fn list_integer_scale_results(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<IntegerScaleResult>, IntegerScaleError> {
    prepare_integer_scale_preview(projects, input)?.list()
}

impl IntegerScaleRead {
    pub fn list(self) -> Result<Vec<IntegerScaleResult>, IntegerScaleError> {
        ensure_open(&self.project.cancellation)?;
        project_files::list_scale_results(&self.project.project.folder, self.input.result_id, &self.project.cancellation)
            .map_err(|_| IntegerScaleError::ArtifactUnavailable)
            .inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Integer scale list failed"))
    }

    pub fn run(self) -> Result<Vec<u8>, IntegerScaleError> {
        ensure_open(&self.project.cancellation)?;
        project_files::scale_result_preview(&self.project.project.folder, self.input.result_id, &self.project.cancellation)
            .map_err(|_| IntegerScaleError::ArtifactUnavailable)
            .inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Integer scale preview failed"))
    }
}
