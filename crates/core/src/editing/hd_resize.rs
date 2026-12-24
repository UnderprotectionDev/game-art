//! Aspect-preserving local delivery from the selected Candidate's pixels.
use super::{check_palette_budget, constrain_colors, encode_verified_png};
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput},
    generation::{ArtType, TargetSize},
    jobs::Preparation,
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{
    DynamicImage, GenericImage, GenericImageView, ImageBuffer, Pixel, Primitive, Rgba,
    Rgba32FImage, imageops,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

pub(crate) struct HdResizeLineage {
    pub(crate) origin_art_type: Option<ArtType>,
    pub(crate) has_grid_or_scale: bool,
}

impl HdResizeLineage {
    pub(crate) fn supports_hd_resize(&self) -> bool {
        self.origin_art_type != Some(ArtType::PixelArt) && !self.has_grid_or_scale
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum HdFit {
    Contain,
    Cover,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyHdResizeInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub target_size: Option<TargetSize>,
    pub fit: HdFit,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum HdResizeError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The HD Candidate is unavailable")]
    ArtifactUnavailable,
    #[error("Enter positive dimensions within the HD delivery limits")]
    InvalidTarget,
    #[error("The requested fit exceeds the local processing budget")]
    ProcessingLimit,
    #[error("Could not save and verify the HD Candidate")]
    WriteFailed,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct HdResizeRecipe {
    pub input_result_id: Uuid,
    pub source_size: TargetSize,
    pub input_size: TargetSize,
    pub target_size: TargetSize,
    /// Dimensions of the sampled artwork before transparent padding or center crop.
    pub fitted_size: TargetSize,
    pub fit: HdFit,
}

impl HdResizeRecipe {
    const OPERATION: &str = "hdResize";
    const VERSION: &str = "1";

    pub(crate) fn is_operation(record: &project_files::LocalGeneration) -> bool {
        record.operation == Self::OPERATION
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
        if recipe.input_result_id.is_nil()
            || !valid_dimensions(recipe.input_size)
            || !valid_dimensions(recipe.source_size)
            || !valid_target(recipe.target_size)
            || fitted_size(recipe.input_size, recipe.target_size, recipe.fit) != recipe.fitted_size
            || !recipe.fits_processing_budget()
        {
            return None;
        }
        Some(recipe)
    }

    /// An enlarged cover has the same bilinear weights as the Triangle
    /// filter. Sample the crop directly so pixels outside it are never allocated.
    fn cropped_upscale(self) -> bool {
        self.fit == HdFit::Cover
            && self.fitted_size != self.target_size
            && self.fitted_size.width >= self.input_size.width
            && self.fitted_size.height >= self.input_size.height
    }

    fn fits_processing_budget(self) -> bool {
        // Two 4096x4096 f32 images (512 MiB): every resize of an input up to
        // that size fits. hdResizeFits in packages/contracts mirrors this rule.
        const MAX_WORK_PIXELS: u64 = 2 * 4096 * 4096;
        if self.input_size == self.fitted_size || self.cropped_upscale() {
            return true;
        }
        // image::resize holds the vertical pass and the output together.
        let vertical_pass = u64::from(self.input_size.width) * u64::from(self.fitted_size.height);
        vertical_pass + pixels(self.fitted_size) <= MAX_WORK_PIXELS
    }

    pub(crate) fn to_record(self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            operation: Self::OPERATION.into(),
            algorithm_version: Self::VERSION.into(),
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable HD resize recipe"),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct HdResizeResult {
    pub candidate: Candidate,
    pub settings: HdResizeRecipe,
}

pub struct HdResizeOperation {
    project: Arc<OwnedProject>,
    input: ApplyHdResizeInput,
}

pub fn prepare_hd_resize(
    projects: &Projects,
    input: ApplyHdResizeInput,
) -> Result<HdResizeOperation, HdResizeError> {
    let project = projects
        .lease()
        .filter(|project| project.project.id == input.project_id)
        .ok_or(HdResizeError::ProjectRequired)?;
    Ok(HdResizeOperation { project, input })
}

pub fn apply_hd_resize(
    projects: &Projects,
    input: ApplyHdResizeInput,
) -> Result<HdResizeResult, HdResizeError> {
    prepare_hd_resize(projects, input)?.run(ActionId::new())
}

pub struct HdResizePreview {
    project: Arc<OwnedProject>,
    result_id: Uuid,
}

pub fn prepare_hd_resize_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<HdResizePreview, HdResizeError> {
    let project = projects
        .lease()
        .filter(|project| project.project.id == input.project_id)
        .ok_or(HdResizeError::ProjectRequired)?;
    Ok(HdResizePreview {
        project,
        result_id: input.result_id,
    })
}

impl HdResizePreview {
    pub fn run(self) -> Result<Vec<u8>, HdResizeError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let preview = project_files::hd_resize_preview(&self.project, self.result_id)
            .map_err(|_| on_open_failure(token, HdResizeError::ArtifactUnavailable))?;
        ensure_open(token)?;
        Ok(preview)
    }
}

impl HdResizeOperation {
    pub fn run(self, action_id: ActionId) -> Result<HdResizeResult, HdResizeError> {
        let result = self.apply(action_id);
        let input = self.input;
        match &result {
            Ok(result) => {
                tracing::info!(project_id = %input.project_id, input_result_id = %input.result_id, result_id = %result.candidate.result_id, "HD delivery Candidate saved");
            }
            Err(error) => {
                tracing::warn!(project_id = %input.project_id, input_result_id = %input.result_id, ?error, "HD preparation failed");
            }
        }
        result
    }

    fn apply(&self, action_id: ActionId) -> Result<HdResizeResult, HdResizeError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let input = project_files::hd_resize_input(&self.project, self.input.result_id)
            .map_err(|_| on_open_failure(token, HdResizeError::ArtifactUnavailable))?;
        if input.approved
            || input.preparation.is_some_and(Preparation::incomplete)
            || !input.lineage.supports_hd_resize()
        {
            return Err(on_open_failure(token, HdResizeError::ArtifactUnavailable));
        }
        let source_size = TargetSize {
            width: input.source.width,
            height: input.source.height,
        };
        let input_size = TargetSize {
            width: input.candidate.width,
            height: input.candidate.height,
        };
        let target_size = self.input.target_size.unwrap_or(source_size);
        if !valid_target(target_size) {
            return Err(HdResizeError::InvalidTarget);
        }
        let fit = self.input.fit;
        let fitted_size = fitted_size(input_size, target_size, fit);
        let settings = HdResizeRecipe {
            input_result_id: input.candidate.result_id,
            source_size,
            input_size,
            target_size,
            fitted_size,
            fit,
        };
        if !settings.fits_processing_budget() {
            return Err(HdResizeError::ProcessingLimit);
        }
        let bytes = if input_size == target_size {
            input.bytes
        } else {
            // Padding and cropping alone preserve the original RGB values.
            let palette = input.palette.as_ref().filter(|_| input_size != fitted_size);
            if let Some(palette) = palette {
                check_palette_budget(pixels(target_size), 8, palette)
                    .map_err(|_| HdResizeError::ProcessingLimit)?;
            }
            let decoder = project_files::verified_candidate_decoder(&input.candidate, &input.bytes)
                .map_err(|_| HdResizeError::ArtifactUnavailable)?;
            let image = DynamicImage::from_decoder(decoder)
                .map_err(|_| HdResizeError::ArtifactUnavailable)?;
            drop(input.bytes);
            let output = resize(image, settings, token)?;
            let output = if let Some(palette) = palette {
                constrain_colors(output, palette, token)
                    .map_err(|_| on_open_failure(token, HdResizeError::WriteFailed))?
            } else {
                output
            };
            encode_verified_png(&output).map_err(|_| HdResizeError::WriteFailed)?
        };
        ensure_open(token)?;
        let candidate = project_files::publish_hd_resize(
            &self.project,
            &input.source,
            &bytes,
            settings,
            action_id,
        )
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                HdResizeError::ActionConflict
            } else {
                on_open_failure(token, HdResizeError::WriteFailed)
            }
        })?;
        Ok(HdResizeResult {
            candidate,
            settings,
        })
    }
}

