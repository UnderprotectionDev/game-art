//! Reversible removal of imports and local results. A discard moves whole
//! result folders from `assets/<id>` to `trash/<discard>/<id>`.
//!
//! Several renames cannot commit at once, so a small journal names the folders
//! before the first move. Until it says `discarded` the move is unfinished, and
//! the next open puts every folder back. Restoring uses the same state, so an
//! interruption at any point ends with the results in `assets`.

use super::{
    BackgroundRecipe, GenerationRecord, MAX_JSON_BYTES, PixelGridRecipe, RecordKind, RecordLookup,
    RecordMedia, all_record_entries, is_revision_record, leftovers, parse_record_metadata,
    png_hash, read_bounded, terrain, write_new,
};
use crate::{
    assets::DiscardError,
    projects::{OwnedProject, ProjectError},
    storage::project_files::sync_directory,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs, io,
    path::{Path, PathBuf},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

const TRASH: &str = "trash";
const JOURNAL: &str = "discard.json";
const JOURNAL_STAGE: &str = ".discard.json.tmp";

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum State {
    /// Folders can be on either side. They belong in `assets`.
    Moving,
    Discarded,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Journal {
    schema_version: u32,
    project_id: Uuid,
    discard_id: Uuid,
    state: State,
    results: Vec<RemovedResult>,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct RemovedResult {
    id: Uuid,
    record_sha256: String,
}

impl Journal {
    fn result_ids(&self) -> impl Iterator<Item = Uuid> + '_ {
        self.results.iter().map(|result| result.id)
    }
}

fn result_directory(folder: &Path, id: Uuid) -> PathBuf {
    folder.join("assets").join(id.to_string())
}

fn exists(path: &Path) -> io::Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

/// A folder of this project, never a link that could lead outside it.
fn real_directory(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_dir())
}

/// Only plain files move, so nothing outside the listed results goes along.
fn holds_only_files(directory: &Path) -> bool {
    real_directory(directory)
        && fs::read_dir(directory).is_ok_and(|mut entries| {
            entries.all(|entry| {
                entry
                    .and_then(|entry| entry.file_type())
                    .is_ok_and(|kind| kind.is_file())
            })
        })
}

fn write_failed<T: std::fmt::Debug>(error: T) -> DiscardError {
    tracing::warn!(?error, "Result removal could not write the project");
    DiscardError::WriteFailed
}

fn write_journal(directory: &Path, journal: &Journal) -> Result<(), DiscardError> {
    let bytes = serde_json::to_vec_pretty(journal).map_err(write_failed)?;
    let staging = directory.join(JOURNAL_STAGE);
    clear_journal_stage(directory).map_err(write_failed)?;
    if let Err(error) = write_new(&staging, &bytes) {
        let _ = clear_journal_stage(directory);
        return Err(write_failed(error));
    }
    if let Err(error) = fs::rename(&staging, directory.join(JOURNAL)) {
        let _ = fs::remove_file(staging);
        return Err(write_failed(error));
    }
    match sync_directory(directory) {
        Ok(()) => Ok(()),
        // The committed journal is already visible. A later open can
        // reconcile it with the durable directory moves.
        Err(error) if journal.state == State::Discarded => {
            leftovers::warn(error);
            Ok(())
        }
        Err(error) => Err(write_failed(error)),
    }
}

fn clear_journal_stage(directory: &Path) -> io::Result<()> {
    let staged = directory.join(JOURNAL_STAGE);
    if fs::symlink_metadata(&staged).is_ok_and(|metadata| metadata.is_file()) {
        fs::remove_file(staged)?;
    }
    Ok(())
}

fn read_journal(folder: &Path, project_id: Uuid, discard_id: Uuid) -> Option<(PathBuf, Journal)> {
    let trash = folder.join(TRASH);
    let directory = trash.join(discard_id.to_string());
    let path = directory.join(JOURNAL);
    if !real_directory(&trash)
        || !real_directory(&directory)
        || !fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file())
    {
        return None;
    }
    let journal: Journal =
        serde_json::from_slice(&read_bounded(&path, MAX_JSON_BYTES).ok()?).ok()?;
    let ids: HashSet<_> = journal.result_ids().collect();
    (journal.schema_version == 2
        && journal.project_id == project_id
        && journal.discard_id == discard_id
        && !ids.is_empty()
        && ids.len() == journal.results.len()
        && ids.len() <= crate::assets::MAX_DISCARDED_RESULTS
        && !ids.contains(&Uuid::nil())
        && journal
            .results
            .iter()
            .all(|result| super::valid_png_hash(&result.record_sha256)))
    .then_some((directory, journal))
}

