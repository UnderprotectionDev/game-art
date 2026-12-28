//! Reverse an integer enlargement without resampling or applying an alpha cutoff.
use super::{IntegerScaleError, IntegerScaleRecipe, encode_verified_png};
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, ResultMetadata},
    generation::TargetSize,
    projects::{OwnedProject, Projects},
    storage::project_files::{self, LocalGeneration},
};
use image::{DynamicImage, ImageBuffer, Pixel};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ScaleRemovalRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) target_size: TargetSize,
    pub(crate) factor: u32,
}

impl ScaleRemovalRecipe {
    pub(crate) fn is_operation(record: &LocalGeneration) -> bool {
        record.operation == "removeIntegerScale"
    }

    pub(crate) fn from_record(record: &LocalGeneration) -> Option<Self> {
        if !Self::is_operation(record)
            || record.algorithm_version != "1"
            || record.selection_id.is_some()
            || record.selection_sha256.is_some()
            || record.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(record.parameters)).ok()?;
        recipe.enlargement().target_size()?;
        Some(recipe)
    }

    pub(crate) fn enlargement(self) -> IntegerScaleRecipe {
        IntegerScaleRecipe {
            input_result_id: self.input_result_id,
            input_size: self.target_size,
            factor: self.factor,
        }
    }

    fn to_record(self) -> LocalGeneration {
        LocalGeneration {
            operation: "removeIntegerScale".into(),
            algorithm_version: "1".into(),
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable scale removal recipe"),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScaleRemovalPreviewMetadata {
    pub width: u32,
    pub height: u32,
    pub mixed_pixels: u32,
    pub sha256: String,
}

pub struct ScaleRemovalPreview {
    pub metadata: ScaleRemovalPreviewMetadata,
    pub png: Vec<u8>,
}

pub struct ScaleRemoval {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_scale_removal(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<ScaleRemoval, IntegerScaleError> {
    Ok(ScaleRemoval {
        project: projects
            .lease()
            .filter(|project| project.project.id == input.project_id)
            .ok_or(IntegerScaleError::ProjectRequired)?,
        input,
    })
}

impl ScaleRemoval {
    fn calculate(&self) -> Result<(ScaleRemovalRecipe, ScaleRemovalPreview), IntegerScaleError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let source = project_files::scale_removal_input(
            &self.project.project.folder,
            self.input.result_id,
            token,
        );
        ensure_open(token)?;
        let (recipe, image) = source
            .map_err(|_| IntegerScaleError::ArtifactUnavailable)?
            .ok_or(IntegerScaleError::PreparationRequired)?;
        let (image, mixed_pixels) = match image {
            DynamicImage::ImageRgba16(image) => {
                let (image, mixed) = collapse_blocks(&image, recipe, token)?;
                (DynamicImage::ImageRgba16(image), mixed)
            }
            DynamicImage::ImageRgba8(image) => {
                let (image, mixed) = collapse_blocks(&image, recipe, token)?;
                (DynamicImage::ImageRgba8(image), mixed)
            }
            _ => return Err(IntegerScaleError::ArtifactUnavailable),
        };
        let png = encode_verified_png(&image).map_err(|_| IntegerScaleError::WriteFailed)?;
        ensure_open(token)?;
        Ok((
            recipe,
            ScaleRemovalPreview {
                metadata: ScaleRemovalPreviewMetadata {
                    width: image.width(),
                    height: image.height(),
                    mixed_pixels,
                    sha256: project_files::png_hash(&png),
                },
                png,
            },
        ))
    }

    pub fn preview(self) -> Result<ScaleRemovalPreview, IntegerScaleError> {
        self.calculate().map(|(_, preview)| preview).inspect_err(|error| {
            tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Scale removal preview failed");
        })
    }

    pub fn run(
        self,
        action_id: ActionId,
        expected_sha256: &str,
    ) -> Result<Candidate, IntegerScaleError> {
        self.apply(action_id, expected_sha256)
            .inspect(|result| {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %result.result_id, "Scale removal saved");
            })
            .inspect_err(|error| {
                tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Scale removal failed");
            })
    }

    fn apply(
        &self,
        action_id: ActionId,
        expected_sha256: &str,
    ) -> Result<ResultMetadata, IntegerScaleError> {
        let (recipe, preview) = self.calculate()?;
        if preview.metadata.sha256 != expected_sha256 {
            return Err(IntegerScaleError::PreviewChanged);
        }
        project_files::publish_scale_removal(
            &self.project,
            recipe,
            &preview.png,
            recipe.to_record(),
            action_id,
        )
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                IntegerScaleError::ActionConflict
            } else if self.project.cancellation.is_cancelled() {
                IntegerScaleError::ProjectRequired
            } else {
                IntegerScaleError::WriteFailed
            }
        })
    }
}

fn ensure_open(token: &CancellationToken) -> Result<(), IntegerScaleError> {
    if token.is_cancelled() {
        return Err(IntegerScaleError::ProjectRequired);
    }
    Ok(())
}

type CollapsedImage<P> = (ImageBuffer<P, Vec<<P as Pixel>::Subpixel>>, u32);

fn collapse_blocks<P: Pixel + PartialEq + 'static>(
    image: &ImageBuffer<P, Vec<P::Subpixel>>,
    recipe: ScaleRemovalRecipe,
    token: &CancellationToken,
) -> Result<CollapsedImage<P>, IntegerScaleError>
where
    P::Subpixel: Ord,
{
    let TargetSize { width, height } = recipe.target_size;
    let factor = recipe.factor;
    let mut output = ImageBuffer::new(width, height);
    let mut mixed = 0;
    let mut samples = Vec::new();
    for (x, y, pixel) in output.enumerate_pixels_mut() {
        ensure_open(token)?;
        let (left, top) = (x * factor, y * factor);
        let center = *image.get_pixel(left + factor / 2, top + factor / 2);
        *pixel = center;
        if block_pixels(image, left, top, factor).any(|sample| *sample != center) {
            mixed += 1;
            samples.clear();
            samples.extend(block_pixels(image, left, top, factor).copied());
            *pixel = most_frequent(&mut samples, center);
        }
    }
    Ok((output, mixed))
}

fn block_pixels<P: Pixel + 'static>(
    image: &ImageBuffer<P, Vec<P::Subpixel>>,
    left: u32,
    top: u32,
    factor: u32,
) -> impl Iterator<Item = &P> {
    (top..top + factor).flat_map(move |y| (left..left + factor).map(move |x| image.get_pixel(x, y)))
}

fn most_frequent<P: Pixel + PartialEq>(samples: &mut [P], center: P) -> P
where
    P::Subpixel: Ord,
{
    samples.sort_unstable_by(|a, b| a.channels().cmp(b.channels()));
    let mut selected = center;
    let mut highest = 0;
    for run in samples.chunk_by(|a, b| a == b) {
        let pixel = run[0];
        if run.len() > highest || (run.len() == highest && pixel == center) {
            highest = run.len();
            selected = pixel;
        }
    }
    selected
}
