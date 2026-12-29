use super::{GenerationRecord, approved_revision, named_entry};
use crate::{
    assets::{mark_active_revisions, untrusted_assets},
    projects::{GenerationRecordEntry, ProjectError},
};
use std::{collections::HashMap, path::Path, rc::Rc};
use uuid::Uuid;

/// The readable approvals by Revision, without the Assets that have no single
/// active Revision.
pub(super) struct ApprovedAssets(HashMap<Uuid, GenerationRecordEntry>);

impl ApprovedAssets {
    pub(super) fn read(
        folder: &Path,
        records: &[Rc<GenerationRecord>],
    ) -> Result<Self, ProjectError> {
        let mut entries: Vec<_> = records
            .iter()
            .filter(|record| approved_revision(record).is_some())
            .map(|record| named_entry(folder, record))
            .collect();
        let untrusted = untrusted_assets(&entries);
        entries.retain(|entry| {
            entry
                .approved_revision
                .as_ref()
                .is_some_and(|revision| !untrusted.contains(&revision.asset_id))
        });
        mark_active_revisions(&mut entries)?;
        Ok(Self(
            entries
                .into_iter()
                .filter_map(|entry| Some((entry.approved_revision.as_ref()?.revision_id, entry)))
                .collect(),
        ))
    }

    pub(super) fn entries(&self) -> impl Iterator<Item = &GenerationRecordEntry> {
        self.0.values()
    }

    pub(super) fn get(&self, revision_id: Uuid) -> Option<&GenerationRecordEntry> {
        self.0.get(&revision_id)
    }

    pub(super) fn is_active(&self, revision_id: Uuid) -> bool {
        self.get(revision_id)
            .is_some_and(|entry| entry.active_revision == Some(true))
    }

    pub(super) fn active(&self, asset_id: Uuid) -> Option<&GenerationRecordEntry> {
        self.entries().find(|entry| {
            entry.active_revision == Some(true)
                && entry
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.asset_id == asset_id)
        })
    }

    /// The place of a Revision in its Asset, counted from 1.
    pub(super) fn number(&self, entry: &GenerationRecordEntry) -> u32 {
        let mut number = 1;
        let mut parent = entry.correction_parent.as_ref();
        while let Some(entry) = parent.and_then(|parent| self.get(parent.revision_id)) {
            number += 1;
            parent = entry.correction_parent.as_ref();
        }
        number
    }
}
