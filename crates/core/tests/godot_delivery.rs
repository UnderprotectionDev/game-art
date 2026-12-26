#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput, ResultMetadata},
    editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
    exports::{
        self, GodotDelivery, GodotDeliveryError, GodotDeliveryRefusal, GodotDeliveryState,
        GodotTarget, GodotTargetError, WritePngInput,
    },
    generation::{RevisionReference, TargetSize},
    library::{Library, RenameAssetInput},
    projects::Projects,
};
use std::{
    fs,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

const PNG: &[u8] = include_bytes!("fixtures/export-inspection/32.png");
const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");

struct Session {
    root: tempfile::TempDir,
    folder: PathBuf,
    game: PathBuf,
    projects: Projects,
    project_id: Uuid,
}

struct Approved {
    asset_id: Uuid,
    revision_id: Uuid,
    revision: ResultMetadata,
}

impl From<assets::Approval> for Approved {
    fn from(approval: assets::Approval) -> Self {
        Self {
            asset_id: approval.asset_id,
            revision_id: approval.revision_id,
            revision: approval.revision,
        }
    }
}

impl Session {
    /// `folder` is the GameArtCraft project, relative to the scratch root
    /// that also holds the Godot project `game`.
    fn at(folder: &str) -> Self {
        let root = tempfile::tempdir().unwrap();
        let base = root.path().canonicalize().unwrap();
        let game = base.join("game");
        let folder = base.join(folder);
        fs::create_dir(&game).unwrap();
        fs::write(game.join("project.godot"), GODOT_PROJECT).unwrap();
        fs::create_dir_all(&folder).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Knight").unwrap().id;
        Self {
            root,
            folder,
            game,
            projects,
            project_id,
        }
    }

    fn approve(&self, name: &str) -> Approved {
        let source = self.root.path().join("source.png");
        fs::write(&source, PNG).unwrap();
        let project_id = self.project_id;
        let candidate =
            assets::import_png(&self.projects, ProjectAssetsInput { project_id }, &source).unwrap();
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: None,
                name: Some(name.into()),
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
        .into()
    }

    /// Approve a visibly different Revision of the same Asset.
    fn correct(&self, previous: &Approved, size: u32) -> Approved {
        let project_id = self.project_id;
        let candidate = editing::apply_pixel_grid(
            &self.projects,
            ApplyPixelGridInput {
                sampling: None,
                guide_revision_id: None,
                project_id,
                result_id: previous.revision.result_id,
                target_size: TargetSize {
                    width: size,
                    height: size,
                },
                manual_grid: Some(PixelGrid {
                    pitch_x: 1.0,
                    pitch_y: 1.0,
                    phase_x: 0.0,
                    phase_y: 0.0,
                }),
                fit: GridFit::Pad,
                palette_id: None,
                alpha_threshold: None,
            },
        )
        .unwrap()
        .candidate;
        assets::approve(
            &self.projects,
            ApprovalInput {
                project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                correction_parent: Some(RevisionReference {
                    asset_id: previous.asset_id,
                    revision_id: previous.revision_id,
                    source_id: previous.revision.source_id,
                    sha256: previous.revision.sha256.clone(),
                }),
                name: None,
                tags: vec![],
                operation_id: None,
                prepared: None,
            },
        )
        .unwrap()
        .into()
    }

    fn godot(&self) -> exports::GodotExports {
        exports::prepare_godot(&self.projects, self.project_id).unwrap()
    }

    fn choose(&self, root: &Path) -> Result<GodotTarget, GodotTargetError> {
        self.godot().save_target(root)
    }

    fn deliver(&self, asset: &Approved) -> Result<GodotDelivery, GodotDeliveryError> {
        self.godot().deliver(asset.revision_id, None)
    }

    fn redeliver(
        &self,
        asset: &Approved,
        previous: &GodotDelivery,
    ) -> Result<GodotDelivery, GodotDeliveryError> {
        self.godot()
            .deliver(asset.revision_id, Some(previous.receipt.export_id))
    }

    fn reopen(&mut self) {
        self.projects.close();
        self.projects.open(&self.folder).unwrap();
    }
}

fn names(folder: &Path) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn every_delivery_goes_to_the_same_folder_of_the_godot_project_chosen_once() {
    let mut session = Session::at("art");
    let knight = session.approve("Şövalye Knight");
    let potion = session.approve("Red potion");
    assert_eq!(session.godot().target().unwrap(), GodotTarget::Unset);
    session.choose(&session.game).unwrap();

    let first = session.deliver(&knight).unwrap();
    assert_eq!(first.res_path, "res://gameartcraft/sovalye-knight.png");
    session.reopen();
    let second = session.deliver(&potion).unwrap();
    assert_eq!(second.res_path, "res://gameartcraft/red-potion.png");

    let folder = session.game.join("gameartcraft");
    assert_eq!(names(&folder), ["red-potion.png", "sovalye-knight.png"]);
    assert_eq!(fs::read(folder.join("sovalye-knight.png")).unwrap(), PNG);
    assert_eq!(names(&session.game), ["gameartcraft", "project.godot"]);
    assert!(!session.folder.join(".gdignore").exists());
}

#[test]
fn a_project_inside_the_godot_root_is_hidden_from_import_and_an_existing_marker_is_kept() {
    let session = Session::at("game/art");
    let knight = session.approve("Knight");
    session.choose(&session.game).unwrap();
    let marker = session.folder.join(".gdignore");
    assert_eq!(fs::read(&marker).unwrap(), b"");
    fs::write(&marker, "kept").unwrap();
    session.choose(&session.game).unwrap();
    assert_eq!(fs::read(&marker).unwrap(), b"kept");
    fs::remove_file(&marker).unwrap();
    session.deliver(&knight).unwrap();
    assert!(marker.is_file());
    assert_eq!(names(&session.game.join("gameartcraft")), ["knight.png"]);
}

#[test]
fn a_target_that_cannot_be_saved_leaves_the_project_visible_and_the_target_unset() {
    let session = Session::at("game/art");
    let record = session.folder.join("godot-target.json");
    fs::create_dir(&record).unwrap();
    let before = names(&session.folder);
    assert_eq!(
        session.choose(&session.game),
        Err(GodotTargetError::TargetNotSaved)
    );
    assert_eq!(names(&session.folder), before);
    fs::remove_dir(&record).unwrap();
    assert_eq!(session.godot().target().unwrap(), GodotTarget::Unset);
}

#[test]
fn unusable_roots_are_refused_with_their_reason_and_change_nothing() {
    let session = Session::at("art");
    let game = &session.game;
    let project_file = game.join("project.godot");
    let refused = |root: &Path| session.choose(root).unwrap_err();
    assert_eq!(
        refused(&game.join("missing")),
        GodotTargetError::GodotRootMissing
    );
    assert_eq!(
        refused(&session.folder),
        GodotTargetError::GodotRootInsideProject
    );
    for (text, reason) in [
        (
            "config_version=4\n",
            GodotTargetError::UnsupportedGodotVersion,
        ),
        ("[application]\n", GodotTargetError::UnsupportedGodotVersion),
        (
            "config_version=5\nconfig/features=PackedStringArray(\"5.0\")\n",
            GodotTargetError::UnsupportedGodotVersion,
        ),
    ] {
        fs::write(&project_file, text).unwrap();
        assert_eq!(refused(game), reason, "{text}");
    }
    fs::remove_file(&project_file).unwrap();
    assert_eq!(refused(game), GodotTargetError::NotGodotProject);

    fs::write(&project_file, GODOT_PROJECT).unwrap();
    let folder = game.join("gameartcraft");
    fs::write(&folder, "notes").unwrap();
    assert_eq!(refused(game), GodotTargetError::DeliveryFolderConflict);
    fs::remove_file(&folder).unwrap();
    fs::create_dir(&folder).unwrap();
    fs::write(folder.join(".gdignore"), "").unwrap();
    assert_eq!(refused(game), GodotTargetError::DeliveryFolderIgnored);
    assert_eq!(names(&folder), [".gdignore"]);
    assert_eq!(session.godot().target().unwrap(), GodotTarget::Unset);
}

#[test]
fn a_project_that_is_the_delivery_folder_is_refused_without_hiding_it() {
    let session = Session::at("game/gameartcraft");
    assert_eq!(
        session.choose(&session.game),
        Err(GodotTargetError::DeliveryFolderConflict)
    );
    assert!(!session.folder.join(".gdignore").exists());
}

#[test]
fn only_the_imported_godot_version_is_reported_as_tested() {
    let session = Session::at("art");
    let label = |features: &str| {
        fs::write(
            session.game.join("project.godot"),
            format!("config_version=5\n\n[application]\n{features}\n"),
        )
        .unwrap();
        match session.choose(&session.game).unwrap() {
            GodotTarget::Ready {
                godot_version,
                tested,
                ..
            } => (godot_version, tested),
            other => panic!("{other:?}"),
        }
    };
    assert_eq!(
        label("config/features=PackedStringArray(\"4.8\", \"GL Compatibility\")"),
        (Some("4.8".into()), true)
    );
    assert_eq!(
        label("config/features=PackedStringArray(\"C#\", \"4.3\")"),
        (Some("4.3".into()), false)
    );
    assert_eq!(label(""), (None, false));
}

#[test]
fn a_moved_godot_project_is_reported_and_can_be_chosen_again() {
    let session = Session::at("art");
    let knight = session.approve("Knight");
    assert_eq!(
        session.deliver(&knight),
        Err(GodotTargetError::GodotRootRequired.into())
    );
    session.choose(&session.game).unwrap();
    let moved = session.game.with_file_name("moved");
    fs::rename(&session.game, &moved).unwrap();
    assert_eq!(
        session.godot().target().unwrap(),
        GodotTarget::Unavailable {
            root: session.game.clone(),
            reason: GodotTargetError::GodotRootMissing
        }
    );
    assert_eq!(
        session.deliver(&knight),
        Err(GodotTargetError::GodotRootMissing.into())
    );
    session.choose(&moved).unwrap();
    session.deliver(&knight).unwrap();
    assert!(moved.join("gameartcraft/knight.png").is_file());
}

#[test]
fn a_name_in_use_is_never_overwritten_and_gets_a_distinct_path() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let folder = session.game.join("gameartcraft");
    fs::create_dir(&folder).unwrap();
    fs::write(folder.join("knight.png"), "my own file").unwrap();
    let knight = session.approve("Knight");
    let distinct = format!("knight-{}.png", &knight.asset_id.simple().to_string()[..8]);
    let delivery = session.deliver(&knight).unwrap();
    assert_eq!(delivery.res_path, format!("res://gameartcraft/{distinct}"));
    assert_eq!(fs::read(folder.join("knight.png")).unwrap(), b"my own file");

    let other = session.approve("骑士");
    let id = &other.asset_id.simple().to_string()[..8];
    fs::write(folder.join(format!("asset-{id}.png")), "taken").unwrap();
    assert_eq!(
        session.deliver(&other),
        Err(GodotDeliveryRefusal::FileOccupied.into())
    );
    assert_eq!(names(&folder).len(), 3);
}

