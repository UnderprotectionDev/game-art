//! Cutoff and preparation rules over a verified lineage. Project storage reads
//! and validates the records; what they allow is decided here.
use super::{BackgroundRecipe, DEFAULT_THRESHOLD_TARGET, IntegerScaleRecipe, PixelGridRecipe};
use crate::{
    assets::PreparationFacts,
    generation::{ArtType, TargetSize},
    storage::project_files::LocalGeneration,
};

/// One verified record, newest first in a lineage.
pub(crate) struct LineageStep<'a> {
    pub(crate) local: Option<&'a LocalGeneration>,
    pub(crate) art_type: Option<ArtType>,
    pub(crate) target_size: Option<TargetSize>,
    pub(crate) size: TargetSize,
    pub(crate) approved: bool,
}

/// HD keeps gradated alpha, so a binary single-object cutoff does not apply.
pub(crate) fn requires_gradients(origin: Option<ArtType>) -> bool {
    origin == Some(ArtType::Hd)
}

pub(crate) fn threshold_input_eligible(step: &LineageStep) -> bool {
    step.approved || step.local.is_some_and(BackgroundRecipe::is_operation)
}

/// Follow only the preparation/approval lineage. A selected unrelated edit
/// cannot silently discard its own changes when restoring a background.
pub(crate) fn threshold_ancestor(lineage: &[LineageStep]) -> Option<usize> {
    for (index, step) in lineage.iter().enumerate() {
        let local = step.local?;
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
        let local = step.local?;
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

/// Keep the selected logical target through threshold descendants and approval.
pub(crate) fn threshold_target(lineage: &[LineageStep]) -> Option<TargetSize> {
    for step in lineage {
        let target = step.target_size.or(step.approved.then_some(step.size));
        if let Some(target) = target.filter(|target| {
            (1..=128).contains(&target.width) && (1..=128).contains(&target.height)
        }) {
            return Some(target);
        }
        if let Some(scale) = step.local.and_then(IntegerScaleRecipe::from_record) {
            return Some(scale.input_size);
        }
    }
    // A Revision approved above the grid limit has no smaller logical target.
    // Its cutoff correction keeps the approved size.
    lineage
        .iter()
        .find(|step| step.approved)
        .map(|step| step.size)
}

/// Facts for an ordinary Candidate, which carries no background preparation.
pub(crate) fn direct_facts(step: &LineageStep) -> PreparationFacts {
    PreparationFacts {
        pixel_art_origin: step.art_type == Some(ArtType::PixelArt),
        threshold_target: None,
        inherited_grid: false,
    }
}

/// `lineage` starts at the input of the background operation.
pub(crate) fn background_facts(
    lineage: &[LineageStep],
    threshold: bool,
) -> Option<PreparationFacts> {
    let current = lineage
        .iter()
        .find(|step| !step.local.is_some_and(BackgroundRecipe::is_operation))?;
    let grid = threshold.then(|| threshold_grid_recipe(lineage)).flatten();
    let target = threshold.then(|| match &grid {
        Some((settings, _)) => settings.target_size,
        None => threshold_target(lineage).unwrap_or(DEFAULT_THRESHOLD_TARGET),
    });
    Some(PreparationFacts {
        threshold_target: target,
        inherited_grid: grid.is_some(),
        ..direct_facts(current)
    })
}
