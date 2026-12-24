//! Product-level local background preparation. PNG and recipe publication is
//! delegated to project storage; no generation job is created.
use super::background::{SeparatePieces, border, exceeds_processing_limit, separate_background};
use super::threshold_lineage::{
    requires_gradients, threshold_ancestor, threshold_grid_recipe, threshold_input_eligible,
    threshold_target,
};
use super::{
    AlphaInspection, AlphaProfile, BACKGROUND_ALGORITHM_VERSION, BackgroundError, BackgroundMethod,
    apply_alpha_threshold, encode_verified_png, inspect_background,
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
                "1" | BACKGROUND_ALGORITHM_VERSION
            )
            || local.selection_id.is_some()
            || local.selection_sha256.is_some()
            || local.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(local.parameters)).ok()?;
        if recipe.input_result_id.is_nil()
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
            algorithm_version: BACKGROUND_ALGORITHM_VERSION.into(),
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

pub(crate) const DEFAULT_THRESHOLD_TARGET: crate::generation::TargetSize =
    crate::generation::TargetSize {
        width: 32,
        height: 32,
    };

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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample_color: Option<[u8; 3]>,
    /// Background separation and cutoffs would refuse this image.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub exceeds_processing_limit: bool,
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

    pub fn inspect(self) -> Result<BackgroundInspection, Error> {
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
        self.check()?;
        Ok(BackgroundInspection {
            alpha,
            background_prepared: ancestor.is_some(),
            threshold: ancestor.and_then(|recipe| recipe.threshold),
            sample_color,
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
    fn separate(&self) -> Result<(DynamicImage, Option<SeparatePieces>), Error> {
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
        Ok(separate_background(
            &image,
            self.input.method,
            self.input.profile,
            &self.read.project.cancellation,
        )?)
    }

    pub fn preview(self) -> Result<BackgroundImagePreview, Error> {
        let (preserved, pieces) = self.separate()?;
        if let Some(pieces) = pieces {
            let mut preview = BackgroundImagePreview::encode(&preserved, &self.read)?;
            preview.metadata.separate_pieces_count = Some(pieces.count);
            preview.separate_pieces_png =
                Some(encode_verified_png(&pieces.mask).map_err(|_| Error::WriteFailed)?);
            self.read.check()?;
            return Ok(preview);
        }
        BackgroundImagePreview::encode(&self.result_image(&preserved)?, &self.read)
    }

    fn result_image(&self, preserved: &DynamicImage) -> Result<DynamicImage, Error> {
        Ok(apply_alpha_threshold(
            preserved,
            None,
            self.input.profile,
            &self.read.project.cancellation,
        )?)
    }

    fn apply(&self, action_id: ActionId) -> Result<BackgroundResult, Error> {
        let (preserved, pieces) = self.separate()?;
        if pieces.is_some() {
            return Err(Error::AmbiguousBackground);
        }
        let result = self.result_image(&preserved)?;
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
}

pub struct BackgroundImagePreview {
    pub metadata: BackgroundImagePreviewMetadata,
    pub png: Vec<u8>,
    pub separate_pieces_png: Option<Vec<u8>>,
}

impl BackgroundImagePreview {
    fn encode(image: &DynamicImage, read: &BackgroundRead) -> Result<Self, Error> {
        let metadata = BackgroundImagePreviewMetadata {
            width: image.width(),
            height: image.height(),
            separate_pieces_count: None,
        };
        let png = encode_verified_png(image).map_err(|_| Error::WriteFailed)?;
        read.check()?;
        Ok(Self {
            metadata,
            png,
            separate_pieces_png: None,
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
    recipe: BackgroundRecipe,
    preserved: Vec<u8>,
    image: DynamicImage,
    target: Option<crate::generation::TargetSize>,
    grid: Option<super::PixelGridRecipe>,
}

impl AlphaThresholdOperation {
    fn calculate(&self) -> Result<ThresholdCalculation, Error> {
        self.read.check()?;
        let token = &self.read.project.cancellation;
        let folder = &self.read.project.project.folder;
        let lineage = project_files::lineage(folder, self.input.result_id, token);
        self.read.check()?;
        let lineage = lineage.map_err(|_| Error::ArtifactUnavailable)?;
        let selected = lineage
            .first()
            .filter(|step| threshold_input_eligible(step))
            .ok_or(Error::ArtifactUnavailable)?;
        let origin = &lineage[threshold_ancestor(&lineage).ok_or(Error::ArtifactUnavailable)?];
        let source = project_files::background_preserved(
            folder,
            &selected.record_path,
            &origin.record_path,
            token,
        );
        self.read.check()?;
        let (recipe, preserved) = source.map_err(|_| Error::ArtifactUnavailable)?;
        let grid = threshold_grid_recipe(&lineage).map(|(settings, _)| settings);
        let target = grid
            .as_ref()
            .map(|settings| settings.target_size)
            .or_else(|| threshold_target(&lineage));
        if recipe.profile != AlphaProfile::SingleObject {
            return Err(Error::UnsupportedProfile);
        }
        let decoder = project_files::bounded_png_decoder(&preserved)
            .map_err(|_| Error::ArtifactUnavailable)?;
        let image = DynamicImage::from_decoder(decoder).map_err(|_| Error::ArtifactUnavailable)?;
        let result =
            apply_alpha_threshold(&image, Some(self.input.threshold), recipe.profile, token)?;
        self.read.check()?;
        if !inspect_background(&result).has_visible_pixels {
            return Err(Error::AmbiguousBackground);
        }
        Ok(ThresholdCalculation {
            recipe,
            preserved,
            image: result,
            target,
            grid,
        })
    }

    pub fn preview(self) -> Result<BackgroundImagePreview, Error> {
        let ThresholdCalculation {
            image,
            target,
            grid,
            ..
        } = self.calculate()?;
        let target = target.unwrap_or(DEFAULT_THRESHOLD_TARGET);
        let preview = super::pixel_grid::alpha_target_preview(
            image,
            target,
            grid.as_ref(),
            &self.read.project.cancellation,
        );
        self.read.check()?;
        BackgroundImagePreview::encode(&preview?, &self.read)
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
            recipe,
            preserved,
            image: result,
            ..
        } = self.calculate()?;
        let bytes = encode_verified_png(&result).map_err(|_| Error::WriteFailed)?;
        self.read.check()?;
        project_files::publish_threshold_result(
            &self.read.project,
            self.input,
            recipe,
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
