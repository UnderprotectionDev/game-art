#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ProjectAssetsInput},
    projects::Projects,
    references::{self, ReferencePurpose, SaveReferenceSetInput, SetPicture},
};
use std::fs;

const PNG: &[u8] = include_bytes!("fixtures/populated-project/assets/knight/source.png");

#[test]
fn imported_picture_and_purpose_round_trip_after_reopen() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("project");
    fs::create_dir(&folder).unwrap();
    let external = root.path().join("pose.png");
    fs::write(&external, PNG).unwrap();
    let mut projects = Projects::default();
    let project = projects.create(&folder, "Knight").unwrap();
    let scope = ProjectAssetsInput {
        project_id: project.id,
    };
    let picture = assets::import_png(&projects, scope, &external).unwrap();
    let saved = references::save_set(
        &projects,
        SaveReferenceSetInput {
            project_id: project.id,
            editing_id: None,
            name: "  Knight poses  ".into(),
            items: vec![SetPicture {
                result_id: picture.result_id,
                purpose: ReferencePurpose::Pose,
                expected_sha256: None,
                part: None,
            }],
        },
    )
    .unwrap();
    assert_eq!(saved.name, "Knight poses");
    let item = &saved.items[0];
    assert_eq!(item.result_id, picture.result_id);
    assert_eq!(item.purpose, ReferencePurpose::Pose);
    assert_eq!(item.source_id, picture.source_id);
    assert_eq!(item.sha256, picture.sha256);
    assert_eq!((item.width, item.height), (2, 2));
    assert!(item.available);
    assert_eq!(item.revision, None);

    projects.close();
    projects.open(&folder).unwrap();
    let listing = references::list_sets(&projects, scope).unwrap();
    assert_eq!(listing.sets, vec![saved]);
    assert!(listing.damaged.is_empty());
}

struct Setup {
    root: tempfile::TempDir,
    folder: std::path::PathBuf,
    projects: Projects,
    scope: ProjectAssetsInput,
}

impl Setup {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("project");
        fs::create_dir(&folder).unwrap();
        fs::write(root.path().join("picture.png"), PNG).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Knight").unwrap().id;
        Self {
            root,
            folder,
            projects,
            scope: ProjectAssetsInput { project_id },
        }
    }

    fn import(&self) -> assets::Candidate {
        assets::import_png(
            &self.projects,
            self.scope,
            &self.root.path().join("picture.png"),
        )
        .unwrap()
    }

    fn input(&self, name: &str, items: Vec<SetPicture>) -> SaveReferenceSetInput {
        SaveReferenceSetInput {
            project_id: self.scope.project_id,
            editing_id: None,
            name: name.into(),
            items,
        }
    }

    fn list(&self) -> references::ReferenceSetList {
        references::list_sets(&self.projects, self.scope).unwrap()
    }
}

use gameartcraft_core::{
    ActionId,
    references::{DeleteReferenceSetInput, ReferenceSetError},
};
use uuid::Uuid;

#[test]
fn validates_names_and_duplicates_and_orders_sets_and_items() {
    let setup = Setup::new();
    let pose = SetPicture {
        result_id: setup.import().result_id,
        purpose: ReferencePurpose::Pose,
        expected_sha256: None,
        part: None,
    };
    let style = SetPicture {
        result_id: setup.import().result_id,
        purpose: ReferencePurpose::Style,
        expected_sha256: None,
        part: None,
    };

    for name in [
        "",
        " \u{2003} ",
        "two\u{007f} words",
        &"a".repeat(81),
        &"😀".repeat(41),
    ] {
        assert_eq!(
            references::save_set(&setup.projects, setup.input(name, vec![pose.clone()])),
            Err(ReferenceSetError::InvalidName)
        );
    }
    assert_eq!(
        references::save_set(
            &setup.projects,
            setup.input(
                "Duplicate",
                vec![
                    pose.clone(),
                    SetPicture {
                        purpose: ReferencePurpose::Style,
                        expected_sha256: None,
                        part: None,
                        ..pose
                    }
                ]
            )
        ),
        Err(ReferenceSetError::InvalidItems)
    );
    let oversized = (0..65)
        .map(|_| SetPicture {
            result_id: Uuid::new_v4(),
            expected_sha256: None,
            part: None,
            ..pose
        })
        .collect();
    assert_eq!(
        references::save_set(&setup.projects, setup.input("Too many", oversized)),
        Err(ReferenceSetError::InvalidItems)
    );
    assert!(setup.list().sets.is_empty());

    let commands = references::prepare_reference_sets(&setup.projects);
    let action = ActionId::new();
    let input = setup.input("Zebra", vec![style.clone(), pose.clone()]);
    let zebra = commands.save_set(input.clone(), action).unwrap();
    assert_eq!(commands.save_set(input, action), Ok(zebra.clone()));
    assert_eq!(
        commands.save_set(
            setup.input("Different", vec![style.clone(), pose.clone()]),
            action
        ),
        Err(ReferenceSetError::ActionConflict)
    );
    assert_eq!(
        zebra
            .items
            .iter()
            .map(|item| item.result_id)
            .collect::<Vec<_>>(),
        vec![style.result_id, pose.result_id]
    );
    let amber = commands
        .save_set(setup.input("Amber", vec![pose]), ActionId::new())
        .unwrap();
    let max_name = "😀".repeat(40);
    let max = commands
        .save_set(setup.input(&max_name, vec![]), ActionId::new())
        .unwrap();
    assert_eq!(setup.list().sets, vec![amber, zebra, max]);
}