#[test]
fn an_asset_keeps_its_path_after_a_rename_and_its_file_is_not_replaced() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let knight = session.approve("Knight");
    let first = session.deliver(&knight).unwrap();
    Library::new(&session.root.path().join("device"))
        .rename_asset(
            &session.projects,
            RenameAssetInput {
                project_id: session.project_id,
                asset_id: knight.asset_id,
                name: "Paladin".into(),
            },
        )
        .unwrap();
    let plan = session.godot().plan(knight.revision_id).unwrap();
    assert_eq!(plan.res_path, "res://gameartcraft/knight.png");
    assert_eq!(
        plan.state,
        GodotDeliveryState::Delivered {
            export_id: first.receipt.export_id,
            revision_id: knight.revision_id
        }
    );
    assert_eq!(
        session.deliver(&knight),
        Err(GodotDeliveryRefusal::AlreadyDelivered.into())
    );
    fs::write(&plan.path, "edited").unwrap();
    assert_eq!(
        session.deliver(&knight),
        Err(GodotDeliveryRefusal::FileChanged.into())
    );
    assert_eq!(fs::read(&plan.path).unwrap(), b"edited");

    fs::remove_file(&plan.path).unwrap();
    let other = session.approve("Knight");
    let other_path = session.deliver(&other).unwrap().res_path;
    assert_ne!(other_path, plan.res_path);
    assert_eq!(session.deliver(&knight).unwrap().res_path, plan.res_path);

    fs::remove_file(&plan.path).unwrap();
    fs::create_dir(&plan.path).unwrap();
    assert_eq!(
        session.deliver(&knight),
        Err(GodotDeliveryRefusal::FileOccupied.into())
    );
}

