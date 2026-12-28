//! Open-time recovery. A damaged Generation Record and everything that
//! depends on it leave the usable set; no project file is changed. Only
//! damage that makes the whole folder untrustworthy stops the open.

use super::{
    GenerationRecord, MAX_JSON_BYTES, PngProblem, RecordMedia, check_png, is_revision_record,
    named_entry, read_bounded, read_record_metadata, record_entries, record_entry, record_palette,
    relative_path, superseded_preparation, terrain, validate_record_lineage,
    validate_record_with_media,
};
use crate::projects::{
    DamageReason, DamagedRecord, DamagedRecordKind, GenerationRecordEntry, ProjectError,
};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    rc::Rc,
    sync::{LazyLock, Mutex, MutexGuard, PoisonError},
};
use uuid::Uuid;

pub(crate) struct Recovery {
    /// Usable records with their active Revisions marked.
    pub(crate) entries: Vec<GenerationRecordEntry>,
    pub(crate) damaged: Vec<DamagedRecord>,
    /// The Revisions among the damaged whose own records can still be read.
    pub(crate) damaged_revisions: Vec<GenerationRecordEntry>,
}

pub(crate) fn recover(
    folder: &Path,
    discarded: &HashSet<Uuid>,
    cancellation: &tokio_util::sync::CancellationToken,
) -> Result<Recovery, ProjectError> {
    let mut damage = Damage::default();
    let mut parsed = Vec::new();
    for (path, kind) in record_entries(folder)? {
        // An unfinished move can leave a journaled folder in assets. Undo
        // still owns it, including validation after its missing file returns.
        if super::result_directory_id(folder, &path).is_some_and(|id| discarded.contains(&id)) {
            continue;
        }
        if kind.is_symlink() || fs::symlink_metadata(&path).is_ok_and(|meta| meta.is_symlink()) {
            return Err(ProjectError::RecordInvalid);
        }
        let relative = path
            .strip_prefix(folder)
            .map_err(|_| ProjectError::RecordInvalid)?
            .to_path_buf();
        let record = if kind.is_file() {
            read_record_metadata(folder, &path)
        } else {
            Err(ProjectError::RecordInvalid)
        };
        match record {
            Ok(record) => parsed.push((relative, Rc::new(record))),
            Err(ProjectError::UnsupportedVersion) => return Err(ProjectError::UnsupportedVersion),
            Err(_) => damage.unreadable(&path, relative)?,
        }
    }

    let mut ids = HashSet::new();
    let mut source_hashes = HashMap::new();
    for (_, record) in &parsed {
        let hash = source_hashes
            .entry(record.source_id)
            .or_insert(&record.source_sha256);
        if !ids.insert(record.result_id) || **hash != record.source_sha256 {
            return Err(ProjectError::RecordInvalid);
        }
    }

    let records = super::RecordLookup::from_records(
        folder,
        parsed
            .iter()
            .map(|(path, record)| (folder.join(path), Rc::clone(record))),
    );
    let mut usable = Vec::new();
    // Reuse only successful pixel decodes during this open. Every reference
    // still checks its path, current bytes, header and any palette constraint.
    let mut decoded = HashSet::new();
    for (relative, record) in parsed {
        let checked = check_record(&records, &record, cancellation, &mut decoded)?;
        // A cancelled check says nothing about the record.
        if cancellation.is_cancelled() {
            return Err(ProjectError::RecordInvalid);
        }
        match checked {
            Err(reason) => damage.add(relative, &record, reason),
            Ok(superseded) => usable.push((relative, record, superseded)),
        }
    }
    damage.spread(&mut usable);

    let mut entries = Vec::new();
    for (_, record, superseded) in usable {
        if !superseded {
            entries.push(named_entry(folder, &record));
        }
    }
    entries.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    crate::assets::mark_active_revisions(&mut entries)?;
    let mut damaged = damage.records;
    damaged.sort_by(|a, b| a.record_path.cmp(&b.record_path));
    Ok(Recovery {
        entries,
        damaged,
        damaged_revisions: damage.revisions,
    })
}

/// The record's own files and lineage, in the order a reader would hit them.
/// A link or a path outside the project is not damage but an unsafe folder.
fn check_record(
    records: &super::RecordLookup<'_>,
    record: &GenerationRecord,
    cancellation: &tokio_util::sync::CancellationToken,
    decoded: &mut HashSet<String>,
) -> Result<Result<bool, DamageReason>, ProjectError> {
    let folder = records.folder;
    let own = check_png(
        folder,
        &record.image_path,
        &record.sha256,
        Some((record.width, record.height, record.has_alpha)),
        record_palette(record).as_ref(),
        cancellation,
        Some(decoded),
    );
    let source = if record.source_path == record.image_path {
        Ok(())
    } else {
        check_png(
            folder,
            &record.source_path,
            &record.source_sha256,
            None,
            None,
            cancellation,
            Some(decoded),
        )
    };
    let reason = match (own, source) {
        (Err(PngProblem::Unsafe), _) | (_, Err(PngProblem::Unsafe)) => {
            return Err(ProjectError::RecordInvalid);
        }
        (Err(PngProblem::Missing), _) => Err(DamageReason::MissingImage),
        (Err(PngProblem::Invalid), _) => Err(DamageReason::ImageMismatch),
        (Ok(()), Err(_)) => Err(DamageReason::BrokenLineage),
        (Ok(()), Ok(())) => {
            validate_record_lineage(records, record, cancellation, RecordMedia::Required)
                .and_then(|()| {
                    superseded_preparation(folder, record, |path| {
                        let prepared = records.at_path(path)?;
                        validate_record_with_media(
                            records,
                            &prepared,
                            cancellation,
                            RecordMedia::Required,
                        )?;
                        Ok(prepared)
                    })
                })
                .map_err(|_| DamageReason::BrokenLineage)
        }
    };
    Ok(reason)
}

