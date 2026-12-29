use super::{ViewChecks, ViewIntent};
use crate::storage::project_files::LocalGeneration;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// The local step that prepared and approved one view.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ViewRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) input_sha256: String,
    pub(crate) view: ViewIntent,
    pub(crate) reference_revision_id: Uuid,
    pub(crate) checks: ViewChecks,
}

impl ViewRecipe {
    const OPERATION: &str = "characterView";

    pub(crate) fn is_operation(local: &LocalGeneration) -> bool {
        local.operation == Self::OPERATION
    }

    pub(crate) fn from_record(local: &LocalGeneration) -> Option<Self> {
        if !Self::is_operation(local)
            || local.algorithm_version != "1"
            || local.selection_id.is_some()
            || local.selection_sha256.is_some()
            || local.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(local.parameters)).ok()?;
        (!recipe.input_result_id.is_nil() && recipe.view.valid()).then_some(recipe)
    }

    pub(crate) fn to_record(&self) -> LocalGeneration {
        LocalGeneration::unselected(Self::OPERATION, self)
    }
}