#[test]
fn replacement_preserves_missing_pins_and_refuses_unavailable_new_pictures() {
    let setup = Setup::new();
    let missing = setup.import();
    let tampered = setup.import();
    let pose = SetPicture {
        result_id: missing.result_id,
        purpose: ReferencePurpose::Pose,
        expected_sha256: None,
        part: None,
    };
    let style = SetPicture {
        result_id: tampered.result_id,
        purpose: ReferencePurpose::Style,
        expected_sha256: None,
        part: None,
    };
    let input = setup.input("Original", vec![pose.clone(), style.clone()]);
    let commands = references::prepare_reference_sets(&setup.projects);
    let action = ActionId::new();
    let original = commands.save_set(input.clone(), action).unwrap();
    fs::remove_file(setup.folder.join(&missing.image_path)).unwrap();
    fs::write(setup.folder.join(&tampered.image_path), b"replacement").unwrap();

    let unavailable = setup.list().sets.remove(0);
    assert!(unavailable.items.iter().all(|item| !item.available));
    assert_eq!(commands.save_set(input, action), Ok(unavailable));
    for picture in [pose.clone(), style] {
        assert_eq!(
            references::save_set(&setup.projects, setup.input("New", vec![picture])),
            Err(ReferenceSetError::PictureUnavailable)
        );
    }
    let mut edit = setup.input(
        "Updated",
        vec![SetPicture {
            purpose: ReferencePurpose::Character,
            expected_sha256: None,
            part: None,
            ..pose
        }],
    );
    edit.editing_id = Some(Uuid::new_v4());
    assert_eq!(
        references::save_set(&setup.projects, edit.clone()),
        Err(ReferenceSetError::RecordNotFound)
    );
    edit.editing_id = Some(original.id);
    let updated = references::save_set(&setup.projects, edit).unwrap();
    assert_eq!(updated.id, original.id);
    assert_eq!(updated.name, "Updated");
    assert_eq!(
        updated.items,
        vec![references::ReferenceSetItem {
            available: false,
            purpose: ReferencePurpose::Character,
            ..original.items[0].clone()
        }]
    );
    assert_eq!(setup.list().sets, vec![updated]);
}