/// What a record that failed validation still says.
fn record_hint(path: &Path) -> Option<serde_json::Value> {
    serde_json::from_slice(&read_bounded(path, MAX_JSON_BYTES).ok()?).ok()
}

fn hint_id(hint: Option<&serde_json::Value>, name: &str) -> Option<Uuid> {
    Uuid::parse_str(hint?.get(name)?.as_str()?).ok()
}

/// Which Asset lost a Revision with an unreadable record.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum LostRevision {
    Of(Uuid),
    /// The record is too damaged to name its Asset, so it can be any.
    Unknown,
}

impl LostRevision {
    /// `None` when the record is not a Revision.
    pub(super) fn read(path: &Path) -> Option<Self> {
        match hint_id(record_hint(path).as_ref(), "assetId") {
            Some(asset_id) => Some(Self::Of(asset_id)),
            None => is_revision_record(path).then_some(Self::Unknown),
        }
    }
}

#[derive(Default)]
struct Damage {
    records: Vec<DamagedRecord>,
    revisions: Vec<GenerationRecordEntry>,
    result_ids: HashSet<Uuid>,
    record_paths: HashSet<PathBuf>,
    revision_ids: HashSet<Uuid>,
    assets: HashSet<Uuid>,
    /// A Revision record too damaged to name its Asset hides which Asset
    /// lost a Revision, so no active Revision can be trusted.
    unknown_asset: bool,
}

impl Damage {
    fn add(&mut self, relative: PathBuf, record: &GenerationRecord, reason: DamageReason) {
        let kind = if record.asset_id.is_some() || is_revision_record(&relative) {
            DamagedRecordKind::Revision
        } else if record.source_path == record.image_path && !terrain::is_terrain(record) {
            DamagedRecordKind::Source
        } else {
            DamagedRecordKind::Candidate
        };
        self.result_ids.insert(record.result_id);
        self.revision_ids.extend(record.revision_id);
        self.assets.extend(record.asset_id);
        let entry = record_entry(record);
        if entry.approved_revision.is_some() {
            self.revisions.push(entry);
        }
        self.push(DamagedRecord {
            result_id: Some(record.result_id),
            kind,
            record_path: relative,
            image_path: (reason == DamageReason::MissingImage).then(|| record.image_path.clone()),
            reason,
        });
    }

    /// Salvage identities from a record that failed validation, so its
    /// dependents and Asset can still be found.
    fn unreadable(&mut self, path: &Path, relative: PathBuf) -> Result<(), ProjectError> {
        let hint = record_hint(path);
        let field = |name| hint.as_ref().and_then(|value| value.get(name));
        let id = |name| hint_id(hint.as_ref(), name);
        let unsafe_path = ["sourcePath", "imagePath"].into_iter().any(|name| {
            field(name)
                .and_then(serde_json::Value::as_str)
                .is_some_and(|path| {
                    path.contains('\\') || !relative_path::is_valid(Path::new(path))
                })
        });
        if unsafe_path {
            return Err(ProjectError::RecordInvalid);
        }
        let directory_id = relative
            .parent()
            .and_then(Path::file_name)
            .and_then(|name| name.to_str()?.strip_prefix("revision-"))
            .and_then(|id| Uuid::parse_str(id).ok());
        let result_id = id("resultId").or(directory_id);
        let asset_id = id("assetId");
        let kind = if asset_id.is_some() || is_revision_record(&relative) {
            match asset_id {
                Some(asset_id) => {
                    self.assets.insert(asset_id);
                }
                None => self.unknown_asset = true,
            }
            self.revision_ids.extend(id("revisionId"));
            DamagedRecordKind::Revision
        } else if relative
            .file_name()
            .is_some_and(|name| name == "source.generation.json")
        {
            DamagedRecordKind::Source
        } else {
            DamagedRecordKind::Candidate
        };
        self.result_ids.extend(result_id);
        self.push(DamagedRecord {
            result_id,
            kind,
            record_path: relative,
            image_path: None,
            reason: DamageReason::InvalidRecord,
        });
        Ok(())
    }

