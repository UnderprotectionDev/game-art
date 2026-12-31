use super::super::godot_files::OnDisk;
use super::{GodotUiKitDelivery, GodotUiKitError, names_in};
use crate::storage::project_files::{
    GodotFileBytes, GodotFileNames, GodotRecord, GodotRecordChange, GodotRecordFile,
    GodotRecordView,
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::exports) struct GodotUiKitRecord {
    pub(super) schema_version: u32,
    pub(super) project_id: Uuid,
    pub(super) sequence: u64,
    pub(super) root: PathBuf,
    /// The kit's own folder. Its files are named after the pieces.
    pub(super) folder: String,
    pub(super) made_folder: bool,
    /// Of `delivery.files`.
    pub(super) files: Vec<GodotFileBytes>,
    pub(super) delivery: GodotUiKitDelivery,
}

impl GodotUiKitRecord {
    pub(super) fn manifest_hash(&self) -> Option<&String> {
        self.files.last().map(|bytes| &bytes.after)
    }

    pub(super) fn manifest_is_ours(&self, disk: &OnDisk) -> bool {
        disk.holds(self.manifest_hash())
    }
}

impl GodotRecord for GodotUiKitRecord {
    const DIRECTORY: &'static str = "godot-ui-kits";
    const RESOURCE_EXTENSION: &'static str = ".json";
    type Delivery = GodotUiKitDelivery;
    type Error = GodotUiKitError;

    fn names(&self) -> GodotFileNames {
        names_in(self.folder.clone())
    }

    fn view(&self) -> GodotRecordView<'_> {
        let delivery = &self.delivery;
        GodotRecordView {
            schema_version: self.schema_version,
            project_id: self.project_id,
            sequence: self.sequence,
            asset_id: delivery.kit_id,
            root: &self.root,
            delivery_id: delivery.delivery_id,
            replaces: delivery.replaces,
            status: delivery.status,
            made_folder: self.made_folder,
            files: delivery
                .files
                .iter()
                .zip(&self.files)
                .map(|(file, bytes)| GodotRecordFile {
                    name: &file.name,
                    state: file.state,
                    bytes,
                })
                .collect(),
        }
    }

    fn change(&mut self) -> GodotRecordChange<'_, GodotUiKitError> {
        let delivery = &mut self.delivery;
        GodotRecordChange {
            sequence: &mut self.sequence,
            root: &mut self.root,
            status: &mut delivery.status,
            updated_at: &mut delivery.updated_at,
            failure: &mut delivery.failure,
            made_folder: Some(&mut self.made_folder),
            files: delivery
                .files
                .iter_mut()
                .zip(&mut self.files)
                .map(|(file, bytes)| (&mut file.state, bytes))
                .collect(),
        }
    }

    fn into_delivery(self) -> GodotUiKitDelivery {
        self.delivery
    }
}
