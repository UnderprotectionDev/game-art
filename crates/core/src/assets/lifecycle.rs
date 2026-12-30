use crate::{
    generation::RevisionReference,
    projects::{
        DamageReason, DamagedRecord, DamagedRecordKind, GenerationRecordEntry, OwnedProject,
        ProjectError,
    },
    storage::project_files,
};
use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};
use uuid::Uuid;

/// The sole active Revision is the tip of each immutable correction chain.
/// Publishing the next Revision and its parent link in the same directory
/// rename commits both the new result and active identity atomically.
pub(crate) fn mark_active_revisions(
    entries: &mut [GenerationRecordEntry],
) -> Result<(), ProjectError> {
    if !untrusted_assets(entries).is_empty() {
        return Err(ProjectError::RecordInvalid);
    }
    let superseded: HashSet<_> = entries
        .iter()
        .filter_map(|entry| entry.correction_parent.as_ref())
        .map(|parent| parent.revision_id)
        .collect();
    // Kit membership belongs to the Asset established at first approval.
    let kit_origins: HashMap<_, _> = entries
        .iter()
        .filter(|entry| entry.correction_parent.is_none())
        .filter_map(|entry| {
            Some((
                entry.approved_revision.as_ref()?.asset_id,
                entry.ui_kit.clone()?,
            ))
        })
        .collect();
    for entry in entries {
        if let Some(revision) = &entry.approved_revision {
            entry.active_revision = Some(!superseded.contains(&revision.revision_id));
            entry.ui_kit = kit_origins.get(&revision.asset_id).cloned();
        }
    }
    Ok(())
}

/// Assets whose Revisions do not form one chain with a single tip. Their
/// active Revision cannot be named without guessing.
pub(crate) fn untrusted_assets(entries: &[GenerationRecordEntry]) -> HashSet<Uuid> {
    let mut untrusted = HashSet::new();
    let mut owners = HashMap::new();
    let mut assets: HashMap<Uuid, Vec<&GenerationRecordEntry>> = HashMap::new();
    for entry in entries {
        match (&entry.approved_revision, &entry.correction_parent) {
            (Some(revision), _) => {
                if let Some(owner) = owners.insert(revision.revision_id, revision.asset_id) {
                    untrusted.extend([owner, revision.asset_id]);
                }
                assets.entry(revision.asset_id).or_default().push(entry);
            }
            (None, Some(parent)) => {
                untrusted.insert(parent.asset_id);
            }
            (None, None) => {}
        }
    }
    untrusted.extend(
        assets
            .into_iter()
            .filter(|(asset_id, revisions)| !is_single_chain(*asset_id, revisions))
            .map(|(asset_id, _)| asset_id),
    );
    untrusted
}