    fn push(&mut self, record: DamagedRecord) {
        self.record_paths.insert(record.record_path.clone());
        self.records.push(record);
    }

    /// Exclude, until nothing changes, every record built on damaged
    /// lineage and every Revision of an Asset whose chain is no longer whole.
    fn spread(&mut self, usable: &mut Vec<(PathBuf, Rc<GenerationRecord>, bool)>) {
        loop {
            let entries: Vec<_> = usable
                .iter()
                .map(|(_, record, _)| record_entry(record))
                .collect();
            let untrusted = crate::assets::untrusted_assets(&entries);
            let before = usable.len();
            for (relative, record, superseded) in std::mem::take(usable) {
                match self.dependent_reason(&record, &untrusted) {
                    Some(reason) => self.add(relative, &record, reason),
                    None => usable.push((relative, record, superseded)),
                }
            }
            if usable.len() == before {
                return;
            }
        }
    }

    fn dependent_reason(
        &self,
        record: &GenerationRecord,
        untrusted: &HashSet<Uuid>,
    ) -> Option<DamageReason> {
        let approval_damaged = record.asset_id.is_some_and(|asset_id| {
            self.unknown_asset || self.assets.contains(&asset_id) || untrusted.contains(&asset_id)
        });
        let lineage_damaged = record.lineage.iter().any(|id| self.result_ids.contains(id))
            || (record.source_path != record.image_path
                && self
                    .record_paths
                    .contains(&record.source_path.with_extension("generation.json")))
            || record
                .correction_parent
                .as_ref()
                .is_some_and(|parent| self.revision_ids.contains(&parent.revision_id));
        if approval_damaged {
            Some(DamageReason::InvalidApproval)
        } else if lineage_damaged {
            Some(DamageReason::BrokenLineage)
        } else {
            None
        }
    }
}

static QUARANTINED: LazyLock<Mutex<HashMap<PathBuf, HashSet<PathBuf>>>> =
    LazyLock::new(Mutex::default);

fn quarantined() -> MutexGuard<'static, HashMap<PathBuf, HashSet<PathBuf>>> {
    QUARANTINED.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Hides the records found damaged at open from every scan of the owned
/// folder, so no read, edit, approval or export can start from them. The OS
/// lock allows one owner per folder, so the folder names the session.
pub(crate) struct Quarantine(PathBuf);

impl Quarantine {
    pub(crate) fn hold(folder: &Path, damaged: &[DamagedRecord]) -> Self {
        if !damaged.is_empty() {
            let paths = damaged
                .iter()
                .map(|record| folder.join(&record.record_path))
                .collect();
            quarantined().insert(folder.to_path_buf(), paths);
        }
        Self(folder.to_path_buf())
    }
}

impl Drop for Quarantine {
    fn drop(&mut self) {
        quarantined().remove(&self.0);
    }
}

pub(super) fn exclude_quarantined(folder: &Path, records: &mut Vec<(PathBuf, fs::FileType)>) {
    if let Some(paths) = quarantined().get(folder) {
        records.retain(|(path, _)| !paths.contains(path));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::styles::Palette;

    #[test]
    fn repeated_png_checks_still_enforce_each_reference_and_reject_corrupt_pixels() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("source.png");
        let bytes = include_bytes!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/tests/fixtures/populated-project/assets/knight/source.png"
        ));
        fs::write(&path, bytes).unwrap();
        let hash = super::super::png_hash(bytes);
        let mut decoded = HashSet::new();
        let mut check = |name: &str, digest: &str, expected, palette: Option<&Palette>| {
            check_png(
                folder.path(),
                Path::new(name),
                digest,
                expected,
                palette,
                &tokio_util::sync::CancellationToken::new(),
                Some(&mut decoded),
            )
        };
        let invalid = Err(PngProblem::Invalid);
        assert_eq!(check("source.png", &hash, None, None), Ok(()));
        assert_eq!(
            check("source.png", &hash, Some((3, 2, true)), None),
            invalid
        );
        assert_eq!(
            check("source.png", &hash, Some((2, 2, false)), None),
            invalid
        );
        let palette = Palette {
            id: Uuid::new_v4(),
            name: "Unrelated".into(),
            colors: vec!["#ff00ff".into(), "#00ff00".into()],
        };
        assert_eq!(check("source.png", &hash, None, Some(&palette)), invalid);
        assert_eq!(
            check("../source.png", &hash, None, None),
            Err(PngProblem::Unsafe)
        );
        assert_eq!(
            check("missing.png", &hash, None, None),
            Err(PngProblem::Missing)
        );

        let mut corrupt = bytes.to_vec();
        let idat = corrupt.windows(4).position(|w| w == b"IDAT").unwrap();
        corrupt[idat + 4] ^= 1;
        fs::write(path, &corrupt).unwrap();
        assert_eq!(check("source.png", &hash, None, None), invalid);
        let corrupt_hash = super::super::png_hash(&corrupt);
        for _ in 0..2 {
            assert_eq!(check("source.png", &corrupt_hash, None, None), invalid);
        }
    }
}