fn check_discardable(
    folder: &Path,
    cancellation: &tokio_util::sync::CancellationToken,
    ids: &[Uuid],
) -> Result<Vec<RemovedResult>, DiscardError> {
    let requested: HashSet<_> = ids.iter().copied().collect();
    let names: Vec<_> = ids.iter().map(Uuid::to_string).collect();
    let mut used = false;
    let mut approved_use = false;
    let mut found = HashMap::new();
    let mut owned_sources = Vec::new();
    let mut source_uses = HashMap::new();
    let entries = all_record_entries(folder, Some(cancellation))
        .map_err(|_| DiscardError::ArtifactUnavailable)?;
    for (path, kind) in entries {
        if !kind.is_file() {
            return Err(DiscardError::InUse);
        }
        let bytes = read_bounded(&path, MAX_JSON_BYTES).map_err(|_| DiscardError::InUse)?;
        let Ok(record) = parse_record_metadata(folder, &path, &bytes) else {
            // Damaged records may still depend on one of these results.
            let text = String::from_utf8_lossy(&bytes);
            if names.iter().any(|name| text.contains(name.as_str())) {
                used = true;
                approved_use |= is_revision_record(&path);
            }
            continue;
        };
        if requested.contains(&record.result_id) {
            check_target(folder, &path, &record)?;
            if found.insert(record.result_id, png_hash(&bytes)).is_some() {
                return Err(DiscardError::ArtifactUnavailable);
            }
            if result_path_id(&record.source_path) == Some(record.result_id) {
                owned_sources.push(record.source_id);
            }
            continue;
        }
        let approved = record.asset_id.is_some();
        if record_dependencies(&record, &requested, &mut source_uses, approved) {
            used = true;
            approved_use |= approved;
        }
    }
    for source_id in owned_sources {
        if let Some(&approved) = source_uses.get(&source_id) {
            used = true;
            approved_use |= approved;
        }
    }
    if found.len() != ids.len() {
        return Err(DiscardError::ArtifactUnavailable);
    }
    if approved_use {
        return Err(DiscardError::ApprovedUse);
    }
    if used {
        return Err(DiscardError::InUse);
    }
    ids.iter()
        .map(|id| {
            let record_sha256 = found.remove(id).ok_or(DiscardError::ArtifactUnavailable)?;
            Ok(RemovedResult {
                id: *id,
                record_sha256,
            })
        })
        .collect()
}

fn result_path_id(path: &Path) -> Option<Uuid> {
    let component = path.strip_prefix("assets").ok()?.components().next()?;
    Uuid::parse_str(component.as_os_str().to_str()?).ok()
}

fn record_dependencies(
    record: &GenerationRecord,
    requested: &HashSet<Uuid>,
    source_uses: &mut HashMap<Uuid, bool>,
    approved: bool,
) -> bool {
    let mut uses_source = |id| *source_uses.entry(id).or_default() |= approved;
    record
        .linked_sources
        .iter()
        .copied()
        .for_each(&mut uses_source);

    let mut uses_result = record.lineage.iter().any(|id| requested.contains(id))
        || [record.source_path.as_path(), record.image_path.as_path()]
            .into_iter()
            .filter_map(result_path_id)
            .any(|id| requested.contains(&id));
    if let Some(local) = &record.local {
        uses_result |= local
            .parameters
            .get("inputResultId")
            .and_then(serde_json::Value::as_str)
            .and_then(|id| Uuid::parse_str(id).ok())
            .is_some_and(|id| requested.contains(&id));
        if let Some(guide) = PixelGridRecipe::from_record(local).and_then(|recipe| recipe.guide) {
            uses_source(guide.revision.source_id);
            uses_result |= requested.contains(&guide.revision.revision_id);
        }
    }
    if let Some(parent) = &record.correction_parent {
        uses_source(parent.source_id);
        uses_result |= requested.contains(&parent.revision_id);
    }
    if let Some(ai) = &record.generation {
        for reference in &ai.references {
            uses_source(reference.source_id);
            uses_result |= reference
                .revision_id
                .is_some_and(|id| requested.contains(&id));
        }
        // A retry and the review both need the exact picture.
        uses_result |= ai.job_references().is_some_and(|picked| {
            picked
                .picked()
                .any(|item| requested.contains(&item.result_id))
        });
        uses_result |= ai.vfx().is_some_and(|intent| {
            intent
                .parts
                .iter()
                .any(|part| requested.contains(&part.result_id))
        });
    }
    uses_result
}

