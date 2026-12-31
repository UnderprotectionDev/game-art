//! The approved pictures of a UI kit, delivered to a Godot project with the
//! manifest that names their files, at the core seam.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    assets::{self, Approval, ApprovalInput},
    editing::{self, CleanupInput, CleanupPoint, SaveCleanupInput},
    exports::{
        self, GodotDeliveryStatus as Status, GodotExports, GodotFileBefore as Before,
        GodotFileFailure, GodotFileOnDisk as OnDisk, GodotFileState as State, GodotFolder,
        GodotOpenFile as Now, GodotUiKitDelivery, GodotUiKitDisk, GodotUiKitError,
        GodotUiKitFailure, GodotUiKitFileInput, GodotUiKitInput, GodotUiKitPieceView,
        GodotUiKitView, StartGodotUiKitInput,
    },
    generation::RevisionReference,
    jobs::Jobs,
    projects::Projects,
    ui_kits::{
        NineSliceCentre, NineSliceFill, NineSliceSettings, SaveNineSliceInput,
        UiKitPiece::{self, Frame, Panel, Ready, Unavailable, Waiting},
        prepare_nine_slice,
    },
};
use image::{Rgba, RgbaImage};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    sync::Arc,
    time::{Duration, SystemTime},
};
use uuid::Uuid;

mod support;
use support::{Provider, png};

const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");
const REQUEST: &str =
    include_str!("../../../packages/contracts/tests/fixtures/ui-kit-generation.json");
const STATES: [UiKitPiece; 3] = [Ready, Waiting, Unavailable];

/// The bytes of each file in the kit's folder, and when it was written.
type Files = BTreeMap<String, (Vec<u8>, SystemTime)>;

struct Game {
    temp: tempfile::TempDir,
    root: PathBuf,
    projects: Projects,
    jobs: Jobs,
    project_id: Uuid,
    kit: Uuid,
    name: &'static str,
    approved: BTreeMap<(Uuid, UiKitPiece), Approval>,
}

impl Game {
    fn new() -> Self {
        let temp = tempfile::tempdir().unwrap();
        let folder = temp.path().join("project");
        fs::create_dir(&folder).unwrap();
        let root = temp.path().canonicalize().unwrap().join("game");
        fs::create_dir(&root).unwrap();
        fs::write(root.join("project.godot"), GODOT_PROJECT).unwrap();
        let mut projects = Projects::default();
        let project_id = projects.create(&folder, "Project").unwrap().id;
        let game = Self {
            jobs: Jobs::new(&temp.path().join("jobs.sqlite3")).unwrap(),
            temp,
            root,
            projects,
            project_id,
            kit: Uuid::new_v4(),
            name: "Brass UI",
            approved: BTreeMap::new(),
        };
        game.godot().save_target(&game.root).unwrap();
        game
    }

    fn with(pieces: &[UiKitPiece]) -> Self {
        let mut game = Self::new();
        for piece in pieces {
            game.approve(*piece);
        }
        game
    }

    fn project_folder(&self) -> PathBuf {
        self.temp.path().join("project")
    }

    fn reopen(&mut self) {
        self.projects.close();
        self.projects.open(&self.project_folder()).unwrap();
    }

    /// Generates and approves the picture of one piece of the current kit.
    fn approve(&mut self, piece: UiKitPiece) {
        let shade = 40 * piece as u8 + 20;
        let mut picture = RgbaImage::from_pixel(48, 48, Rgba([shade, 61, 32, 255]));
        picture.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
        fs::write(self.temp.path().join("image.png"), png(&picture)).unwrap();
        let examples: Value = serde_json::from_str(REQUEST).unwrap();
        let mut request = examples["panel"].clone();
        request["projectId"] = json!(self.project_id);
        request["requestId"] = json!(Uuid::new_v4());
        request["uiKit"] = json!({
            "kitId": self.kit,
            "name": self.name,
            "piece": piece,
            "plannedPieces": ["panel", "ready", "waiting", "unavailable"],
        });
        if piece == Frame {
            request["uiKit"]["plannedPieces"] = json!(["frame"]);
        }
        if piece.uses_ready() {
            request["referenceRevisionId"] = json!(self.approved[&(self.kit, Ready)].revision_id);
        }
        let candidate = self.submit(request);
        self.approve_result(piece, candidate, None);
    }

    fn submit(&self, request: Value) -> assets::Candidate {
        let provider = Arc::new(Provider(self.temp.path().to_path_buf()));
        let request = serde_json::from_value(request).unwrap();
        let job = self.jobs.start(&self.projects, request, provider).unwrap();
        assert!(
            self.jobs
                .wait_for_project(self.project_id, Duration::from_secs(30))
        );
        let jobs = self.jobs.list(&self.projects).unwrap();
        let job = jobs.iter().find(|saved| saved.id == job.id).unwrap();
        job.slots[0].attempts[0].candidate.clone().unwrap()
    }

    fn approve_result(
        &mut self,
        piece: UiKitPiece,
        candidate: assets::Candidate,
        correction_parent: Option<RevisionReference>,
    ) {
        let name = correction_parent.is_none().then(|| format!("{piece:?}"));
        let approval = assets::approve(
            &self.projects,
            ApprovalInput {
                project_id: self.project_id,
                result_id: candidate.result_id,
                expected_sha256: candidate.sha256,
                prepared: None,
                correction_parent,
                name,
                tags: vec![],
                operation_id: None,
            },
        )
        .unwrap();
        self.approved.insert((self.kit, piece), approval);
    }

    /// Approves the next Revision of a piece.
    fn correct(&mut self, piece: UiKitPiece) {
        let now = self.approved[&(self.kit, piece)].clone();
        let cleanup = CleanupInput {
            project_id: self.project_id,
            result_id: now.revision.result_id,
            strokes: vec![vec![vec![CleanupPoint { x: 9, y: 9 }]].into()],
        };
        let preview = editing::preview_cleanup(&self.projects, cleanup.clone()).unwrap();
        let cleaned = editing::apply_cleanup(
            &self.projects,
            SaveCleanupInput {
                input: cleanup,
                expected_sha256: preview.metadata.sha256,
            },
        )
        .unwrap();
        let parent = RevisionReference {
            asset_id: now.asset_id,
            revision_id: now.revision_id,
            source_id: now.revision.source_id,
            sha256: now.revision.sha256,
        };
        self.approve_result(piece, cleaned, Some(parent));
    }