fn ensure_open(token: &CancellationToken) -> Result<(), HdResizeError> {
    if token.is_cancelled() {
        Err(HdResizeError::ProjectRequired)
    } else {
        Ok(())
    }
}

fn on_open_failure(token: &CancellationToken, error: HdResizeError) -> HdResizeError {
    ensure_open(token).err().unwrap_or(error)
}

fn pixels(size: TargetSize) -> u64 {
    u64::from(size.width) * u64::from(size.height)
}

fn valid_dimensions(size: TargetSize) -> bool {
    (1..=project_files::MAX_PNG_DIMENSION).contains(&size.width)
        && (1..=project_files::MAX_PNG_DIMENSION).contains(&size.height)
}

pub(crate) fn valid_target(size: TargetSize) -> bool {
    // Allow RGBA16 throughout the supported delivery sizes, including 4K UHD.
    valid_dimensions(size) && pixels(size) * 8 <= project_files::MAX_PNG_OUTPUT_BYTES
}

fn fitted_size(input: TargetSize, target: TargetSize, fit: HdFit) -> TargetSize {
    let by_width = u64::from(target.width) * u64::from(input.height);
    let by_height = u64::from(target.height) * u64::from(input.width);
    let fit_width = match fit {
        HdFit::Contain => by_width <= by_height,
        HdFit::Cover => by_width >= by_height,
    };
    let rounded = |scaled: u64, divisor: u32| {
        ((scaled + u64::from(divisor) / 2) / u64::from(divisor)).max(1) as u32
    };
    if fit_width {
        TargetSize {
            width: target.width,
            height: rounded(by_width, input.width),
        }
    } else {
        TargetSize {
            width: rounded(by_height, input.height),
            height: target.height,
        }
    }
}