fn modified_second(path: &Path) -> u64 {
    fs::metadata(path)
        .unwrap()
        .modified()
        .unwrap()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
}

fn set_modified(path: &Path, time: SystemTime) {
    fs::File::options()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(time)
        .unwrap();
}

#[test]
fn an_approved_correction_reaches_the_same_path_only_by_explicit_redelivery() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let folder = session.game.join("gameartcraft");
    let file = folder.join("knight.png");
    let import = folder.join("knight.png.import");
    let scene = session.game.join("level.tscn");
    fs::write(&import, "mipmaps/generate=true").unwrap();
    fs::write(&scene, "path=res://gameartcraft/knight.png").unwrap();
    let receipt_file = session
        .folder
        .join(format!("png-exports/{}.json", first.receipt.export_id));
    let first_receipt = fs::read(&receipt_file).unwrap();

    let r2 = session.correct(&r1, 64);
    session.reopen();
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Delivered {
            export_id: first.receipt.export_id,
            revision_id: r1.revision_id
        }
    );
    assert_eq!(
        session.deliver(&r2),
        Err(GodotDeliveryRefusal::AlreadyDelivered.into())
    );
    assert_eq!(fs::read(&file).unwrap(), PNG);

    let second = session.redeliver(&r2, &first).unwrap();
    assert_eq!(second.res_path, first.res_path);
    assert_eq!(second.receipt.path, first.receipt.path);
    assert_eq!(second.receipt.revision.revision_id, r2.revision_id);
    assert_eq!(image::image_dimensions(&file).unwrap(), (64, 64));
    assert_eq!(fs::read(&import).unwrap(), b"mipmaps/generate=true");
    assert_eq!(
        fs::read(&scene).unwrap(),
        b"path=res://gameartcraft/knight.png"
    );
    assert_eq!(names(&folder), ["knight.png", "knight.png.import"]);
    assert_eq!(fs::read(&receipt_file).unwrap(), first_receipt);
    let history = exports::list_exports(
        &session.projects,
        exports::ListExportsInput {
            project_id: session.project_id,
            asset_id: r1.asset_id,
        },
    )
    .unwrap();
    assert!(history.issues.is_empty());
    assert_eq!(history.entries.len(), 2);
    assert_eq!(history.entries[0].receipt, second.receipt);
    assert_eq!(history.entries[1].receipt, first.receipt);
    assert_eq!(
        history.entries[1].replaced_by_export_id,
        Some(second.receipt.export_id)
    );

    // The same Revision again, or a stale view of the path, writes nothing.
    let current = fs::read(&file).unwrap();
    for (revision, previous) in [(&r2, &second), (&r1, &first)] {
        assert_eq!(
            session.redeliver(revision, previous),
            Err(GodotDeliveryRefusal::AlreadyDelivered.into())
        );
    }
    assert_eq!(fs::read(&file).unwrap(), current);
}