    fn save_margins(&self, pieces: &[UiKitPiece], settings: NineSliceSettings) {
        prepare_nine_slice(&self.projects, self.project_id)
            .unwrap()
            .save(SaveNineSliceInput {
                project_id: self.project_id,
                revision_ids: pieces
                    .iter()
                    .map(|piece| self.approved[&(self.kit, *piece)].revision_id)
                    .collect(),
                settings,
            })
            .unwrap();
    }

    fn approved_file(&self, piece: UiKitPiece) -> PathBuf {
        let approval = &self.approved[&(self.kit, piece)];
        self.project_folder().join(&approval.revision.image_path)
    }

    fn approved_bytes(&self, piece: UiKitPiece) -> Vec<u8> {
        fs::read(self.approved_file(piece)).unwrap()
    }

    fn godot(&self) -> GodotExports {
        exports::prepare_godot(&self.projects, self.project_id).unwrap()
    }

    fn view(&self) -> GodotUiKitView {
        self.godot().ui_kit(self.kit).unwrap()
    }

    fn start_seen(
        &self,
        view: &GodotUiKitView,
        pieces: &[UiKitPiece],
    ) -> Result<GodotUiKitDelivery, GodotUiKitError> {
        self.godot().start_ui_kit(&StartGodotUiKitInput {
            project_id: self.project_id,
            kit_id: self.kit,
            pieces: pieces.to_vec(),
            replaces: match view.disk {
                GodotUiKitDisk::New => None,
                GodotUiKitDisk::Delivered { delivery_id }
                | GodotUiKitDisk::Edited { delivery_id }
                | GodotUiKitDisk::Open { delivery_id, .. } => Some(delivery_id),
            },
            seen: view.seen.clone(),
        })
    }

    fn start(&self, pieces: &[UiKitPiece]) -> GodotUiKitDelivery {
        self.start_seen(&self.view(), pieces).unwrap()
    }

    fn advance(&self, delivery: &GodotUiKitDelivery) -> GodotUiKitDelivery {
        self.godot().advance_ui_kit(delivery.delivery_id).unwrap()
    }

    fn put_back(&self, delivery: &GodotUiKitDelivery) -> GodotUiKitDelivery {
        self.godot().return_ui_kit(delivery.delivery_id).unwrap()
    }

    fn finish(&self, delivery: &GodotUiKitDelivery) -> GodotUiKitDelivery {
        for _ in 1..delivery.files.len() {
            assert_eq!(self.advance(delivery).status, Status::Open);
        }
        let delivered = self.advance(delivery);
        assert_eq!(delivered.status, Status::Delivered);
        assert_eq!(delivered.failure, None);
        delivered
    }

    fn deliver(&self, pieces: &[UiKitPiece]) -> GodotUiKitDelivery {
        self.finish(&self.start(pieces))
    }

    fn folder(&self) -> PathBuf {
        self.root.join("gameartcraft/brass_ui")
    }

    fn path(&self, name: &str) -> PathBuf {
        self.folder().join(name)
    }

    fn files(&self) -> Files {
        files_in(&self.folder())
    }

    fn manifest(&self) -> Value {
        serde_json::from_slice(&fs::read(self.path("ui_manifest.json")).unwrap()).unwrap()
    }

    fn shown(&self, piece: UiKitPiece) -> Option<PathBuf> {
        self.godot().ui_kit_picture_path(self.kit, piece).unwrap()
    }
}

fn files_in(folder: &Path) -> Files {
    let Ok(entries) = fs::read_dir(folder) else {
        return Files::new();
    };
    entries
        .map(|entry| {
            let entry = entry.unwrap();
            let modified = entry.metadata().unwrap().modified().unwrap();
            let bytes = fs::read(entry.path()).unwrap();
            (entry.file_name().into_string().unwrap(), (bytes, modified))
        })
        .collect()
}

/// The files that differ in any way, even when only written again.
fn touched(before: &Files, after: &Files) -> Vec<String> {
    let names: std::collections::BTreeSet<_> = before.keys().chain(after.keys()).collect();
    names
        .into_iter()
        .filter(|name| before.get(*name) != after.get(*name))
        .cloned()
        .collect()
}

fn listed(manifest: &Value) -> Vec<&str> {
    let pictures = manifest["pictures"].as_object().unwrap();
    pictures.keys().map(String::as_str).collect()
}

fn piece(view: &GodotUiKitView, piece: UiKitPiece) -> &GodotUiKitPieceView {
    view.pieces.iter().find(|row| row.piece == piece).unwrap()
}

fn now(game: &Game) -> Vec<Now> {
    let GodotUiKitDisk::Open { files, .. } = game.view().disk else {
        panic!("no delivery is open")
    };
    files.into_iter().map(|file| file.now).collect()
}

fn states(delivery: &GodotUiKitDelivery) -> Vec<State> {
    delivery.files.iter().map(|file| file.state).collect()
}