/// Premultiplied samples converted on demand. Transparent RGB must contribute
/// zero color to the filter, and an f32 copy of the input would add 16 bytes
/// per pixel to the peak memory.
struct Premultiplied<'a, P: Pixel>(&'a ImageBuffer<P, Vec<P::Subpixel>>);

impl<S: Primitive, P: Pixel<Subpixel = S>> GenericImageView for Premultiplied<'_, P> {
    type Pixel = Rgba<f32>;

    fn dimensions(&self) -> (u32, u32) {
        self.0.dimensions()
    }

    fn get_pixel(&self, x: u32, y: u32) -> Self::Pixel {
        let max = S::DEFAULT_MAX_VALUE.to_f32().expect("finite channel range");
        let [r, g, b, a] = self.0.get_pixel(x, y).to_rgba().0.map(|value| {
            let value = value.to_f32().expect("finite channel");
            // Recipe version 1 used image's into_rgba32f, which rounds gray
            // and color samples differently.
            if P::CHANNEL_COUNT < 3 {
                value * (1.0 / max)
            } else {
                value / max
            }
        });
        Rgba([r * a, g * a, b * a, a])
    }
}

fn sample<S: Primitive, P: Pixel<Subpixel = S>>(
    input: &ImageBuffer<P, Vec<S>>,
    settings: HdResizeRecipe,
    token: &CancellationToken,
) -> Result<Rgba32FImage, HdResizeError> {
    let input = Premultiplied(input);
    if settings.cropped_upscale() {
        return sample_cover(&input, settings, token);
    }
    Ok(imageops::resize(
        &input,
        settings.fitted_size.width,
        settings.fitted_size.height,
        imageops::FilterType::Triangle,
    ))
}

fn sample_cover(
    input: &impl GenericImageView<Pixel = Rgba<f32>>,
    settings: HdResizeRecipe,
    token: &CancellationToken,
) -> Result<Rgba32FImage, HdResizeError> {
    let TargetSize { width, height } = settings.target_size;
    let left = (settings.fitted_size.width - width) / 2;
    let top = (settings.fitted_size.height - height) / 2;
    let mut output = Rgba32FImage::new(width, height);
    for (x, y, pixel) in output.enumerate_pixels_mut() {
        if x == 0 {
            ensure_open(token)?;
        }
        let u = ((x + left) as f32 + 0.5) / settings.fitted_size.width as f32;
        let v = ((y + top) as f32 + 0.5) / settings.fitted_size.height as f32;
        *pixel = imageops::sample_bilinear(input, u, v)
            .expect("delivery crop samples inside the fitted artwork");
    }
    Ok(output)
}

