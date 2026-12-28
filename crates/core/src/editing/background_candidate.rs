//! Product-level local background preparation. PNG and recipe publication is
//! delegated to project storage; no generation job is created.
use super::background::{
    BackgroundLeftover, Separation, background_leftover, border, edge_distance,
    exceeds_processing_limit, separate_background, suggest_tolerance,
};
use super::threshold_lineage::requires_gradients;
use super::{
    AlphaInspection, AlphaProfile, BACKGROUND_ALGORITHM_VERSION, BackgroundError, BackgroundMethod,
    ENCLOSED_BACKGROUND_ALGORITHM_VERSION, apply_alpha_threshold, encode_verified_png,
    inspect_background,
};
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, ProjectAssetsInput},
    projects::{OwnedProject, Projects},
    storage::project_files,
};
use image::{DynamicImage, GenericImageView};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, sync::Arc};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyBackgroundInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub method: BackgroundMethod,
    pub profile: AlphaProfile,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BackgroundRecipe {
    pub input_result_id: Uuid,
    pub method: BackgroundMethod,
    pub profile: AlphaProfile,
    #[serde(with = "project_files::relative_path")]
    pub preserved_path: PathBuf,
    pub preserved_sha256: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub threshold: Option<u8>,
}

impl BackgroundRecipe {
    pub(crate) fn is_operation(local: &project_files::LocalGeneration) -> bool {
        matches!(
            local.operation.as_str(),
            "removeBackground" | "alphaThreshold"
        )
    }