#[test]
fn the_manifest_leads_to_the_png_of_every_delivered_state() {
    let game = Game::with(&STATES);
    let view = game.view();
    assert_eq!(view.name, "Brass UI");
    assert_eq!(view.disk, GodotUiKitDisk::New);
    assert_eq!(view.folder.res_path, "res://gameartcraft/brass_ui");
    assert!(!view.folder.exists);
    assert_eq!(view.manifest.before, Before::Nothing);
    let rows: Vec<_> = view.pieces.iter().map(|row| (row.piece, row.due)).collect();
    let planned = [
        (Panel, false),
        (Ready, true),
        (Waiting, true),
        (Unavailable, true),
    ];
    assert_eq!(rows, planned);

    let delivered = game.deliver(&[Unavailable, Ready, Waiting]);
    assert_eq!(delivered.pieces, STATES);
    let names: Vec<_> = delivered.files.iter().map(|file| &*file.name).collect();
    let expected = [
        "ui_ready.png",
        "ui_waiting.png",
        "ui_unavailable.png",
        THEME,
        "ui_manifest.json",
    ];
    assert_eq!(names, expected);
    let theme = fs::read_to_string(game.path(THEME)).unwrap();
    assert!(theme.contains("Button/styles/normal"));
    assert!(theme.contains("Button/styles/disabled"));
    assert!(!theme.contains("ui_waiting.png"));
    assert_eq!(theme.matches("texture_margin_left = 0.0").count(), 2);

    let manifest = game.manifest();
    assert_eq!(manifest["format"], "gameartcraft-ui-manifest");
    assert_eq!(manifest["version"], 1);
    assert_eq!(manifest["name"], "Brass UI");
    assert_eq!(manifest["pictures"].as_object().unwrap().len(), 3);
    for (state, name) in STATES.into_iter().zip(["ready", "waiting", "unavailable"]) {
        let entry = &manifest["pictures"][name];
        let path = entry["path"].as_str().unwrap();
        let file = game.root.join(path.strip_prefix("res://").unwrap());
        let bytes = fs::read(&file).unwrap();
        assert_eq!(bytes, game.approved_bytes(state));
        let picture = image::load_from_memory(&bytes).unwrap();
        assert_eq!(entry["width"], picture.width());
        assert_eq!(entry["height"], picture.height());
        let approval = &game.approved[&(game.kit, state)];
        assert_eq!(entry["sha256"], approval.revision.sha256);
        assert_eq!(game.shown(state), Some(file));
    }

    // The game reads this file, so it keeps our own records and paths out.
    let text = fs::read_to_string(game.path("ui_manifest.json")).unwrap();
    assert!(text.ends_with("}\n") && text.contains("\n  \"version\": 1"));
    let order = expected.map(|name| text.find(name));
    assert!(order[..3].is_sorted() && order[0].is_some(), "{text}");
    let ready = &game.approved[&(game.kit, Ready)];
    let ids = [game.kit, ready.asset_id, ready.revision_id];
    assert!(ids.iter().all(|id| !text.contains(&id.to_string())));
    assert!(!text.contains("walnut") && !text.contains("project"));

    let view = game.view();
    let delivery_id = delivered.delivery_id;
    assert_eq!(view.disk, GodotUiKitDisk::Delivered { delivery_id });
    assert_eq!(view.manifest.text, Some(text));
    assert!(view.pieces.iter().all(|row| !row.due));
    let shown = game.godot().delivery_path(delivery_id).unwrap();
    assert_eq!(shown, Some(game.path("ui_manifest.json")));
    let inspected = game.godot().inspect(GodotFolder::Picked, Some(&game.root));
    assert_eq!(inspected.unwrap().delivered_files, 5);
}

#[test]
fn one_state_delivered_again_changes_only_its_own_record() {
    let mut game = Game::with(&STATES);
    let first = game.deliver(&STATES);
    let (files, before) = (game.files(), game.manifest());
    game.correct(Waiting);
    let view = game.view();
    let due: Vec<_> = view.pieces.iter().filter(|row| row.due).collect();
    let [waiting] = due.as_slice() else {
        panic!("only the corrected state is due")
    };
    assert_eq!(waiting.piece, Waiting);
    assert_eq!(waiting.approved.as_ref().unwrap().revision.number, 2);
    assert_eq!(waiting.delivered.as_ref().unwrap().revision.number, 1);
    assert_eq!(waiting.before, Before::Delivered);

    let second = game.deliver(&[Waiting]);
    assert_eq!(second.replaces, Some(first.delivery_id));
    assert_eq!(second.files.len(), 2);
    let after = game.manifest();
    assert_eq!(listed(&after), listed(&before));
    assert_eq!(after["pictures"]["ready"], before["pictures"]["ready"]);
    let unavailable = |manifest: &Value| manifest["pictures"]["unavailable"].clone();
    assert_eq!(unavailable(&after), unavailable(&before));
    let (old, new) = (
        &before["pictures"]["waiting"],
        &after["pictures"]["waiting"],
    );
    assert_eq!(new["path"], old["path"]);
    assert_ne!(new["sha256"], old["sha256"]);
    let text = fs::read_to_string(game.path("ui_manifest.json")).unwrap();
    assert_eq!(text.matches("\"waiting\"").count(), 1);
    assert_eq!(
        touched(&files, &game.files()),
        ["ui_manifest.json", "ui_waiting.png"]
    );
    assert_eq!(
        fs::read(game.path("ui_waiting.png")).unwrap(),
        game.approved_bytes(Waiting)
    );
    let writers: Vec<_> = second
        .pictures
        .iter()
        .map(|picture| (picture.piece, picture.delivery_id))
        .collect();
    let (first, second) = (first.delivery_id, second.delivery_id);
    assert_eq!(
        writers,
        [(Ready, first), (Waiting, second), (Unavailable, first)]
    );
}

#[test]
fn a_manifest_written_again_leaves_the_pictures_to_their_delivery() {
    let mut game = Game::with(&STATES);
    game.deliver(&STATES);
    game.correct(Waiting);
    let second = game.deliver(&[Waiting]);
    let (files, before) = (game.files(), game.manifest());
    fs::remove_file(game.path("ui_manifest.json")).unwrap();
    let third = game.deliver(&STATES);
    assert_eq!(third.pictures, second.pictures);
    assert_eq!(game.manifest(), before);
    assert_eq!(touched(&files, &game.files()), ["ui_manifest.json"]);
}

