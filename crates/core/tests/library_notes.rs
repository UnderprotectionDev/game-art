//! Asset names changed after approval and Candidates set aside after review.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput, ProjectAssetsInput, ResultMetadata},
    library::{
        GalleryError, GalleryFilter, GalleryListInput, Library, RenameAssetInput, SaveSetAsideInput,
    },
    projects::Projects,
};
use std::{collections::BTreeMap, fs, path::Path};
use uuid::Uuid;

const PNG: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");

struct Setup {
    root: tempfile::TempDir,
    projects: Projects,
    library: Library,
    project_id: Uuid,
}

fn setup() -> Setup {
    let root = tempfile::tempdir().unwrap();
    fs::create_dir(root.path().join("art")).unwrap();
    fs::write(root.path().join("knight.png"), PNG).unwrap();
    let mut projects = Projects::default();
    let project_id = projects
        .create(&root.path().join("art"), "Notes")
        .unwrap()
        .id;
    let library = Library::new(&root.path().join("device"));
    Setup {
        root,
        projects,
        library,
        project_id,
    }
}

impl Setup {
    fn import(&self) -> ResultMetadata {
        let project_id = self.project_id;
        assets::import_png(
            &self.projects,
            ProjectAssetsInput { project_id },
            &self.root.path().join("knight.png"),
        )
        .unwrap()
    }

    fn approve(&self, source: &ResultMetadata, name: &str) -> Approval {
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id: self.project_id,
                result_id: source.result_id,
                expected_sha256: source.sha256.clone(),
                correction_parent: None,
                name: Some(name.into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
    }

    fn rename(&self, asset_id: Uuid, name: &str) -> Result<String, GalleryError> {
        self.library.rename_asset(
            &self.projects,
            RenameAssetInput {
                project_id: self.project_id,
                asset_id,
                name: name.into(),
            },
        )
    }

    fn set_aside(&self, results: &[Uuid], set_aside: bool) -> Result<Vec<Uuid>, GalleryError> {
        self.library.save_set_aside(
            &self.projects,
            SaveSetAsideInput {
                project_id: self.project_id,
                result_ids: results.to_vec(),
                set_aside,
            },
        )
    }

    fn found(&self, text: &str) -> Vec<Uuid> {
        self.library
            .browse(
                &self.projects,
                GalleryListInput {
                    project_id: self.project_id,
                    filter: Some(GalleryFilter {
                        text: Some(text.into()),
                        tag: None,
                    }),
                },
            )
            .unwrap()
            .matched_results
            .unwrap()
    }

    fn name(&self) -> Option<String> {
        let project_id = self.project_id;
        self.library
            .list(&self.projects, ProjectAssetsInput { project_id })
            .unwrap()
            .approved[0]
            .asset_name
            .clone()
    }
}

/// Every file under `assets/`, so a test can prove saved results are untouched.
fn asset_files(folder: &Path) -> BTreeMap<String, Vec<u8>> {
    fn visit(folder: &Path, files: &mut BTreeMap<String, Vec<u8>>) {
        for entry in fs::read_dir(folder).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                visit(&path, files);
            } else {
                files.insert(path.display().to_string(), fs::read(&path).unwrap());
            }
        }
    }
    let mut files = BTreeMap::new();
    visit(&folder.join("assets"), &mut files);
    files
}

#[test]
fn renames_an_asset_without_touching_its_saved_records() {
    let mut setup = setup();
    let folder = setup.root.path().join("art");
    let approval = setup.approve(&setup.import(), "Knihgt");
    assert_eq!(setup.name().as_deref(), Some("Knihgt"));
    let before = asset_files(&folder);

    assert_eq!(
        setup.rename(approval.asset_id, "  Gate knight "),
        Ok("Gate knight".into())
    );
    assert_eq!(setup.name().as_deref(), Some("Gate knight"));
    assert_eq!(setup.found("gate"), [approval.revision.result_id]);
    assert!(setup.found("knihgt").is_empty());
    assert_eq!(asset_files(&folder), before);

    // The name travels with the folder and needs no catalog.
    setup.projects.close();
    let moved = setup.root.path().join("moved");
    fs::rename(&folder, &moved).unwrap();
    fs::remove_dir_all(setup.root.path().join("device")).unwrap();
    let project = setup.projects.open(&moved).unwrap();
    let approved = project
        .generation_records
        .iter()
        .find(|entry| entry.approved_revision.is_some())
        .unwrap();
    assert_eq!(approved.asset_name.as_deref(), Some("Gate knight"));
    assert_eq!(setup.name().as_deref(), Some("Gate knight"));

    for name in ["", "   ", "two\nlines", &"x".repeat(81)] {
        assert_eq!(
            setup.rename(approval.asset_id, name),
            Err(GalleryError::NameInvalid)
        );
    }
    assert_eq!(
        setup.rename(Uuid::new_v4(), "Ghost"),
        Err(GalleryError::AssetRequired)
    );
}