fn check_target(folder: &Path, path: &Path, record: &GenerationRecord) -> Result<(), DiscardError> {
    if record.asset_id.is_some() {
        return Err(DiscardError::ApprovedUse);
    }
    if matches!(record.kind, RecordKind::Ai) {
        return Err(DiscardError::JobResult);
    }
    let directory = result_directory(folder, record.result_id);
    if path.parent() != Some(directory.as_path()) || !holds_only_files(&directory) {
        return Err(DiscardError::ArtifactUnavailable);
    }
    Ok(())
}

/// Create or reuse a real `trash` folder; a link there is refused.
fn trash_directory(folder: &Path) -> Result<PathBuf, DiscardError> {
    let trash = folder.join(TRASH);
    match fs::create_dir(&trash) {
        Ok(()) => sync_directory(folder).map_err(write_failed)?,
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists && real_directory(&trash) => {}
        Err(error) => return Err(write_failed(error)),
    }
    Ok(trash)
}

pub(crate) fn discard_results(
    project: &OwnedProject,
    result_ids: &[Uuid],
) -> Result<Uuid, DiscardError> {
    let folder = &project.project.folder;
    let assets = folder.join("assets");
    if !real_directory(&assets) || project.any_discarded(result_ids) {
        return Err(DiscardError::ArtifactUnavailable);
    }
    let mut version = project.publication_version().map_err(write_failed)?;
    let results = check_discardable(folder, &project.cancellation, result_ids)?;
    let discard_id = Uuid::new_v4();
    let trash = trash_directory(folder)?;
    let directory = trash.join(discard_id.to_string());
    fs::create_dir(&directory).map_err(write_failed)?;
    let mut journal = Journal {
        schema_version: 2,
        project_id: project.project.id,
        discard_id,
        state: State::Moving,
        results,
    };
    write_journal(&directory, &journal)?;
    sync_directory(&trash).map_err(write_failed)?;

    let moved = loop {
        let commit = commit_discard(project, version, &directory, result_ids);
        match commit {
            Ok(Some(moved)) => break moved.map_err(write_failed),
            Ok(None) => {
                version = project.publication_version().map_err(write_failed)?;
                if check_discardable(folder, &project.cancellation, result_ids)? != journal.results
                {
                    return Err(DiscardError::ArtifactUnavailable);
                }
            }
            Err(error) => return Err(publication_error(project, error)),
        }
    };
    let committed = moved
        .and_then(|()| sync_directory(&directory).map_err(write_failed))
        .and_then(|()| sync_directory(&assets).map_err(write_failed))
        .and_then(|()| {
            journal.state = State::Discarded;
            write_journal(&directory, &journal)
        });
    if let Err(error) = committed {
        // A failed rename may have moved a prefix. Roll it back while the
        // reserved IDs still bar publication, even if Close has started.
        let mut returned = false;
        project.rollback_publication(|| {
            returned = return_folders(&assets, &directory, result_ids, rename_folder).is_ok();
            if returned {
                project.mark_discarded(result_ids, false);
            }
        });
        if returned {
            finish_restore(&assets, &directory);
        }
        return Err(error);
    }
    Ok(discard_id)
}

fn commit_discard(
    project: &OwnedProject,
    version: u64,
    directory: &Path,
    ids: &[Uuid],
) -> Result<Option<io::Result<()>>, ProjectError> {
    let assets = project.project.folder.join("assets");
    project.commit_publication_at(Some(version), || {
        project.mark_discarded(ids, true);
        Ok(move_results(&assets, directory, ids))
    })
}

fn publication_error(project: &OwnedProject, error: ProjectError) -> DiscardError {
    if project.cancellation.is_cancelled() {
        DiscardError::ProjectRequired
    } else {
        write_failed(error)
    }
}

fn rename_folder(from: &Path, to: &Path) -> io::Result<()> {
    if !real_directory(from) || exists(to)? {
        return Err(io::ErrorKind::InvalidData.into());
    }
    fs::rename(from, to)
}

fn move_results(from: &Path, to: &Path, ids: &[Uuid]) -> io::Result<()> {
    for id in ids {
        let name = id.to_string();
        rename_folder(&from.join(&name), &to.join(&name))?;
    }
    Ok(())
}

