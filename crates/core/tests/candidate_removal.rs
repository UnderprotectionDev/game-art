use gameartcraft_core::{
    ActionId,
    assets::{
        self, ApprovalInput, Candidate, DiscardCandidatesInput, DiscardError, DiscardedCandidates,
        ProjectAssetsInput, RestoreDiscardedInput,
    },
    editing::{self, ApplyPixelGridInput, GridFit},
    generation::TargetSize,
    library::Library,
    projects::Projects,
};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

const PNG: &[u8] = include_bytes!("fixtures/pixel-grid-soft.png");
const SAVED_AI: Uuid = Uuid::from_u128(0x33333333_3333_4333_8333_333333333333);
const SAVED_LOCAL: Uuid = Uuid::from_u128(0x77777777_7777_4777_8777_777777777777);

struct Setup {
    root: tempfile::TempDir,
    folder: PathBuf,
    projects: Projects,
    id: Uuid,
}

impl Setup {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        fs::write(root.path().join("source.png"), PNG).unwrap();
        let mut projects = Projects::default();
        let id = projects.create(&folder, "Removal").unwrap().id;
        Self {
            root,
            folder,
            projects,
            id,
        }
    }

    fn import(&self) -> Candidate {
        assets::import_png(
            &self.projects,
            ProjectAssetsInput {
                project_id: self.id,
            },
            &self.root.path().join("source.png"),
        )
        .unwrap()
    }

    fn grid(&self, result_id: Uuid, edge: u32) -> Candidate {
        self.grid_with_action(result_id, edge, ActionId::new())
            .unwrap()
    }

    fn grid_with_action(
        &self,
        result_id: Uuid,
        edge: u32,
        action_id: ActionId,
    ) -> Result<Candidate, editing::PixelGridError> {
        editing::prepare_pixel_grid(
            &self.projects,
            ApplyPixelGridInput {
                project_id: self.id,
                result_id,
                target_size: TargetSize {
                    width: edge,
                    height: edge,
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
        )?
        .run(action_id)
        .map(|result| result.candidate)
    }

    fn import_with_action(&self, action_id: ActionId) -> Result<Candidate, assets::ImportError> {
        assets::prepare_import(
            &self.projects,
            assets::ConfirmImportInput {
                project_id: self.id,
                art_type: None,
                target_size: None,
            },
            self.root.path().join("source.png"),
            None,
        )?
        .run(action_id)
    }

    fn approve(&self, candidate: &Candidate) -> assets::Approval {
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id: self.id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256.clone(),
                correction_parent: None,
                name: Some("Test Asset".into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
    }

    fn discard(&self, result_ids: &[Uuid]) -> Result<DiscardedCandidates, DiscardError> {
        assets::discard_candidates(
            &self.projects,
            DiscardCandidatesInput {
                project_id: self.id,
                result_ids: result_ids.to_vec(),
            },
        )
    }

    fn restore(&self, discard_id: Uuid) -> Result<Vec<Uuid>, DiscardError> {
        assets::restore_discarded(
            &self.projects,
            RestoreDiscardedInput {
                project_id: self.id,
                discard_id,
            },
        )
        .map(|output| output.restored)
    }

    fn reopen(&mut self) {
        self.projects.close();
        let project = self.projects.open(&self.folder).unwrap();
        assert!(
            project.damaged_records.is_empty(),
            "{:?}",
            project.damaged_records
        );
    }

    /// Candidate and import IDs the Library shows.
    fn shown(&self) -> (Vec<Uuid>, Vec<Uuid>) {
        let gallery = Library::new(&self.root.path().join("device"))
            .list(
                &self.projects,
                ProjectAssetsInput {
                    project_id: self.id,
                },
            )
            .unwrap();
        let ids = |list: Vec<gameartcraft_core::library::GalleryCandidate>| {
            let mut ids: Vec<_> = list.into_iter().map(|item| item.result.result_id).collect();
            ids.sort();
            ids
        };
        (ids(gallery.candidates), ids(gallery.imports))
    }
}

fn sorted(ids: &[Uuid]) -> Vec<Uuid> {
    let mut ids = ids.to_vec();
    ids.sort();
    ids
}

/// Every file below a folder with its bytes.
fn files(folder: &Path) -> BTreeMap<PathBuf, Vec<u8>> {
    let mut found = BTreeMap::new();
    let mut pending = vec![folder.to_path_buf()];
    while let Some(directory) = pending.pop() {
        let Ok(entries) = fs::read_dir(&directory) else {
            continue;
        };
        for entry in entries {
            let path = entry.unwrap().path();
            // Windows denies reads of the live ownership lock, which is not project content.
            if path == folder.join(".gameartcraft.lock") {
                continue;
            }
            if path.is_dir() {
                pending.push(path);
            } else {
                found.insert(
                    path.strip_prefix(folder).unwrap().to_path_buf(),
                    fs::read(&path).unwrap(),
                );
            }
        }
    }
    found
}

#[test]
fn removes_a_chain_and_undo_returns_the_same_bytes() {
    let mut setup = Setup::new();
    let import = setup.import();
    let grid = setup.grid(import.result_id, 32);
    let kept = setup.import();
    let chain = [grid.result_id, import.result_id];
    let assets_folder = setup.folder.join("assets");
    let before = files(&assets_folder);
    setup.reopen();

    let discarded = setup.discard(&chain).unwrap();
    assert_eq!(discarded.removed, chain);
    assert_eq!(setup.shown(), (vec![kept.result_id], vec![kept.result_id]));
    assert_eq!(
        setup
            .projects
            .snapshot()
            .read()
            .unwrap()
            .unwrap()
            .generation_records
            .len(),
        1
    );
    // Nothing is deleted: the files wait in the project's trash.
    let trash = setup
        .folder
        .join("trash")
        .join(discarded.discard_id.to_string());
    assert!(trash.join(import.result_id.to_string()).is_dir());

    setup.reopen();
    assert_eq!(setup.shown(), (vec![kept.result_id], vec![kept.result_id]));
    // Undo still works after a restart, and only once.
    assert_eq!(setup.restore(discarded.discard_id).unwrap(), chain);
    assert_eq!(files(&assets_folder), before);
    assert!(!trash.exists());
    assert_eq!(
        setup.shown().0,
        sorted(&[grid.result_id, import.result_id, kept.result_id])
    );
    assert_eq!(
        setup.restore(discarded.discard_id),
        Err(DiscardError::RestoreUnavailable)
    );
    setup.reopen();
    assert_eq!(files(&assets_folder), before);
    // A restored result works like before.
    setup.grid(import.result_id, 16);
}

#[test]
fn refuses_what_other_saved_work_still_needs_and_moves_nothing() {
    let mut setup = Setup::new();
    let import = setup.import();
    let grid = setup.grid(import.result_id, 32);
    let sibling = setup.grid(import.result_id, 16);
    let before = files(&setup.folder);
    // A surviving sibling was made from the import.
    assert_eq!(
        setup.discard(&[grid.result_id, import.result_id]),
        Err(DiscardError::InUse)
    );
    assert_eq!(setup.discard(&[import.result_id]), Err(DiscardError::InUse));
    for invalid in [
        vec![],
        vec![Uuid::new_v4()],
        vec![grid.result_id, grid.result_id],
    ] {
        assert_eq!(
            setup.discard(&invalid),
            Err(DiscardError::ArtifactUnavailable)
        );
    }
    assert_eq!(files(&setup.folder), before);

    let approval = setup.approve(&grid);
    let before = files(&setup.folder);
    for used in [
        vec![grid.result_id],
        vec![approval.revision.result_id],
        vec![sibling.result_id, grid.result_id, import.result_id],
    ] {
        assert_eq!(setup.discard(&used), Err(DiscardError::ApprovedUse));
    }
    assert_eq!(files(&setup.folder), before);
    // The step no Revision used can go on its own.
    setup.discard(&[sibling.result_id]).unwrap();
    setup.reopen();

    let mut other = DiscardCandidatesInput {
        project_id: Uuid::new_v4(),
        result_ids: vec![import.result_id],
    };
    assert_eq!(
        assets::discard_candidates(&setup.projects, other.clone()),
        Err(DiscardError::ProjectRequired)
    );
    setup.projects.close();
    other.project_id = setup.id;
    assert_eq!(
        assets::discard_candidates(&setup.projects, other),
        Err(DiscardError::ProjectRequired)
    );
}

#[test]
fn ai_candidates_and_their_saved_files_stay_with_their_job() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("art");
    fs::create_dir_all(folder.join("assets/knight")).unwrap();
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/populated-project");
    for file in files(&fixture).keys() {
        fs::copy(fixture.join(file), folder.join(file)).unwrap();
    }
    let mut projects = Projects::default();
    let id = projects.open(&folder).unwrap().id;
    let before = files(&folder);
    for (result, error) in [
        (SAVED_AI, DiscardError::JobResult),
        // Saved next to its Source, so the folder cannot move alone.
        (SAVED_LOCAL, DiscardError::ArtifactUnavailable),
    ] {
        assert_eq!(
            assets::discard_candidates(
                &projects,
                DiscardCandidatesInput {
                    project_id: id,
                    result_ids: vec![result],
                }
            ),
            Err(error)
        );
    }
    assert_eq!(files(&folder), before);
}

#[test]
fn a_result_id_in_an_unrelated_import_name_does_not_block_remove() {
    let setup = Setup::new();
    let first = setup.import();
    let named = setup
        .root
        .path()
        .join(format!("notes for {}.png", first.result_id));
    fs::write(&named, PNG).unwrap();
    let other = assets::import_png(
        &setup.projects,
        ProjectAssetsInput {
            project_id: setup.id,
        },
        &named,
    )
    .unwrap();
    let record = fs::read_to_string(setup.folder.join(other.record_path)).unwrap();
    assert!(record.contains(named.file_name().unwrap().to_str().unwrap()));

    assert_eq!(
        setup.discard(&[first.result_id]).unwrap().removed,
        [first.result_id]
    );
    assert_eq!(
        setup.shown(),
        (vec![other.result_id], vec![other.result_id])
    );
}

#[test]
fn a_result_id_in_an_unrelated_prompt_does_not_block_remove() {
    let mut setup = Setup::new();
    let first = setup.import();
    let directory = setup.folder.join("assets/knight");
    fs::create_dir(&directory).unwrap();
    fs::write(
        directory.join("source.png"),
        include_bytes!("fixtures/populated-project/assets/knight/source.png"),
    )
    .unwrap();
    let mut record: serde_json::Value = serde_json::from_str(include_str!(
        "fixtures/populated-project/assets/knight/source.generation.json"
    ))
    .unwrap();
    record["generation"]["prompt"] = serde_json::json!(format!("Draw {}", first.result_id));
    fs::write(
        directory.join("source.generation.json"),
        serde_json::to_vec(&record).unwrap(),
    )
    .unwrap();
    setup.reopen();

    assert_eq!(
        setup.discard(&[first.result_id]).unwrap().removed,
        [first.result_id]
    );
    assert_eq!(setup.shown(), (vec![SAVED_AI], vec![]));
}

#[test]
fn a_damaged_record_that_names_a_result_keeps_it() {
    let mut setup = Setup::new();
    let import = setup.import();
    let grid = setup.grid(import.result_id, 32);
    setup.projects.close();
    let path = setup.folder.join(&grid.record_path);
    let record = fs::read_to_string(&path).unwrap();
    fs::write(&path, record.replace("\"kind\"", "\"kindred\"")).unwrap();
    assert_eq!(
        setup
            .projects
            .open(&setup.folder)
            .unwrap()
            .damaged_records
            .len(),
        1
    );
    assert_eq!(setup.discard(&[import.result_id]), Err(DiscardError::InUse));
}

#[test]
fn an_interrupted_move_is_undone_when_the_project_opens() {
    let mut setup = Setup::new();
    let import = setup.import();
    let grid = setup.grid(import.result_id, 32);
    let assets_folder = setup.folder.join("assets");
    let before = files(&assets_folder);
    let chain = [grid.result_id, import.result_id];
    let discarded = setup.discard(&chain).unwrap();
    setup.projects.close();

    let trash = setup.folder.join("trash");
    let entry = trash.join(discarded.discard_id.to_string());
    let journal = entry.join("discard.json");
    let moving = fs::read_to_string(&journal)
        .unwrap()
        .replace("\"discarded\"", "\"moving\"");
    let back = |id: Uuid| {
        fs::rename(
            entry.join(id.to_string()),
            assets_folder.join(id.to_string()),
        )
        .unwrap()
    };
    // Stopped after every move, after one move, and before the first.
    for returned in [vec![], vec![import.result_id], chain.to_vec()] {
        fs::write(&journal, &moving).unwrap();
        fs::write(entry.join(".discard.json.tmp"), b"{").unwrap();
        for id in returned {
            back(id);
        }
        setup.reopen();
        assert_eq!(files(&assets_folder), before);
        assert_eq!(setup.shown().0, sorted(&chain));
        assert!(!entry.exists());
        // Set the same state up again for the next interruption point.
        setup.projects.close();
        fs::create_dir(&entry).unwrap();
        for id in chain {
            fs::rename(
                assets_folder.join(id.to_string()),
                entry.join(id.to_string()),
            )
            .unwrap();
        }
    }
    // Stopped while the first journal was written: nothing had moved yet.
    for id in chain {
        back(id);
    }
    fs::write(entry.join(".discard.json.tmp"), b"{").unwrap();
    let unverified = files(&entry);
    setup.reopen();
    assert_eq!(files(&entry), unverified);
    assert_eq!(files(&assets_folder), before);
}

#[cfg(unix)]
#[test]
fn a_failed_move_leaves_the_project_as_it_was() {
    use std::os::unix::fs::PermissionsExt;
    let mut setup = Setup::new();
    let import = setup.import();
    let assets_folder = setup.folder.join("assets");
    let before = files(&assets_folder);
    fs::set_permissions(&assets_folder, fs::Permissions::from_mode(0o500)).unwrap();
    let result = setup.discard(&[import.result_id]);
    fs::set_permissions(&assets_folder, fs::Permissions::from_mode(0o700)).unwrap();
    assert_eq!(result, Err(DiscardError::WriteFailed));
    assert_eq!(files(&assets_folder), before);
    assert_eq!(setup.shown().0, [import.result_id]);
    // The result is not left marked as removed.
    setup.grid(import.result_id, 32);
    setup.reopen();
    assert_eq!(setup.shown().0.len(), 2);
}

#[cfg(unix)]
#[test]
fn links_never_move() {
    use std::os::unix::fs::symlink;
    let mut setup = Setup::new();
    let import = setup.import();
    let directory = setup
        .folder
        .join("assets")
        .join(import.result_id.to_string());
    let outside = setup.root.path().join("outside");
    fs::create_dir(&outside).unwrap();

    // A link inside the result folder.
    symlink(&outside, directory.join("link")).unwrap();
    assert_eq!(
        setup.discard(&[import.result_id]),
        Err(DiscardError::ArtifactUnavailable)
    );
    fs::remove_file(directory.join("link")).unwrap();

    // A trash folder that points outside the Project.
    symlink(&outside, setup.folder.join("trash")).unwrap();
    assert_eq!(
        setup.discard(&[import.result_id]),
        Err(DiscardError::WriteFailed)
    );
    assert_eq!(fs::read_dir(&outside).unwrap().count(), 0);
    setup.reopen();
    fs::remove_file(setup.folder.join("trash")).unwrap();
}

#[test]
fn a_restore_never_replaces_foreign_files() {
    let setup = Setup::new();
    let import = setup.import();
    let directory = setup
        .folder
        .join("assets")
        .join(import.result_id.to_string());
    let discarded = setup.discard(&[import.result_id]).unwrap();
    fs::create_dir(&directory).unwrap();
    fs::write(directory.join("notes.txt"), b"mine").unwrap();
    assert_eq!(
        setup.restore(discarded.discard_id),
        Err(DiscardError::RestoreUnavailable)
    );
    assert_eq!(fs::read(directory.join("notes.txt")).unwrap(), b"mine");
    fs::remove_dir_all(&directory).unwrap();
    setup.restore(discarded.discard_id).unwrap();
    assert_eq!(setup.shown().0, [import.result_id]);
}

#[test]
fn a_step_returns_only_after_what_it_was_made_from() {
    let mut setup = Setup::new();
    let import = setup.import();
    let grid = setup.grid(import.result_id, 32);
    let step = setup.discard(&[grid.result_id]).unwrap();
    let source = setup.discard(&[import.result_id]).unwrap();
    assert_eq!(
        setup.restore(step.discard_id),
        Err(DiscardError::RestoreBlocked)
    );
    setup.reopen();
    assert_eq!(
        setup.restore(step.discard_id),
        Err(DiscardError::RestoreBlocked)
    );
    setup.restore(source.discard_id).unwrap();
    setup.restore(step.discard_id).unwrap();
    setup.reopen();
    assert_eq!(setup.shown().0, sorted(&[grid.result_id, import.result_id]));
}

#[test]
fn creating_and_reopening_a_project_preserve_unowned_trash_entries() {
    let root = tempfile::tempdir().unwrap();
    let unrelated = root.path().join("trash").join(Uuid::new_v4().to_string());
    fs::create_dir_all(&unrelated).unwrap();
    fs::write(
        unrelated.join(format!(".{}.tmp", Uuid::new_v4())),
        b"other application",
    )
    .unwrap();
    let before = files(&unrelated);
    let mut projects = Projects::default();
    projects.create(root.path(), "Existing folder").unwrap();
    assert_eq!(files(&unrelated), before);
    projects.close();
    projects.open(root.path()).unwrap();
    assert_eq!(files(&unrelated), before);
}

#[test]
fn a_project_only_recovers_owned_trash_with_matching_record_bytes() {
    let mut setup = Setup::new();
    let import = setup.import();
    let removal = setup.discard(&[import.result_id]).unwrap();
    setup.projects.close();
    let directory = setup
        .folder
        .join("trash")
        .join(removal.discard_id.to_string());
    let journal = directory.join("discard.json");
    let moving = fs::read_to_string(&journal)
        .unwrap()
        .replace("\"discarded\"", "\"moving\"");
    let foreign = moving.replace(&setup.id.to_string(), &Uuid::new_v4().to_string());
    fs::write(&journal, foreign).unwrap();
    let before = files(&directory);
    setup.reopen();
    assert_eq!(files(&directory), before);
    assert!(!setup.folder.join(&import.image_path).exists());
    setup.projects.close();
    fs::write(&journal, moving).unwrap();
    let stored = directory
        .join(import.result_id.to_string())
        .join("source.generation.json");
    let record = fs::read(&stored).unwrap();
    // Harmless JSON formatting changes still leave bytes that were never
    // attested by the journal. A partial recovery must not move that folder.
    let mut changed = record.clone();
    changed.push(b' ');
    fs::write(&stored, changed).unwrap();
    let before = files(&directory);
    setup.reopen();
    assert_eq!(files(&directory), before);
    assert!(!setup.folder.join(&import.image_path).exists());
    setup.projects.close();
    fs::write(stored, record).unwrap();
    setup.reopen();
    assert!(setup.folder.join(&import.image_path).is_file());
}

#[test]
fn removed_import_and_grid_action_ids_stay_reserved_across_reopen() {
    let mut setup = Setup::new();
    let import_action = ActionId::new();
    let import = setup.import_with_action(import_action).unwrap();
    let grid_action = ActionId::new();
    let grid = setup
        .grid_with_action(import.result_id, 32, grid_action)
        .unwrap();

    let assets = setup.folder.join("assets");
    let before = files(&assets);
    let grid_removed = setup.discard(&[grid.result_id]).unwrap();
    assert_eq!(
        setup.grid_with_action(import.result_id, 32, grid_action),
        Err(editing::PixelGridError::ActionConflict),
    );
    setup.reopen();
    assert_eq!(
        setup.grid_with_action(import.result_id, 32, grid_action),
        Err(editing::PixelGridError::ActionConflict),
    );
    assert_eq!(
        setup.restore(grid_removed.discard_id).unwrap(),
        [grid.result_id]
    );
    assert_eq!(files(&assets), before);
    assert_eq!(
        setup
            .grid_with_action(import.result_id, 32, grid_action)
            .unwrap(),
        grid
    );

    let ids = [grid.result_id, import.result_id];
    let removed = setup.discard(&ids).unwrap();
    assert_eq!(
        setup.import_with_action(import_action),
        Err(assets::ImportError::ActionConflict)
    );
    setup.reopen();
    assert_eq!(
        setup.import_with_action(import_action),
        Err(assets::ImportError::ActionConflict)
    );
    assert_eq!(setup.restore(removed.discard_id).unwrap(), ids);
    assert_eq!(files(&assets), before);
    assert_eq!(setup.import_with_action(import_action).unwrap(), import);
}

#[test]
fn undo_requires_all_media_and_retries_with_the_original_bytes() {
    let setup = Setup::new();
    let source = setup.import();
    let cutoff = editing::apply_candidate_alpha_threshold(
        &setup.projects,
        editing::AlphaThresholdInput {
            project_id: setup.id,
            result_id: source.result_id,
            threshold: 128,
        },
    )
    .unwrap()
    .candidate;
    let ids = [cutoff.result_id, source.result_id];
    let assets = setup.folder.join("assets");
    let before = files(&assets);
    let discard = setup.discard(&ids).unwrap();
    let trash = setup
        .folder
        .join("trash")
        .join(discard.discard_id.to_string());
    for (id, name, damage) in [
        (source.result_id, "source.png", None),
        (cutoff.result_id, "result.png", Some(&b"damaged PNG"[..])),
        (cutoff.result_id, "pre-threshold.png", None),
    ] {
        let path = trash.join(id.to_string()).join(name);
        let original = fs::read(&path).unwrap();
        if let Some(damage) = damage {
            fs::write(&path, damage).unwrap();
        } else {
            fs::remove_file(&path).unwrap();
        }
        let journal = files(&trash);
        assert_eq!(
            setup.restore(discard.discard_id),
            Err(DiscardError::RestoreMediaUnavailable),
        );
        assert_eq!(files(&trash), journal);
        assert!(files(&assets).is_empty());
        fs::write(path, original).unwrap();
    }
    assert_eq!(setup.restore(discard.discard_id).unwrap(), ids);
    assert_eq!(files(&assets), before);
    assert!(!trash.exists());
}

#[test]
fn interrupted_undo_leaves_both_locations_intact_until_media_returns() {
    let mut setup = Setup::new();
    let source = setup.import();
    let result = setup.grid(source.result_id, 32);
    let ids = [result.result_id, source.result_id];
    let assets = setup.folder.join("assets");
    let before = files(&assets);
    let discard = setup.discard(&ids).unwrap();
    setup.projects.close();

    let trash = setup
        .folder
        .join("trash")
        .join(discard.discard_id.to_string());
    let journal = trash.join("discard.json");
    let moving = fs::read_to_string(&journal)
        .unwrap()
        .replace("\"discarded\"", "\"moving\"");
    fs::write(&journal, moving).unwrap();
    fs::rename(
        trash.join(result.result_id.to_string()),
        assets.join(result.result_id.to_string()),
    )
    .unwrap();
    let path = setup.folder.join(&result.image_path);
    let original = fs::read(&path).unwrap();
    fs::remove_file(&path).unwrap();
    let before_open = (files(&trash), files(&assets));
    setup.reopen();
    assert_eq!((files(&trash), files(&assets)), before_open);
    assert_eq!(setup.shown(), (vec![], vec![]));
    assert_eq!(
        setup.restore(discard.discard_id),
        Err(DiscardError::RestoreMediaUnavailable)
    );

    fs::write(path, original).unwrap();
    assert_eq!(setup.restore(discard.discard_id).unwrap(), ids);
    assert_eq!(files(&assets), before);
    assert_eq!(setup.shown().0, sorted(&ids));
}