fn is_single_chain(asset_id: Uuid, entries: &[&GenerationRecordEntry]) -> bool {
    let revisions: HashMap<_, _> = entries
        .iter()
        .filter_map(|entry| entry.approved_revision.as_ref())
        .map(|revision| (revision.revision_id, revision))
        .collect();
    let mut parents = HashMap::new();
    let mut superseded = HashSet::new();
    for entry in entries {
        let Some(revision) = &entry.approved_revision else {
            return false;
        };
        let parent = entry.correction_parent.as_ref();
        if parent.is_some_and(|parent| {
            parent.asset_id != asset_id
                || parent.revision_id == revision.revision_id
                || revisions.get(&parent.revision_id) != Some(&parent)
                || !superseded.insert(parent.revision_id)
        }) {
            return false;
        }
        parents.insert(
            revision.revision_id,
            parent.map(|parent| parent.revision_id),
        );
    }
    let mut tips = revisions.keys().filter(|id| !superseded.contains(*id));
    let (Some(&tip), None) = (tips.next(), tips.next()) else {
        return false;
    };
    let mut reachable = HashSet::new();
    let mut current = Some(tip);
    while let Some(id) = current {
        if !reachable.insert(id) {
            return false;
        }
        current = parents[&id];
    }
    reachable.len() == revisions.len()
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

/// The approvals of an open Project that can be used now, and the damage since
/// it was opened. A picture replaced meanwhile leaves out its Asset and what
/// was made from it, as the next opening would. A Revision record that is gone,
/// unreadable or names another identity makes all of them unusable.
pub(crate) struct UsableApprovals {
    pub(crate) entries: Vec<GenerationRecordEntry>,
    /// The approvals that the damage makes unusable.
    pub(crate) left_out: Vec<GenerationRecordEntry>,
    pub(crate) damaged: Vec<DamagedRecord>,
}

pub(crate) fn usable_approvals(project: &OwnedProject) -> Result<UsableApprovals, ProjectError> {
    let folder = &project.project.folder;
    let known = &project.known_approvals;
    if let Ok(entries) = known.read(folder, &project.cancellation) {
        return Ok(UsableApprovals {
            entries,
            left_out: vec![],
            damaged: vec![],
        });
    }
    // An approval meanwhile must not become known after the scan missed it.
    let known = known.lock()?;
    let recovery = project_files::recover(folder, &project.discarded(), &project.cancellation)?;
    if recovery.damaged.iter().any(|record| {
        record.kind == DamagedRecordKind::Revision && record.reason == DamageReason::InvalidRecord
    }) {
        return Err(ProjectError::RecordInvalid);
    }
    let mut entries = recovery.entries;
    entries.retain(|entry| entry.approved_revision.is_some());
    known.validate(entries.iter().chain(&recovery.damaged_revisions))?;
    tracing::warn!(
        project_id = %project.project.id,
        damaged_revisions = recovery.damaged_revisions.len(),
        "Assets damaged since the Project was opened are left out"
    );
    Ok(UsableApprovals {
        entries,
        left_out: recovery.damaged_revisions,
        damaged: recovery.damaged,
    })
}

/// Session evidence detects disappearance of a whole previously observed
/// revision directory (where no portable record remains to scan). This is
/// not an active pointer: the durable chain is always read and validated.
pub(crate) struct KnownApprovals(Mutex<HashMap<Uuid, RevisionReference>>);

pub(crate) struct KnownRevisions<'a>(MutexGuard<'a, HashMap<Uuid, RevisionReference>>);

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
        let known = self.lock()?;
        let entries = approved_entries(folder, cancellation)?;
        known.validate(entries.iter())?;
        Ok(entries)
    }

    /// The entry of a Revision while it is the active one of its Asset.
    pub(crate) fn active_entry(
        &self,
        folder: &Path,
        cancellation: &tokio_util::sync::CancellationToken,
        revision: &RevisionReference,
    ) -> Result<Option<GenerationRecordEntry>, ProjectError> {
        Ok(self.read(folder, cancellation)?.into_iter().find(|entry| {
            entry.active_revision == Some(true)
                && entry.approved_revision.as_ref() == Some(revision)
        }))
    }

    pub(crate) fn lock(&self) -> Result<KnownRevisions<'_>, ProjectError> {
        self.0
            .lock()
            .map(KnownRevisions)
            .map_err(|_| ProjectError::RecordInvalid)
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

impl KnownRevisions<'_> {
    pub(crate) fn validate<'a>(
        &self,
        entries: impl Iterator<Item = &'a GenerationRecordEntry>,
    ) -> Result<(), ProjectError> {
        let revisions: HashMap<_, _> = entries
            .filter_map(|entry| entry.approved_revision.as_ref())
            .map(|revision| (revision.revision_id, revision))
            .collect();
        if self
            .0
            .iter()
            .any(|(id, identity)| revisions.get(id) != Some(&identity))
        {
            return Err(ProjectError::RecordInvalid);
        }
        Ok(())
    }
}

/// The portable facts needed to follow a local Candidate lineage.
pub(crate) struct ResultLineage {
    pub(crate) source_id: Uuid,
    pub(crate) source_path: PathBuf,
    pub(crate) source_sha256: String,
    pub(crate) parent_result_id: Option<Uuid>,
    pub(crate) approved: bool,
}

impl ResultLineage {
    pub(crate) fn shares_source(&self, other: &Self) -> bool {
        self.source_id == other.source_id
            && self.source_path == other.source_path
            && self.source_sha256 == other.source_sha256
    }
}

/// An approval consumes the selected Candidate and the local preparations it
/// used. Sharing a Source or an AI reference does not consume a sibling branch.
pub(crate) fn consumed_candidates(
    results: &HashMap<Uuid, &ResultLineage>,
    approvals: impl IntoIterator<Item = (Uuid, Uuid)>,
) -> HashSet<Uuid> {
    let mut consumed = HashSet::new();
    for (approval_id, candidate_id) in approvals {
        let mut child = results[&approval_id];
        let mut parent_id = Some(candidate_id);
        while let Some((id, parent)) =
            parent_id.and_then(|id| results.get(&id).map(|parent| (id, *parent)))
        {
            if parent.approved || !parent.shares_source(child) || !consumed.insert(id) {
                break;
            }
            child = parent;
            parent_id = parent.parent_result_id;
        }
    }
    consumed
}