fn resize(
    image: DynamicImage,
    settings: HdResizeRecipe,
    token: &CancellationToken,
) -> Result<DynamicImage, HdResizeError> {
    let sixteen = image.color().bytes_per_pixel() > image.color().channel_count();
    let sampled = if settings.input_size == settings.fitted_size {
        image
    } else {
        // Keep full precision until unpremultiplication so faint alpha remains
        // useful.
        let mut filtered = match &image {
            DynamicImage::ImageLuma8(input) => sample(input, settings, token),
            DynamicImage::ImageLumaA8(input) => sample(input, settings, token),
            DynamicImage::ImageRgb8(input) => sample(input, settings, token),
            DynamicImage::ImageRgba8(input) => sample(input, settings, token),
            DynamicImage::ImageLuma16(input) => sample(input, settings, token),
            DynamicImage::ImageLumaA16(input) => sample(input, settings, token),
            DynamicImage::ImageRgb16(input) => sample(input, settings, token),
            DynamicImage::ImageRgba16(input) => sample(input, settings, token),
            // PNG decodes to one of the types above.
            other => sample(&other.to_rgba32f(), settings, token),
        }?;
        drop(image);
        ensure_open(token)?;
        // Crop downsampled pixels before converting channels.
        if settings.fit == HdFit::Cover
            && filtered.dimensions() != (settings.target_size.width, settings.target_size.height)
        {
            filtered = frame(&filtered, settings.target_size, settings.fit);
        }
        for (x, _, pixel) in filtered.enumerate_pixels_mut() {
            if x == 0 {
                ensure_open(token)?;
            }
            let [r, g, b, a] = pixel.0;
            if a > 0.0 {
                pixel.0 = [(r / a).min(1.0), (g / a).min(1.0), (b / a).min(1.0), a];
            }
        }
        DynamicImage::ImageRgba32F(filtered)
    };
    let dimensions = (settings.target_size.width, settings.target_size.height);
    if sixteen {
        let pixels = sampled.into_rgba16();
        Ok(DynamicImage::ImageRgba16(
            if pixels.dimensions() == dimensions {
                pixels
            } else {
                frame(&pixels, settings.target_size, settings.fit)
            },
        ))
    } else {
        let pixels = sampled.into_rgba8();
        Ok(DynamicImage::ImageRgba8(
            if pixels.dimensions() == dimensions {
                pixels
            } else {
                frame(&pixels, settings.target_size, settings.fit)
            },
        ))
    }
}

fn frame<P: Pixel + 'static>(
    input: &ImageBuffer<P, Vec<P::Subpixel>>,
    target: TargetSize,
    fit: HdFit,
) -> ImageBuffer<P, Vec<P::Subpixel>> {
    match fit {
        HdFit::Contain => {
            let mut output = ImageBuffer::new(target.width, target.height);
            output
                .copy_from(
                    input,
                    (target.width - input.width()) / 2,
                    (target.height - input.height()) / 2,
                )
                .expect("contain geometry fits inside the target");
            output
        }
        HdFit::Cover => imageops::crop_imm(
            input,
            (input.width() - target.width) / 2,
            (input.height() - target.height) / 2,
            target.width,
            target.height,
        )
        .to_image(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct BudgetCase {
        input_size: TargetSize,
        target_size: TargetSize,
        fit: HdFit,
        fitted_size: TargetSize,
        fits: bool,
    }

    #[test]
    fn processing_budget_agrees_with_the_shared_cases() {
        let mut fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../../../../packages/contracts/tests/fixtures/hd-resize.json"
        ))
        .unwrap();
        let cases: Vec<BudgetCase> =
            serde_json::from_value(fixture["processingBudget"].take()).unwrap();
        for case in cases {
            let fitted = fitted_size(case.input_size, case.target_size, case.fit);
            assert_eq!(fitted, case.fitted_size, "{:?}", case.input_size);
            let recipe = HdResizeRecipe {
                input_result_id: Uuid::nil(),
                source_size: case.input_size,
                input_size: case.input_size,
                target_size: case.target_size,
                fitted_size: fitted,
                fit: case.fit,
            };
            assert_eq!(recipe.fits_processing_budget(), case.fits, "{recipe:?}");
        }
    }
}
