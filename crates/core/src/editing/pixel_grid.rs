//! Local, repeatable preparation from the immutable Source. Detection is a
//! conservative proposal; its real-candidate calibration belongs to 12.03.
use super::{
    source_outline::{prepare_outline, protect_outline},
    source_palette::{Cancelled, SourcePalette},
};
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, ProjectAssetsInput, ResultMetadata},
    generation::{Grid, RevisionReference, TargetSize},
    projects::{OwnedProject, Projects},
    storage::project_files,
    styles::{Palette, palette_for_project, validate_palette},
};
use image::{DynamicImage, ImageBuffer, ImageDecoder, Primitive, Rgba, imageops};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, path::PathBuf, sync::Arc};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

type Rgba16Image = ImageBuffer<Rgba<u16>, Vec<u16>>;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PixelGrid {
    pub pitch_x: f64,
    pub pitch_y: f64,
    pub phase_x: f64,
    pub phase_y: f64,
}

impl PixelGrid {
    fn valid(self, width: u32, height: u32) -> bool {
        (1.0..=f64::from(width)).contains(&self.pitch_x)
            && (1.0..=f64::from(height)).contains(&self.pitch_y)
            && (0.0..self.pitch_x).contains(&self.phase_x)
            && (0.0..self.pitch_y).contains(&self.phase_y)
            && [self.pitch_x, self.pitch_y, self.phase_x, self.phase_y]
                .into_iter()
                .all(|value| (value * 4.0).fract() == 0.0)
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GridFit {
    Pad,
    Crop,
}

/// How many of the Source's own colors a result without a grid may use.
/// `All` keeps the blended colors of sharpened area sampling.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(try_from = "GridColorsValue", into = "GridColorsValue")]
pub enum GridColors {
    All,
    Limit(u8),
}

#[derive(Serialize, Deserialize)]
#[serde(untagged)]
enum GridColorsValue {
    Limit(u8),
    Name(String),
}

impl TryFrom<GridColorsValue> for GridColors {
    type Error = &'static str;

    fn try_from(value: GridColorsValue) -> Result<Self, Self::Error> {
        match value {
            GridColorsValue::Limit(limit @ (16 | 24 | 32 | 48)) => Ok(Self::Limit(limit)),
            GridColorsValue::Name(name) if name == "all" => Ok(Self::All),
            _ => Err("expected 16, 24, 32, 48 or \"all\""),
        }
    }
}

impl From<GridColors> for GridColorsValue {
    fn from(colors: GridColors) -> Self {
        match colors {
            GridColors::All => Self::Name("all".into()),
            GridColors::Limit(limit) => Self::Limit(limit),
        }
    }
}

const AUTOMATIC_COLORS: u8 = 32;

fn is_false(value: &bool) -> bool {
    !value
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyPixelGridInput {
    /// Explicit sampling overrides a saved measurement. Absent keeps the original recipe.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sampling: Option<GridSampling>,
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub target_size: TargetSize,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub manual_grid: Option<PixelGrid>,
    pub fit: GridFit,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette_id: Option<Uuid>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub alpha_threshold: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guide_revision_id: Option<Uuid>,
    /// Absent chooses automatically. Ignored when a grid is sampled.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub colors: Option<GridColors>,
    /// Fill the target with the visible content. Ignored when a grid is sampled.
    #[serde(default, skip_serializing_if = "is_false")]
    pub trim: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavePixelGridInput {
    pub grid: ApplyPixelGridInput,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub expected_palette: Option<Palette>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GridSampling {
    Auto,
    Area,
}

/// Source evidence is distinct from the selected Candidate's result identity.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GridSource {
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub has_alpha: bool,
}

impl From<Candidate> for GridSource {
    fn from(source: Candidate) -> Self {
        Self {
            source_id: source.source_id,
            image_path: source.image_path,
            sha256: source.sha256,
            width: source.width,
            height: source.height,
            has_alpha: source.has_alpha,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GridInspection {
    pub source: GridSource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preparation_input: Option<Candidate>,
    pub detected_grid: Option<PixelGrid>,
    pub inherited_palette: Option<Palette>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub starting_settings: Option<PixelGridRecipe>,
}

/// Developer-facing measurements for calibrating the detector. These are
/// edge-concentration scores, not probabilities or artwork quality ratings.
/// A rejected axis still reports its best measured proposal.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GridAxisEvidence {
    pub pitch: f64,
    pub phase: f64,
    pub edge_fraction: f64,
    pub confidence: f64,
    pub supported_boundaries: usize,
}

impl GridAxisEvidence {
    fn supports_concentration(self) -> bool {
        self.edge_fraction >= 0.65 && self.confidence >= 0.5
    }

    fn supports_grid(self) -> bool {
        self.supports_concentration() && self.supported_boundaries >= 3
    }
}

/// How far apart the two detected pitches may be.
const MAX_PITCH_RATIO: f64 = 1.25;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GridDetectionEvidence {
    pub x: Option<GridAxisEvidence>,
    pub y: Option<GridAxisEvidence>,
    /// Not evaluated when either axis fails its confidence gate.
    pub consistent_blocks: Option<bool>,
}

impl GridDetectionEvidence {
    fn supported_grid(self) -> Option<PixelGrid> {
        let (x, y) = self.x.zip(self.y)?;
        // Sprite pixels are square, apart from a slight stretch. A few straight
        // edges in flat art can line up with a very different pitch per axis.
        let square = x.pitch.max(y.pitch) <= x.pitch.min(y.pitch) * MAX_PITCH_RATIO;
        (square && x.supports_grid() && y.supports_grid()).then_some(PixelGrid {
            pitch_x: x.pitch,
            pitch_y: y.pitch,
            phase_x: x.phase,
            phase_y: y.phase,
        })
    }

    fn trusted_grid(self) -> Option<PixelGrid> {
        self.supported_grid()
            .filter(|_| self.consistent_blocks == Some(true))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PixelGridResult {
    pub candidate: Candidate,
    pub settings: PixelGridRecipe,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PixelGridError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved Source is unavailable")]
    ArtifactUnavailable,
    #[error("Invalid target size or grid measurement")]
    InvalidGrid,
    #[error("The Source exceeds the local processing budget")]
    ProcessingLimit,
    #[error("The saved palette is unavailable")]
    PaletteUnavailable,
    #[error("The palette changed after this preview")]
    StalePreview,
    #[error("The saved logical grid guide is unavailable")]
    GuideUnavailable,
    #[error("HD artwork is not grid-corrected")]
    HdUnsupported,
    #[error("Alpha threshold for background Candidates must use the preserved PNG")]
    BackgroundThresholdUnsupported,
    #[error("Could not save the grid correction")]
    WriteFailed,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GridGuide {
    pub revision: RevisionReference,
    pub logical_size: TargetSize,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PixelGridRecipe {
    pub input_result_id: Uuid,
    pub target_size: TargetSize,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub manual_grid: Option<PixelGrid>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub detected_grid: Option<PixelGrid>,
    pub fit: GridFit,
    pub silhouette_cropped: bool,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette: Option<Palette>,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub alpha_threshold: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guide: Option<GridGuide>,
    /// Requested color limit; absent means automatic, or that a grid was sampled.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub colors: Option<GridColors>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub trim: bool,
}

impl PixelGridRecipe {
    const OPERATION: &str = "pixelGrid";
    const VERSION: &str = "4";
    const REMAP_VERSION: &str = "5";
    const COLOR_VARIANT_VERSION: &str = "6";
    // The same three inputs prepared without a grid, from the Source palette.
    const PALETTE_VERSION: &str = "7";
    const PALETTE_REMAP_VERSION: &str = "8";
    const PALETTE_COLOR_VARIANT_VERSION: &str = "9";

    pub(crate) fn latest_version(uses_remap: bool, uses_color_variant: bool) -> &'static str {
        if uses_color_variant {
            Self::COLOR_VARIANT_VERSION
        } else if uses_remap {
            Self::REMAP_VERSION
        } else {
            Self::VERSION
        }
    }

    pub(crate) fn includes_remap(algorithm_version: &str) -> bool {
        matches!(
            algorithm_version,
            "3" | Self::REMAP_VERSION
                | Self::COLOR_VARIANT_VERSION
                | Self::PALETTE_REMAP_VERSION
                | Self::PALETTE_COLOR_VARIANT_VERSION
        )
    }

    pub(crate) fn includes_color_variant(algorithm_version: &str) -> bool {
        matches!(
            algorithm_version,
            Self::COLOR_VARIANT_VERSION | Self::PALETTE_COLOR_VARIANT_VERSION
        )
    }

    /// The version that records the same input prepared without a grid.
    fn without_grid(algorithm_version: &str) -> &'static str {
        if Self::includes_color_variant(algorithm_version) {
            Self::PALETTE_COLOR_VARIANT_VERSION
        } else if Self::includes_remap(algorithm_version) {
            Self::PALETTE_REMAP_VERSION
        } else {
            Self::PALETTE_VERSION
        }
    }

    fn samples_palette(algorithm_version: &str) -> bool {
        matches!(
            algorithm_version,
            Self::PALETTE_VERSION
                | Self::PALETTE_REMAP_VERSION
                | Self::PALETTE_COLOR_VARIANT_VERSION
        )
    }

    pub(crate) fn is_operation(record: &project_files::LocalGeneration) -> bool {
        record.operation == Self::OPERATION
    }

    pub(crate) fn from_record(record: &project_files::LocalGeneration) -> Option<Self> {
        if !Self::is_operation(record)
            // Legacy records retain their measured settings and verified PNG.
            || !(matches!(record.algorithm_version.as_str(), "1" | "2" | "3" | Self::VERSION | Self::REMAP_VERSION | Self::COLOR_VARIANT_VERSION)
                || Self::samples_palette(&record.algorithm_version))
            || record.selection_id.is_some()
            || record.selection_sha256.is_some()
            || record.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(record.parameters)).ok()?;
        let settings_match_version = if Self::samples_palette(&record.algorithm_version) {
            recipe.manual_grid.is_none() && recipe.detected_grid.is_none()
        } else {
            recipe.colors.is_none() && !recipe.trim
        };
        (settings_match_version
            && valid_pixel_grid_target(recipe.target_size)
            && !recipe.input_result_id.is_nil()
            && recipe.valid_for(
                project_files::MAX_PNG_DIMENSION,
                project_files::MAX_PNG_DIMENSION,
            )
            && recipe.guide.as_ref().is_none_or(|guide| {
                valid_pixel_grid_target(guide.logical_size) && !guide.revision.revision_id.is_nil()
            })
            && (!recipe.silhouette_cropped || recipe.fit == GridFit::Crop)
            && recipe.palette.as_ref().is_none_or(|palette| {
                !palette.id.is_nil() && validate_palette(&palette.name, &palette.colors).is_ok()
            }))
        .then_some(recipe)
    }

    pub(crate) fn valid_for(&self, width: u32, height: u32) -> bool {
        self.manual_grid
            .is_none_or(|grid| grid.valid(width, height))
            && self
                .detected_grid
                .is_none_or(|grid| grid.valid(width, height))
    }

    pub(crate) fn to_record(&self, algorithm_version: &str) -> project_files::LocalGeneration {
        let parameters: BTreeMap<String, serde_json::Value> =
            serde_json::from_value(serde_json::json!(self)).expect("serializable grid recipe");
        project_files::LocalGeneration {
            operation: Self::OPERATION.into(),
            algorithm_version: algorithm_version.into(),
            selection_id: None,
            selection_sha256: None,
            local_seed: None,
            parameters,
        }
    }
}

pub(crate) fn valid_pixel_grid_target(target: TargetSize) -> bool {
    (1..=128).contains(&target.width) && (1..=128).contains(&target.height)
}

fn lease(projects: &Projects, project_id: Uuid) -> Result<Arc<OwnedProject>, PixelGridError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .ok_or(PixelGridError::ProjectRequired)
        .inspect_err(
            |error| tracing::warn!(%project_id, ?error, "Grid operation requires an open Project"),
        )
}

fn ensure_open(token: &CancellationToken) -> Result<(), PixelGridError> {
    if token.is_cancelled() {
        Err(PixelGridError::ProjectRequired)
    } else {
        Ok(())
    }
}

struct LoadedGridSource {
    result: ResultMetadata,
    source: GridSource,
    preparation_input: Option<Candidate>,
    image: Rgba16Image,
    sixteen_bit: bool,
    inherited_palette: Option<Palette>,
    input_png: Vec<u8>,
    starting: Option<project_files::ApprovedGridStart>,
    mode: Grid,
    algorithm_version: &'static str,
}

pub struct GridSourceOperation {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_grid_source(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<GridSourceOperation, PixelGridError> {
    Ok(GridSourceOperation {
        project: lease(projects, input.project_id)?,
        input,
    })
}

impl GridSourceOperation {
    fn load(&self) -> Result<LoadedGridSource, PixelGridError> {
        let token = &self.project.cancellation;
        ensure_open(token)?;
        let result = self.load_source();
        // Storage validation can fail if the lease was cancelled during I/O
        // or palette membership verification. Closing a Project is not a
        // damaged Candidate, even when storage reports a record error.
        ensure_open(token)?;
        result
    }

    fn load_source(&self) -> Result<LoadedGridSource, PixelGridError> {
        let mode = project_files::grid_source_mode(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| PixelGridError::ArtifactUnavailable)?
        .ok_or(PixelGridError::HdUnsupported)?;
        let saved = project_files::grid_input_bytes(
            &self.project.project.folder,
            self.input.result_id,
            &self.project.cancellation,
        )
        .map_err(|_| PixelGridError::ArtifactUnavailable)?;
        let decoder = project_files::bounded_png_decoder(&saved.bytes)
            .map_err(|_| PixelGridError::ArtifactUnavailable)?;
        let (width, height) = decoder.dimensions();
        if !grid_source_within_budget(width, height) {
            return Err(PixelGridError::ProcessingLimit);
        }
        let sixteen_bit =
            decoder.color_type().bytes_per_pixel() > decoder.color_type().channel_count();
        let image = DynamicImage::from_decoder(decoder)
            .map_err(|_| PixelGridError::ArtifactUnavailable)?
            .into_rgba16();
        Ok(LoadedGridSource {
            result: saved.result,
            source: saved.source,
            preparation_input: saved.preparation_input,
            image,
            sixteen_bit,
            inherited_palette: saved.inherited_palette,
            input_png: saved.bytes,
            starting: saved.starting,
            mode,
            algorithm_version: saved.algorithm_version,
        })
    }

    pub fn inspect(self) -> Result<GridInspection, PixelGridError> {
        self.inspect_with_evidence()
            .map(|(inspection, _)| inspection)
    }

    fn inspect_with_evidence(
        self,
    ) -> Result<(GridInspection, GridDetectionEvidence), PixelGridError> {
        let result = (|| {
            let LoadedGridSource {
                source,
                preparation_input,
                image,
                inherited_palette,
                starting,
                ..
            } = self.load()?;
            let starting_settings = starting.map(|start| start.settings);
            let evidence = detect_with_guide(
                &image,
                starting_settings
                    .as_ref()
                    .and_then(|settings| settings.guide.as_ref()),
                &self.project.cancellation,
            )?;
            let inspection = GridInspection {
                source,
                preparation_input,
                detected_grid: starting_settings.as_ref().map_or_else(
                    || evidence.trusted_grid(),
                    |settings| settings.detected_grid,
                ),
                inherited_palette,
                starting_settings,
            };
            Ok((inspection, evidence))
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Grid inspection failed"))
    }

    pub fn preview(self) -> Result<Vec<u8>, PixelGridError> {
        let result = (|| {
            let LoadedGridSource {
                image, sixteen_bit, ..
            } = self.load()?;
            ensure_open(&self.project.cancellation)?;
            project_files::encode_editor_image(dynamic(image, sixteen_bit))
                .map_err(|_| PixelGridError::ArtifactUnavailable)
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Grid Source preview failed"))
    }
}

pub fn inspect_pixel_grid(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<GridInspection, PixelGridError> {
    prepare_grid_source(projects, input)?.inspect()
}

/// Run the same local inspection used by the editor, retaining the measured
/// per-axis evidence for reproducible calibration without changing IPC.
pub fn inspect_pixel_grid_with_evidence(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<(GridInspection, GridDetectionEvidence), PixelGridError> {
    prepare_grid_source(projects, input)?.inspect_with_evidence()
}

/// Transient preparation, not a new saved Candidate or an approval.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GridPreviewMetadata {
    pub input_candidate: ResultMetadata,
    pub source: GridSource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preparation_input: Option<Candidate>,
    pub settings: PixelGridRecipe,
    pub target_sha256: String,
    pub has_transparency: bool,
    pub grid_detection_skipped: bool,
    /// How these pixels were made. Absent for an unchanged approved image.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sampling: Option<GridSamplingReport>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GridSamplingMethod {
    /// One Source color per grid cell. Colors and trim do not apply.
    Grid,
    /// Sharpened area colors, which may be mixtures.
    Area,
    /// Only colors of the Source, up to the limit.
    Palette,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GridTrim {
    Off,
    Applied,
    /// The content already fills the frame at least as well.
    NotNeeded,
    /// Nothing is visible.
    Empty,
    /// A grid is sampled on its own lattice, so the frame stays.
    GridUnsupported,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GridSamplingReport {
    pub method: GridSamplingMethod,
    pub trim: GridTrim,
}

pub struct GridPreview {
    pub(crate) algorithm_version: String,
    pub metadata: GridPreviewMetadata,
    pub input_png: Vec<u8>,
    pub target_png: Vec<u8>,
}

pub struct PixelGridOperation {
    source: GridSourceOperation,
    input: ApplyPixelGridInput,
}

pub fn prepare_pixel_grid(
    projects: &Projects,
    input: ApplyPixelGridInput,
) -> Result<PixelGridOperation, PixelGridError> {
    let source = prepare_grid_source(
        projects,
        ImportedSourceInput {
            project_id: input.project_id,
            result_id: input.result_id,
        },
    )?;
    Ok(PixelGridOperation { source, input })
}

pub fn apply_pixel_grid(
    projects: &Projects,
    input: ApplyPixelGridInput,
) -> Result<PixelGridResult, PixelGridError> {
    prepare_pixel_grid(projects, input)?.run(ActionId::new())
}

pub fn save_pixel_grid(
    projects: &Projects,
    input: SavePixelGridInput,
) -> Result<PixelGridResult, PixelGridError> {
    prepare_pixel_grid(projects, input.grid)?
        .run_checked(input.expected_palette.as_ref(), ActionId::new())
}

pub fn preview_pixel_grid(
    projects: &Projects,
    input: ApplyPixelGridInput,
) -> Result<GridPreview, PixelGridError> {
    prepare_pixel_grid(projects, input)?.preview()
}

impl PixelGridOperation {
    pub fn run(self, action_id: ActionId) -> Result<PixelGridResult, PixelGridError> {
        self.save_prepared(self.prepare(false), action_id)
    }

    pub fn run_checked(
        self,
        expected_palette: Option<&Palette>,
        action_id: ActionId,
    ) -> Result<PixelGridResult, PixelGridError> {
        let preview = self.prepare(true).and_then(|preview| {
            if preview.metadata.settings.palette.as_ref() == expected_palette {
                Ok(preview)
            } else {
                Err(PixelGridError::StalePreview)
            }
        });
        self.save_prepared(preview, action_id)
    }

    fn save_prepared(
        &self,
        preview: Result<GridPreview, PixelGridError>,
        action_id: ActionId,
    ) -> Result<PixelGridResult, PixelGridError> {
        let result = preview.and_then(|preview| self.publish(preview, action_id));
        match &result {
            Ok(result) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, result_id = %result.candidate.result_id, "Pixel grid result saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, ?error, "Pixel grid correction failed")
            }
        }
        result
    }

    fn publish(
        &self,
        preview: GridPreview,
        action_id: ActionId,
    ) -> Result<PixelGridResult, PixelGridError> {
        let GridPreviewMetadata {
            input_candidate,
            source,
            settings,
            ..
        } = preview.metadata;
        ensure_open(&self.source.project.cancellation)?;
        let candidate = project_files::publish_grid_result(
            &self.source.project,
            &input_candidate,
            &source,
            &preview.target_png,
            settings.to_record(&preview.algorithm_version),
            settings.target_size,
            action_id,
        )
        .map_err(|error| {
            if error == project_files::PublishError::ActionConflict {
                PixelGridError::ActionConflict
            } else if self.source.project.cancellation.is_cancelled() {
                PixelGridError::ProjectRequired
            } else {
                PixelGridError::WriteFailed
            }
        })?;
        Ok(PixelGridResult {
            candidate,
            settings,
        })
    }

    pub fn preview(self) -> Result<GridPreview, PixelGridError> {
        self.prepare(true).inspect_err(|error| {
            tracing::warn!(
                project_id = %self.input.project_id, input_result_id = %self.input.result_id,
                ?error, "Pixel grid preview failed"
            )
        })
    }

    fn prepare(&self, respect_generation_intent: bool) -> Result<GridPreview, PixelGridError> {
        let input = self.input;
        if input.sampling == Some(GridSampling::Area)
            && (input.manual_grid.is_some() || input.guide_revision_id.is_some())
        {
            return Err(PixelGridError::InvalidGrid);
        }
        if !valid_pixel_grid_target(input.target_size) {
            return Err(PixelGridError::InvalidGrid);
        }
        let LoadedGridSource {
            result: input_result,
            source,
            preparation_input,
            image,
            sixteen_bit,
            inherited_palette,
            input_png,
            starting,
            mode,
            algorithm_version,
        } = self.source.load()?;
        if input
            .manual_grid
            .is_some_and(|grid| !grid.valid(image.width(), image.height()))
        {
            return Err(PixelGridError::InvalidGrid);
        }
        if preparation_input.is_some() && input.alpha_threshold.is_some() {
            return Err(PixelGridError::BackgroundThresholdUnsupported);
        }
        let token = &self.source.project.cancellation;
        let guide = input
            .guide_revision_id
            .map(|id| {
                project_files::resolve_grid_guide(&self.source.project, id)
                    .map_err(|_| PixelGridError::GuideUnavailable)
            })
            .transpose()?;
        // Re-grid against the immutable Source. Preserve the approved
        // measurement (including the intentional absence of a detected grid)
        // until the user changes the grid itself.
        let restored_grid = starting
            .as_ref()
            .map(|start| &start.settings)
            .filter(|settings| {
                settings.manual_grid == input.manual_grid && settings.guide == guide
            });
        let detected_grid = if input.sampling == Some(GridSampling::Area) {
            None
        } else if input.sampling == Some(GridSampling::Auto) {
            detect_with_guide(&image, guide.as_ref(), token)?.trusted_grid()
        } else if let Some(settings) = restored_grid {
            settings.detected_grid
        } else if respect_generation_intent
            && mode == Grid::None
            && input.manual_grid.is_none()
            && guide.is_none()
        {
            None
        } else {
            detect_with_guide(&image, guide.as_ref(), token)?.trusted_grid()
        };
        let grid_detection_skipped = input.sampling == Some(GridSampling::Area)
            || mode == Grid::None
                && input.manual_grid.is_none()
                && detected_grid.is_none()
                && guide.is_none()
                && (restored_grid.is_some() || respect_generation_intent);
        let palette = match input.palette_id {
            Some(id) => Some(
                palette_for_project(&self.source.project.project, id)
                    .map_err(|_| PixelGridError::PaletteUnavailable)?
                    .ok_or(PixelGridError::PaletteUnavailable)?,
            ),
            None => inherited_palette,
        };
        let grid = input.manual_grid.or(detected_grid);
        // A grid keeps its own cell colors and framing; record only settings
        // that shaped the pixels.
        let (colors, trim) = if grid.is_some() {
            (None, false)
        } else {
            (input.colors, input.trim)
        };
        if let Some(start) = starting
            && let Some(png) = start.png
            && start.settings.detected_grid == detected_grid
            && start.settings.manual_grid == input.manual_grid
            && start.settings.target_size == input.target_size
            && start.settings.fit == input.fit
            && start.settings.palette == palette
            && start.settings.alpha_threshold == input.alpha_threshold
            && start.settings.guide == guide
            && start.settings.colors == colors
            && start.settings.trim == trim
        {
            // Untouched settings preserve the approved image, even if a
            // historic grid algorithm differs from today's implementation.
            let decoder = project_files::bounded_png_decoder(&png)
                .map_err(|_| PixelGridError::ArtifactUnavailable)?;
            let approved = DynamicImage::from_decoder(decoder)
                .map_err(|_| PixelGridError::ArtifactUnavailable)?;
            let has_transparency = has_transparency(&approved);
            let mut settings = start.settings;
            settings.input_result_id = input_result.result_id;
            ensure_open(token)?;
            return Ok(GridPreview {
                algorithm_version: start.algorithm_version,
                metadata: GridPreviewMetadata {
                    target_sha256: input_result.sha256.clone(),
                    input_candidate: input_result,
                    source,
                    preparation_input,
                    settings,
                    has_transparency,
                    grid_detection_skipped,
                    sampling: None,
                },
                input_png,
                target_png: png,
            });
        }
        let algorithm_version = if grid.is_some() {
            algorithm_version
        } else {
            PixelGridRecipe::without_grid(algorithm_version)
        };
        let content = if trim {
            trim_to_content(&image, &input, token)?
        } else {
            Content::untrimmed(if input.trim {
                GridTrim::GridUnsupported
            } else {
                GridTrim::Off
            })
        };
        let FittedImage {
            image: mut result,
            silhouette_cropped,
            method,
        } = fit_image(
            content.image.as_ref().unwrap_or(&image),
            grid,
            &input,
            content.margin,
            content.trim == GridTrim::Applied,
            token,
        )?;
        binarize_alpha(&mut result, input.alpha_threshold);
        let mut output = dynamic(result, sixteen_bit);
        if let Some(palette) = &palette {
            output = super::constrain_colors(output, palette, token)
                .map_err(|_| PixelGridError::WriteFailed)?;
        }
        let has_transparency = has_transparency(&output);
        let bytes = super::encode_verified_png(&output).map_err(|_| PixelGridError::WriteFailed)?;
        ensure_open(token)?;
        let settings = PixelGridRecipe {
            input_result_id: input_result.result_id,
            target_size: input.target_size,
            manual_grid: input.manual_grid,
            detected_grid,
            fit: input.fit,
            silhouette_cropped,
            palette,
            alpha_threshold: input.alpha_threshold,
            guide,
            colors,
            trim,
        };
        Ok(GridPreview {
            algorithm_version: algorithm_version.into(),
            metadata: GridPreviewMetadata {
                input_candidate: input_result,
                source,
                preparation_input,
                settings,
                target_sha256: project_files::png_hash(&bytes),
                has_transparency,
                grid_detection_skipped,
                sampling: Some(GridSamplingReport {
                    method,
                    trim: content.trim,
                }),
            },
            input_png,
            target_png: bytes,
        })
    }
}

fn has_transparency(image: &DynamicImage) -> bool {
    match image {
        DynamicImage::ImageRgba8(image) => image.pixels().any(|pixel| pixel[3] < u8::MAX),
        DynamicImage::ImageRgba16(image) => image.pixels().any(|pixel| pixel[3] < u16::MAX),
        _ => false,
    }
}

pub fn list_pixel_grid_results(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<PixelGridResult>, PixelGridError> {
    prepare_grid_list(projects, input)?.run()
}

pub struct GridListOperation {
    project: Arc<OwnedProject>,
}

pub fn prepare_grid_list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<GridListOperation, PixelGridError> {
    Ok(GridListOperation {
        project: lease(projects, input.project_id)?,
    })
}

impl GridListOperation {
    pub fn run(self) -> Result<Vec<PixelGridResult>, PixelGridError> {
        ensure_open(&self.project.cancellation)?;
        project_files::list_grid_results(&self.project.project.folder, &self.project.cancellation)
            .map_err(|_| PixelGridError::ArtifactUnavailable)
            .inspect_err(|error| tracing::warn!(project_id = %self.project.project.id, ?error, "Grid list failed"))
    }
}

pub struct GridResultPreview {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_grid_result_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<GridResultPreview, PixelGridError> {
    Ok(GridResultPreview {
        project: lease(projects, input.project_id)?,
        input,
    })
}

impl GridResultPreview {
    pub fn run(self) -> Result<Vec<u8>, PixelGridError> {
        ensure_open(&self.project.cancellation)?;
        project_files::grid_result_preview(&self.project.project.folder, self.input.result_id, &self.project.cancellation)
            .map_err(|_| PixelGridError::ArtifactUnavailable)
            .inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Grid result preview failed"))
    }
}

fn dynamic(image: Rgba16Image, sixteen_bit: bool) -> DynamicImage {
    let image = DynamicImage::ImageRgba16(image);
    if sixteen_bit {
        image
    } else {
        DynamicImage::ImageRgba8(image.into_rgba8())
    }
}

// Premultiplied edge energy ignores hidden RGB and weights visible colors by
// alpha. Accumulate X and Y independently over the entire visible Source.
fn edge<T: Primitive>(a: Rgba<T>, b: Rgba<T>) -> u64
where
    u64: From<T>,
{
    let (aa, ba) = (u64::from(a[3]), u64::from(b[3]));
    if a == b || (aa == 0 && ba == 0) {
        return 0;
    }
    let alpha = aa.abs_diff(ba) * u64::from(T::DEFAULT_MAX_VALUE);
    alpha
        + (0..3)
            .map(|c| (u64::from(a[c]) * aa).abs_diff(u64::from(b[c]) * ba))
            .sum::<u64>()
}

pub(crate) fn grid_source_within_budget(width: u32, height: u32) -> bool {
    u64::from(width) * u64::from(height) * 8 <= project_files::MAX_PNG_OUTPUT_BYTES
}

pub(crate) fn detect_import_sprite_size(image: &DynamicImage) -> Option<TargetSize> {
    // The detector needs three repeated boundaries on each axis.
    if image.width() < 6 || image.height() < 6 {
        return None;
    }
    let token = CancellationToken::new();
    let grid = match image {
        DynamicImage::ImageRgba8(image) => detect_with_guide(image, None, &token),
        DynamicImage::ImageRgba16(image) => detect_with_guide(image, None, &token),
        DynamicImage::ImageRgb8(_) | DynamicImage::ImageLuma8(_) | DynamicImage::ImageLumaA8(_) => {
            detect_with_guide(&image.to_rgba8(), None, &token)
        }
        _ => detect_with_guide(&image.to_rgba16(), None, &token),
    }
    .ok()?
    .trusted_grid()?;
    let (width, height) = logical_size((image.width(), image.height()), grid);
    let size = TargetSize { width, height };
    let whole_cells = |source, cells, pitch, phase: f64| {
        phase == 0.0 && f64::from(source) == f64::from(cells) * pitch
    };
    (valid_pixel_grid_target(size)
        && whole_cells(image.width(), width, grid.pitch_x, grid.phase_x)
        && whole_cells(image.height(), height, grid.pitch_y, grid.phase_y))
    .then_some(size)
}

fn detect_with_guide<T: Primitive>(
    image: &ImageBuffer<Rgba<T>, Vec<T>>,
    guide: Option<&GridGuide>,
    token: &CancellationToken,
) -> Result<GridDetectionEvidence, PixelGridError>
where
    u64: From<T>,
    Rgba<T>: image::Pixel<Subpixel = T>,
{
    let (width, height) = image.dimensions();
    let mut x_edges = vec![0_u64; width as usize];
    let mut y_edges = vec![0_u64; height as usize];
    let stride = width as usize * 4;
    let mut upper: Option<&[[T; 4]]> = None;
    for (y, row) in image.as_raw().chunks_exact(stride).enumerate() {
        ensure_open(token)?;
        let (row, _) = row.as_chunks();
        let pixels = || row.iter().copied().map(Rgba);
        for (energy, (left, right)) in x_edges[1..].iter_mut().zip(pixels().zip(pixels().skip(1))) {
            *energy += edge(left, right);
        }
        if let Some(upper) = upper {
            y_edges[y] = pixels()
                .zip(upper.iter().copied().map(Rgba))
                .map(|(a, b)| edge(a, b))
                .sum();
        }
        upper = Some(row);
    }
    if let Some(guide) = guide {
        let preferred =
            |length, cells| (f64::from(length) * 4.0 / f64::from(cells)).round() as usize;
        let mut guided = GridDetectionEvidence {
            x: axis_grid(&x_edges, Some(preferred(width, guide.logical_size.width))),
            y: axis_grid(&y_edges, Some(preferred(height, guide.logical_size.height))),
            consistent_blocks: None,
        };
        if let Some(grid) = guided.supported_grid()
            && consistent_blocks(image, grid, token)?
        {
            guided.consistent_blocks = Some(true);
            return Ok(guided);
        }
    }
    let mut evidence = GridDetectionEvidence {
        x: axis_grid(&x_edges, None),
        y: axis_grid(&y_edges, None),
        consistent_blocks: None,
    };
    // Axis projections alone may match unrelated textures. Require similar
    // premultiplied colors within visible cell interiors as well.
    if let Some(grid) = evidence.supported_grid() {
        evidence.consistent_blocks =
            Some(consistent_blocks(image, grid, token)? && enlarges_a_sprite(image, grid, token)?);
        if evidence.consistent_blocks == Some(true) {
            use_largest_cells(image, &mut evidence, token)?;
        }
    }
    Ok(evidence)
}

/// Colors closer than this share of the full range look the same.
const SAME_COLOR: u64 = 16;
/// Images up to this size can be sprites themselves.
const SPRITE_EDGE: u32 = 128;
/// A small image may be a sprite already, and its edges can line up by chance.
/// A grid in it counts only when no cell holds two colors inside its edges,
/// which softening can mix.
fn enlarges_a_sprite<T: Primitive>(
    image: &ImageBuffer<Rgba<T>, Vec<T>>,
    grid: PixelGrid,
    token: &CancellationToken,
) -> Result<bool, PixelGridError>
where
    u64: From<T>,
    Rgba<T>: image::Pixel<Subpixel = T>,
{
    let (width, height) = image.dimensions();
    if width.max(height) > SPRITE_EDGE {
        return Ok(true);
    }
    let ox = cell_origin(grid.pitch_x, grid.phase_x);
    let oy = cell_origin(grid.pitch_y, grid.phase_y);
    let max_deviation = u64::from(T::DEFAULT_MAX_VALUE).pow(2) / SAME_COLOR;
    let (columns, rows) = logical_size((width, height), grid);
    for row in 0..rows {
        ensure_open(token)?;
        let (top, bottom) = cell_interior(cell_bounds(row, oy, grid.pitch_y, height));
        for column in 0..columns {
            let (left, right) = cell_interior(cell_bounds(column, ox, grid.pitch_x, width));
            let first = *image.get_pixel(left, top);
            for y in top..bottom {
                for x in left..right {
                    if edge(*image.get_pixel(x, y), first) > max_deviation {
                        return Ok(false);
                    }
                }
            }
        }
    }
    Ok(true)
}

/// Rounding and compression can favor a fraction of the real cell. When whole
/// groups of cells share one color everywhere, the group is the real cell.
fn use_largest_cells<T: Primitive>(
    image: &ImageBuffer<Rgba<T>, Vec<T>>,
    evidence: &mut GridDetectionEvidence,
    token: &CancellationToken,
) -> Result<(), PixelGridError>
where
    u64: From<T>,
    Rgba<T>: image::Pixel<Subpixel = T>,
{
    let (Some(x), Some(y)) = (&mut evidence.x, &mut evidence.y) else {
        return Ok(());
    };
    let (width, height) = image.dimensions();
    let cells = |length: u32, pitch: f64| (f64::from(length) / pitch).round() as u32;
    let (columns, rows) = (cells(width, x.pitch), cells(height, y.pitch));
    let means = cell_means(image, (columns, rows), token)?;
    // A detail of one detected cell stops the merge.
    let same = |a: [f64; 4], b: [f64; 4]| {
        let range = (u64::from(T::DEFAULT_MAX_VALUE) as f64).powi(2);
        let difference: f64 = a.iter().zip(b).map(|(a, b)| (a - b).abs()).sum();
        difference * SAME_COLOR as f64 <= range
    };
    let group = (2..=columns.min(rows) / SMALLEST_SPRITE)
        .rev()
        .filter(|group| columns % group == 0 && rows % group == 0)
        .find(|group| {
            means.iter().enumerate().all(|(index, mean)| {
                let (column, row) = (index as u32 % columns, index as u32 / columns);
                let first = (row - row % group) * columns + column - column % group;
                same(*mean, means[first as usize])
            })
        });
    if let Some(group) = group {
        (x.pitch, x.phase) = whole_frame_grid(width, columns / group);
        (y.pitch, y.phase) = whole_frame_grid(height, rows / group);
    }
    Ok(())
}

/// The premultiplied mean color inside each of this many equal cells. Pixels
/// at the edges of a cell stay out, where compression mixes two cells.
fn cell_means<T: Primitive>(
    image: &ImageBuffer<Rgba<T>, Vec<T>>,
    (columns, rows): (u32, u32),
    token: &CancellationToken,
) -> Result<Vec<[f64; 4]>, PixelGridError>
where
    u64: From<T>,
    Rgba<T>: image::Pixel<Subpixel = T>,
{
    let inner = |index: u32, count: u32, length: u32| {
        let line = |index: u32| f64::from(index) * f64::from(length) / f64::from(count);
        let (from, to) = (line(index).round() as u32, line(index + 1).round() as u32);
        let inset = (to - from) / 4;
        (from + inset, to - inset)
    };
    let max = u64::from(T::DEFAULT_MAX_VALUE);
    let mut means = Vec::with_capacity((columns * rows) as usize);
    for row in 0..rows {
        ensure_open(token)?;
        let (top, bottom) = inner(row, rows, image.height());
        for column in 0..columns {
            let (left, right) = inner(column, columns, image.width());
            let mut sum = [0_u64; 4];
            for y in top..bottom {
                for x in left..right {
                    let pixel = image.get_pixel(x, y);
                    let alpha = u64::from(pixel[3]);
                    for channel in 0..3 {
                        sum[channel] += u64::from(pixel[channel]) * alpha;
                    }
                    sum[3] += alpha * max;
                }
            }
            let count = f64::from((bottom - top) * (right - left));
            means.push(sum.map(|sum| sum as f64 / count));
        }
    }
    Ok(means)
}

/// Smaller art of a few plain shapes would fit almost any larger cell.
const SMALLEST_SPRITE: u32 = 16;

/// The quarter-pixel grid closest to this many equal cells over the image.
fn whole_frame_grid(length: u32, cells: u32) -> (f64, f64) {
    let exact = f64::from(length) / f64::from(cells);
    let pitch = (exact * 4.0).round() / 4.0;
    // Share the rounding drift between both ends.
    let drift = (f64::from(cells) * (exact - pitch) * 2.0).round() / 4.0;
    (pitch, drift.rem_euclid(pitch))
}

/// Track the strongest supported candidate separately from the strongest
/// observed pattern, so rejection is measurable without certifying a grid.
#[derive(Default)]
struct AxisSearch {
    best_supported: Option<GridAxisEvidence>,
    best_observed: Option<GridAxisEvidence>,
}

impl AxisSearch {
    fn observe(
        &mut self,
        mut proposal: GridAxisEvidence,
        prefer_larger_tie: bool,
        count_boundaries: impl FnOnce() -> usize,
    ) {
        let improves = |best: Option<GridAxisEvidence>| {
            best.is_none_or(|best| {
                proposal.confidence > best.confidence + 1e-9
                    || (prefer_larger_tie
                        && proposal.confidence >= best.confidence - 1e-9
                        && proposal.pitch > best.pitch)
            })
        };
        let observed = improves(self.best_observed);
        let supported = proposal.supports_concentration() && improves(self.best_supported);
        if !observed && !supported {
            return;
        }
        proposal.supported_boundaries = count_boundaries();
        if observed {
            self.best_observed = Some(proposal);
        }
        if supported && proposal.supports_grid() {
            self.best_supported = Some(proposal);
        }
    }

    fn finish(self) -> Option<GridAxisEvidence> {
        self.best_supported.or(self.best_observed)
    }
}

fn axis_grid(edges: &[u64], preferred_quarters: Option<usize>) -> Option<GridAxisEvidence> {
    let total = edges.iter().sum::<u64>() as f64;
    if total == 0.0 {
        return None;
    }
    let mut search = AxisSearch::default();
    for pitch in 2..=128.min(edges.len() / 3) {
        if preferred_quarters.is_some_and(|preferred| pitch * 4 != preferred) {
            continue;
        }
        let mut phases = vec![0_u64; pitch];
        for (index, &energy) in edges.iter().enumerate() {
            phases[index % pitch] += energy;
        }
        for phase in 0..pitch {
            // A softened boundary may put energy on adjacent pixels. Use the
            // two adjacent bins only, so a checkerboard cannot certify every pitch.
            let neighbor = (phase + 1) % pitch;
            let soft = pitch >= 4 && phases[neighbor] > 0;
            let (energy, bins) = if soft {
                (phases[phase] + phases[neighbor], 2)
            } else {
                (phases[phase], 1)
            };
            let fraction = energy as f64 / total;
            let baseline = bins as f64 / pitch as f64;
            let score = (fraction - baseline) / (1.0 - baseline);
            search.observe(
                GridAxisEvidence {
                    pitch: pitch as f64,
                    phase: phase as f64,
                    edge_fraction: fraction,
                    confidence: score,
                    supported_boundaries: 0,
                },
                true,
                || {
                    // Adjacent softened samples of one boundary count once,
                    // even across the end of the folded period.
                    edges
                        .iter()
                        .enumerate()
                        .filter(|&(_, value)| *value as f64 / total >= 0.005)
                        .filter_map(|(index, _)| {
                            let delta = index as i64 - phase as i64;
                            let offset = delta.rem_euclid(pitch as i64);
                            (offset < bins as i64).then_some(delta.div_euclid(pitch as i64))
                        })
                        .collect::<std::collections::BTreeSet<_>>()
                        .len()
                },
            );
        }
    }
    // Quarter-pixel folding captures large grids whose pixel boundaries drift
    // relative to integer Source coordinates. Require repeated, distinct
    // boundaries and concentrated edge energy (not just a favorable phase).
    for pitch in 48..=512.min(edges.len() / 3 * 4) {
        if preferred_quarters.is_some_and(|preferred| pitch != preferred) {
            continue;
        }
        let mut phases = vec![0_u64; pitch];
        for (index, &energy) in edges.iter().enumerate() {
            phases[index * 4 % pitch] += energy;
        }
        // Three-Source-pixel window centered on the estimated boundary.
        let radius = 6;
        let mut energy: u64 = (0..=2 * radius)
            .map(|i| phases[(pitch + i - radius) % pitch])
            .sum();
        for phase in 0..pitch {
            let fraction = energy as f64 / total;
            let baseline = (2 * radius + 1) as f64 / pitch as f64;
            let score = (fraction - baseline) / (1.0 - baseline);
            search.observe(
                GridAxisEvidence {
                    pitch: pitch as f64 / 4.0,
                    phase: phase as f64 / 4.0,
                    edge_fraction: fraction,
                    confidence: score,
                    supported_boundaries: 0,
                },
                false,
                || {
                    let mut boundaries = std::collections::BTreeSet::new();
                    for (index, &value) in edges.iter().enumerate() {
                        if value as f64 / total < 0.005 {
                            continue;
                        }
                        let delta = index as i64 * 4 - phase as i64;
                        let boundary = (delta as f64 / pitch as f64).round() as i64;
                        if (delta - boundary * pitch as i64).abs() <= radius as i64 {
                            boundaries.insert(boundary);
                        }
                    }
                    boundaries.len()
                },
            );
            energy -= phases[(pitch + phase - radius) % pitch];
            energy += phases[(phase + radius + 1) % pitch];
        }
    }
    search.finish()
}

fn cell_origin(pitch: f64, phase: f64) -> f64 {
    // Only include cells containing at least one Source pixel center.
    if phase <= 0.5 { phase } else { phase - pitch }
}

/// Pixel centers belong to half-open fractional cells, including edge
/// fragments. This creates no empty cells even for subpixel offsets.
fn cell_bounds(index: u32, origin: f64, pitch: f64, limit: u32) -> (u32, u32) {
    let bound = |edge: f64| (edge - 0.5).ceil().clamp(0.0, f64::from(limit)) as u32;
    (
        bound(origin + f64::from(index) * pitch),
        bound(origin + f64::from(index + 1) * pitch),
    )
}

/// Softening mixes the edge pixels of neighboring cells.
fn cell_interior((from, to): (u32, u32)) -> (u32, u32) {
    if to - from >= 4 {
        (from + 1, to - 1)
    } else {
        (from, to)
    }
}

fn logical_size((width, height): (u32, u32), grid: PixelGrid) -> (u32, u32) {
    let count = |limit: u32, pitch, phase| {
        ((f64::from(limit) - 0.5 - cell_origin(pitch, phase)) / pitch).floor() as u32 + 1
    };
    (
        count(width, grid.pitch_x, grid.phase_x),
        count(height, grid.pitch_y, grid.phase_y),
    )
}

fn consistent_blocks<T: Primitive>(
    image: &ImageBuffer<Rgba<T>, Vec<T>>,
    grid: PixelGrid,
    token: &CancellationToken,
) -> Result<bool, PixelGridError>
where
    u64: From<T>,
    Rgba<T>: image::Pixel<Subpixel = T>,
{
    let (width, height) = logical_size(image.dimensions(), grid);
    let ox = cell_origin(grid.pitch_x, grid.phase_x);
    let oy = cell_origin(grid.pitch_y, grid.phase_y);
    let mut visible = 0_u64;
    let mut inconsistent = 0_u64;
    let max_deviation = u64::from(T::DEFAULT_MAX_VALUE).pow(2) / 4;
    for cy in 0..height {
        ensure_open(token)?;
        let (top, bottom) = cell_interior(cell_bounds(cy, oy, grid.pitch_y, image.height()));
        for cx in 0..width {
            let (left, right) = cell_interior(cell_bounds(cx, ox, grid.pitch_x, image.width()));
            let center = *image.get_pixel((left + right) / 2, (top + bottom) / 2);
            for y in top..bottom {
                for x in left..right {
                    let pixel = *image.get_pixel(x, y);
                    if u64::from(pixel[3]) == 0 && u64::from(center[3]) == 0 {
                        continue;
                    }
                    visible += 1;
                    if edge(pixel, center) > max_deviation {
                        inconsistent += 1;
                    }
                }
            }
        }
    }
    Ok(visible > 0 && inconsistent * 5 <= visible)
}

fn sample_cells(
    image: &Rgba16Image,
    grid: PixelGrid,
    token: &CancellationToken,
) -> Result<Rgba16Image, PixelGridError> {
    let ox = cell_origin(grid.pitch_x, grid.phase_x);
    let oy = cell_origin(grid.pitch_y, grid.phase_y);
    let (width, height) = logical_size(image.dimensions(), grid);
    let mut logical = Rgba16Image::new(width, height);
    let center = |index: u32, origin: f64, pitch: f64, limit: u32| {
        let (left, right) = cell_bounds(index, origin, pitch, limit);
        (left + right) / 2
    };
    for y in 0..height {
        ensure_open(token)?;
        for x in 0..width {
            logical.put_pixel(
                x,
                y,
                *image.get_pixel(
                    center(x, ox, grid.pitch_x, image.width()),
                    center(y, oy, grid.pitch_y, image.height()),
                ),
            );
        }
    }
    Ok(logical)
}

/// Empty target pixels kept on each side of trimmed content.
#[derive(Clone, Copy, Default)]
struct Margin {
    x: u32,
    y: u32,
}

struct Content {
    /// Absent when the whole Source is used.
    image: Option<Rgba16Image>,
    margin: Margin,
    trim: GridTrim,
}

impl Content {
    fn untrimmed(trim: GridTrim) -> Self {
        Self {
            image: None,
            margin: Margin::default(),
            trim,
        }
    }
}

fn fit_scale(source: (u32, u32), target: (u32, u32), fit: GridFit) -> f64 {
    let x = f64::from(target.0) / f64::from(source.0);
    let y = f64::from(target.1) / f64::from(source.1);
    match fit {
        GridFit::Pad => x.min(y),
        GridFit::Crop => x.max(y),
    }
}

/// Cut away edges that would be transparent anyway. Content that would not
/// grow keeps the original frame, so trimming never shrinks a sprite.
fn trim_to_content(
    image: &Rgba16Image,
    input: &ApplyPixelGridInput,
    token: &CancellationToken,
) -> Result<Content, PixelGridError> {
    let cutoff = alpha_cutoff(input.alpha_threshold);
    let (mut left, mut top, mut right, mut bottom) = (u32::MAX, u32::MAX, 0, 0);
    for (y, row) in image.enumerate_rows() {
        ensure_open(token)?;
        for (x, _, pixel) in row {
            if pixel[3] >= cutoff {
                (left, right) = (left.min(x), right.max(x + 1));
                (top, bottom) = (top.min(y), y + 1);
            }
        }
    }
    if right == 0 {
        return Ok(Content::untrimmed(GridTrim::Empty));
    }
    let target = input.target_size;
    let margin = Margin {
        x: u32::from(target.width > 2),
        y: u32::from(target.height > 2),
    };
    let size = (right - left, bottom - top);
    let inner = (target.width - 2 * margin.x, target.height - 2 * margin.y);
    if fit_scale(size, inner, GridFit::Pad)
        <= fit_scale(
            image.dimensions(),
            (target.width, target.height),
            GridFit::Pad,
        )
    {
        return Ok(Content::untrimmed(GridTrim::NotNeeded));
    }
    Ok(Content {
        image: Some(imageops::crop_imm(image, left, top, size.0, size.1).to_image()),
        margin,
        trim: GridTrim::Applied,
    })
}

struct FittedImage {
    image: Rgba16Image,
    silhouette_cropped: bool,
    method: GridSamplingMethod,
}

/// Fit in Source space so phase and pitch affect sampling, not framing.
fn fit_image(
    source: &Rgba16Image,
    grid: Option<PixelGrid>,
    input: &ApplyPixelGridInput,
    margin: Margin,
    trimmed: bool,
    token: &CancellationToken,
) -> Result<FittedImage, PixelGridError> {
    let target = input.target_size;
    let fit = if grid.is_none() && input.trim {
        GridFit::Pad
    } else {
        input.fit
    };
    let sampled = grid
        .map(|grid| sample_cells(source, grid, token).map(|cells| (grid, cells)))
        .transpose()?;
    let (w, h) = (f64::from(source.width()), f64::from(source.height()));
    let (tw, th) = (f64::from(target.width), f64::from(target.height));
    let scale = fit_scale(
        source.dimensions(),
        (target.width - 2 * margin.x, target.height - 2 * margin.y),
        fit,
    );
    // Without shrinking there is nothing to mix, so automatic keeps every color.
    let limit = match input.colors {
        _ if grid.is_some() => None,
        Some(GridColors::All) => None,
        Some(GridColors::Limit(limit)) => Some(limit),
        None => (scale < 1.0).then_some(AUTOMATIC_COLORS),
    };
    let mut palette = limit
        .map(|limit| SourcePalette::from_image(source, limit, token))
        .transpose()
        .map_err(|Cancelled| PixelGridError::ProjectRequired)?
        .flatten();
    let (mut ox, mut oy) = ((tw - w * scale) / 2.0, (th - h * scale) / 2.0);
    if trimmed {
        // Start content on a whole pixel, or centering could split a line one
        // pixel wide into two halves too faint to keep.
        (ox, oy) = (ox.round(), oy.round());
    }
    let cutoff = alpha_cutoff(input.alpha_threshold);
    let outline = palette
        .as_mut()
        .filter(|_| scale < 1.0)
        .map(|palette| {
            prepare_outline(
                source,
                palette,
                (target.width, target.height),
                scale,
                (ox, oy),
                cutoff,
                token,
            )
        })
        .transpose()
        .map_err(|Cancelled| PixelGridError::ProjectRequired)?
        .flatten();
    let colors = palette.as_ref().map_or(0, SourcePalette::len);
    let mut area_cells = Vec::new();
    // Alpha-weighted coverage of each palette color, cell after cell.
    let mut coverage = Vec::new();
    if sampled.is_none() {
        let cells = (target.width * target.height) as usize;
        area_cells.reserve_exact(cells);
        coverage.resize(cells * colors, 0.0);
        for y in 0..target.height {
            ensure_open(token)?;
            for x in 0..target.width {
                let cell = area_cells.len();
                area_cells.push(sample_area(
                    source,
                    (f64::from(x) - ox) / scale,
                    (f64::from(y) - oy) / scale,
                    (f64::from(x + 1) - ox) / scale,
                    (f64::from(y + 1) - oy) / scale,
                    palette
                        .as_mut()
                        .map(|palette| (palette, &mut coverage[cell * colors..][..colors])),
                    token,
                )?);
            }
        }
    }
    let mut output = Rgba16Image::new(target.width, target.height);
    for y in 0..target.height {
        ensure_open(token)?;
        for x in 0..target.width {
            let left = (f64::from(x) - ox) / scale;
            let top = (f64::from(y) - oy) / scale;
            let right = (f64::from(x + 1) - ox) / scale;
            let bottom = (f64::from(y + 1) - oy) / scale;
            let pixel = if let Some((grid, cells)) = &sampled {
                let cx = (left + right) / 2.0;
                let cy = (top + bottom) / 2.0;
                if cx >= 0.0 && cx < w && cy >= 0.0 && cy < h {
                    let cell = |position: f64, pitch, phase, count: u32| {
                        let index = ((position.floor() + 0.5 - cell_origin(pitch, phase)) / pitch)
                            .floor() as u32;
                        index.min(count - 1)
                    };
                    *cells.get_pixel(
                        cell(cx, grid.pitch_x, grid.phase_x, cells.width()),
                        cell(cy, grid.pitch_y, grid.phase_y, cells.height()),
                    )
                } else {
                    Rgba([0; 4])
                }
            } else {
                let mut pixel = sharpen_area_cell(&area_cells, target, x, y);
                if let Some(palette) = &palette
                    && pixel[3] != 0
                {
                    let cell = (target.width * y + x) as usize;
                    let [r, g, b] = palette.vote(
                        [pixel[0], pixel[1], pixel[2]],
                        &coverage[cell * colors..][..colors],
                    );
                    pixel = Rgba([r, g, b, pixel[3]]);
                }
                pixel
            };
            output.put_pixel(x, y, pixel);
        }
    }
    if let (Some(palette), Some(outline)) = (&palette, outline) {
        protect_outline(outline, &mut output, palette, cutoff);
    }
    let mut cropped = false;
    if fit == GridFit::Crop {
        // Check the Source, not only sampled cell centers: a thin silhouette
        // may disappear when sampling and must not hide an explicit crop risk.
        for (x, y, pixel) in source.enumerate_pixels() {
            if x == 0 {
                ensure_open(token)?;
            }
            if pixel[3] >= cutoff
                && (f64::from(x) * scale + ox < -1e-9
                    || f64::from(y) * scale + oy < -1e-9
                    || f64::from(x + 1) * scale + ox > tw + 1e-9
                    || f64::from(y + 1) * scale + oy > th + 1e-9)
            {
                cropped = true;
                break;
            }
        }
    }
    Ok(FittedImage {
        image: output,
        silhouette_cropped: cropped,
        method: if grid.is_some() {
            GridSamplingMethod::Grid
        } else if palette.is_some() {
            GridSamplingMethod::Palette
        } else {
            GridSamplingMethod::Area
        },
    })
}

const DEFAULT_ALPHA_THRESHOLD: u8 = 128;

/// The lowest alpha that stays visible; fully transparent never does.
fn alpha_cutoff(threshold: Option<u8>) -> u16 {
    (u16::from(threshold.unwrap_or(DEFAULT_ALPHA_THRESHOLD)) * 257).max(1)
}

fn binarize_alpha(image: &mut Rgba16Image, threshold: Option<u8>) {
    let cutoff = alpha_cutoff(threshold);
    for pixel in image.pixels_mut() {
        if pixel[3] >= cutoff {
            pixel[3] = u16::MAX;
        } else {
            *pixel = Rgba([0; 4]);
        }
    }
}

struct AreaCell {
    rgb_sum: [f64; 3],
    alpha_sum: f64,
    coverage: u16,
    min: [u16; 3],
    max: [u16; 3],
}

fn sample_area(
    image: &Rgba16Image,
    l: f64,
    t: f64,
    r: f64,
    b: f64,
    mut palette: Option<(&mut SourcePalette, &mut [f64])>,
    token: &CancellationToken,
) -> Result<AreaCell, PixelGridError> {
    let mut cell = AreaCell {
        rgb_sum: [0.0; 3],
        alpha_sum: 0.0,
        coverage: 0,
        min: [u16::MAX; 3],
        max: [0; 3],
    };
    for y in t.floor().max(0.0) as u32..b.ceil().min(f64::from(image.height())) as u32 {
        ensure_open(token)?;
        let overlap_y = b.min(f64::from(y + 1)) - t.max(f64::from(y));
        for x in l.floor().max(0.0) as u32..r.ceil().min(f64::from(image.width())) as u32 {
            let overlap_x = r.min(f64::from(x + 1)) - l.max(f64::from(x));
            let pixel = image.get_pixel(x, y);
            let weight = f64::from(pixel[3]) * (overlap_x * overlap_y);
            cell.alpha_sum += weight;
            if pixel[3] != 0
                && let Some((palette, coverage)) = &mut palette
            {
                coverage[palette.label(pixel)] += weight;
            }
            // Ignore floating-point spill across cell boundaries when finding the visible range.
            let in_range = pixel[3] != 0 && overlap_x > 1e-6 && overlap_y > 1e-6;
            for c in 0..3 {
                cell.rgb_sum[c] += f64::from(pixel[c]) * weight;
                if in_range {
                    cell.min[c] = cell.min[c].min(pixel[c]);
                    cell.max[c] = cell.max[c].max(pixel[c]);
                }
            }
        }
    }
    cell.coverage = (cell.alpha_sum / ((r - l) * (b - t))).round() as u16;
    Ok(cell)
}

fn sharpen_area_cell(cells: &[AreaCell], target: TargetSize, x: u32, y: u32) -> Rgba<u16> {
    let cell_at = |x, y| &cells[(target.width * y + x) as usize];
    let cell = cell_at(x, y);
    if cell.coverage == 0 {
        return Rgba([0; 4]);
    }
    let mut rgb_sum = [0.0; 3];
    let mut alpha_sum = 0.0;
    for ny in y.saturating_sub(1)..=(y + 1).min(target.height - 1) {
        for nx in x.saturating_sub(1)..=(x + 1).min(target.width - 1) {
            let neighbor = cell_at(nx, ny);
            alpha_sum += neighbor.alpha_sum;
            for (sum, color) in rgb_sum.iter_mut().zip(neighbor.rgb_sum) {
                *sum += color;
            }
        }
    }
    let mut output = [0, 0, 0, cell.coverage];
    for (c, sum) in rgb_sum.into_iter().enumerate() {
        let average = cell.rgb_sum[c] / cell.alpha_sum;
        let neighborhood = sum / alpha_sum;
        output[c] = (average + (average - neighborhood))
            .clamp(f64::from(cell.min[c]), f64::from(cell.max[c]))
            .round() as u16;
    }
    Rgba(output)
}
