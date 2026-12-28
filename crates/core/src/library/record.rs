use super::{CandidateOrigin, GalleryError, GalleryPreviewInput, Library, OpenGallery};
use crate::{
    assets::ResultMetadata,
    editing::HdResizeRecipe,
    generation::{RevisionReference, TargetSize},
    jobs::Preparation,
    projects::Projects,
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, path::PathBuf};
use uuid::Uuid;

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryRecord {
    pub source: RecordSource,
    pub origin: CandidateOrigin,
    /// The selected result first, followed by its local inputs. AI references
    /// are separate because they refer to a Revision, with its own Source.
    pub steps: Vec<RecordStep>,
    pub generation: Option<RecordGeneration>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub edit_source: Option<RevisionReference>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hd_delivery: Option<RecordHdDelivery>,
    pub has_scale_input: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale_input: Option<RecordScaleInput>,
    /// Present while approval would refuse this result as it is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending_preparation: Option<PendingPreparation>,
}

/// The pixel input and applied factor resolved by the same rules as Scale.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordScaleInput {
    pub base: ResultMetadata,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub saved_factor: Option<u32>,
}

/// The size step a result still needs before approval.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PendingPreparation {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_size: Option<TargetSize>,
    /// HD results are resized for delivery instead of sampled on a grid.
    pub hd: bool,
}

pub(crate) struct RecordOriginStep {
    pub(crate) kind: CandidateOrigin,
    pub(crate) approved: bool,
    pub(crate) preparation_only: bool,
}

pub(crate) fn record_origin(steps: impl Iterator<Item = RecordOriginStep>) -> CandidateOrigin {
    for (index, step) in steps.enumerate() {
        if index > 0 && step.approved {
            break;
        }
        if !step.preparation_only {
            return step.kind;
        }
    }
    CandidateOrigin::Local
}

/// Present only while the selected result follows HD delivery rules.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordHdDelivery {
    pub source_size: TargetSize,
    pub target_size: TargetSize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resize: Option<HdResizeRecipe>,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordSource {
    pub source_id: Uuid,
    pub image_path: PathBuf,
    pub sha256: String,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordStep {
    pub schema_version: u32,
    pub kind: CandidateOrigin,
    pub result: ResultMetadata,
    pub revision: Option<RevisionReference>,
    pub correction_parent: Option<RevisionReference>,
    pub target_size: Option<TargetSize>,
    pub local: Option<RecordLocal>,
    /// The imported file's name, on import steps that saved one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordLocal {
    pub selection_id: Option<Uuid>,
    pub selection_sha256: Option<String>,
    pub operation: String,
    pub parameters: BTreeMap<String, Value>,
    pub local_seed: Option<String>,
    pub algorithm_version: String,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordGeneration {
    pub result_id: Uuid,
    pub job_id: Uuid,
    pub slot_id: Uuid,
    pub attempt_id: Uuid,
    pub thread_id: Option<String>,
    pub turn_id: Option<String>,
    pub tool_id: Option<String>,
    pub provider: String,
    pub binary_version: String,
    pub protocol_version: String,
    pub prompt: String,
    pub requested_settings: BTreeMap<String, Value>,
    pub sent_settings: BTreeMap<String, Value>,
    pub actual_settings: BTreeMap<String, Value>,
    pub sent_references: Option<Vec<RecordReference>>,
    pub used_references: Option<Vec<RecordReference>>,
    pub png_status: String,
    pub turn_status: Option<String>,
    pub error_reason: Option<String>,
    pub preparation: Option<Preparation>,
    pub palette_lock_algorithm_version: Option<String>,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordReference {
    pub role: String,
    pub asset_id: Option<Uuid>,
    pub revision_id: Option<Uuid>,
    pub source_id: Uuid,
    pub source_version: String,
    pub sha256: String,
    /// Present only when the saved input matches a verified Project result.
    pub result_id: Option<Uuid>,
}

impl Library {
    pub fn record(
        &self,
        projects: &Projects,
        input: GalleryPreviewInput,
    ) -> Result<LibraryRecord, GalleryError> {
        self.prepare(projects, input.project_id)?
            .record(input.result_id)
    }
}

impl OpenGallery {
    pub fn record(self, result_id: Uuid) -> Result<LibraryRecord, GalleryError> {
        self.ensure_open()?;
        let result = project_files::library_record(&self.0, result_id)
            .map_err(|_| GalleryError::RecordInvalid);
        self.ensure_open()?;
        result.inspect_err(|error| {
            tracing::warn!(project_id = %self.0.project.id, %result_id, ?error, "Library Record read failed");
        })
    }
}