#[test]
fn a_redelivery_never_replaces_bytes_that_gameartcraft_did_not_write() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);
    let file = session.game.join("gameartcraft/knight.png");
    // Same length and time as the delivery, so only the bytes tell.
    let time = fs::metadata(&file).unwrap().modified().unwrap();
    let mut edited = PNG.to_vec();
    *edited.last_mut().unwrap() ^= 1;
    fs::write(&file, &edited).unwrap();
    set_modified(&file, time);
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Changed {
            export_id: first.receipt.export_id,
            revision_id: r1.revision_id
        }
    );
    assert_eq!(
        session.redeliver(&r2, &first),
        Err(GodotDeliveryRefusal::FileChanged.into())
    );
    assert_eq!(fs::read(&file).unwrap(), edited);
    assert_eq!(names(file.parent().unwrap()), ["knight.png"]);

    // Version control can bring back an earlier delivery. Its bytes are known.
    fs::write(&file, PNG).unwrap();
    let second = session.redeliver(&r2, &first).unwrap();
    fs::write(&file, PNG).unwrap();
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Delivered {
            export_id: first.receipt.export_id,
            revision_id: r1.revision_id
        }
    );
    let third = session.redeliver(&r2, &first).unwrap();
    assert_ne!(third.receipt.export_id, second.receipt.export_id);
    assert_eq!(third.receipt.revision, second.receipt.revision);
}