#[test]
fn only_delivered_states_are_listed_and_only_approved_ones_are_delivered() {
    let mut game = Game::with(&[Ready, Waiting]);
    let refused = Err(GodotUiKitFailure::KitUnavailable.into());
    assert_eq!(
        game.start_seen(&game.view(), &[Ready, Unavailable]),
        refused
    );
    assert_eq!(game.files(), Files::new());

    game.deliver(&[Ready]);
    assert_eq!(listed(&game.manifest()), ["ready"]);
    let view = game.view();
    let waiting = piece(&view, Waiting);
    assert_eq!((&waiting.delivered, waiting.on_disk), (&None, None));
    assert!(waiting.due);
    let unavailable = piece(&view, Unavailable);
    assert_eq!(unavailable.approved, None);
    assert!(!unavailable.due);
    game.deliver(&[Waiting]);
    let manifest = game.manifest();
    assert_eq!(manifest["pictures"].as_object().unwrap().len(), 2);
    assert_eq!(manifest["pictures"]["waiting"]["width"], 48);

    let unknown = game.godot().ui_kit(Uuid::new_v4());
    assert_eq!(unknown, Err(GodotUiKitFailure::KitUnavailable.into()));

    // A picture that is damaged after it was seen never reaches the game.
    game.correct(Ready);
    let view = game.view();
    fs::write(game.approved_file(Ready), "damaged").unwrap();
    let files = game.files();
    assert!(game.start_seen(&view, &[Ready]).is_err());
    assert_eq!(game.files(), files);
}

#[test]
fn a_delivery_cut_short_before_the_manifest_is_finished_or_put_back() {
    let mut game = Game::with(&STATES);
    let started = game.start(&STATES);
    for written in 1..=4 {
        game.advance(&started);
        assert!(!game.path("ui_manifest.json").exists());
        assert_eq!(game.files().len(), written);
    }
    // A staged record of the crash goes when the Project opens again.
    let records = game.project_folder().join("godot-ui-kits");
    let record = records.join(format!("{}.json", started.delivery_id));
    let staged = records.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::copy(&record, &staged).unwrap();
    game.reopen();
    assert!(!staged.exists());
    assert_eq!(
        now(&game),
        [Now::After, Now::After, Now::After, Now::After, Now::Before]
    );
    let returned = game.put_back(&started);
    assert_eq!(returned.status, Status::Returned);
    let (restored, untouched) = (State::Restored, State::Untouched);
    assert_eq!(
        states(&returned),
        [restored, restored, restored, restored, untouched]
    );
    assert!(!game.folder().exists());
    assert_eq!(game.view().disk, GodotUiKitDisk::New);
    assert_eq!(game.shown(Ready), None);

    let first = game.deliver(&STATES);
    let (files, listing) = (game.files(), game.manifest());
    game.correct(Waiting);
    let started = game.start(&[Waiting]);
    game.advance(&started);
    // The file is there, but the crash came before its record.
    let record = records.join(format!("{}.json", started.delivery_id));
    let written = fs::read(&record).unwrap();
    game.advance(&started);
    fs::write(&record, written).unwrap();
    game.reopen();
    assert_eq!(now(&game), [Now::After, Now::After]);
    let view = game.view();
    assert_eq!(piece(&view, Waiting).on_disk, Some(OnDisk::Same));
    assert_eq!(view.manifest.on_disk, Some(OnDisk::Same));
    game.put_back(&started);
    let bytes =
        |files: &Files| -> Vec<_> { files.values().map(|(bytes, _)| bytes.clone()).collect() };
    assert_eq!(bytes(&game.files()), bytes(&files));
    let view = game.view();
    let delivery_id = first.delivery_id;
    assert_eq!(view.disk, GodotUiKitDisk::Delivered { delivery_id });
    assert_eq!(
        piece(&view, Waiting).delivered.as_ref(),
        first.pictures.iter().find(|row| row.piece == Waiting)
    );

    // Finishing it lists the new picture; the listing before it is replaced.
    let started = game.start(&[Waiting]);
    game.advance(&started);
    game.reopen();
    assert_eq!(game.manifest(), listing);
    let finished = game.advance(&started);
    assert_eq!(finished.status, Status::Delivered);
    assert_ne!(
        game.manifest()["pictures"]["waiting"],
        listing["pictures"]["waiting"]
    );
}

#[test]
fn edits_in_the_godot_project_are_told_and_left_alone() {
    let mut game = Game::with(&STATES);
    let first = game.deliver(&STATES);
    fs::write(game.path("ui_ready.png"), "painted over").unwrap();
    fs::remove_file(game.path("ui_unavailable.png")).unwrap();
    let files = game.files();
    let view = game.view();
    let delivery_id = first.delivery_id;
    assert_eq!(view.disk, GodotUiKitDisk::Edited { delivery_id });
    let ready = piece(&view, Ready);
    assert_eq!(ready.on_disk, Some(OnDisk::Edited));
    assert_eq!((ready.before, ready.due), (Before::Edited, true));
    let unavailable = piece(&view, Unavailable);
    assert_eq!(unavailable.on_disk, Some(OnDisk::Missing));
    assert_eq!(
        (unavailable.before, unavailable.due),
        (Before::Nothing, true)
    );
    assert_eq!(view.manifest.on_disk, Some(OnDisk::Same));

    // No file but the one the manifest lists is opened.
    assert_eq!(game.shown(Ready), None);
    assert_eq!(game.shown(Unavailable), None);
    assert_eq!(game.shown(Panel), None);
    assert_eq!(game.shown(Waiting), Some(game.path("ui_waiting.png")));

    game.correct(Waiting);
    game.deliver(&[Waiting]);
    assert_eq!(
        touched(&files, &game.files()),
        ["ui_manifest.json", "ui_waiting.png"]
    );
    assert_eq!(piece(&game.view(), Ready).on_disk, Some(OnDisk::Edited));
    assert_eq!(game.manifest()["pictures"].as_object().unwrap().len(), 3);

    // The user chose to replace this edit. Going back brings it back.
    let started = game.start(&[Ready]);
    assert_eq!(started.files[0].before, Before::Edited);
    game.advance(&started);
    assert_eq!(
        fs::read(game.path("ui_ready.png")).unwrap(),
        game.approved_bytes(Ready)
    );
    game.put_back(&started);
    let edited = fs::read(game.path("ui_ready.png")).unwrap();
    assert_eq!(edited, b"painted over");

    // An edit after the start stops the delivery instead.
    let started = game.start(&[Ready]);
    fs::write(game.path("ui_manifest.json"), "{}").unwrap();
    let failure = game.advance(&started).failure;
    assert_eq!(failure, Some(GodotFileFailure::FilesChanged.into()));
    assert_eq!(now(&game), [Now::Before, Now::Other]);
    assert_eq!(states(&game.put_back(&started))[1], State::Left);
    let view = game.view();
    assert_eq!(view.manifest.on_disk, Some(OnDisk::Edited));
    assert_eq!(view.manifest.text.as_deref(), Some("{}"));
}