fn return_folders(
    assets: &Path,
    directory: &Path,
    ids: &[Uuid],
    mut rename: impl FnMut(&Path, &Path) -> io::Result<()>,
) -> io::Result<()> {
    for id in ids {
        let name = id.to_string();
        let stored = directory.join(&name);
        let active = assets.join(&name);
        if exists(&stored)? {
            rename(&stored, &active)?;
        } else if !real_directory(&active) {
            return Err(io::ErrorKind::NotFound.into());
        }
    }
    Ok(())
}

/// Keep the journal until both sides of the rename are durable.
fn finish_restore(assets: &Path, directory: &Path) {
    let cleanup = || -> io::Result<()> {
        sync_directory(assets)?;
        sync_directory(directory)?;
        // An interrupted journal update can only leave this exact staging file.
        clear_journal_stage(directory)?;
        fs::remove_file(directory.join(JOURNAL))?;
        sync_directory(directory)?;
        fs::remove_dir(directory)?;
        sync_directory(directory.parent().ok_or(io::ErrorKind::InvalidInput)?)
    };
    if let Err(error) = cleanup() {
        leftovers::warn(error);
    }
}

pub(crate) fn restore_discarded(
    project: &OwnedProject,
    discard_id: Uuid,
) -> Result<Vec<Uuid>, DiscardError> {
    restore_with(project, discard_id, rename_folder)
}

fn restore_with(
    project: &OwnedProject,
    discard_id: Uuid,
    mut rename: impl FnMut(&Path, &Path) -> io::Result<()>,
) -> Result<Vec<Uuid>, DiscardError> {
    let folder = &project.project.folder;
    let (directory, mut journal) = read_journal(folder, project.project.id, discard_id)
        .ok_or(DiscardError::RestoreUnavailable)?;
    let ids: Vec<_> = journal.result_ids().collect();
    if journal.state == State::Moving && !project.any_discarded(&ids) {
        return Err(DiscardError::RestoreUnavailable);
    }
    let assets = folder.join("assets");
    let mut version = project.publication_version().map_err(write_failed)?;
    check_restore(project, &directory, &journal, &ids)?;
    if journal.state == State::Discarded {
        journal.state = State::Moving;
        write_journal(&directory, &journal)?;
    } else {
        // The previous attempt may have failed to sync after replacing the journal.
        sync_directory(&directory).map_err(write_failed)?;
    }
    loop {
        let moved = project.commit_publication_at(Some(version), || {
            let returned = return_folders(&assets, &directory, &ids, &mut rename);
            if returned.is_ok() {
                project.mark_discarded(&ids, false);
            }
            Ok(returned)
        });
        match moved {
            Ok(Some(Ok(()))) => break,
            Ok(Some(Err(error))) => return Err(write_failed(error)),
            Ok(None) => {
                version = project.publication_version().map_err(write_failed)?;
                check_restore(project, &directory, &journal, &ids)?;
            }
            Err(error) => return Err(publication_error(project, error)),
        }
    }
    finish_restore(&assets, &directory);
    Ok(ids)
}

fn check_restore(
    project: &OwnedProject,
    directory: &Path,
    journal: &Journal,
    ids: &[Uuid],
) -> Result<(), DiscardError> {
    let folder = &project.project.folder;
    let assets = folder.join("assets");
    if !real_directory(&assets) {
        return Err(DiscardError::RestoreUnavailable);
    }
    let records = RecordLookup::disk(folder);
    let locations = journal_locations(folder, directory, journal)?;
    for (record, _) in &locations {
        if record
            .lineage
            .iter()
            .any(|input| !ids.contains(input) && records.get(*input).is_err())
        {
            return Err(DiscardError::RestoreBlocked);
        }
    }
    verify_journal_media(folder, &locations, &project.cancellation)
}

fn verify_result_location(
    folder: &Path,
    directory: &Path,
    state: State,
    result: &RemovedResult,
) -> Option<(GenerationRecord, PathBuf)> {
    let stored = directory.join(result.id.to_string());
    let active = result_directory(folder, result.id);
    let actual = match (exists(&stored).ok()?, exists(&active).ok()?) {
        (true, false) => stored,
        (false, true) if state == State::Moving => active,
        _ => return None,
    };
    Some((verify_removed_record(folder, &actual, result)?, actual))
}