#[test]
fn deleting_a_set_leaves_images_records_and_the_library_catalog_intact() {
    use gameartcraft_core::{
        editing::{self, ApplyPixelGridInput, GridFit},
        generation::TargetSize,
        library::Library,
    };
    let setup = Setup::new();
    let import = setup.import();
    let candidate = editing::prepare_pixel_grid(
        &setup.projects,
        ApplyPixelGridInput {
            project_id: setup.scope.project_id,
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
    .unwrap()
    .run(ActionId::new())
    .unwrap()
    .candidate;
    let library = Library::new(&setup.root.path().join("catalog"));
    let gallery = || library.list(&setup.projects, setup.scope).unwrap();
    let before = gallery();
    assert!(before.approved.is_empty());
    let items = vec![
        SetPicture {
            result_id: candidate.result_id,
            purpose: ReferencePurpose::Style,
            expected_sha256: None,
            part: None,
        },
        SetPicture {
            result_id: import.result_id,
            purpose: ReferencePurpose::Pose,
            expected_sha256: None,
            part: None,
        },
    ];
    let paths = [
        &candidate.image_path,
        &candidate.record_path,
        &import.image_path,
        &import.record_path,
    ];
    let bytes = paths.map(|path| fs::read(setup.folder.join(path)).unwrap());
    let set = references::save_set(&setup.projects, setup.input("Looks", items)).unwrap();
    assert!(
        set.items
            .iter()
            .all(|item| item.available && item.revision.is_none())
    );
    assert_eq!(gallery(), before);
    let delete = DeleteReferenceSetInput {
        project_id: setup.scope.project_id,
        set_id: set.id,
    };
    references::delete_set(&setup.projects, delete).unwrap();
    assert_eq!(
        references::delete_set(&setup.projects, delete),
        Err(ReferenceSetError::RecordNotFound)
    );
    assert!(setup.list().sets.is_empty());
    assert_eq!(
        paths.map(|path| fs::read(setup.folder.join(path)).unwrap()),
        bytes
    );
    assert_eq!(gallery(), before);
}

#[test]
fn reports_damaged_records_without_touching_their_bytes() {
    let setup = Setup::new();
    let healthy = references::save_set(&setup.projects, setup.input("Healthy", vec![])).unwrap();
    let damaged = Uuid::new_v4();
    let path = setup.folder.join(format!("reference-sets/{damaged}.json"));
    let bytes = b"{\"schemaVersion\":2,\"newField\":true}";
    fs::write(&path, bytes).unwrap();
    let listed = setup.list();
    assert_eq!(listed.damaged, vec![damaged]);
    assert_eq!(listed.sets, vec![healthy]);
    assert_eq!(fs::read(&path).unwrap(), bytes);
}

#[test]
fn a_discarded_picture_is_unavailable_until_restored() {
    let setup = Setup::new();
    let picture = setup.import();
    let item = SetPicture {
        result_id: picture.result_id,
        purpose: ReferencePurpose::Character,
        expected_sha256: None,
        part: None,
    };
    let saved =
        references::save_set(&setup.projects, setup.input("Character", vec![item])).unwrap();
    let discarded = assets::discard_candidates(
        &setup.projects,
        assets::DiscardCandidatesInput {
            project_id: setup.scope.project_id,
            result_ids: vec![picture.result_id],
        },
    )
    .unwrap();
    assert!(!setup.list().sets[0].items[0].available);
    assets::restore_discarded(
        &setup.projects,
        assets::RestoreDiscardedInput {
            project_id: setup.scope.project_id,
            discard_id: discarded.discard_id,
        },
    )
    .unwrap();
    assert_eq!(setup.list().sets, vec![saved]);
}

#[cfg(unix)]
#[test]
fn an_unwritable_project_owner_cannot_publish_a_set() {
    use std::os::unix::fs::PermissionsExt;
    let setup = Setup::new();
    let permissions = fs::metadata(&setup.folder).unwrap().permissions();
    fs::set_permissions(&setup.folder, fs::Permissions::from_mode(0o500)).unwrap();
    let result = references::save_set(&setup.projects, setup.input("Local", vec![]));
    fs::set_permissions(&setup.folder, permissions).unwrap();
    assert_eq!(result, Err(ReferenceSetError::WriteFailed));
    assert!(setup.list().sets.is_empty());
    assert!(references::save_set(&setup.projects, setup.input("Local", vec![])).is_ok());
}

#[test]
fn shared_contract_fixtures_round_trip_and_invalid_inputs_are_rejected() {
    use references::{ReferenceSet, ReferenceSetList};
    use serde_json::{Value, json};
    fn round_trip<T: serde::Serialize + serde::de::DeserializeOwned>(value: &Value) {
        let decoded = serde_json::from_value::<T>(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(decoded).unwrap(), *value);
    }
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/reference-sets.json"
    ))
    .unwrap();

    round_trip::<ProjectAssetsInput>(&fixture["listInput"]);
    round_trip::<SaveReferenceSetInput>(&fixture["saveInput"]);
    round_trip::<DeleteReferenceSetInput>(&fixture["deleteInput"]);
    round_trip::<Result<ReferenceSet, ReferenceSetError>>(&fixture["saveResult"]);
    round_trip::<Result<ReferenceSetList, ReferenceSetError>>(&fixture["listResult"]);
    round_trip::<Result<(), ReferenceSetError>>(&fixture["deleteResult"]);
    for code in fixture["errors"].as_array().unwrap() {
        round_trip::<Result<ReferenceSet, ReferenceSetError>>(&json!({ "Err": code }));
    }
    let setup = Setup::new();
    for (invalid, error) in fixture["invalidInputs"].as_array().unwrap().iter().zip([
        ReferenceSetError::InvalidName,
        ReferenceSetError::InvalidName,
        ReferenceSetError::InvalidItems,
    ]) {
        let mut input: SaveReferenceSetInput = serde_json::from_value(invalid.clone()).unwrap();
        input.project_id = setup.scope.project_id;
        assert_eq!(references::save_set(&setup.projects, input), Err(error));
    }
}