#[test]
fn a_start_needs_the_files_and_approvals_the_user_saw() {
    let mut game = Game::with(&[Ready, Waiting]);
    let changed = || Err(GodotFileFailure::DeliveryChanged.into());
    let view = game.view();
    game.correct(Waiting);
    assert_eq!(game.start_seen(&view, &[Ready]), changed());
    let view = game.view();
    let open = game.start_seen(&view, &[Ready]).unwrap();
    assert_eq!(game.start_seen(&game.view(), &[Ready]), changed());
    game.finish(&open);
    assert_eq!(game.start_seen(&view, &[Ready]), changed());
    let view = game.view();
    fs::write(game.path("ui_ready.png"), "painted over").unwrap();
    assert_eq!(game.start_seen(&view, &[Waiting]), changed());
    let ready = fs::read(game.path("ui_ready.png")).unwrap();
    assert_eq!(ready, b"painted over");
}

#[test]
fn foreign_folders_and_files_are_never_taken_over() {
    // Even an empty folder of that name is not the kit's.
    let game = Game::with(&[Ready]);
    fs::create_dir_all(game.folder()).unwrap();
    fs::write(game.path("mine.txt"), "mine").unwrap();
    let short = &game.kit.simple().to_string()[..8];
    let distinct = format!("brass_ui_{short}");
    let delivered = game.deliver(&[Ready]);
    let res_folder = format!("res://gameartcraft/{distinct}");
    assert_eq!(delivered.res_folder, res_folder);
    assert_eq!(delivered.pictures[0].res_path, res_folder + "/ui_ready.png");
    assert_eq!(game.files().len(), 1);

    let game = Game::with(&[Ready]);
    let short = &game.kit.simple().to_string()[..8];
    let distinct = game.folder().with_file_name(format!("brass_ui_{short}"));
    fs::create_dir_all(game.folder()).unwrap();
    fs::create_dir_all(&distinct).unwrap();
    fs::write(distinct.join("ui_panel.png"), "mine").unwrap();
    let occupied = Err(GodotFileFailure::FileOccupied.into());
    assert_eq!(game.godot().ui_kit(game.kit), occupied);
    assert_eq!(files_in(&distinct).len(), 1);

    // What Godot leaves in the folder of a returned delivery is no reason for
    // another one.
    let game = Game::with(&[Ready]);
    let started = game.start(&[Ready]);
    game.advance(&started);
    fs::write(game.path("ui_ready.png.import"), "[remap]").unwrap();
    game.put_back(&started);
    assert_eq!(game.files().len(), 1);
    assert_eq!(game.view().folder.name, "brass_ui");
}

#[test]
fn a_kit_keeps_its_folder_and_never_shares_it() {
    let mut game = Game::with(&[Ready]);
    let first = game.kit;
    let started = game.start(&[Ready]);

    // Another kit of the same name, while the folder is not even there.
    game.kit = Uuid::new_v4();
    game.approve(Ready);
    let short = &game.kit.simple().to_string()[..8];
    let distinct = format!("brass_ui_{short}");
    assert_eq!(game.view().folder.name, distinct);
    game.deliver(&[Ready]);
    let theirs = files_in(&game.folder().with_file_name(&distinct));
    assert_eq!(theirs.len(), 3);
    let second = game.kit;
    game.kit = first;
    game.finish(&started);
    assert_eq!(game.files().len(), 3);

    // The panel leads the kit, so its request renames it.
    let files = game.files();
    game.name = "Copper UI";
    game.approve(Panel);
    let view = game.view();
    assert_eq!(view.name, "Copper UI");
    assert_eq!(view.folder.name, "brass_ui");
    let renamed = game.deliver(&[Panel]);
    assert_eq!(renamed.res_folder, "res://gameartcraft/brass_ui");
    assert_eq!(game.manifest()["name"], "Copper UI");
    assert_eq!(
        touched(&files, &game.files()),
        ["ui_manifest.json", "ui_panel.png"]
    );
    assert_eq!(
        files_in(&game.folder().with_file_name(&distinct)),
        theirs,
        "the other kit is untouched"
    );
    game.kit = second;
    assert!(matches!(game.view().disk, GodotUiKitDisk::Delivered { .. }));

    // A name without a letter that a path can hold, and one Windows reserves.
    for name in ["走る", "Con"] {
        let mut game = Game::new();
        game.name = name;
        game.approve(Frame);
        assert_eq!(game.view().folder.name, "ui_kit");
    }
}

#[test]
fn ui_kit_contract_matches_the_shared_examples() {
    fn round_trip<T: Serialize + DeserializeOwned>(examples: &Value) {
        for example in examples.as_array().unwrap() {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/godot-ui-kit.json"
    ))
    .unwrap();
    round_trip::<GodotUiKitInput>(&examples["inputs"]);
    round_trip::<StartGodotUiKitInput>(&examples["startInputs"]);
    round_trip::<GodotUiKitFileInput>(&examples["fileInputs"]);
    round_trip::<GodotUiKitView>(&examples["views"]);
    round_trip::<GodotUiKitDelivery>(&examples["deliveries"]);
    round_trip::<GodotUiKitError>(&examples["errors"]);
}

const THEME: &str = "brass_ui.tres";
const MARGINS: NineSliceSettings = NineSliceSettings {
    left: 3,
    top: 5,
    right: 7,
    bottom: 9,
    across: NineSliceFill::TileFit,
    down: NineSliceFill::Tile,
    centre: NineSliceCentre::Empty,
};

