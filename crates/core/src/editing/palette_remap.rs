//! Explicit, local palette transformation, not a persistent Palette Lock.
use super::{
    PaletteLockError, active_lease, ensure_open, lock_png_with_changes, verify_membership,
};
use crate::{
    ActionId,
    assets::{Candidate, ImportedSourceInput, ProjectAssetsInput},
    projects::{OwnedProject, Projects},
    storage::project_files,
    styles::{Palette, palette_for_project, validate_palette},
};
use image::DynamicImage;
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::Arc};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PaletteRemapInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub palette_id: Uuid,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyPaletteRemapInput {
    pub remap: PaletteRemapInput,
    pub expected_sha256: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PaletteRemapResult {
    pub candidate: Candidate,
    pub input_result_id: Uuid,
    pub palette: Palette,
}

#[derive(Debug)]
pub struct PaletteRemapPreview {
    pub before_png: Vec<u8>,
    pub after_png: Vec<u8>,
    pub sha256: String,
    pub changed: bool,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaletteRemapError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved palette is unavailable")]
    PaletteUnavailable,
    #[error("The saved candidate is unavailable")]
    ArtifactUnavailable,
    #[error("The saved candidate requires target-size preparation")]
    PreparationRequired,
    #[error("Image and palette combination exceeds processing budget")]
    ProcessingLimit,
    #[error("Could not save the remap result")]
    WriteFailed,
    #[error("The preview no longer matches the remap result")]
    StalePreview,
    #[error("All visible colors already match the palette")]
    NoChanges,
}

impl From<PaletteLockError> for PaletteRemapError {
    fn from(error: PaletteLockError) -> Self {
        match error {
            PaletteLockError::ProjectRequired => Self::ProjectRequired,
            PaletteLockError::PaletteUnavailable => Self::PaletteUnavailable,
            PaletteLockError::ArtifactUnavailable => Self::ArtifactUnavailable,
            PaletteLockError::ProcessingLimit => Self::ProcessingLimit,
            PaletteLockError::WriteFailed => Self::WriteFailed,
            PaletteLockError::ActionConflict => Self::ActionConflict,
        }
    }
}

pub struct PaletteRemapOperation {
    project: Arc<OwnedProject>,
    input: PaletteRemapInput,
}

pub fn prepare_palette_remap(
    projects: &Projects,
    input: PaletteRemapInput,
) -> Result<PaletteRemapOperation, PaletteRemapError> {
    Ok(PaletteRemapOperation {
        project: active_lease(projects, input.project_id)?,
        input,
    })
}

pub fn preview_palette_remap(
    projects: &Projects,
    input: PaletteRemapInput,
) -> Result<PaletteRemapPreview, PaletteRemapError> {
    prepare_palette_remap(projects, input)?.preview()
}

pub fn apply_palette_remap(
    projects: &Projects,
    input: ApplyPaletteRemapInput,
) -> Result<PaletteRemapResult, PaletteRemapError> {
    prepare_palette_remap(projects, input.remap)?.apply(&input.expected_sha256, ActionId::new())
}

struct ComputedRemap {
    source: Candidate,
    palette: Palette,
    original: Vec<u8>,
    after: Vec<u8>,
    changed: bool,
}

impl PaletteRemapOperation {
    fn compute(&self) -> Result<ComputedRemap, PaletteRemapError> {
        let cancellation = &self.project.cancellation;
        ensure_open(cancellation)?;
        let palette = palette_for_project(&self.project.project, self.input.palette_id)
            .map_err(|_| PaletteRemapError::PaletteUnavailable)?
            .ok_or(PaletteRemapError::PaletteUnavailable)?;
        let (source, original) = project_files::prepared_edit_input(
            &self.project.project.folder,
            self.input.result_id,
            cancellation,
        )
        .map_err(|_| PaletteRemapError::ArtifactUnavailable)?
        .ok_or(PaletteRemapError::PreparationRequired)?;
        let decoder = project_files::verified_candidate_decoder(&source, &original)
            .map_err(|_| PaletteRemapError::ArtifactUnavailable)?;
        let (after, changed) = lock_png_with_changes(decoder, &palette, cancellation)?;
        ensure_open(cancellation)?;
        Ok(ComputedRemap {
            source,
            palette,
            original,
            after,
            changed,
        })
    }

    pub fn preview(self) -> Result<PaletteRemapPreview, PaletteRemapError> {
        let result = (|| {
            let ComputedRemap {
                source,
                original,
                after: after_png,
                changed,
                ..
            } = self.compute()?;
            let decoder = project_files::verified_candidate_decoder(&source, &original)
                .map_err(|_| PaletteRemapError::ArtifactUnavailable)?;
            let before = DynamicImage::from_decoder(decoder)
                .map_err(|_| PaletteRemapError::ArtifactUnavailable)?;
            let before_png = super::encode_verified_png(&before)?;
            ensure_open(&self.project.cancellation)?;
            Ok(PaletteRemapPreview {
                sha256: project_files::png_hash(&after_png),
                before_png,
                after_png,
                changed,
            })
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, palette_id = %self.input.palette_id, ?error, "Palette remap preview failed"))
    }

    pub fn apply(
        self,
        expected_sha256: &str,
        action_id: ActionId,
    ) -> Result<PaletteRemapResult, PaletteRemapError> {
        let result = (|| {
            let ComputedRemap {
                source,
                palette,
                after,
                changed,
                ..
            } = self.compute()?;
            if project_files::png_hash(&after) != expected_sha256 {
                return Err(PaletteRemapError::StalePreview);
            }
            ensure_open(&self.project.cancellation)?;
            if !changed {
                return Err(PaletteRemapError::NoChanges);
            }
            let recipe = PaletteRemapRecipe {
                input_result_id: source.result_id,
                palette,
            };
            let candidate = project_files::publish_palette_remap(
                &self.project,
                &source,
                &after,
                &recipe,
                action_id,
            )
            .map_err(|error| {
                if error == project_files::PublishError::ActionConflict {
                    PaletteRemapError::ActionConflict
                } else if self.project.cancellation.is_cancelled() {
                    PaletteRemapError::ProjectRequired
                } else {
                    PaletteRemapError::WriteFailed
                }
            })?;
            Ok(PaletteRemapResult {
                candidate,
                input_result_id: recipe.input_result_id,
                palette: recipe.palette,
            })
        })();
        match &result {
            Ok(saved) => {
                tracing::info!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, palette_id = %self.input.palette_id, result_id = %saved.candidate.result_id, "Palette remap saved")
            }
            Err(error) => {
                tracing::warn!(project_id = %self.input.project_id, input_result_id = %self.input.result_id, palette_id = %self.input.palette_id, ?error, "Palette remap failed")
            }
        }
        result
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PaletteRemapRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) palette: Palette,
}