#[test]
fn an_approved_picture_reports_its_exact_revision_and_checks_the_source_pin() {
    let mut setup = Setup::new();
    setup.projects.close();
    let art = setup.folder.join("assets/knight");
    fs::create_dir_all(&art).unwrap();
    fs::write(
        art.join("revision.png"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.png"),
    )
    .unwrap();
    fs::write(
        art.join("revision.generation.json"),
        include_bytes!("fixtures/approved-knight/assets/knight/revision.generation.json"),
    )
    .unwrap();
    let project = setup.projects.open(&setup.folder).unwrap();
    let approved = project
        .generation_records
        .iter()
        .find(|entry| entry.approved_revision.is_some())
        .unwrap();
    let set = references::save_set(
        &setup.projects,
        setup.input(
            "Knight",
            vec![SetPicture {
                result_id: approved.result_id,
                purpose: ReferencePurpose::Character,
                expected_sha256: None,
                part: None,
            }],
        ),
    )
    .unwrap();
    assert!(set.items[0].available);
    assert_eq!(set.items[0].revision, approved.approved_revision);
    assert_eq!(setup.list().sets, vec![set.clone()]);

    let path = art.join("revision.generation.json");
    let mut record: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    record["sourceId"] = serde_json::json!(Uuid::new_v4());
    fs::write(path, serde_json::to_vec(&record).unwrap()).unwrap();
    let new = references::save_set(
        &setup.projects,
        setup.input(
            "New source",
            vec![SetPicture {
                result_id: approved.result_id,
                purpose: ReferencePurpose::Character,
                expected_sha256: None,
                part: None,
            }],
        ),
    )
    .unwrap();
    assert!(new.items[0].available);
    let previous = &setup.list().sets[0].items[0];
    assert!(!previous.available);
    assert_eq!(previous.source_id, set.items[0].source_id);
    assert_eq!(previous.revision, None);
}

#[cfg(unix)]
#[test]
fn set_paths_do_not_follow_symbolic_links_outside_the_project() {
    use std::os::unix::fs::symlink;
    let setup = Setup::new();
    let outside = setup.root.path().join("outside");
    fs::create_dir(&outside).unwrap();
    let directory = setup.folder.join("reference-sets");
    symlink(&outside, &directory).unwrap();
    assert_eq!(
        references::save_set(&setup.projects, setup.input("External", vec![])),
        Err(ReferenceSetError::WriteFailed)
    );
    assert_eq!(
        references::list_sets(&setup.projects, setup.scope),
        Err(ReferenceSetError::ReadFailed)
    );
    assert_eq!(fs::read_dir(&outside).unwrap().count(), 0);

    fs::remove_file(&directory).unwrap();
    fs::create_dir(&directory).unwrap();
    let id = Uuid::new_v4();
    let target = outside.join("record.json");
    fs::write(&target, b"external bytes").unwrap();
    symlink(&target, directory.join(format!("{id}.json"))).unwrap();
    assert_eq!(setup.list().damaged, vec![id]);
    assert_eq!(
        references::delete_set(
            &setup.projects,
            DeleteReferenceSetInput {
                project_id: setup.scope.project_id,
                set_id: id,
            }
        ),
        Err(ReferenceSetError::ReadFailed)
    );
    assert_eq!(fs::read(target).unwrap(), b"external bytes");
}

#[test]
fn a_picture_keeps_its_effect_part_and_a_set_without_one_still_opens() {
    use gameartcraft_core::vfx::VfxPartRole;
    let mut setup = Setup::new();
    let picture = |part| SetPicture {
        result_id: setup.import().result_id,
        purpose: ReferencePurpose::Style,
        expected_sha256: None,
        part,
    };
    let items = vec![picture(Some(VfxPartRole::Ring)), picture(None)];
    let saved = references::save_set(&setup.projects, setup.input("Spell", items)).unwrap();
    assert_eq!(saved.items[0].part, Some(VfxPartRole::Ring));
    assert_eq!(saved.items[1].part, None);

    setup.projects.close();
    setup.projects.open(&setup.folder).unwrap();
    assert_eq!(setup.list().sets, vec![saved.clone()]);
    let file = fs::read_dir(setup.folder.join("reference-sets"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .find(|path| path.to_string_lossy().contains(&saved.id.to_string()))
        .unwrap();
    let stored: serde_json::Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
    // A picture without a part is written as before parts existed.
    assert_eq!(stored["set"]["items"][0]["part"], "ring");
    assert_eq!(stored["set"]["items"][1].get("part"), None);
}
