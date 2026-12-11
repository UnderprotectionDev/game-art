use crate::{
    generation::RevisionReference,
    projects::{GenerationRecordEntry, ProjectError},
};
use std::{
    collections::{HashMap, HashSet},
    path::Path,
    sync::Mutex,
};

/// The sole active Revision is the tip of each immutable correction chain.
/// Publishing the next Revision and its parent link in the same directory
/// rename commits both the new result and active identity atomically.
pub(crate) fn mark_active_revisions(
    entries: &mut [GenerationRecordEntry],
) -> Result<(), ProjectError> {
    let mut revisions = HashMap::new();
    let mut parents = HashMap::new();
    let mut superseded = HashSet::new();
    for entry in entries.iter() {
        if let Some(revision) = &entry.approved_revision {
            parents.insert(
                revision.revision_id,
                entry
                    .correction_parent
                    .as_ref()
                    .map(|parent| parent.revision_id),
            );
            if revisions
                .insert(revision.revision_id, revision.clone())
                .is_some()
            {
                return Err(ProjectError::RecordInvalid);
            }
        }
        if let Some(parent) = &entry.correction_parent
            && (!entry.approved_revision.as_ref().is_some_and(|revision| {
                revision.asset_id == parent.asset_id && revision.revision_id != parent.revision_id
            }) || !superseded.insert(parent.revision_id))
        {
            return Err(ProjectError::RecordInvalid);
        }
    }
    let mut active_assets = HashSet::new();
    let mut reachable = HashSet::new();
    for entry in entries.iter_mut() {
        if let Some(parent) = &entry.correction_parent
            && revisions.get(&parent.revision_id) != Some(parent)
        {
            return Err(ProjectError::RecordInvalid);
        }
        if let Some(revision) = &entry.approved_revision {
            let active = !superseded.contains(&revision.revision_id);
            entry.active_revision = Some(active);
            if active {
                if !active_assets.insert(revision.asset_id) {
                    return Err(ProjectError::RecordInvalid);
                }
                let mut current = Some(revision.revision_id);
                while let Some(id) = current {
                    if !reachable.insert(id) {
                        return Err(ProjectError::RecordInvalid);
                    }
                    current = *parents.get(&id).ok_or(ProjectError::RecordInvalid)?;
                }
            }
        }
    }
    if reachable.len() != revisions.len() {
        return Err(ProjectError::RecordInvalid);
    }
    Ok(())
}

/// Read durable approval evidence and derive the current lifecycle state.
pub(crate) fn approved_entries(
    folder: &std::path::Path,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Vec<GenerationRecordEntry>, ProjectError> {
    let mut entries = crate::storage::project_files::approved_entries(folder, cancellation)?;
    mark_active_revisions(&mut entries)?;
    Ok(entries)
}

/// Session evidence detects disappearance of a whole previously observed
/// revision directory (where no portable record remains to scan). This is
/// not an active pointer: the durable chain is always read and validated.
pub(crate) struct KnownApprovals(Mutex<HashMap<uuid::Uuid, RevisionReference>>);

impl KnownApprovals {
    pub(crate) fn new(entries: &[GenerationRecordEntry]) -> Self {
        Self(Mutex::new(
            entries
                .iter()
                .filter_map(|entry| entry.approved_revision.as_ref())
                .map(|revision| (revision.revision_id, revision.clone()))
                .collect(),
        ))
    }

    pub(crate) fn read(
        &self,
        folder: &Path,
        cancellation: &tokio_util::sync::CancellationToken,
    ) -> Result<Vec<GenerationRecordEntry>, ProjectError> {
        let known = self.0.lock().map_err(|_| ProjectError::RecordInvalid)?;
        let entries = approved_entries(folder, cancellation)?;
        let revisions: HashMap<_, _> = entries
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref())
            .map(|revision| (revision.revision_id, revision))
            .collect();
        if known
            .iter()
            .any(|(id, identity)| revisions.get(id) != Some(&identity))
        {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(entries)
    }

    pub(crate) fn remember(&self, approval: &super::Approval) -> Result<(), ProjectError> {
        self.0
            .lock()
            .map_err(|_| ProjectError::RecordInvalid)?
            .insert(
                approval.revision_id,
                RevisionReference {
                    asset_id: approval.asset_id,
                    revision_id: approval.revision_id,
                    source_id: approval.revision.source_id,
                    sha256: approval.revision.sha256.clone(),
                },
            );
        Ok(())
    }
}
