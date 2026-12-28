#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, ApprovalInput, ProjectAssetsInput, ResultMetadata},
    editing::{self, ApplyPixelGridInput, GridFit, PixelGrid},
    exports::{
        self, GodotDeliveryError, GodotDeliveryRefusal, GodotDeliveryState, GodotTarget,
        GodotTargetError, PngExportError, WritePngInput, WrittenPng,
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
                colors: None,
                trim: false,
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

    fn deliver(&self, asset: &Approved) -> Result<WrittenPng, GodotDeliveryError> {
        self.godot().deliver(asset.revision_id, None)
    }

    fn redeliver(
        &self,
        asset: &Approved,
        previous: &WrittenPng,
    ) -> Result<WrittenPng, GodotDeliveryError> {
        self.godot()
            .deliver(asset.revision_id, Some(previous.export_id))
    }

    fn reopen(&mut self) {
        self.projects.close();
        self.projects.open(&self.folder).unwrap();
    }
}

fn res_path(delivery: &WrittenPng) -> &str {
    delivery.res_path.as_deref().unwrap()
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
    assert_eq!(res_path(&first), "res://gameartcraft/sovalye-knight.png");
    session.reopen();
    let second = session.deliver(&potion).unwrap();
    assert_eq!(res_path(&second), "res://gameartcraft/red-potion.png");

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

impl Session {
    fn rename(&self, asset: &Approved, name: &str) {
        Library::new(&self.root.path().join("device"))
            .rename_asset(
                &self.projects,
                RenameAssetInput {
                    project_id: self.project_id,
                    asset_id: asset.asset_id,
                    name: name.into(),
                },
            )
            .unwrap();
    }

    fn move_game(&mut self, name: &str) {
        let moved = self.game.with_file_name(name);
        fs::rename(&self.game, &moved).unwrap();
        self.game = moved;
        self.choose(&self.game).unwrap();
    }

    fn receipts(&self, asset: &Approved) -> exports::ExportHistoryList {
        exports::list_exports(
            &self.projects,
            exports::ListExportsInput {
                project_id: self.project_id,
                asset_id: asset.asset_id,
            },
        )
        .unwrap()
    }
}

#[test]
fn a_moved_godot_project_keeps_the_path_of_an_earlier_delivery() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    session.move_game("moved");
    let r2 = session.correct(&r1, 64);
    let plan = session.godot().plan(r2.revision_id).unwrap();
    assert_eq!(plan.res_path, res_path(&first));
    assert_eq!(
        plan.state,
        GodotDeliveryState::Delivered {
            export_id: first.export_id,
            revision_id: r1.revision_id
        }
    );
    let folder = session.game.join("gameartcraft");
    assert_eq!(
        session.deliver(&r2),
        Err(GodotDeliveryRefusal::AlreadyDelivered.into())
    );
    let second = session.redeliver(&r2, &first).unwrap();
    assert_eq!(second.path, folder.join("knight.png"));
    assert_eq!(names(&folder), ["knight.png"]);
    assert_eq!(image::image_dimensions(&second.path).unwrap(), (64, 64));

    // Each receipt still names its own delivery after the target changed.
    let receipts = session.receipts(&r1).entries;
    assert_eq!(receipts[0].receipt, second);
    assert_eq!(receipts[1].receipt, first);

    session.move_game("game");
    let r3 = session.correct(&r2, 96);
    let third = session.redeliver(&r3, &second).unwrap();
    assert_eq!(third.path, first.path);
}

#[test]
fn a_moved_file_with_other_bytes_is_refused_and_another_project_keeps_its_own_file() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);

    // The first project still has its delivery, so this is not a move.
    let other = session.game.with_file_name("other");
    fs::create_dir_all(other.join("gameartcraft")).unwrap();
    fs::write(other.join("project.godot"), GODOT_PROJECT).unwrap();
    fs::write(other.join("gameartcraft/knight.png"), "my own file").unwrap();
    session.choose(&other).unwrap();
    let plan = session.godot().plan(r2.revision_id).unwrap();
    assert_eq!(plan.state, GodotDeliveryState::New);
    assert_ne!(plan.res_path, res_path(&first));

    session.move_game("moved");
    let file = session.game.join("gameartcraft/knight.png");
    fs::write(&file, "painted over").unwrap();
    assert_eq!(
        session.redeliver(&r2, &first),
        Err(GodotDeliveryRefusal::FileChanged.into())
    );
    assert_eq!(fs::read(&file).unwrap(), b"painted over");
    assert_eq!(names(file.parent().unwrap()), ["knight.png"]);
}