#[test]
fn theme_delivery_keeps_the_other_pictures_when_waiting_changes() {
    let mut game = Game::with(&[Panel, Frame, Ready, Waiting, Unavailable]);
    game.save_margins(&[Panel, Ready, Unavailable], MARGINS);
    let initial = game.deliver(&[Panel, Frame, Ready, Waiting, Unavailable]);
    assert_eq!(initial.files.len(), 7);
    assert_eq!(initial.files[5].name, THEME);
    assert_eq!(initial.files[6].name, "ui_manifest.json");
    assert_eq!(game.view().theme.on_disk, Some(OnDisk::Same));
    let text = fs::read_to_string(game.path(THEME)).unwrap();
    for expected in [
        "Panel/styles/panel",
        "PanelContainer/styles/panel",
        "Button/styles/normal",
        "Button/styles/hover",
        "Button/styles/pressed",
        "Button/styles/disabled",
        "texture_margin_left = 3.0",
        "texture_margin_top = 5.0",
        "texture_margin_right = 7.0",
        "texture_margin_bottom = 9.0",
        "axis_stretch_horizontal = 2",
        "axis_stretch_vertical = 1",
        "draw_center = false",
    ] {
        assert!(text.contains(expected), "{expected}");
    }
    assert!(!text.contains("ui_waiting.png"));
    let before = game.files();
    game.save_margins(&[Panel], NineSliceSettings { left: 4, ..MARGINS });
    game.correct(Waiting);
    let waiting = game.deliver(&[Waiting]);
    assert!(piece(&game.view(), Panel).due);
    assert_eq!(waiting.files.len(), 2);
    assert_eq!(
        touched(&before, &game.files()),
        ["ui_manifest.json", "ui_waiting.png"]
    );
    for picture in initial
        .pictures
        .iter()
        .filter(|picture| picture.piece != Waiting)
    {
        assert!(waiting.pictures.contains(picture));
    }
}

#[test]
fn saving_margins_makes_only_that_piece_due_and_the_next_revision_keeps_them() {
    let mut game = Game::with(&[Ready, Waiting]);
    game.deliver(&[Ready, Waiting]);
    assert!(game.path(THEME).exists());
    let seen = game.view();
    game.save_margins(&[Ready], MARGINS);
    assert_eq!(
        game.start_seen(&seen, &[Ready]),
        Err(GodotFileFailure::DeliveryChanged.into())
    );
    let view = game.view();
    assert!(piece(&view, Ready).due);
    assert!(piece(&view, Ready).restyles);
    assert!(!piece(&view, Waiting).due);
    assert_eq!(game.deliver(&[Ready]).files.len(), 3);
    assert!(!piece(&game.view(), Ready).restyles);
    let before = game.files();
    game.correct(Ready);
    let view = game.view();
    let margins = piece(&view, Ready).margins.unwrap();
    assert_eq!(margins.settings, MARGINS);
    assert!(!margins.saved);
    assert_eq!(game.deliver(&[Ready]).files.len(), 2);
    assert_eq!(game.files()[THEME], before[THEME]);
}

#[test]
fn a_button_too_small_for_the_old_margins_keeps_its_slot() {
    let mut game = Game::with(&[Panel, Ready]);
    game.save_margins(&[Panel], MARGINS);
    game.save_margins(
        &[Ready],
        NineSliceSettings {
            left: 23,
            right: 23,
            ..MARGINS
        },
    );
    game.deliver(&[Panel, Ready]);
    let previous = &game.approved[&(game.kit, Ready)];
    let smaller = RgbaImage::from_pixel(40, 48, Rgba([34, 61, 32, 255]));
    fs::write(game.temp.path().join("image.png"), png(&smaller)).unwrap();
    let examples: Value = serde_json::from_str(REQUEST).unwrap();
    let mut request = examples["panel"].clone();
    request.as_object_mut().unwrap().remove("uiKit");
    request["projectId"] = json!(game.project_id);
    request["requestId"] = json!(Uuid::new_v4());
    request["editRevisionId"] = json!(previous.revision_id);
    request["settings"]["targetSize"]["width"] = json!(40);
    let smaller = game.submit(request);
    let parent = RevisionReference {
        asset_id: previous.asset_id,
        revision_id: previous.revision_id,
        source_id: previous.revision.source_id,
        sha256: previous.revision.sha256.clone(),
    };
    game.approve_result(Ready, smaller, Some(parent));
    let view = game.view();
    let margins = piece(&view, Ready).margins.unwrap();
    assert_eq!([margins.settings.left, margins.settings.right], [0, 0]);
    assert!(piece(&view, Ready).restyles);
    let delivery = game.deliver(&[Ready]);
    assert_eq!(delivery.files.len(), 3);
    assert_eq!(
        piece(&game.view(), Ready)
            .delivered
            .as_ref()
            .unwrap()
            .margins,
        Some(margins.settings)
    );
    let text = fs::read_to_string(game.path(THEME)).unwrap();
    assert!(text.contains("Panel/styles/panel"));
    assert!(text.contains("Button/styles/normal"));
    assert!(!piece(&game.view(), Ready).restyles);
}

/// The identity in the first line of the Theme.
fn header_uid(game: &Game) -> String {
    let text = fs::read_to_string(game.path(THEME)).unwrap();
    let (_, rest) = text.lines().next().unwrap().split_once("uid=\"").unwrap();
    rest.split_once('"').unwrap().0.to_owned()
}

/// Godot's Quick Load leaves out a resource without an identity.
#[test]
fn a_new_theme_has_an_identity_of_its_own_that_later_deliveries_keep() {
    let game = Game::with(&[Ready, Waiting]);
    game.save_margins(&[Ready], MARGINS);
    game.deliver(&[Ready, Waiting]);
    let uid = header_uid(&game);
    let id = uid.strip_prefix("uid://").unwrap();
    // Godot reads no other characters, and at most 63 bits.
    assert!(
        id.bytes()
            .all(|byte| matches!(byte, b'a'..=b'y' | b'0'..=b'8'))
    );
    assert!((1..=13).contains(&id.len()));

    game.save_margins(&[Ready], NineSliceSettings { left: 4, ..MARGINS });
    game.deliver(&[Ready]);
    assert_eq!(header_uid(&game), uid);

    let other = Game::with(&[Ready]);
    other.save_margins(&[Ready], MARGINS);
    other.deliver(&[Ready]);
    assert_ne!(header_uid(&other), uid);
}

