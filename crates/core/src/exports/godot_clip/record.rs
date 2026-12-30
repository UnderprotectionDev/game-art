use super::{GodotCheckResults, GodotClipDelivery, GodotClipError, GodotClipFrame};
use crate::{
    animations::clip_editor::Point,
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
pub(in crate::exports) struct GodotClipRecord {
    pub(super) schema_version: u32,
    pub(super) project_id: Uuid,
    pub(super) sequence: u64,
    pub(super) asset_id: Uuid,
    pub(super) root: PathBuf,
    /// Twice the pivot less the cell size, so a redelivery with another cell
    /// size keeps the feet where the scene has them.
    pub(super) anchor: Point,
    pub(super) picture: GodotFileBytes,
    pub(super) animation: GodotFileBytes,
    /// The delivered frames with the durations of their Revision. The delivery
    /// may hold others that were kept from Godot.
    pub(super) approved: Vec<GodotClipFrame>,
    pub(super) delivery: GodotClipDelivery,
}

impl GodotRecord for GodotClipRecord {
    const DIRECTORY: &'static str = "godot-clips";
    type Delivery = GodotClipDelivery;
    type Error = GodotClipError;

    fn names(&self) -> GodotFileNames {
        GodotFileNames::pair(&self.delivery.picture.name, &self.delivery.animation.name)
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
                GodotRecordFile::of(&delivery.animation, &self.animation),
            ],
        }
    }

    fn change(&mut self) -> GodotRecordChange<'_, GodotClipError> {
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
                (&mut delivery.animation.state, &mut self.animation),
            ],
        }
    }

    fn into_delivery(self) -> GodotClipDelivery {
        self.delivery
    }
}

impl GodotCheckedRecord for GodotClipRecord {
    type CheckResults = GodotCheckResults;

    fn check(&mut self) -> &mut Option<GodotCheck<GodotCheckResults>> {
        &mut self.delivery.check
    }
}