#[test]
fn a_moved_file_that_two_assets_can_claim_is_refused() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let knight = session.approve("Knight");
    let first = session.deliver(&knight).unwrap();
    let other = session.game.with_file_name("other");
    fs::create_dir(&other).unwrap();
    fs::write(other.join("project.godot"), GODOT_PROJECT).unwrap();
    session.choose(&other).unwrap();
    let twin = session.approve("Knight");
    let twin_delivery = session.deliver(&twin).unwrap();
    session.omit_res_path(&twin_delivery);

    session.move_game("moved");
    let r2 = session.correct(&knight, 64);
    assert_eq!(
        session.redeliver(&r2, &first),
        Err(GodotDeliveryRefusal::FileOccupied.into())
    );
    assert_eq!(names(&session.game.join("gameartcraft")), ["knight.png"]);
    assert_eq!(
        fs::read(session.game.join("gameartcraft/knight.png")).unwrap(),
        PNG
    );
}

impl Session {
    /// Put the receipt back to its state before the commit, on a system that
    /// records no file identity.
    fn interrupt(&self, delivery: &WrittenPng) -> PathBuf {
        let receipts = self.folder.join("png-exports");
        let committed = receipts.join(format!("{}.json", delivery.export_id));
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&committed).unwrap()).unwrap();
        record["identity"] = serde_json::Value::Null;
        let intent = receipts.join(format!("{}.deferred", delivery.export_id));
        fs::write(&intent, record.to_string()).unwrap();
        fs::remove_file(committed).unwrap();
        intent
    }
}

#[test]
fn an_interrupted_receipt_is_recovered_when_the_delivered_bytes_are_in_place() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    session.interrupt(&second);
    session.reopen();
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Delivered {
            export_id: second.export_id,
            revision_id: r2.revision_id
        }
    );
    let history = session.receipts(&r1);
    assert!(history.issues.is_empty());
    assert_eq!(history.entries[0].receipt, second);
}

#[test]
fn an_interrupted_redelivery_that_never_replaced_the_file_is_discarded() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    let folder = session.game.join("gameartcraft");
    let staged = folder.join(format!(".gac-export-{}.tmp", second.export_id));
    fs::rename(&second.path, &staged).unwrap();
    fs::write(&second.path, PNG).unwrap();
    let intent = session.interrupt(&second);
    session.reopen();
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Delivered {
            export_id: first.export_id,
            revision_id: r1.revision_id
        }
    );
    assert!(!intent.exists());
    session.redeliver(&r2, &first).unwrap();
}

#[test]
fn an_interrupted_receipt_without_proof_stays_uncertain() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    let intent = session.interrupt(&second);
    // Without the staged file, an earlier delivery at the path does not tell
    // whether the new one was replaced later.
    for bytes in [PNG, b"painted over".as_slice()] {
        fs::write(&second.path, bytes).unwrap();
        session.reopen();
        assert_eq!(
            session.redeliver(&r2, &first),
            Err(PngExportError::ReceiptUncertain.into())
        );
        assert_eq!(fs::read(&second.path).unwrap(), bytes);
        assert!(intent.exists());
    }
}

/// The staged file is still there and the old bytes are back in place.
fn undo_replacement(delivery: &WrittenPng, bytes: &[u8]) -> PathBuf {
    let staged = delivery
        .path
        .with_file_name(format!(".gac-export-{}.tmp", delivery.export_id));
    fs::rename(&delivery.path, &staged).unwrap();
    fs::write(&delivery.path, bytes).unwrap();
    staged
}

impl Session {
    /// Rewrite the receipt as the first Godot deliveries were recorded.
    fn omit_res_path(&self, delivery: &WrittenPng) -> (PathBuf, Vec<u8>) {
        let file = self
            .folder
            .join(format!("png-exports/{}.json", delivery.export_id));
        let mut record: serde_json::Value =
            serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
        let receipt = record["receipt"].as_object_mut().unwrap();
        receipt.remove("resPath").unwrap();
        let bytes = record.to_string().into_bytes();
        fs::write(&file, &bytes).unwrap();
        (file, bytes)
    }

    fn export_to(&self, asset: &Approved, path: &Path) -> WrittenPng {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        exports::prepare_png_export(
            &self.projects,
            WritePngInput {
                project_id: self.project_id,
                revision_id: asset.revision_id,
            },
        )
        .unwrap()
        .run(path, None)
        .unwrap()
    }