    pub(crate) fn from_record(local: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(local)
            || !matches!(
                local.algorithm_version.as_str(),
                "1" | "2" | BACKGROUND_ALGORITHM_VERSION | ENCLOSED_BACKGROUND_ALGORITHM_VERSION
            )
            || local.selection_id.is_some()
            || local.selection_sha256.is_some()
            || local.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(local.parameters)).ok()?;
        if recipe.input_result_id.is_nil()
            || recipe.method.removes_enclosed()
                != (local.algorithm_version == ENCLOSED_BACKGROUND_ALGORITHM_VERSION)
            || (local.operation == "alphaThreshold") != recipe.threshold.is_some()
            || (recipe.threshold.is_some() && recipe.profile != AlphaProfile::SingleObject)
        {
            return None;
        }
        Some(recipe)
    }

    pub(crate) fn to_record(&self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            operation: if self.threshold.is_some() {
                "alphaThreshold"
            } else {
                "removeBackground"
            }
            .into(),
            // Recipes without the new option keep the version older apps read.
            algorithm_version: if self.method.removes_enclosed() {
                ENCLOSED_BACKGROUND_ALGORITHM_VERSION
            } else {
                BACKGROUND_ALGORITHM_VERSION
            }
            .into(),
            parameters: serde_json::from_value(serde_json::json!(self))
                .expect("serializable recipe"),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BackgroundResult {
    pub candidate: Candidate,
    pub settings: BackgroundRecipe,
    pub alpha: AlphaInspection,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub requires_grid_preparation: bool,
}

impl From<project_files::StoredBackground> for BackgroundResult {
    fn from(saved: project_files::StoredBackground) -> Self {
        Self {
            requires_grid_preparation: saved
                .preparation
                .facts()
                .requires_grid(saved.candidate.width, saved.candidate.height),
            candidate: saved.candidate,
            settings: saved.settings,
            alpha: saved.alpha,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BackgroundCandidateError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved Candidate or preserved PNG is unavailable")]
    ArtifactUnavailable,
    #[error("Background separation needs manual review")]
    AmbiguousBackground,
    #[error("Background already prepared; adjust alpha from the preserved PNG")]
    BackgroundAlreadyPrepared,
    #[error("The source has no native transparency")]
    NoNativeAlpha,
    #[error("This profile does not support this operation")]
    UnsupportedProfile,
    #[error("Image exceeds the processing budget")]
    ProcessingLimit,
    #[error("This cutoff changes no pixel")]
    NoChanges,
    #[error("Could not save the background result")]
    WriteFailed,
}

impl From<BackgroundError> for BackgroundCandidateError {
    fn from(error: BackgroundError) -> Self {
        match error {
            BackgroundError::AmbiguousBackground => Self::AmbiguousBackground,
            BackgroundError::NoNativeAlpha => Self::NoNativeAlpha,
            BackgroundError::UnsupportedProfile => Self::UnsupportedProfile,
            BackgroundError::ProcessingLimit => Self::ProcessingLimit,
            BackgroundError::Cancelled => Self::ProjectRequired,
        }
    }
}

type Error = BackgroundCandidateError;
fn lease(projects: &Projects, id: Uuid) -> Result<Arc<OwnedProject>, Error> {
    projects
        .lease()
        .filter(|p| p.project.id == id)
        .ok_or(Error::ProjectRequired)
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundInspection {
    #[serde(flatten)]
    pub alpha: AlphaInspection,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub background_prepared: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub threshold: Option<u8>,
    /// The selected cutoff can be changed even if its output has binary alpha.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub has_preserved_partial_alpha: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample_color: Option<[u8; 3]>,
    /// The color distance that separates the sample color better than zero.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub suggested_tolerance: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub edge_distance: Option<u8>,
    /// Background color an earlier cutout left visible in this image.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub leftover: Option<BackgroundLeftover>,
    /// Background separation and cutoffs would refuse this image.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub exceeds_processing_limit: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BackgroundInspectionInput {
    pub project_id: uuid::Uuid,
    pub result_id: uuid::Uuid,
    pub chroma_key_color: Option<[u8; 3]>,
}

pub struct BackgroundRead {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}
pub fn prepare_background_read(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<BackgroundRead, Error> {
    Ok(BackgroundRead {
        project: lease(projects, input.project_id)?,
        input,
    })
}

impl BackgroundRead {
    fn check(&self) -> Result<(), Error> {
        if self.project.cancellation.is_cancelled() {
            Err(Error::ProjectRequired)
        } else {
            Ok(())
        }
    }
    fn image(&self) -> Result<DynamicImage, Error> {
        self.check()?;
        let image = project_files::background_input_image(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| Error::ArtifactUnavailable);
        self.check()?;
        image
    }
    fn ancestor(&self) -> Result<Option<BackgroundRecipe>, Error> {
        let ancestor = project_files::background_ancestor_recipe(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        );
        self.check()?;
        ancestor.map_err(|_| Error::ArtifactUnavailable)
    }

    fn has_local_transparency(&self, alpha: AlphaInspection) -> Result<bool, Error> {
        if !alpha.has_transparency || alpha.has_partial_alpha {
            return Ok(false);
        }
        let origin = project_files::background_origin_image(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        );
        self.check()?;
        let origin = origin.map_err(|_| Error::ArtifactUnavailable)?;
        Ok(!inspect_background(&origin).has_transparency)
    }

    /// The cutout this image comes from. Its file is not needed for anything
    /// else, so a missing one is no error here.
    fn cutout(&self) -> Option<DynamicImage> {
        project_files::background_ancestor_image(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        )
        .ok()
        .flatten()
    }

    pub fn inspect(self) -> Result<BackgroundInspection, Error> {
        self.inspect_with_color(None)
    }

    pub fn inspect_with_color(self, color: Option<[u8; 3]>) -> Result<BackgroundInspection, Error> {
        let image = self.image()?;
        let alpha = inspect_background(&image);
        let ancestor = self.ancestor()?;
        let sample_color = if !alpha.has_transparency
            || (ancestor.is_none() && self.has_local_transparency(alpha)?)
        {
            let opaque = |x, y| {
                let [r, g, b, a] = image.get_pixel(x, y).0;
                (a == 255).then_some([r, g, b])
            };
            border(image.width(), image.height())
                .find_map(|(x, y)| opaque(x, y))
                .or_else(|| {
                    image.pixels().find_map(|(_, _, pixel)| {
                        let [r, g, b, a] = pixel.0;
                        (a == 255).then_some([r, g, b])
                    })
                })
        } else {
            None
        };
        let (threshold, has_preserved_partial_alpha) = if ancestor
            .as_ref()
            .is_some_and(|recipe| recipe.threshold.is_some())
        {
            let source = project_files::alpha_threshold_source(
                &self.project.project.folder,
                self.input.result_id,
                &self.project.cancellation,
            );
            self.check()?;
            let (recipe, bytes) = source.map_err(|_| Error::ArtifactUnavailable)?;
            let threshold = recipe.and_then(|recipe| recipe.threshold);
            let partial = if threshold.is_some() {
                let decoder = project_files::bounded_png_decoder(&bytes)
                    .map_err(|_| Error::ArtifactUnavailable)?;
                let preserved =
                    DynamicImage::from_decoder(decoder).map_err(|_| Error::ArtifactUnavailable)?;
                inspect_background(&preserved).has_partial_alpha
            } else {
                false
            };
            (threshold, partial)
        } else {
            (None, false)
        };
        let suggested_tolerance = match sample_color {
            Some(color) if ancestor.is_none() => {
                suggest_tolerance(&image, color, &self.project.cancellation)?
            }
            _ => None,
        };
        let leftover = match &ancestor {
            Some(recipe) => background_leftover(
                &image,
                recipe.method,
                || self.cutout(),
                &self.project.cancellation,
            )?,
            None => None,
        };
        self.check()?;
        Ok(BackgroundInspection {
            alpha,
            background_prepared: ancestor.is_some(),
            threshold,
            has_preserved_partial_alpha,
            sample_color,
            suggested_tolerance,
            edge_distance: color
                .filter(|_| !exceeds_processing_limit(&image))
                .map(|color| edge_distance(&image, color)),
            leftover,
            exceeds_processing_limit: exceeds_processing_limit(&image),
        })
    }
    pub fn preview(self) -> Result<Vec<u8>, Error> {
        project_files::encode_preview(self.image()?).map_err(|_| Error::ArtifactUnavailable)
    }
}

pub fn inspect_candidate_background(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<BackgroundInspection, Error> {
    prepare_background_read(projects, input)?.inspect()
}
pub struct BackgroundList(Arc<OwnedProject>);
pub fn prepare_background_list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<BackgroundList, Error> {
    Ok(BackgroundList(lease(projects, input.project_id)?))
}
impl BackgroundList {
    pub fn run(self) -> Result<Vec<BackgroundResult>, Error> {
        if self.0.cancellation.is_cancelled() {
            return Err(Error::ProjectRequired);
        }
        let result =
            project_files::list_background_results(&self.0.project.folder, &self.0.cancellation)
                .map(|results| results.into_iter().map(BackgroundResult::from).collect())
                .map_err(|_| Error::ArtifactUnavailable);
        if self.0.cancellation.is_cancelled() {
            return Err(Error::ProjectRequired);
        }
        result
    }
}
pub fn list_background_results(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<BackgroundResult>, Error> {
    prepare_background_list(projects, input)?.run()
}

pub struct BackgroundOperation {
    read: BackgroundRead,
    input: ApplyBackgroundInput,
}

pub fn prepare_background_operation(
    projects: &Projects,
    input: ApplyBackgroundInput,
) -> Result<BackgroundOperation, Error> {
    Ok(BackgroundOperation {
        read: prepare_background_read(
            projects,
            ImportedSourceInput {
                project_id: input.project_id,
                result_id: input.result_id,
            },
        )?,
        input,
    })
}
pub fn apply_background(
    projects: &Projects,
    input: ApplyBackgroundInput,
) -> Result<BackgroundResult, Error> {
    prepare_background_operation(projects, input)?.run(ActionId::new())
}

impl BackgroundOperation {
    pub fn run(self, action_id: ActionId) -> Result<BackgroundResult, Error> {
        let result = self.apply(action_id);
        match &result {
            Ok(result) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %result.candidate.result_id, "Local background result saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Local background preparation failed")
            }
        }
        result
    }
    fn separate(&self, mark_enclosed: bool) -> Result<(Separation, bool), Error> {
        let image = self.read.image()?;
        if let Some(recipe) = self.read.ancestor()? {
            if recipe.profile == AlphaProfile::PreserveGradients
                && self.input.profile == AlphaProfile::SingleObject
            {
                return Err(Error::UnsupportedProfile);
            }
            return Err(Error::BackgroundAlreadyPrepared);
        }
        let alpha = inspect_background(&image);
        if !alpha.has_visible_pixels {
            return Err(Error::AmbiguousBackground);
        }
        let origin = project_files::origin_art_type(
            &self.read.project.project.folder,
            self.input.result_id,
            &self.read.project.cancellation,
        );
        self.read.check()?;
        let origin = origin.map_err(|_| Error::ArtifactUnavailable)?;
        if self.input.profile == AlphaProfile::SingleObject && requires_gradients(origin) {
            return Err(Error::UnsupportedProfile);
        }
        if matches!(self.input.method, BackgroundMethod::ChromaKey { .. })
            && alpha.has_transparency
            && !self.read.has_local_transparency(alpha)?
        {
            return Err(Error::AmbiguousBackground);
        }
        let native = self.input.method == BackgroundMethod::NativeAlpha
            || (self.input.method == BackgroundMethod::Auto && alpha.has_transparency);
        let separation = separate_background(
            &image,
            self.input.method,
            self.input.profile,
            mark_enclosed,
            &self.read.project.cancellation,
        )?;
        Ok((separation, native))
    }

    pub fn preview(self) -> Result<BackgroundImagePreview, Error> {
        let (separation, native) = self.separate(true)?;
        let enclosed_areas_count = (separation.enclosed > 0).then_some(separation.enclosed);
        if let Some(pieces) = separation.pieces {
            let mut preview = BackgroundImagePreview::encode(&separation.image, &self.read)?;
            preview.metadata.enclosed_areas_count = enclosed_areas_count;
            preview.enclosed_marks = separation.enclosed_marks;
            preview.metadata.separate_pieces_count = Some(pieces.count);
            preview.separate_pieces_png =
                Some(encode_verified_png(&pieces.mask).map_err(|_| Error::WriteFailed)?);
            self.read.check()?;
            return Ok(preview);
        }
        let result = self.result_image(&separation.image, native)?;
        let mut preview = BackgroundImagePreview::encode(&result, &self.read)?;
        preview.metadata.enclosed_areas_count = enclosed_areas_count;
        preview.enclosed_marks = separation.enclosed_marks;
        Ok(preview)
    }

    fn result_image(&self, preserved: &DynamicImage, native: bool) -> Result<DynamicImage, Error> {
        if native {
            return Ok(preserved.clone());
        }
        Ok(apply_alpha_threshold(
            preserved,
            None,
            self.input.profile,
            &self.read.project.cancellation,
        )?)
    }

    fn apply(&self, action_id: ActionId) -> Result<BackgroundResult, Error> {
        let (separation, native) = self.separate(false)?;
        if separation.pieces.is_some() {
            return Err(Error::AmbiguousBackground);
        }
        let preserved = separation.image;
        let result = self.result_image(&preserved, native)?;
        let preserved = encode_verified_png(&preserved).map_err(|_| Error::WriteFailed)?;
        let bytes = encode_verified_png(&result).map_err(|_| Error::WriteFailed)?;
        self.read.check()?;
        project_files::publish_background_result(
            &self.read.project,
            self.input,
            &bytes,
            &preserved,
            inspect_background(&result),
            action_id,
        )
        .map(BackgroundResult::from)
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                Error::ActionConflict
            } else if self.read.project.cancellation.is_cancelled() {
                Error::ProjectRequired
            } else {
                Error::WriteFailed
            }
        })
    }
}

/// The selected Candidate or approved Revision identifies the immutable
/// preserved PNG; callers cannot substitute a path, profile or source.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AlphaThresholdInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub threshold: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BackgroundImagePreviewMetadata {
    pub width: u32,
    pub height: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub separate_pieces_count: Option<u32>,
    /// Background-colored areas closed off by the art, removed or not.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enclosed_areas_count: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub changed_pixels: Option<u32>,
}

pub struct BackgroundImagePreview {
    pub metadata: BackgroundImagePreviewMetadata,
    pub png: Vec<u8>,
    pub separate_pieces_png: Option<Vec<u8>>,
    pub enclosed_marks: Vec<[u32; 2]>,
}

impl BackgroundImagePreview {
    fn encode(image: &DynamicImage, read: &BackgroundRead) -> Result<Self, Error> {
        let metadata = BackgroundImagePreviewMetadata {
            width: image.width(),
            height: image.height(),
            separate_pieces_count: None,
            enclosed_areas_count: None,
            changed_pixels: None,
        };
        let png = encode_verified_png(image).map_err(|_| Error::WriteFailed)?;
        read.check()?;
        Ok(Self {
            metadata,
            png,
            separate_pieces_png: None,
            enclosed_marks: Vec::new(),
        })
    }
}

pub struct AlphaThresholdOperation {
    read: BackgroundRead,
    input: AlphaThresholdInput,
}

pub fn prepare_alpha_threshold(
    projects: &Projects,
    input: AlphaThresholdInput,
) -> Result<AlphaThresholdOperation, Error> {
    Ok(AlphaThresholdOperation {
        read: prepare_background_read(
            projects,
            ImportedSourceInput {
                project_id: input.project_id,
                result_id: input.result_id,
            },
        )?,
        input,
    })
}

pub fn preview_alpha_threshold(
    projects: &Projects,
    input: AlphaThresholdInput,
) -> Result<BackgroundImagePreview, Error> {
    prepare_alpha_threshold(projects, input)?.preview()
}

pub fn apply_candidate_alpha_threshold(
    projects: &Projects,
    input: AlphaThresholdInput,
) -> Result<BackgroundResult, Error> {
    prepare_alpha_threshold(projects, input)?.run(ActionId::new())
}

struct ThresholdCalculation {
    method: BackgroundMethod,
    preserved: Vec<u8>,
    image: DynamicImage,
    changed_pixels: u32,
}

impl AlphaThresholdOperation {
    fn calculate(&self) -> Result<ThresholdCalculation, Error> {
        self.read.check()?;
        let token = &self.read.project.cancellation;
        let folder = &self.read.project.project.folder;
        let origin = project_files::origin_art_type(folder, self.input.result_id, token);
        let source = project_files::alpha_threshold_source(folder, self.input.result_id, token);
        self.read.check()?;
        let (recipe, preserved) = source.map_err(|_| Error::ArtifactUnavailable)?;
        if requires_gradients(origin.map_err(|_| Error::ArtifactUnavailable)?)
            || recipe
                .as_ref()
                .is_some_and(|recipe| recipe.profile == AlphaProfile::PreserveGradients)
        {
            return Err(Error::UnsupportedProfile);
        }
        let decoder = project_files::bounded_png_decoder(&preserved)
            .map_err(|_| Error::ArtifactUnavailable)?;
        let image = DynamicImage::from_decoder(decoder).map_err(|_| Error::ArtifactUnavailable)?;
        if !inspect_background(&image).has_transparency {
            return Err(Error::NoNativeAlpha);
        }
        let result = apply_alpha_threshold(
            &image,
            Some(self.input.threshold),
            AlphaProfile::SingleObject,
            token,
        )?;
        let current = if recipe.is_some() {
            self.read.image()?
        } else {
            image
        };
        let changed_pixels = count_alpha_changes(&current, &result, token)?;
        self.read.check()?;
        Ok(ThresholdCalculation {
            method: recipe.map_or(BackgroundMethod::NativeAlpha, |recipe| recipe.method),
            preserved,
            image: result,
            changed_pixels,
        })
    }

    pub fn preview(self) -> Result<BackgroundImagePreview, Error> {
        let calculation = self.calculate()?;
        let mut preview = BackgroundImagePreview::encode(&calculation.image, &self.read)?;
        preview.metadata.changed_pixels = Some(calculation.changed_pixels);
        Ok(preview)
    }

    pub fn run(self, action_id: ActionId) -> Result<BackgroundResult, Error> {
        let result = self.apply(action_id);
        match &result {
            Ok(saved) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %saved.candidate.result_id, threshold = self.input.threshold, "Local alpha threshold saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Local alpha threshold failed")
            }
        }
        result
    }

    fn apply(&self, action_id: ActionId) -> Result<BackgroundResult, Error> {
        let ThresholdCalculation {
            method,
            preserved,
            image: result,
            changed_pixels,
        } = self.calculate()?;
        // A second copy of the same picture is no result.
        if changed_pixels == 0 {
            return Err(Error::NoChanges);
        }
        let bytes = encode_verified_png(&result).map_err(|_| Error::WriteFailed)?;
        self.read.check()?;
        project_files::publish_threshold_result(
            &self.read.project,
            self.input,
            method,
            &bytes,
            &preserved,
            inspect_background(&result),
            action_id,
        )
        .map(BackgroundResult::from)
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                Error::ActionConflict
            } else if self.read.project.cancellation.is_cancelled() {
                Error::ProjectRequired
            } else {
                Error::WriteFailed
            }
        })
    }
}

