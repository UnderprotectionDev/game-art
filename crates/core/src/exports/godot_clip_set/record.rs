use super::{GodotClipSetDelivery, GodotClipSetPicture};
use crate::{
    characters::Facing,
    exports::{GodotCheck, GodotCheckResults, GodotClipError, GodotClipFrame, GodotFileBefore},
    storage::project_files::{
        GodotCheckedRecord, GodotFileBytes, GodotFileNames, GodotRecord, GodotRecordChange,
        GodotRecordFile, GodotRecordView,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    path::PathBuf,
};
use uuid::Uuid;

/// The picture of a direction as it was last delivered.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct DeliveredPicture {
    pub(super) sha256: String,
    pub(super) facts: GodotClipSetPicture,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::exports) struct GodotClipSetRecord {
    pub(super) schema_version: u32,
    pub(super) project_id: Uuid,
    pub(super) sequence: u64,
    /// Stands for the character and the action.
    pub(super) set_id: Uuid,
    pub(super) root: PathBuf,
    /// Of all eight directions, clockwise from north.
    pub(super) names: GodotFileNames,
    pub(super) made_folder: bool,
    /// Of `delivery.files`, which the record keeps in the order they are
    /// written.
    pub(super) files: Vec<GodotFileBytes>,
    /// Every direction delivered so far, whichever delivery wrote it.
    pub(super) pictures: BTreeMap<Facing, DeliveredPicture>,
    /// The delivered frames with the durations of their Revisions. The
    /// delivery may hold others that were kept from Godot.
    pub(super) approved: BTreeMap<Facing, Vec<GodotClipFrame>>,
    /// Directions whose animation holds an edit beyond timing from an earlier
    /// delivery.
    pub(super) edited: BTreeSet<Facing>,
    pub(super) delivery: GodotClipSetDelivery,
}

impl GodotRecord for GodotClipSetRecord {
    const DIRECTORY: &'static str = "godot-clip-sets";
    type Delivery = GodotClipSetDelivery;
    type Error = GodotClipError;

    fn names(&self) -> GodotFileNames {
        self.names.clone()
    }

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

    fn change(&mut self) -> GodotRecordChange<'_, GodotClipError> {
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

    fn into_delivery(self) -> GodotClipSetDelivery {
        let mut delivery = self.delivery;
        let resource_is_new = delivery
            .files
            .last()
            .is_some_and(|file| file.before == GodotFileBefore::Nothing);
        if resource_is_new {
            delivery.files.rotate_right(1);
        }
        delivery
    }
}

impl GodotCheckedRecord for GodotClipSetRecord {
    type CheckResults = GodotCheckResults;

    fn check(&mut self) -> &mut Option<GodotCheck<GodotCheckResults>> {
        &mut self.delivery.check
    }
}
