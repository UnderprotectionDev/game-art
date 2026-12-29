use super::{GodotCheckResults, GodotClipDelivery, GodotClipError, GodotClipFrame};
use crate::{
    animations::clip_editor::Point,
    storage::project_files::{GodotFileBytes, GodotRecord, GodotRecordChange, GodotRecordView},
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
    type CheckResults = GodotCheckResults;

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
            files: [
                (&delivery.picture, &self.picture),
                (&delivery.animation, &self.animation),
            ],
        }
    }

    fn change(&mut self) -> GodotRecordChange<'_, GodotClipError, GodotCheckResults> {
        let delivery = &mut self.delivery;
        GodotRecordChange {
            sequence: &mut self.sequence,
            root: &mut self.root,
            status: &mut delivery.status,
            updated_at: &mut delivery.updated_at,
            failure: &mut delivery.failure,
            check: &mut delivery.check,
            files: [
                (&mut delivery.picture, &mut self.picture),
                (&mut delivery.animation, &mut self.animation),
            ],
        }
    }

    fn into_delivery(self) -> GodotClipDelivery {
        self.delivery
    }
}