#[test]
fn a_godot_resave_counts_as_ours_and_a_lost_or_damaged_theme_keeps_its_uid() {
    let mut game = Game::with(&[Ready, Waiting]);
    game.save_margins(&[Ready], MARGINS);
    game.deliver(&[Ready, Waiting]);
    let path = game.path(THEME);
    let resaved = fs::read_to_string(&path)
        .unwrap()
        .replace(&header_uid(&game), "uid://btheme123")
        .replace("\"2\"", "\"1_godot\"")
        .replace("2_style", "StyleBoxTexture_godot");
    fs::write(&path, &resaved).unwrap();
    let view = game.view();
    assert_eq!(view.theme.on_disk, Some(OnDisk::Same));
    assert_eq!(view.theme.before, Before::Delivered);
    assert!(!piece(&view, Ready).restyles);

    let additions = resaved.replace(
        "draw_center = false",
        "draw_center = false\ncontent_margin_left = 12.0",
    ) + "Label/font_sizes/font_size = 24\n";
    fs::write(&path, &additions).unwrap();
    let view = game.view();
    assert_eq!(view.theme.on_disk, Some(OnDisk::Same));
    assert_eq!(view.theme.before, Before::Edited);
    assert_eq!(
        game.start_seen(&game.view(), &[Waiting])
            .unwrap()
            .files
            .len(),
        2
    );
    let open = game.view().deliveries.remove(0);
    game.finish(&open);
    assert_eq!(fs::read_to_string(&path).unwrap(), additions);

    game.correct(Waiting);
    game.save_margins(&[Ready], NineSliceSettings { left: 4, ..MARGINS });
    let repair = game.start(&[Ready]);
    assert_eq!(repair.files[1].before, Before::Edited);
    game.advance(&repair);
    game.advance(&repair);
    assert!(
        fs::read_to_string(&path)
            .unwrap()
            .contains("uid=\"uid://btheme123\"")
    );
    assert_eq!(game.put_back(&repair).status, Status::Returned);
    assert_eq!(fs::read_to_string(&path).unwrap(), additions);
    game.deliver(&[Ready]);

    // A later Waiting receipt has no .tres of its own to recover the uid from.
    game.deliver(&[Waiting]);
    fs::remove_file(&path).unwrap();
    let view = game.view();
    assert_eq!(view.theme.on_disk, Some(OnDisk::Missing));
    assert!(!piece(&view, Ready).due);
    assert!(piece(&view, Ready).restyles);
    game.deliver(&[Ready]);
    assert!(
        fs::read_to_string(&path)
            .unwrap()
            .contains("uid=\"uid://btheme123\"")
    );

    fs::write(&path, "damaged Theme").unwrap();
    let view = game.view();
    assert_eq!(view.theme.on_disk, Some(OnDisk::Edited));
    assert!(!piece(&view, Ready).due);
    assert!(piece(&view, Ready).restyles);
    assert_eq!(game.deliver(&[Ready]).files[1].before, Before::Edited);
    assert_eq!(game.view().theme.on_disk, Some(OnDisk::Same));
    assert!(
        fs::read_to_string(&path)
            .unwrap()
            .contains("uid=\"uid://btheme123\"")
    );
}

#[test]
fn a_new_ready_style_leaves_the_rest_of_the_theme_to_the_user() {
    let game = Game::with(&[Ready, Waiting, UiKitPiece::Unavailable]);
    game.save_margins(&[Ready, UiKitPiece::Unavailable], MARGINS);
    game.deliver(&[Ready, Waiting, UiKitPiece::Unavailable]);
    let path = game.path(THEME);
    let delivered = fs::read_to_string(&path).unwrap();
    let additions =
        "Label/font_sizes/font_size = 24\nLabel/colors/font_color = Color(1, 0.5, 0, 1)\n";
    fs::write(&path, format!("{delivered}{additions}")).unwrap();
    assert_eq!(game.view().theme.before, Before::Delivered);

    let own = format!("{delivered}{additions}")
        .replace(
            "\n\n[resource]",
            "\n\n[sub_resource type=\"StyleBoxFlat\" id=\"mine\"]\nbg_color = Color(0, 0, 0, 1)\n\n[resource]",
        )
        .lines()
        .map(|line| {
            if line.starts_with("Button/styles/disabled") {
                "Button/styles/disabled = SubResource(\"mine\")\n".to_owned()
            } else {
                format!("{line}\n")
            }
        })
        .collect::<String>();
    fs::write(&path, &own).unwrap();
    game.save_margins(&[Ready], NineSliceSettings { left: 4, ..MARGINS });
    let delivery = game.deliver(&[Ready]);
    assert_eq!(delivery.files[1].before, Before::Edited);
    let text = fs::read_to_string(&path).unwrap();
    assert!(text.contains(additions));
    assert!(text.contains("Button/styles/disabled = SubResource(\"mine\")"));
    assert!(text.contains("bg_color = Color(0, 0, 0, 1)"));
    assert!(text.contains("texture_margin_left = 4.0"));
    assert_eq!(text.matches("Button/styles/normal").count(), 1);
    assert_eq!(text.matches("ui_ready.png").count(), 1);
    assert!(!piece(&game.view(), Ready).restyles);

    game.save_margins(&[Ready], NineSliceSettings { left: 5, ..MARGINS });
    game.deliver(&[Ready]);
    let again = fs::read_to_string(&path).unwrap();
    assert_eq!(
        again,
        text.replace("texture_margin_left = 4.0", "texture_margin_left = 5.0")
    );
}