/// Match the bytes recorded before Remove and interpret their paths relative
/// to the original assets directory, even if the folder is in the trash.
fn verify_removed_record(
    folder: &Path,
    actual: &Path,
    result: &RemovedResult,
) -> Option<GenerationRecord> {
    if !holds_only_files(actual) {
        return None;
    }
    ["result.generation.json", "source.generation.json"]
        .into_iter()
        .find_map(|name| {
            let bytes = read_bounded(&actual.join(name), MAX_JSON_BYTES).ok()?;
            if png_hash(&bytes) != result.record_sha256 {
                return None;
            }
            let expected = result_directory(folder, result.id).join(name);
            let record = parse_record_metadata(folder, &expected, &bytes).ok()?;
            (record.result_id == result.id
                && record.asset_id.is_none()
                && !matches!(record.kind, RecordKind::Ai))
            .then_some(record)
        })
}

fn journal_locations(
    folder: &Path,
    directory: &Path,
    journal: &Journal,
) -> Result<Vec<(GenerationRecord, PathBuf)>, DiscardError> {
    journal
        .results
        .iter()
        .map(|result| verify_result_location(folder, directory, journal.state, result))
        .collect::<Option<Vec<_>>>()
        .ok_or(DiscardError::RestoreUnavailable)
}

fn verify_journal_media(
    folder: &Path,
    locations: &[(GenerationRecord, PathBuf)],
    cancellation: &CancellationToken,
) -> Result<(), DiscardError> {
    let current: HashMap<_, _> = locations
        .iter()
        .filter_map(|(record, actual)| Some((record.image_path.parent()?, actual)))
        .collect();
    let verify = |path: &Path, hash: &str, expected| {
        let relocated = path
            .parent()
            .and_then(|parent| current.get(parent))
            .and_then(|actual| Some(actual.strip_prefix(folder).ok()?.join(path.file_name()?)));
        RecordMedia::Required
            .verify_png(
                folder,
                relocated.as_deref().unwrap_or(path),
                hash,
                expected,
                cancellation,
            )
            .map_err(|_| {
                if cancellation.is_cancelled() {
                    DiscardError::ProjectRequired
                } else {
                    DiscardError::RestoreMediaUnavailable
                }
            })
    };
    for (record, _) in locations {
        verify(
            &record.image_path,
            &record.sha256,
            Some((record.width, record.height, record.has_alpha)),
        )?;
        if record.source_path != record.image_path {
            verify(&record.source_path, &record.source_sha256, None)?;
        }
        for (path, sha256) in terrain::snapshots(record).into_iter().flatten() {
            verify(&path, &sha256, None)?;
        }
        if let Some(recipe) = record
            .local
            .as_ref()
            .and_then(BackgroundRecipe::from_record)
        {
            verify(
                &recipe.preserved_path,
                &recipe.preserved_sha256,
                Some((record.width, record.height, true)),
            )?;
        }
    }
    Ok(())
}

fn recover_move(folder: &Path, directory: &Path, journal: &Journal, ids: &[Uuid]) -> bool {
    let assets = folder.join("assets");
    if !real_directory(&assets) {
        return false;
    }
    // Verify the whole journal before the first rename. Unknown entries,
    // including directories with missing or foreign journals, are left alone.
    let Ok(locations) = journal_locations(folder, directory, journal) else {
        return false;
    };
    if verify_journal_media(folder, &locations, &CancellationToken::new()).is_err() {
        return false;
    }
    match return_folders(&assets, directory, ids, rename_folder) {
        Ok(()) => {
            finish_restore(&assets, directory);
            true
        }
        Err(error) => {
            leftovers::warn(error);
            false
        }
    }
}