impl PaletteRemapRecipe {
    const OPERATION: &str = "paletteRemap";
    const VERSION: &str = super::PALETTE_LOCK_VERSION;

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
            || recipe.palette.id.is_nil()
            || validate_palette(&recipe.palette.name, &recipe.palette.colors).is_err()
        {
            return None;
        }
        Some(recipe)
    }

    pub(crate) fn to_record(&self) -> project_files::LocalGeneration {
        project_files::LocalGeneration {
            selection_id: None,
            selection_sha256: None,
            operation: Self::OPERATION.into(),
            parameters: BTreeMap::from([
                (
                    "inputResultId".into(),
                    serde_json::json!(self.input_result_id),
                ),
                ("palette".into(), serde_json::json!(self.palette)),
            ]),
            local_seed: None,
            algorithm_version: Self::VERSION.into(),
        }
    }
}

pub struct PaletteRemapList {
    project: Arc<OwnedProject>,
}

pub fn prepare_palette_remap_list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<PaletteRemapList, PaletteRemapError> {
    let project = active_lease(projects, input.project_id)
        .map_err(PaletteRemapError::from)
        .inspect_err(|error| tracing::warn!(project_id = %input.project_id, ?error, "Palette remap list unavailable"))?;
    Ok(PaletteRemapList { project })
}

pub fn list_palette_remap_results(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<Vec<PaletteRemapResult>, PaletteRemapError> {
    prepare_palette_remap_list(projects, input)?.run()
}

impl PaletteRemapList {
    pub fn run(self) -> Result<Vec<PaletteRemapResult>, PaletteRemapError> {
        let result = (|| {
            let cancellation = &self.project.cancellation;
            ensure_open(cancellation)?;
            let results = project_files::list_palette_remap_results(
                &self.project.project.folder,
                cancellation,
            );
            ensure_open(cancellation)?;
            results.map_err(|_| PaletteRemapError::ArtifactUnavailable)
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.project.project.id, ?error, "Palette remap list failed"))
    }
}

pub struct SavedPaletteRemapPreview {
    project: Arc<OwnedProject>,
    input: ImportedSourceInput,
}

pub fn prepare_saved_palette_remap_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<SavedPaletteRemapPreview, PaletteRemapError> {
    Ok(SavedPaletteRemapPreview {
        project: active_lease(projects, input.project_id)?,
        input,
    })
}

pub fn palette_remap_preview(
    projects: &Projects,
    input: ImportedSourceInput,
) -> Result<Vec<u8>, PaletteRemapError> {
    prepare_saved_palette_remap_preview(projects, input)?.run()
}

impl SavedPaletteRemapPreview {
    pub fn run(self) -> Result<Vec<u8>, PaletteRemapError> {
        let result = (|| {
            let cancellation = &self.project.cancellation;
            ensure_open(cancellation)?;
            let (result, image) = project_files::read_palette_remap_result(
                &self.project.project.folder,
                self.input.result_id,
            )
            .map_err(|_| PaletteRemapError::ArtifactUnavailable)?;
            verify_membership(&image, &result.palette, cancellation)?;
            ensure_open(cancellation)?;
            project_files::encode_editor_image(image)
                .map_err(|_| PaletteRemapError::ArtifactUnavailable)
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %self.input.project_id, result_id = %self.input.result_id, ?error, "Saved palette remap preview failed"))
    }
}