    fn save_folder(&self) -> PathBuf {
        exports::prepare_export_history(&self.projects, self.project_id)
            .unwrap()
            .save_folder(&[])
            .unwrap()
            .unwrap()
            .save_folder
    }
}

#[test]
fn an_interrupted_redelivery_after_a_move_is_discarded_when_nothing_was_replaced() {
    for legacy in [false, true] {
        let mut session = Session::at("art");
        session.choose(&session.game).unwrap();
        let r1 = session.approve("Knight");
        let first = session.deliver(&r1).unwrap();
        if legacy {
            session.omit_res_path(&first);
        }
        session.move_game("moved");
        let r2 = session.correct(&r1, 64);
        let second = session.redeliver(&r2, &first).unwrap();
        undo_replacement(&second, PNG);
        let intent = session.interrupt(&second);
        session.reopen();
        let plan = session.godot().plan(r2.revision_id).unwrap();
        assert_eq!(plan.path, second.path);
        assert_eq!(
            plan.state,
            GodotDeliveryState::Delivered {
                export_id: first.export_id,
                revision_id: r1.revision_id
            }
        );
        assert!(!intent.exists());
        assert!(session.receipts(&r1).issues.is_empty());
        assert_eq!(fs::read(&second.path).unwrap(), PNG);
        session.redeliver(&r2, &first).unwrap();
    }
}

#[test]
fn an_interrupted_redelivery_after_a_move_is_recovered_when_the_file_was_replaced() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    session.move_game("moved");
    let r2 = session.correct(&r1, 64);
    let elsewhere = session.game.with_file_name("elsewhere");
    let ordinary = session.export_to(&r2, &elsewhere.join("gameartcraft/knight.png"));
    let second = session.redeliver(&r2, &first).unwrap();
    session.interrupt(&second);
    session.reopen();
    let history = session.receipts(&r1);
    assert!(history.issues.is_empty());
    assert_eq!(history.entries[0].receipt, second);
    assert_eq!(history.entries[1].receipt, ordinary);
    assert_eq!(
        fs::read(&second.path).unwrap(),
        fs::read(&ordinary.path).unwrap()
    );
}

#[test]
fn an_interrupted_redelivery_after_a_move_stays_uncertain_without_proof() {
    // Without the staged file, or with bytes the replaced delivery never had.
    for (bytes, keep_staged) in [(PNG, false), (b"painted over".as_slice(), true)] {
        let mut session = Session::at("art");
        session.choose(&session.game).unwrap();
        let r1 = session.approve("Knight");
        let first = session.deliver(&r1).unwrap();
        session.move_game("moved");
        let r2 = session.correct(&r1, 64);
        let second = session.redeliver(&r2, &first).unwrap();
        let staged = undo_replacement(&second, bytes);
        if !keep_staged {
            fs::remove_file(staged).unwrap();
        }
        let intent = session.interrupt(&second);
        session.reopen();
        assert_eq!(
            session.redeliver(&r2, &first),
            Err(PngExportError::ReceiptUncertain.into())
        );
        assert_eq!(fs::read(&second.path).unwrap(), bytes);
        assert!(intent.exists());
    }
}

#[test]
fn an_interrupted_redelivery_of_earlier_bytes_after_a_move_is_recovered() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    session.omit_res_path(&second);
    fs::write(&second.path, PNG).unwrap();
    session.move_game("moved");
    let third = session.redeliver(&r2, &first).unwrap();
    session.interrupt(&third);
    session.reopen();
    let history = session.receipts(&r1);
    assert!(history.issues.is_empty());
    assert_eq!(history.entries[0].receipt, third);
}

#[test]
fn an_interrupted_rollback_is_settled_by_its_staged_file() {
    for replaced in [true, false] {
        let mut session = Session::at("art");
        session.choose(&session.game).unwrap();
        let r1 = session.approve("Knight");
        let first = session.deliver(&r1).unwrap();
        let r2 = session.correct(&r1, 64);
        let second = session.redeliver(&r2, &first).unwrap();
        let rollback = session.redeliver(&r1, &second).unwrap();
        if !replaced {
            undo_replacement(&rollback, PNG);
        }
        let intent = session.interrupt(&rollback);
        session.reopen();
        let history = session.receipts(&r1);
        assert!(history.issues.is_empty());
        assert!(!intent.exists());
        let latest = if replaced { &rollback } else { &second };
        assert_eq!(history.entries[0].receipt, *latest);
        session.godot().plan(r2.revision_id).unwrap();
    }
}