/// Godot 4.8 compares whole-second file times before it looks at the bytes.
#[test]
fn each_redelivery_moves_the_file_to_a_later_whole_second() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let file = session.game.join("gameartcraft/knight.png");
    // A previous file dated ahead of the clock covers both a shared second
    // and a clock that moved back.
    set_modified(&file, SystemTime::now() + Duration::from_secs(60));
    let before = modified_second(&file);
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    let after = modified_second(&file);
    assert!(after > before);
    // An editor that has not scanned yet must not meet an earlier time again.
    let r3 = session.correct(&r2, 96);
    session.redeliver(&r3, &second).unwrap();
    assert!(modified_second(&file) > after);
    assert_eq!(image::image_dimensions(&file).unwrap(), (96, 96));
}

#[test]
fn a_godot_delivery_does_not_become_the_default_folder_of_ordinary_exports() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let knight = session.approve("Knight");
    let exports_folder = session.game.with_file_name("exports");
    fs::create_dir(&exports_folder).unwrap();
    exports::prepare_png_export(
        &session.projects,
        WritePngInput {
            project_id: session.project_id,
            revision_id: knight.revision_id,
        },
    )
    .unwrap()
    .run(&exports_folder.join("knight.png"), None)
    .unwrap();
    session.deliver(&knight).unwrap();
    let folders = exports::prepare_export_history(&session.projects, session.project_id)
        .unwrap()
        .save_folder(&[])
        .unwrap()
        .unwrap();
    assert_eq!(folders.save_folder, exports_folder);
}

#[test]
fn godot_wire_contract_matches_the_shared_examples() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/godot-delivery.json"
    ))
    .unwrap();
    fn round_trip<T: serde::Serialize + serde::de::DeserializeOwned>(value: &serde_json::Value) {
        let parsed: T = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(parsed).unwrap(), *value);
    }
    for target in fixture["targets"].as_array().unwrap() {
        round_trip::<GodotTarget>(target);
    }
    for plan in fixture["plans"].as_array().unwrap() {
        round_trip::<exports::GodotDeliveryPlan>(plan);
    }
    for input in fixture["deliverInputs"].as_array().unwrap() {
        round_trip::<exports::DeliverToGodotInput>(input);
    }
    for error in fixture["targetErrors"].as_array().unwrap() {
        round_trip::<GodotTargetError>(error);
    }
    for error in fixture["deliveryErrors"].as_array().unwrap() {
        round_trip::<GodotDeliveryError>(error);
    }
}