fn count_alpha_changes(
    before: &DynamicImage,
    after: &DynamicImage,
    token: &CancellationToken,
) -> Result<u32, Error> {
    if before.dimensions() != after.dimensions() {
        return Err(Error::ArtifactUnavailable);
    }
    let mut changed = 0;
    // The cutoff preserves depth. Use the 16-bit iterator whenever either
    // image carries 16-bit samples; DynamicImage::pixels returns RGBA8.
    if before.color().bytes_per_pixel() > before.color().channel_count()
        || after.color().bytes_per_pixel() > after.color().channel_count()
    {
        let before = before.as_rgba16().map_or_else(
            || std::borrow::Cow::Owned(before.to_rgba16()),
            std::borrow::Cow::Borrowed,
        );
        let after = after.as_rgba16().map_or_else(
            || std::borrow::Cow::Owned(after.to_rgba16()),
            std::borrow::Cow::Borrowed,
        );
        for (index, (before, after)) in before.pixels().zip(after.pixels()).enumerate() {
            if index % 1024 == 0 && token.is_cancelled() {
                return Err(Error::ProjectRequired);
            }
            changed += u32::from(before[3] != after[3]);
        }
    } else {
        for (index, ((_, _, before), (_, _, after))) in
            before.pixels().zip(after.pixels()).enumerate()
        {
            if index % 1024 == 0 && token.is_cancelled() {
                return Err(Error::ProjectRequired);
            }
            changed += u32::from(before[3] != after[3]);
        }
    }
    Ok(changed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_version_4_recipes_clear_enclosed_areas() {
        let recipe = |remove_enclosed| BackgroundRecipe {
            input_result_id: Uuid::new_v4(),
            method: BackgroundMethod::ChromaKey {
                color: [255; 3],
                tolerance: 16,
                remove_pieces: false,
                remove_enclosed,
            },
            profile: AlphaProfile::SingleObject,
            preserved_path: "assets/knight/pre-threshold.png".into(),
            preserved_sha256: "a".repeat(64),
            threshold: None,
        };
        for (remove, own, other) in [(false, "3", "4"), (true, "4", "3")] {
            let recipe = recipe(remove);
            let mut record = recipe.to_record();
            assert_eq!(record.algorithm_version, own);
            assert_eq!(BackgroundRecipe::from_record(&record), Some(recipe));
            record.algorithm_version = other.into();
            assert_eq!(BackgroundRecipe::from_record(&record), None);
        }
    }
}