#[test]
fn an_interrupted_repeat_delivery_of_a_deleted_file_is_recovered() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    fs::remove_file(&first.path).unwrap();
    let repeat = session.deliver(&r1).unwrap();
    session.interrupt(&repeat);
    session.reopen();
    let history = session.receipts(&r1);
    assert!(history.issues.is_empty());
    assert_eq!(history.entries[0].receipt, repeat);
}

#[test]
fn an_ordinary_export_into_the_folder_does_not_take_over_the_godot_path() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    let copy = session.game.join("gameartcraft/knight-copy.png");
    session.export_to(&r1, &copy);
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    assert_eq!(second.path, first.path);
    assert_eq!(fs::read(&copy).unwrap(), PNG);
}

#[test]
fn a_renamed_asset_keeps_its_path_when_a_moved_project_lacks_the_file() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let knight = session.approve("Knight");
    let first = session.deliver(&knight).unwrap();
    session.rename(&knight, "Paladin");
    fs::remove_file(&first.path).unwrap();
    session.move_game("moved");
    let again = session.deliver(&knight).unwrap();
    assert_eq!(again.res_path, first.res_path);
}

#[test]
fn a_target_that_cannot_be_read_right_now_keeps_its_earlier_roots() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    session.omit_res_path(&first);
    session.move_game("moved");
    let target = session.folder.join("godot-target.json");
    let recorded = fs::read(&target).unwrap();
    let release = deny_reads(&target);
    assert_eq!(
        session.choose(&session.game),
        Err(GodotTargetError::TargetNotSaved)
    );
    release();
    assert_eq!(fs::read(&target).unwrap(), recorded);

    // An invalid record holds nothing to keep.
    fs::write(&target, "{").unwrap();
    session.choose(&session.game).unwrap();
}

#[cfg(unix)]
fn deny_reads(path: &Path) -> impl FnOnce() {
    use std::os::unix::fs::PermissionsExt;

    let path = path.to_path_buf();
    let readable = fs::metadata(&path).unwrap().permissions();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o000)).unwrap();
    move || fs::set_permissions(path, readable).unwrap()
}

/// Another process has the file open. It can still be replaced.
#[cfg(windows)]
fn deny_reads(path: &Path) -> impl FnOnce() {
    use std::os::windows::fs::OpenOptionsExt;

    const FILE_SHARE_DELETE: u32 = 0x4;
    let file = fs::File::options()
        .read(true)
        .share_mode(FILE_SHARE_DELETE)
        .open(path)
        .unwrap();
    move || drop(file)
}

#[test]
fn a_receipt_recorded_without_its_godot_path_still_names_the_delivery() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let ordinary = session.export_to(&r1, &session.game.with_file_name("exports").join("a.png"));
    let first = session.deliver(&r1).unwrap();
    let (file, recorded) = session.omit_res_path(&first);
    session.reopen();
    let check = |session: &Session| {
        let entries = session.receipts(&r1).entries;
        assert_eq!(entries[0].receipt, first);
        assert_eq!(entries[1].receipt, ordinary);
        assert_eq!(session.save_folder(), ordinary.path.parent().unwrap());
    };
    check(&session);

    // The old root is gone after the move. Only the earlier choice names it.
    session.move_game("moved");
    assert!(!first.path.exists());
    session.reopen();
    check(&session);
    let r2 = session.correct(&r1, 64);
    let second = session.redeliver(&r2, &first).unwrap();
    assert_eq!(second.res_path, first.res_path);
    assert_eq!(names(second.path.parent().unwrap()), ["knight.png"]);
    session.move_game("again");
    assert_eq!(session.receipts(&r1).entries[1].receipt, first);
    assert_eq!(fs::read(&file).unwrap(), recorded);
}

#[test]
fn a_moved_file_of_an_earlier_receipt_is_replaced_only_when_its_bytes_match() {
    let mut session = Session::at("art");
    session.choose(&session.game).unwrap();
    let r1 = session.approve("Knight");
    let first = session.deliver(&r1).unwrap();
    session.omit_res_path(&first);
    let r2 = session.correct(&r1, 64);
    session.move_game("moved");
    let file = session.game.join("gameartcraft/knight.png");
    assert_eq!(fs::read(&file).unwrap(), PNG);
    let mut changed = PNG.to_vec();
    changed[0] ^= 1;
    fs::write(&file, &changed).unwrap();
    assert_eq!(
        session.redeliver(&r2, &first),
        Err(GodotDeliveryRefusal::FileChanged.into())
    );
    assert_eq!(fs::read(&file).unwrap(), changed);
}

