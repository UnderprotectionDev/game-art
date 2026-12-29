use super::GodotClipSetDelivery;
use crate::{
    characters::Facing,
    exports::{GodotCheckResults, GodotClipError, GodotClipFrame},
    storage::project_files::{GodotFileBytes, GodotRecord, GodotRecordChange, GodotRecordView},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    path::PathBuf,
};
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::exports) struct GodotClipSetRecord {
    pub(super) schema_version: u32,
    pub(super) project_id: Uuid,
    pub(super) sequence: u64,
    /// Stands for the character and the action.
    pub(super) set_id: Uuid,
    pub(super) root: PathBuf,
    pub(super) picture: GodotFileBytes,
    pub(super) animation: GodotFileBytes,
    /// The delivered frames with the durations of their Revisions. The
    /// delivery may hold others that were kept from Godot.
    pub(super) approved: BTreeMap<Facing, Vec<GodotClipFrame>>,
    /// Directions that hold an edit beyond timing from an earlier delivery.
    pub(super) edited: BTreeSet<Facing>,
    pub(super) delivery: GodotClipSetDelivery,
}

impl GodotRecord for GodotClipSetRecord {
    const DIRECTORY: &'static str = "godot-clip-sets";
    type Delivery = GodotClipSetDelivery;
    type Error = GodotClipError;
    type CheckResults = GodotCheckResults;

    fn view(&self) -> GodotRecordView<'_> {
        let delivery = &self.delivery;
        GodotRecordView {
            schema_version: self.schema_version,
            project_id: self.project_id,
            sequence: self.sequence,
            asset_id: self.set_id,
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

    fn into_delivery(self) -> GodotClipSetDelivery {
        self.delivery
    }
}