#[test]
fn a_damaged_name_note_falls_back_to_the_approved_name_and_is_kept() {
    let setup = setup();
    let approval = setup.approve(&setup.import(), "Knight");
    setup.rename(approval.asset_id, "Gate knight").unwrap();
    let path = setup
        .root
        .path()
        .join(format!("art/asset-names/{}.json", approval.asset_id));
    let newer = br#"{"schemaVersion":2,"title":"Later version"}"#;
    fs::write(&path, newer).unwrap();

    assert_eq!(setup.name().as_deref(), Some("Knight"));
    assert_eq!(
        setup.rename(approval.asset_id, "Other"),
        Err(GalleryError::NoteWriteFailed)
    );
    assert_eq!(fs::read(&path).unwrap(), newer);
}

#[test]
fn sets_candidates_aside_and_brings_them_back() {
    let mut setup = setup();
    let folder = setup.root.path().join("art");
    let (kept, first, second) = (setup.import(), setup.import(), setup.import());
    let approval = setup.approve(&kept, "Knight");
    let before = asset_files(&folder);

    let mut both = vec![first.result_id, second.result_id];
    both.sort_unstable();
    assert_eq!(setup.set_aside(&both, true), Ok(both.clone()));
    // A repeated save after a lost reply changes nothing.
    assert_eq!(setup.set_aside(&both, true), Ok(both.clone()));
    assert_eq!(asset_files(&folder), before);

    setup.projects.close();
    setup.projects.open(&folder).unwrap();
    assert_eq!(
        setup.library.set_aside(&setup.projects, setup.project_id),
        Ok(both.clone())
    );
    // A Candidate that was set aside can still be approved.
    setup.approve(&first, "Second choice");

    assert_eq!(
        setup.set_aside(&[first.result_id], false),
        Ok(vec![second.result_id])
    );
    assert_eq!(setup.set_aside(&[second.result_id], false), Ok(vec![]));

    for results in [
        vec![],
        vec![Uuid::new_v4()],
        vec![approval.revision.result_id],
    ] {
        assert_eq!(
            setup.set_aside(&results, true),
            Err(GalleryError::CandidateRequired)
        );
    }
}

#[test]
fn a_damaged_set_aside_note_never_hides_a_candidate() {
    let setup = setup();
    let source = setup.import();
    setup.set_aside(&[source.result_id], true).unwrap();
    let path = setup
        .root
        .path()
        .join(format!("art/set-aside/{}.json", source.result_id));
    fs::write(&path, b"{").unwrap();
    assert_eq!(
        setup.library.set_aside(&setup.projects, setup.project_id),
        Ok(vec![])
    );
}

#[test]
fn an_unreadable_note_stops_the_whole_set_aside_change() {
    let setup = setup();
    let mut ids = vec![setup.import().result_id, setup.import().result_id];
    ids.sort_unstable();
    setup.set_aside(&ids[1..], true).unwrap();
    let directory = setup.root.path().join("art/set-aside");
    let newer = br#"{"schemaVersion":2}"#;
    fs::write(directory.join(format!("{}.json", ids[1])), newer).unwrap();

    assert_eq!(
        setup.set_aside(&ids, true),
        Err(GalleryError::NoteWriteFailed)
    );
    assert!(!directory.join(format!("{}.json", ids[0])).exists());
    assert_eq!(
        fs::read(directory.join(format!("{}.json", ids[1]))).unwrap(),
        newer
    );
}

#[test]
fn round_trips_the_shared_library_notes_contract() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/library-notes.json"
    ))
    .unwrap();
    let rename: RenameAssetInput = serde_json::from_value(fixture["renameInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(rename).unwrap(),
        fixture["renameInput"]
    );
    let save: SaveSetAsideInput = serde_json::from_value(fixture["setAsideInput"].clone()).unwrap();
    assert_eq!(
        serde_json::to_value(save).unwrap(),
        fixture["setAsideInput"]
    );
    for error in fixture["errors"].as_array().unwrap() {
        let code: GalleryError = serde_json::from_value(error.clone()).unwrap();
        assert_eq!(serde_json::to_value(code).unwrap(), *error);
    }
}