#[test]
fn ordinary_exports_in_unchosen_roots_do_not_block_a_moved_delivery() {
    for godot_project in [false, true] {
        let mut session = Session::at("art");
        session.choose(&session.game).unwrap();
        let knight = session.approve("Knight");
        let first = session.deliver(&knight).unwrap();
        let twin = session.approve("Knight");
        let elsewhere = session.game.with_file_name("elsewhere");
        let folder = elsewhere.join("gameartcraft");
        let ordinary = session.export_to(&twin, &folder.join("knight.png"));
        if godot_project {
            fs::write(elsewhere.join("project.godot"), GODOT_PROJECT).unwrap();
        }
        assert_eq!(session.receipts(&twin).entries[0].receipt, ordinary);
        assert_eq!(session.save_folder(), folder);

        session.move_game("moved");
        let r2 = session.correct(&knight, 64);
        let second = session.redeliver(&r2, &first).unwrap();
        assert_eq!(second.res_path, first.res_path);
        assert_eq!(second.path, session.game.join("gameartcraft/knight.png"));
        assert_eq!(image::image_dimensions(&second.path).unwrap(), (64, 64));
        assert_eq!(fs::read(&ordinary.path).unwrap(), PNG);
    }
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
    assert_eq!(
        res_path(&delivery),
        format!("res://gameartcraft/{distinct}")
    );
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
    session.rename(&knight, "Paladin");
    let plan = session.godot().plan(knight.revision_id).unwrap();
    assert_eq!(plan.res_path, "res://gameartcraft/knight.png");
    assert_eq!(
        plan.state,
        GodotDeliveryState::Delivered {
            export_id: first.export_id,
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
    let other = session.deliver(&other).unwrap();
    assert_ne!(res_path(&other), plan.res_path);
    let knight_again = session.deliver(&knight).unwrap();
    assert_eq!(res_path(&knight_again), plan.res_path);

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

#[cfg(unix)]
fn set_folder_modified(path: &Path, time: SystemTime) {
    fs::File::open(path).unwrap().set_modified(time).unwrap();
}

#[cfg(windows)]
fn set_folder_modified(path: &Path, time: SystemTime) {
    use std::os::windows::fs::OpenOptionsExt;

    const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
    fs::File::options()
        .write(true)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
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
        .join(format!("png-exports/{}.json", first.export_id));
    let first_receipt = fs::read(&receipt_file).unwrap();

    let r2 = session.correct(&r1, 64);
    session.reopen();
    assert_eq!(
        session.godot().plan(r2.revision_id).unwrap().state,
        GodotDeliveryState::Delivered {
            export_id: first.export_id,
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
    assert_eq!(second.path, first.path);
    assert_eq!(second.revision.revision_id, r2.revision_id);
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
    assert_eq!(history.entries[0].receipt, second);
    assert_eq!(history.entries[1].receipt, first);
    assert_eq!(
        history.entries[1].replaced_by_export_id,
        Some(second.export_id)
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
            export_id: first.export_id,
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
            export_id: first.export_id,
            revision_id: r1.revision_id
        }
    );
    let third = session.redeliver(&r2, &first).unwrap();
    assert_ne!(third.export_id, second.export_id);
    assert_eq!(third.revision, second.revision);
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

/// Godot 4.8 lists a folder again only when its whole-second time changes.
#[test]
fn each_delivery_moves_its_folder_to_a_second_that_godot_has_not_seen() {
    let session = Session::at("art");
    session.choose(&session.game).unwrap();
    let ahead = SystemTime::now() + Duration::from_secs(60);
    set_folder_modified(&session.game, ahead);
    let root_seen = modified_second(&session.game);
    let knight = session.approve("Knight");
    session.deliver(&knight).unwrap();
    let folder = session.game.join("gameartcraft");
    assert_eq!(names(&folder), ["knight.png"]);
    assert!(modified_second(&session.game) > root_seen);
    assert!(modified_second(&folder) > modified_second(&folder.join("knight.png")));

    let root_time = fs::metadata(&session.game).unwrap().modified().unwrap();
    set_folder_modified(&folder, ahead);
    let folder_seen = modified_second(&folder);
    let potion = session.approve("Potion");
    session.deliver(&potion).unwrap();
    assert!(modified_second(&folder) > folder_seen);
    assert_eq!(names(&folder), ["knight.png", "potion.png"]);
    assert_eq!(
        fs::metadata(&session.game).unwrap().modified().unwrap(),
        root_time
    );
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
    round_trip::<WrittenPng>(&fixture["delivery"]);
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
