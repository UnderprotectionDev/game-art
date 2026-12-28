//! Cutoff and preparation rules over a verified lineage. Project storage reads
//! and validates the records; what they allow is decided here.
use super::{BackgroundRecipe, IntegerScaleRecipe, PixelGridRecipe, ScaleRemovalRecipe};
use crate::{
    assets::PreparationFacts,
    generation::{ArtType, TargetSize},
    storage::project_files::LocalGeneration,
};

/// One record of a lineage, newest first.
pub(crate) struct LineageStep {
    pub(crate) local: Option<LocalGeneration>,
    pub(crate) art_type: Option<ArtType>,
    pub(crate) imported: bool,
    pub(crate) target_size: Option<TargetSize>,
    pub(crate) size: TargetSize,
    pub(crate) approved: bool,
}

/// HD keeps gradated alpha, so a binary single-object cutoff does not apply.
pub(crate) fn requires_gradients(origin: Option<ArtType>) -> bool {
    origin == Some(ArtType::Hd)
}

/// Follow only the preparation/approval lineage. A selected unrelated edit
/// cannot silently discard its own changes when restoring a background.
pub(crate) fn threshold_ancestor(lineage: &[LineageStep]) -> Option<usize> {
    for (index, step) in lineage.iter().enumerate() {
        let local = step.local.as_ref()?;
        if BackgroundRecipe::from_record(local).is_some() {
            return Some(index);
        }
        if local.operation != "approveCandidate"
            && !PixelGridRecipe::is_operation(local)
            && !IntegerScaleRecipe::is_operation(local)
        {
            break;
        }
    }
    None
}

pub(crate) fn grid_recipe_with_version(
    local: &LocalGeneration,
) -> Option<(PixelGridRecipe, String)> {
    Some((
        PixelGridRecipe::from_record(local)?,
        local.algorithm_version.clone(),
    ))
}

/// A previous Grid preparation is a measurement of the same preserved
/// source. Reuse it for a cutoff correction, but never reuse its old PNG.
pub(crate) fn threshold_grid_recipe(lineage: &[LineageStep]) -> Option<(PixelGridRecipe, String)> {
    for step in lineage {
        let local = step.local.as_ref()?;
        if let Some(recipe) = grid_recipe_with_version(local) {
            return Some(recipe);
        }
        if local.operation != "approveCandidate"
            && !IntegerScaleRecipe::is_operation(local)
            && !BackgroundRecipe::from_record(local)
                .is_some_and(|recipe| recipe.threshold.is_some())
        {
            return None;
        }
    }
    None
}

/// The latest size decision is authoritative, including an Integer Scale
/// beyond the grid target range. Edits before preparation keep the requested size.
fn threshold_target(lineage: &[LineageStep]) -> Option<(TargetSize, bool)> {
    for step in lineage {
        if step.approved
            || step.local.as_ref().is_some_and(|local| {
                PixelGridRecipe::is_operation(local)
                    || IntegerScaleRecipe::is_operation(local)
                    || ScaleRemovalRecipe::is_operation(local)
            })
        {
            return Some((step.size, true));
        }
    }
    // HD delivery and chosen import sizes gate approval only, through
    // `pending_preparation`. They do not prevent local edits on the full-size
    // image.
    if lineage
        .last()
        .is_some_and(|step| step.imported || requires_gradients(step.art_type))
    {
        return None;
    }
    lineage
        .iter()
        .find_map(|step| step.target_size)
        .map(|target| (target, false))
}

/// What approval eligibility is derived from. A background result is judged
/// by the lineage of its input.
pub(crate) enum PreparationLineage {
    Direct {
        art_type: Option<ArtType>,
        imported: bool,
    },
    Background {
        input: Vec<LineageStep>,
    },
}

impl PreparationLineage {
    pub(crate) fn facts(&self) -> PreparationFacts {
        let (pixel_art_origin, threshold_target) = match self {
            Self::Direct { art_type, imported } => {
                (*art_type == Some(ArtType::PixelArt) && !imported, None)
            }
            Self::Background { input } => {
                let target = threshold_target(input);
                let unprepared_pixel_art = input
                    .last()
                    .is_some_and(|step| !step.imported && step.art_type == Some(ArtType::PixelArt))
                    && !target.is_some_and(|(_, prepared)| prepared);
                (unprepared_pixel_art, target.map(|(size, _)| size))
            }
        };
        PreparationFacts {
            pixel_art_origin,
            threshold_target,
        }
    }
}