#[test]
fn a_theme_rearranged_by_hand_is_still_updated_in_place() {
    let game = Game::with(&[Ready, UiKitPiece::Unavailable]);
    game.save_margins(&[Ready, UiKitPiece::Unavailable], MARGINS);
    game.deliver(&[Ready, UiKitPiece::Unavailable]);
    let path = game.path(THEME);
    let with_uid = fs::read_to_string(&path)
        .unwrap()
        .replace(&header_uid(&game), "uid://btheme123");
    fs::write(&path, &with_uid).unwrap();
    game.save_margins(&[Ready], NineSliceSettings { left: 4, ..MARGINS });
    game.deliver(&[Ready]);

    let by_hand = fs::read_to_string(&path)
        .unwrap()
        .replace(" uid=\"uid://btheme123\"", "")
        .replace("\nButton/styles/hover", " Button/styles/hover")
        .replace("Button/styles/pressed", "\"Button/styles/pressed\"")
        .replace("[sub_resource", "; mine\n[sub_resource");
    fs::write(&path, by_hand.trim_end()).unwrap();
    assert_eq!(game.view().theme.on_disk, Some(OnDisk::Edited));
    let repaired = game.deliver(&[Ready]);
    assert!(repaired.files.iter().any(|file| file.name == THEME));
    assert_eq!(
        fs::read_to_string(&path).unwrap().trim_end(),
        by_hand
            .trim_end()
            .replacen("format=3]", "format=3 uid=\"uid://btheme123\"]", 1)
    );
    game.save_margins(&[Ready], NineSliceSettings { left: 5, ..MARGINS });
    game.deliver(&[Ready]);
    let text = fs::read_to_string(&path).unwrap();
    assert!(text.contains("uid=\"uid://btheme123\"]"));
    assert_eq!(text.matches("; mine").count(), 2);
    for slot in ["normal", "hover", "pressed", "disabled"] {
        assert_eq!(text.matches(&format!("Button/styles/{slot}")).count(), 1);
    }
    let view = game.view();
    assert_eq!(view.theme.on_disk, Some(OnDisk::Same));
    assert!(!piece(&view, Ready).restyles);
}

#[test]
fn an_own_style_in_a_slot_we_never_filled_counts_as_edited() {
    let game = Game::with(&[Ready, UiKitPiece::Unavailable]);
    game.save_margins(&[UiKitPiece::Unavailable], MARGINS);
    game.deliver(&[Ready, UiKitPiece::Unavailable]);
    let path = game.path(THEME);
    let own = fs::read_to_string(&path).unwrap() + "Button/styles/normal = null\n";
    fs::write(&path, own).unwrap();
    game.save_margins(&[Ready], MARGINS);
    assert_eq!(game.view().theme.before, Before::Edited);
}

#[test]
fn an_interrupted_theme_delivery_can_finish_or_restore_the_prior_files() {
    let mut game = Game::with(&[Ready]);
    game.save_margins(&[Ready], MARGINS);
    game.deliver(&[Ready]);
    let before = game.files();
    game.correct(Ready);
    game.save_margins(&[Ready], NineSliceSettings { left: 4, ..MARGINS });
    let started = game.start(&[Ready]);
    game.advance(&started);
    let records = game.project_folder().join("godot-ui-kits");
    let record = records.join(format!("{}.json", started.delivery_id));
    let after_png = fs::read(&record).unwrap();
    game.advance(&started);
    fs::write(&record, after_png).unwrap();
    game.reopen();
    assert_eq!(now(&game), [Now::After, Now::After, Now::Before]);
    assert_eq!(game.view().theme.on_disk, Some(OnDisk::Same));
    assert_eq!(game.put_back(&started).status, Status::Returned);
    for (name, (bytes, _)) in &before {
        assert_eq!(fs::read(game.path(name)).unwrap(), *bytes);
    }
    let started = game.start(&[Ready]);
    game.advance(&started);
    game.reopen();
    assert_eq!(now(&game), [Now::After, Now::Before, Now::Before]);
    assert_eq!(game.advance(&started).status, Status::Open);
    assert_eq!(game.advance(&started).status, Status::Delivered);
    assert_eq!(game.view().theme.on_disk, Some(OnDisk::Same));
}

#[test]
fn a_legacy_receipt_loads_and_an_unowned_theme_path_is_reported() {
    let mut game = Game::with(&[Ready]);
    let first = game.deliver(&[Ready]);
    let record = game
        .project_folder()
        .join("godot-ui-kits")
        .join(format!("{}.json", first.delivery_id));
    let mut old: Value = serde_json::from_slice(&fs::read(&record).unwrap()).unwrap();
    old["delivery"]["pictures"][0]
        .as_object_mut()
        .unwrap()
        .remove("margins");
    old["delivery"]["files"].as_array_mut().unwrap().remove(1);
    old["files"].as_array_mut().unwrap().remove(1);
    fs::remove_file(game.path(THEME)).unwrap();
    fs::write(&record, serde_json::to_vec(&old).unwrap()).unwrap();
    game.reopen();
    assert_eq!(
        piece(&game.view(), Ready)
            .delivered
            .as_ref()
            .unwrap()
            .margins,
        None
    );
    let seen = game.view();
    fs::write(game.path(THEME), "a foreign resource").unwrap();
    assert_eq!(
        game.start_seen(&seen, &[Ready]),
        Err(GodotFileFailure::DeliveryChanged.into())
    );
    assert_eq!(game.view().theme.before, Before::Edited);
    let started = game.start(&[Ready]);
    assert_eq!(started.files[1].before, Before::Edited);
    game.advance(&started);
    game.advance(&started);
    game.put_back(&started);
    assert_eq!(
        fs::read_to_string(game.path(THEME)).unwrap(),
        "a foreign resource"
    );
}

#[test]
fn a_damaged_margin_note_does_not_stop_the_picture() {
    let game = Game::with(&[Ready]);
    game.save_margins(&[Ready], MARGINS);
    let revision = game.approved[&(game.kit, Ready)].revision_id;
    let note = game
        .project_folder()
        .join("nine-slice")
        .join(format!("{revision}.json"));
    fs::write(note, "damaged").unwrap();
    let margins = piece(&game.view(), Ready).margins.unwrap();
    assert!(!margins.saved);
    assert_eq!([margins.settings.left, margins.settings.top], [0, 0]);
    assert_eq!(game.deliver(&[Ready]).files.len(), 3);
    assert!(
        fs::read_to_string(game.path(THEME))
            .unwrap()
            .contains("Button/styles/normal")
    );
}
