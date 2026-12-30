use super::{GodotTilesetCheckResults, GodotTilesetDelivery, GodotTilesetError};
use crate::{
    exports::GodotCheck,
    storage::project_files::{
        GodotCheckedRecord, GodotFileBytes, GodotFileNames, GodotRecord, GodotRecordChange,
        GodotRecordFile, GodotRecordView,
    },
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::exports) struct GodotTilesetRecord {
    pub(super) schema_version: u32,
    pub(super) project_id: Uuid,
    pub(super) sequence: u64,
    pub(super) asset_id: Uuid,
    pub(super) root: PathBuf,
    pub(super) picture: GodotFileBytes,
    pub(super) tile_set: GodotFileBytes,
    pub(super) delivery: GodotTilesetDelivery,
}

impl GodotRecord for GodotTilesetRecord {
    const DIRECTORY: &'static str = "godot-tilesets";
    type Delivery = GodotTilesetDelivery;
    type Error = GodotTilesetError;

    fn names(&self) -> GodotFileNames {
        GodotFileNames::pair(&self.delivery.picture.name, &self.delivery.tile_set.name)
    }

    fn view(&self) -> GodotRecordView<'_> {
        let delivery = &self.delivery;
        GodotRecordView {
            schema_version: self.schema_version,
            project_id: self.project_id,
            sequence: self.sequence,
            asset_id: self.asset_id,
            root: &self.root,
            delivery_id: delivery.delivery_id,
            replaces: delivery.replaces,
            status: delivery.status,
            made_folder: false,
            files: vec![
                GodotRecordFile::of(&delivery.picture, &self.picture),
                GodotRecordFile::of(&delivery.tile_set, &self.tile_set),
            ],
        }
    }

    fn change(&mut self) -> GodotRecordChange<'_, GodotTilesetError> {
        let delivery = &mut self.delivery;
        GodotRecordChange {
            sequence: &mut self.sequence,
            root: &mut self.root,
            status: &mut delivery.status,
            updated_at: &mut delivery.updated_at,
            failure: &mut delivery.failure,
            made_folder: None,
            files: vec![
                (&mut delivery.picture.state, &mut self.picture),
                (&mut delivery.tile_set.state, &mut self.tile_set),
            ],
        }
    }

    fn into_delivery(self) -> GodotTilesetDelivery {
        self.delivery
    }
}

impl GodotCheckedRecord for GodotTilesetRecord {
    type CheckResults = GodotTilesetCheckResults;

    fn check(&mut self) -> &mut Option<GodotCheck<GodotTilesetCheckResults>> {
        &mut self.delivery.check
    }
}