/// Runs after the project manifest and write lock were verified. Reservations
/// also cover interrupted moves that could not be reconciled safely.
pub(crate) fn recover_trash(folder: &Path, project_id: Uuid) -> HashSet<Uuid> {
    let mut discarded = HashSet::new();
    let trash = folder.join(TRASH);
    if !real_directory(&trash) {
        return discarded;
    }
    let Ok(entries) = fs::read_dir(&trash) else {
        return discarded;
    };
    for entry in entries.flatten() {
        let Some(id) = entry
            .file_name()
            .to_str()
            .and_then(|name| leftovers::named_id(name, "", ""))
        else {
            continue;
        };
        let Some((directory, journal)) = read_journal(folder, project_id, id) else {
            continue;
        };
        let ids: Vec<_> = journal.result_ids().collect();
        if journal.state == State::Moving {
            let returned = recover_move(folder, &directory, &journal, &ids);
            tracing::info!(discard_id = %id, returned, "Finished an interrupted removal");
            if returned {
                continue;
            }
        }
        discarded.extend(ids);
    }
    discarded
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        assets::{ProjectAssetsInput, import_png},
        editing::{ApplyPixelGridInput, GridFit, apply_pixel_grid},
        generation::TargetSize,
        projects::Projects,
    };

    #[test]
    fn undo_retries_after_the_second_folder_rename_fails() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Remove retry").unwrap().id;
        let source = root.path().join("sprite.png");
        let png = include_bytes!("../../../../tests/fixtures/pixel-grid-soft.png");
        fs::write(&source, png).unwrap();
        let second = import_png(&projects, ProjectAssetsInput { project_id }, &source).unwrap();
        let first = apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                project_id,
                result_id: second.result_id,
                target_size: TargetSize {
                    width: 32,
                    height: 32,
                },
                sampling: None,
                guide_revision_id: None,
                colors: None,
                trim: false,
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            },
        )
        .unwrap()
        .candidate;
        let grid_png = fs::read(folder.join(&first.image_path)).unwrap();
        let project = projects.lease().unwrap();
        let ids = [first.result_id, second.result_id];
        let discard_id = discard_results(&project, &ids).unwrap();
        assert_eq!(
            restore_with(&project, discard_id, |_, _| {
                Err(io::ErrorKind::PermissionDenied.into())
            }),
            Err(DiscardError::WriteFailed)
        );
        // A failure before any move leaves the Moving journal and all folders
        // in the trash, just like a sync failure after the journal rename.
        assert!(!folder.join(&first.image_path).exists());
        assert!(!folder.join(&second.image_path).exists());

        let mut renames = 0;
        let failed = restore_with(&project, discard_id, |from, to| {
            renames += 1;
            if renames == 2 {
                return Err(io::ErrorKind::PermissionDenied.into());
            }
            rename_folder(from, to)
        });
        assert_eq!(failed, Err(DiscardError::WriteFailed));
        assert_eq!(renames, 2);
        let (trash, journal) = read_journal(&folder, project_id, discard_id).unwrap();
        assert_eq!(journal.state, State::Moving);
        assert!(folder.join(&first.image_path).is_file());
        assert!(trash.join(second.result_id.to_string()).is_dir());
        assert!(ids.iter().all(|id| project.any_discarded(&[*id])));

        let path = folder.join(&first.record_path);
        let original = fs::read(&path).unwrap();
        fs::write(&path, b"{}").unwrap();
        assert_eq!(
            restore_discarded(&project, discard_id),
            Err(DiscardError::RestoreUnavailable)
        );
        assert!(!folder.join(&second.image_path).exists());
        fs::write(&path, original).unwrap();

        assert_eq!(restore_discarded(&project, discard_id).unwrap(), ids);
        assert_eq!(fs::read(folder.join(first.image_path)).unwrap(), grid_png);
        assert_eq!(fs::read(folder.join(second.image_path)).unwrap(), png);
        assert!(!project.any_discarded(&ids));
        assert!(!trash.exists());
    }

    #[test]
    fn publishing_a_dependent_after_the_scan_prevents_a_stale_remove() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Remove race").unwrap().id;
        let source = root.path().join("sprite.png");
        fs::write(
            &source,
            include_bytes!("../../../../tests/fixtures/pixel-grid-soft.png"),
        )
        .unwrap();
        let import = import_png(&projects, ProjectAssetsInput { project_id }, &source).unwrap();
        let project = projects.lease().unwrap();
        let ids = [import.result_id];
        let version = project.publication_version().unwrap();
        check_discardable(&folder, &project.cancellation, &ids).unwrap();
        let directory = trash_directory(&folder)
            .unwrap()
            .join(Uuid::new_v4().to_string());
        fs::create_dir(&directory).unwrap();

        let grid = apply_pixel_grid(
            &projects,
            ApplyPixelGridInput {
                project_id,
                result_id: import.result_id,
                target_size: TargetSize {
                    width: 32,
                    height: 32,
                },
                sampling: None,
                guide_revision_id: None,
                colors: None,
                trim: false,
                manual_grid: None,
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            },
        )
        .unwrap();

        assert!(
            commit_discard(&project, version, &directory, &ids)
                .unwrap()
                .is_none()
        );
        assert_eq!(
            check_discardable(&folder, &project.cancellation, &ids),
            Err(DiscardError::InUse)
        );
        assert!(folder.join(import.image_path).is_file());
        assert!(folder.join(grid.candidate.image_path).is_file());
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
    }
}
