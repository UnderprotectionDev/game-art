//! Clip deliveries to a Godot project at the core seam: the files a user finds
//! there, and what happens to them when a step fails or someone else writes.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    animations::{
        ClipPlays, ClipPreset,
        clip_editor::{ApproveAs, ClipAction, ClipTarget, Point},
    },
    exports::{
        self, GodotCheckResult, GodotCheckResults, GodotClipDelivery, GodotClipDisk,
        GodotClipEditedTiming, GodotClipError, GodotClipFailure, GodotClipFileBefore,
        GodotClipFileOnDisk, GodotClipFileState, GodotClipFrame, GodotClipInput, GodotClipOpenFile,
        GodotClipScenes, GodotClipStatus, GodotClipTiming, GodotClipView, GodotDeliveryInput,
        GodotExports, GodotFolder, GodotTargetCheck, GodotTargetError, GodotTargetInspection,
        GodotWorkingFiles, InspectGodotTargetInput, RecordGodotCheckInput, SaveGodotTargetInput,
        StartGodotClipInput,
    },
    library::{Library, RenameAssetInput},
};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

mod support;
use support::*;

const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");
const RAISED: ClipAction = ClipAction::SetRootOffset {
    frame: 2,
    root_offset: 45,
};

type Files = BTreeMap<String, Vec<u8>>;

struct Game {
    studio: Studio,
    root: PathBuf,
}

/// One approved Revision of a clip.
#[derive(Clone, Copy)]
struct Walk {
    asset_id: Uuid,
    revision_id: Uuid,
}

impl Walk {
    fn target(self) -> ClipTarget {
        ClipTarget::Asset {
            asset_id: self.asset_id,
        }
    }
}

fn duration(frame: u32, duration_ms: u32) -> ClipAction {
    ClipAction::SetDuration { frame, duration_ms }
}

impl Game {
    fn new() -> Self {
        let studio = Studio::new();
        let root = studio.root.path().canonicalize().unwrap().join("game");
        fs::create_dir(&root).unwrap();
        fs::write(root.join("project.godot"), GODOT_PROJECT).unwrap();
        let game = Self { studio, root };
        game.godot().save_target(&game.root).unwrap();
        game
    }

    fn godot(&self) -> GodotExports {
        exports::prepare_godot(&self.studio.projects, self.studio.project_id).unwrap()
    }

    fn folder(&self) -> PathBuf {
        self.root.join("gameartcraft")
    }

    fn walk_as(&self, name: &str, actions: &[ClipAction]) -> Walk {
        let clip = self.studio.clip(ClipPreset::Walk, 4, STILL);
        for action in actions {
            self.studio.edit(clip, *action);
        }
        let approved = self.studio.approve(
            &self.studio.open(clip),
            ApproveAs::Asset { name: name.into() },
        );
        let ClipTarget::Asset { asset_id } = approved.target else {
            panic!("an approved clip is an Asset")
        };
        Walk {
            asset_id,
            revision_id: approved.base.revision.unwrap().revision_id,
        }
    }

    /// Frame 1 stands twice as long as its neighbours and frame 3 is hidden.
    /// Frames 2 and 4 stand elsewhere in their cells.
    fn walk(&self) -> Walk {
        let pivot = |frame, x| ClipAction::SetPivot {
            frame,
            pivot: Point { x, y: 54 },
        };
        let lifted = ClipAction::SetRootOffset {
            frame: 4,
            root_offset: 3,
        };
        let hidden = ClipAction::SetHidden {
            frame: 3,
            hidden: true,
        };
        self.walk_as(
            "Walk",
            &[duration(1, 160), hidden, pivot(2, 38), pivot(4, 28), lifted],
        )
    }

    fn correct(&self, walk: Walk, actions: &[ClipAction]) -> Walk {
        for action in actions {
            self.studio.edit(walk.target(), *action);
        }
        let document = self.studio.open(walk.target());
        let approved = self.studio.approve(&document, ApproveAs::Revision);
        Walk {
            revision_id: approved.base.revision.unwrap().revision_id,
            ..walk
        }
    }

    fn view(&self, walk: Walk) -> GodotClipView {
        self.godot().clip(walk.asset_id, walk.revision_id).unwrap()
    }

    fn try_start(
        &self,
        walk: Walk,
        replaces: Option<Uuid>,
        timing: GodotClipTiming,
    ) -> Result<GodotClipDelivery, GodotClipError> {
        self.start_seen(&self.view(walk).seen, walk, replaces, timing)
    }

    fn start_seen(
        &self,
        seen: &str,
        walk: Walk,
        replaces: Option<Uuid>,
        timing: GodotClipTiming,
    ) -> Result<GodotClipDelivery, GodotClipError> {
        self.godot().start_clip(&StartGodotClipInput {
            project_id: self.studio.project_id,
            asset_id: walk.asset_id,
            revision_id: walk.revision_id,
            replaces,
            seen: seen.into(),
            timing,
        })
    }

    fn start(&self, walk: Walk, replaces: Option<&GodotClipDelivery>) -> GodotClipDelivery {
        let replaces = replaces.map(|delivery| delivery.delivery_id);
        self.try_start(walk, replaces, GodotClipTiming::Clip)
            .unwrap()
    }

    fn advance(&self, delivery: &GodotClipDelivery) -> GodotClipDelivery {
        self.godot().advance_clip(delivery.delivery_id).unwrap()
    }

    fn put_back(&self, delivery: &GodotClipDelivery) -> Result<GodotClipDelivery, GodotClipError> {
        self.godot().return_clip(delivery.delivery_id)
    }

    fn finish(&self, delivery: &GodotClipDelivery) -> GodotClipDelivery {
        self.advance(delivery);
        let delivered = self.advance(delivery);
        assert_eq!(delivered.status, GodotClipStatus::Delivered);
        assert_eq!(states(&delivered), [GodotClipFileState::Written; 2]);
        assert_eq!(delivered.failure, None);
        delivered
    }

    fn deliver(&self, walk: Walk, replaces: Option<&GodotClipDelivery>) -> GodotClipDelivery {
        self.finish(&self.start(walk, replaces))
    }

    fn files(&self) -> Files {
        files_in(&self.folder())
    }

    fn tres(&self) -> String {
        fs::read_to_string(self.folder().join("walk.tres")).unwrap()
    }

    fn edit_tres(&self, edit: impl Fn(&str) -> String) {
        let edited = edit(&self.tres());
        assert_ne!(edited, self.tres());
        fs::write(self.folder().join("walk.tres"), edited).unwrap();
    }

    fn record(&self, delivery: &GodotClipDelivery) -> PathBuf {
        self.studio
            .folder()
            .join(format!("godot-clips/{}.json", delivery.delivery_id))
    }

    /// Runs a step whose last record never reached the disk.
    fn crash_after<T>(&self, delivery: &GodotClipDelivery, step: impl FnOnce() -> T) {
        let record = fs::read(self.record(delivery)).unwrap();
        step();
        fs::write(self.record(delivery), record).unwrap();
    }

    fn staging(&self, delivery: &GodotClipDelivery) -> PathBuf {
        self.folder()
            .join(format!(".gac-export-{}.tmp", delivery.delivery_id))
    }

    /// Whether the Project folder keeps a file with these bytes.
    fn keeps(&self, bytes: &[u8]) -> bool {
        files_in(&self.studio.folder().join("godot-clips/files"))
            .values()
            .any(|kept| kept == bytes)
    }
}

fn files_in(folder: &Path) -> Files {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .map(|entry| {
            let entry = entry.unwrap();
            let name = entry.file_name().into_string().unwrap();
            (name, fs::read(entry.path()).unwrap_or_default())
        })
        .collect()
}

fn states(delivery: &GodotClipDelivery) -> [GodotClipFileState; 2] {
    [delivery.picture.state, delivery.animation.state]
}

fn before(delivery: &GodotClipDelivery) -> [GodotClipFileBefore; 2] {
    [delivery.picture.before, delivery.animation.before]
}

/// The disk of a delivery whose files are still as we wrote them.
fn delivered_disk(delivery_id: Uuid) -> GodotClipDisk {
    GodotClipDisk::Delivered {
        delivery_id,
        timing: None,
    }
}

fn open_disk(
    delivery: &GodotClipDelivery,
    [picture, animation]: [GodotClipOpenFile; 2],
) -> GodotClipDisk {
    GodotClipDisk::Open {
        delivery_id: delivery.delivery_id,
        picture,
        animation,
    }
}

fn found(names: &[&str]) -> GodotClipScenes {
    GodotClipScenes {
        names: names.iter().map(|name| (*name).to_owned()).collect(),
        complete: true,
    }
}

fn frames(frames: &[(u32, u32)]) -> Vec<GodotClipFrame> {
    frames
        .iter()
        .map(|&(id, duration_ms)| GodotClipFrame { id, duration_ms })
        .collect()
}

/// The numbers in the brackets of every line that starts with `name`.
fn numbers(tres: &str, name: &str) -> Vec<Vec<i32>> {
    tres.lines()
        .filter(|line| line.starts_with(name))
        .map(|line| {
            let (_, list) = line.split_once('(').unwrap();
            list.trim_end_matches(')')
                .split(", ")
                .map(|number| number.parse().unwrap())
                .collect()
        })
        .collect()
}

/// Milliseconds of each frame, the way Godot plays them.
fn played_ms(tres: &str) -> Vec<f64> {
    let values = |name: &str| -> Vec<f64> {
        tres.lines()
            .filter_map(|line| line.strip_prefix(name))
            .map(|value| value.trim_end_matches(',').parse().unwrap())
            .collect()
    };
    let speed = values("\"speed\": ")[0];
    values("\"duration\": ")
        .into_iter()
        .map(|duration| duration / speed * 1000.0)
        .collect()
}

#[test]
fn a_walk_arrives_as_its_sheet_and_the_exact_sprite_frames() {
    let game = Game::new();
    let walk = game.walk();
    let view = game.view(walk);
    assert_eq!(view.name, "Walk");
    assert_eq!(view.picture.res_path, "res://gameartcraft/walk.png");
    assert_eq!(view.animation.res_path, "res://gameartcraft/walk.tres");
    assert_eq!(view.disk, GodotClipDisk::New);
    assert!(view.deliveries.is_empty());
    assert_eq!(view.scenes, found(&[]));
    assert_eq!(view.clip.frames, frames(&[(1, 160), (2, 80), (4, 80)]));
    assert_eq!(view.clip.hidden, [3]);
    assert_eq!((view.clip.cell.width, view.clip.cell.height), (64, 64));
    assert_eq!(view.clip.pivot, Point { x: 32, y: 54 });
    assert!(view.clip.hard_edges);

    let started = game.start(walk, None);
    assert_eq!(started.status, GodotClipStatus::Open);
    assert_eq!(states(&started), [GodotClipFileState::Waiting; 2]);
    assert!(!game.folder().exists(), "starting writes nothing to Godot");
    let picture = game.advance(&started);
    assert_eq!(picture.status, GodotClipStatus::Open);
    assert_eq!(
        states(&picture),
        [GodotClipFileState::Written, GodotClipFileState::Waiting]
    );
    assert_eq!(game.files().into_keys().collect::<Vec<_>>(), ["walk.png"]);
    let delivered = game.advance(&started);
    assert_eq!(delivered.status, GodotClipStatus::Delivered);

    let (_, sheet) = game.studio.sprite_sheet(walk.target(), None).unwrap();
    assert_eq!(game.files()["walk.png"], sheet);
    assert_eq!(
        game.tres(),
        r#"[gd_resource type="SpriteFrames" format=3]

[ext_resource type="Texture2D" path="res://gameartcraft/walk.png" id="1"]

[sub_resource type="AtlasTexture" id="frame_1"]
atlas = ExtResource("1")
region = Rect2(26, 30, 12, 24)
margin = Rect2(26, 30, 52, 40)

[sub_resource type="AtlasTexture" id="frame_2"]
atlas = ExtResource("1")
region = Rect2(84, 30, 12, 24)
margin = Rect2(20, 30, 52, 40)

[sub_resource type="AtlasTexture" id="frame_4"]
atlas = ExtResource("1")
region = Rect2(158, 27, 12, 24)
margin = Rect2(30, 27, 52, 40)

[resource]
animations = [{
"frames": [{
"duration": 2.0,
"texture": SubResource("frame_1")
}, {
"duration": 1.0,
"texture": SubResource("frame_2")
}, {
"duration": 1.0,
"texture": SubResource("frame_4")
}],
"loop": true,
"name": &"walk",
"speed": 12.5
}]
metadata/gameartcraft_pivot = Vector2(32, 54)
"#
    );
    assert_eq!(game.files().len(), 2, "no staging file stays behind");
    let view = game.view(walk);
    let delivery_id = delivered.delivery_id;
    assert_eq!(view.disk, delivered_disk(delivery_id));
    assert_eq!(view.deliveries, std::slice::from_ref(&delivered));
    assert_eq!(game.advance(&started), delivered, "advancing again is safe");
}

#[test]
fn trimmed_regions_and_margins_restore_every_cell() {
    let game = Game::new();
    let walk = game.walk_as("Walk", &[RAISED]);
    game.deliver(walk, None);
    let sheet = image::load_from_memory(&game.files()["walk.png"])
        .unwrap()
        .into_rgba8();
    let cell = game.view(walk).clip.cell;
    let (regions, margins) = (
        numbers(&game.tres(), "region"),
        numbers(&game.tres(), "margin"),
    );
    assert_eq!((regions.len(), margins.len()), (4, 4));
    for ((column, region), margin) in (0..).zip(regions).zip(margins) {
        let [x, y, width, height] = region.map_to();
        let [left, top, right, bottom] = margin.map_to();
        assert_eq!((width + right, height + bottom), (cell.width, cell.height));
        for cell_y in 0..cell.height {
            for cell_x in 0..cell.width {
                let inside =
                    (left..left + width).contains(&cell_x) && (top..top + height).contains(&cell_y);
                let shown = if inside {
                    sheet.get_pixel(x + cell_x - left, y + cell_y - top)[3]
                } else {
                    0
                };
                let packed = sheet.get_pixel(column * cell.width + cell_x, cell_y);
                assert_eq!(shown, packed[3], "{column}: {cell_x}, {cell_y}");
            }
        }
    }
}

trait Rect {
    fn map_to(self) -> [u32; 4];
}

impl Rect for Vec<i32> {
    fn map_to(self) -> [u32; 4] {
        <[i32; 4]>::try_from(self)
            .unwrap()
            .map(|value| u32::try_from(value).unwrap())
    }
}

#[test]
fn awkward_durations_come_back_as_the_same_milliseconds() {
    let game = Game::new();
    let durations = [
        duration(1, 60_000),
        duration(2, 7),
        duration(3, 33),
        duration(4, 59_999),
    ];
    let walk = game.walk_as("Walk", &durations);
    let delivery = game.deliver(walk, None);
    let played: Vec<_> = played_ms(&game.tres())
        .iter()
        .map(|ms| ms.round())
        .collect();
    assert_eq!(played, [60_000.0, 7.0, 33.0, 59_999.0]);

    // Godot keeps a duration in 32 bits and writes that value back.
    game.edit_tres(|text| {
        text.lines()
            .map(|line| match line.strip_prefix("\"duration\": ") {
                Some(value) => {
                    let single: f32 = value.trim_end_matches(',').parse().unwrap();
                    format!("\"duration\": {single:?},\n")
                }
                None => format!("{line}\n"),
            })
            .collect()
    });
    let delivery_id = delivery.delivery_id;
    assert_eq!(game.view(walk).disk, delivered_disk(delivery_id));
}

#[test]
fn a_clip_that_plays_once_does_not_loop() {
    let game = Game::new();
    let plays = ClipPlays::Once;
    game.deliver(
        game.walk_as("Walk", &[ClipAction::SetPlays { plays }]),
        None,
    );
    assert!(game.tres().contains("\"loop\": false,"));
}

/// Twice the pivot less the texture size: where a centred sprite has its feet.
fn feet_in_scene(tres: &str) -> [i32; 2] {
    let pivot = numbers(tres, "metadata/gameartcraft_pivot").remove(0);
    let sizes: Vec<_> = numbers(tres, "region")
        .into_iter()
        .zip(numbers(tres, "margin"))
        .map(|(region, margin)| [region[2] + margin[2], region[3] + margin[3]])
        .collect();
    assert!(sizes.windows(2).all(|pair| pair[0] == pair[1]));
    [0, 1].map(|axis| 2 * pivot[axis] - sizes[0][axis])
}

#[test]
fn a_redelivery_keeps_names_uid_and_feet_when_the_cell_grows_or_shrinks() {
    let sideways = ClipAction::SetPivot {
        frame: 2,
        pivot: Point { x: 2, y: 54 },
    };
    for grows in [true, false] {
        let game = Game::new();
        let small = game.walk();
        let large = game.correct(small, &[RAISED, sideways]);
        let (first, second) = if grows {
            (small, large)
        } else {
            (large, small)
        };
        assert_ne!(game.view(first).clip.cell, game.view(second).clip.cell);
        let delivery = game.deliver(first, None);
        let feet = feet_in_scene(&game.tres());
        game.edit_tres(|text| text.replace("format=3]", "format=3 uid=\"uid://c4x1knight\"]"));
        rename_knight(&game.studio, "Paladin");
        let before = game.files();
        let times = ["walk.png", "walk.tres"].map(|name| second_of(&game.folder().join(name)));

        let next = game.deliver(second, Some(&delivery));
        assert_eq!(next.replaces, Some(delivery.delivery_id));
        assert_eq!(next.picture.name, "walk.png");
        assert_ne!(game.files()["walk.png"], before["walk.png"]);
        assert!(game.tres().starts_with(
            "[gd_resource type=\"SpriteFrames\" format=3 uid=\"uid://c4x1knight\"]\n"
        ));
        assert_eq!(feet_in_scene(&game.tres()), feet, "grows: {grows}");
        for (name, time) in ["walk.png", "walk.tres"].into_iter().zip(times) {
            assert!(second_of(&game.folder().join(name)) > time, "{name}");
        }
        assert_eq!(game.view(second).deliveries, [next, delivery]);

        // The first anchor holds for every later delivery too.
        let latest = game.view(second).deliveries.remove(0);
        game.deliver(first, Some(&latest));
        assert_eq!(feet_in_scene(&game.tres()), feet);
    }
}

fn rename_knight(studio: &Studio, name: &str) {
    let knight = studio.projects.current().unwrap().generation_records[0]
        .approved_revision
        .clone()
        .unwrap();
    rename(studio, knight.asset_id, name);
}

fn rename(studio: &Studio, asset_id: Uuid, name: &str) {
    Library::new(&studio.root.path().join("library.sqlite3"))
        .rename_asset(
            &studio.projects,
            RenameAssetInput {
                project_id: studio.project_id,
                asset_id,
                name: name.into(),
            },
        )
        .unwrap();
}

fn second_of(path: &Path) -> u64 {
    let modified: SystemTime = fs::metadata(path).unwrap().modified().unwrap();
    modified.duration_since(UNIX_EPOCH).unwrap().as_secs()
}

#[test]
fn a_new_clip_is_named_after_its_character() {
    let game = Game::new();
    rename_knight(&game.studio, "Şövalye");
    let walk = game.walk_as("Koşu", &[]);
    assert_eq!(game.view(walk).picture.name, "sovalye_kosu.png");
    assert_eq!(game.view(walk).clip.animation, "kosu");
    let unnamed = game.walk_as("走る", &[]);
    assert_eq!(game.view(unnamed).clip.animation, "clip");
}

#[test]
fn a_renamed_clip_frees_a_taken_name_and_keeps_its_delivered_files() {
    let game = Game::new();
    let walk = game.walk();
    rename(&game.studio, walk.asset_id, "Patrol");
    assert_eq!(game.view(walk).picture.name, "patrol.png");
    assert_eq!(game.view(walk).clip.animation, "patrol");
    let delivery = game.deliver(walk, None);

    // A later Revision is approved under the new name, and both share the next.
    let next = game.correct(walk, &[RAISED]);
    assert_eq!(game.view(next).clip.animation, "patrol");
    rename(&game.studio, walk.asset_id, "Guard");
    assert_eq!(game.view(walk).clip.animation, "guard");
    let again = game.deliver(next, Some(&delivery));
    assert_eq!(again.picture.name, "patrol.png");
    assert_eq!(game.files().len(), 2);
}

#[test]
fn a_name_that_belongs_to_someone_else_is_never_taken() {
    for taken in ["walk.png", "walk.tres"] {
        let game = Game::new();
        let walk = game.walk();
        fs::create_dir(game.folder()).unwrap();
        fs::write(game.folder().join(taken), "theirs").unwrap();
        let short = &walk.asset_id.simple().to_string()[..8];
        let view = game.view(walk);
        assert_eq!(view.disk, GodotClipDisk::New);
        assert_eq!(view.picture.name, format!("walk_{short}.png"));
        assert_eq!(view.animation.name, format!("walk_{short}.tres"));
        game.deliver(walk, None);
        assert_eq!(game.files()[taken], b"theirs");
        assert_eq!(game.files().len(), 3);

        let other = game.walk();
        let short = &other.asset_id.simple().to_string()[..8];
        fs::create_dir(game.folder().join(format!("walk_{short}.tres"))).unwrap();
        assert_eq!(
            game.godot().clip(other.asset_id, other.revision_id),
            Err(GodotClipFailure::FileOccupied.into())
        );
    }
}

#[test]
fn two_clips_of_one_name_never_plan_the_same_files() {
    let game = Game::new();
    let (first, second) = (game.walk(), game.walk());
    let open = game.start(first, None);
    let other = game.start(second, None);
    assert_ne!(open.picture.name, other.picture.name);
    game.finish(&open);
    game.finish(&other);
    assert_eq!(game.files().len(), 4);
}

/// What Godot 4.8 makes of our file when it saves the same `SpriteFrames`.
fn resaved(text: &str) -> String {
    text.replace("format=3]", "load_steps=5 format=3 uid=\"uid://b7walk\"]")
        .replace(" id=\"1\"]", " uid=\"uid://b7pic\" id=\"1_s8f62\"]")
        .replace("ExtResource(\"1\")", "ExtResource(\"1_s8f62\")")
        .replace("frame_", "AtlasTexture_x")
        .replace("\"loop\": true", "\"loop\": 1")
}

fn edited_disk(
    delivery: &GodotClipDelivery,
    picture: GodotClipFileOnDisk,
    animation: GodotClipFileOnDisk,
    timing: Option<GodotClipEditedTiming>,
) -> GodotClipDisk {
    GodotClipDisk::Edited {
        delivery_id: delivery.delivery_id,
        picture,
        animation,
        timing,
    }
}

#[test]
fn a_resave_with_the_same_meaning_is_no_edit() {
    let game = Game::new();
    let walk = game.walk();
    let delivery = game.deliver(walk, None);
    let delivery_id = delivery.delivery_id;
    game.edit_tres(resaved);
    let view = game.view(walk);
    assert_eq!(view.disk, delivered_disk(delivery_id));
    game.deliver(walk, Some(&delivery));
    assert!(game.tres().contains("format=3 uid=\"uid://b7walk\"]"));
}

#[test]
fn durations_changed_in_godot_can_be_kept_or_replaced() {
    for timing in [GodotClipTiming::Godot, GodotClipTiming::Clip] {
        let game = Game::new();
        let walk = game.walk();
        let delivery = game.deliver(walk, None);
        // Frame 1 gets 240 ms; the new speed leaves the others at 80 ms.
        game.edit_tres(|text| {
            resaved(text)
                .replace("\"duration\": 1.0", "\"duration\": 2.0")
                .replacen("\"duration\": 2.0", "\"duration\": 6.0", 1)
                .replace("\"speed\": 12.5", "\"speed\": 25.0")
        });
        let edited = game.files()["walk.tres"].clone();
        let next = game.correct(
            walk,
            &[
                duration(1, 200),
                duration(2, 90),
                ClipAction::SetHidden {
                    frame: 3,
                    hidden: false,
                },
            ],
        );
        let kept = frames(&[(1, 240), (2, 90), (3, 80), (4, 80)]);
        let expected = GodotClipEditedTiming {
            on_disk: frames(&[(1, 240), (2, 80), (4, 80)]),
            kept: kept.clone(),
            kept_changes: true,
        };
        assert_eq!(
            game.view(next).disk,
            edited_disk(
                &delivery,
                GodotClipFileOnDisk::Same,
                GodotClipFileOnDisk::Edited,
                Some(expected)
            )
        );
        let started = game
            .try_start(next, Some(delivery.delivery_id), timing)
            .unwrap();
        assert_eq!(started.timing, timing);
        assert!(game.keeps(&edited), "a copy of the edited file stays");
        let delivered = game.finish(&started);
        let expected = match timing {
            GodotClipTiming::Godot => kept,
            GodotClipTiming::Clip => frames(&[(1, 200), (2, 90), (3, 80), (4, 80)]),
        };
        assert_eq!(delivered.clip.frames, expected);
        let played: Vec<_> = played_ms(&game.tres())
            .iter()
            .map(|ms| ms.round())
            .collect();
        let expected: Vec<_> = expected
            .iter()
            .map(|frame| f64::from(frame.duration_ms))
            .collect();
        assert_eq!(played, expected);
        assert!(game.keeps(&edited), "and is never deleted");
    }
}

#[test]
fn every_other_change_outside_is_reported_and_its_file_kept() {
    use GodotClipFileOnDisk::{Edited, Missing, Same};
    type Change = fn(&Game);
    let changes: [(Change, [GodotClipFileOnDisk; 2]); 8] = [
        (
            |game| game.edit_tres(|text| text.replace("&\"walk\"", "&\"run\"")),
            [Same, Edited],
        ),
        (
            |game| {
                game.edit_tres(|text| {
                    text.replace("Rect2(26, 30, 12, 24)", "Rect2(26, 30, 12, 23)")
                })
            },
            [Same, Edited],
        ),
        (
            |game| game.edit_tres(|text| text.replace("\"loop\": true", "\"loop\": 2")),
            [Same, Edited],
        ),
        (
            |game| fs::write(game.folder().join("walk.tres"), "[[[[{").unwrap(),
            [Same, Edited],
        ),
        (
            |game| {
                let nested = "[".repeat(200_000);
                game.edit_tres(|text| format!("{text}x = {nested}"));
            },
            [Same, Edited],
        ),
        (
            |game| fs::write(game.folder().join("walk.tres"), [0xff, 0xfe, 0]).unwrap(),
            [Same, Edited],
        ),
        (
            |game| fs::remove_file(game.folder().join("walk.tres")).unwrap(),
            [Same, Missing],
        ),
        (
            |game| {
                fs::remove_file(game.folder().join("walk.png")).unwrap();
                game.edit_tres(|text| text.replace("\"speed\": 12.5", "\"speed\": 10.0"));
            },
            [Missing, Edited],
        ),
    ];
    for (change, [picture, animation]) in changes {
        let game = Game::new();
        let walk = game.walk();
        let delivery = game.deliver(walk, None);
        change(&game);
        // Only the last change leaves a timing to keep.
        let retimed = picture == Missing;
        let timing = retimed.then(|| GodotClipEditedTiming {
            on_disk: frames(&[(1, 200), (2, 100), (4, 100)]),
            kept: frames(&[(1, 200), (2, 100), (4, 100)]),
            kept_changes: false,
        });
        let disk = edited_disk(&delivery, picture, animation, timing);
        assert_eq!(game.view(walk).disk, disk);
        let changed = game.files();
        if !retimed {
            assert_eq!(
                game.try_start(walk, Some(delivery.delivery_id), GodotClipTiming::Godot),
                Err(GodotClipFailure::DeliveryChanged.into())
            );
        }
        let next = game.deliver(walk, Some(&delivery));
        for bytes in changed.values() {
            assert!(game.keeps(bytes));
        }
        let delivery_id = next.delivery_id;
        assert_eq!(game.view(walk).disk, delivered_disk(delivery_id));
    }
}

#[test]
fn a_picture_changed_outside_is_reported() {
    let game = Game::new();
    let walk = game.walk();
    let delivery = game.deliver(walk, None);
    fs::write(game.folder().join("walk.png"), KNIGHT).unwrap();
    let (picture, animation) = (GodotClipFileOnDisk::Edited, GodotClipFileOnDisk::Same);
    assert_eq!(
        game.view(walk).disk,
        edited_disk(&delivery, picture, animation, None)
    );
}

#[test]
fn starting_checks_what_the_user_saw_and_an_open_delivery_blocks_another() {
    let game = Game::new();
    let walk = game.walk();
    let changed = Err(GodotClipFailure::DeliveryChanged.into());
    let start = |replaces| game.try_start(walk, replaces, GodotClipTiming::Clip);
    assert_eq!(start(Some(Uuid::new_v4())), changed);
    let open = game.start(walk, None);
    let waiting = [GodotClipOpenFile::Before; 2];
    assert_eq!(game.view(walk).disk, open_disk(&open, waiting));
    assert_eq!(start(None), changed);
    assert_eq!(start(Some(open.delivery_id)), changed);
    game.finish(&open);
    assert_eq!(start(None), changed);
    assert_eq!(
        game.put_back(&open),
        changed,
        "a delivered clip is not put back"
    );
    game.start(walk, Some(&open));
    assert_eq!(
        game.godot().advance_clip(Uuid::new_v4()),
        Err(GodotClipFailure::DeliveryUnavailable.into())
    );
}

#[test]
fn a_failed_file_is_reported_and_the_delivery_can_be_finished() {
    for replaces in [false, true] {
        for failing in 0..2 {
            let game = Game::new();
            let walk = game.walk();
            let first = replaces.then(|| game.deliver(walk, None));
            let next = game.correct(walk, &[RAISED]);
            let open = game.start(next, first.as_ref());
            if failing == 1 {
                game.advance(&open);
            }
            fs::create_dir_all(game.staging(&open)).unwrap();
            let before = game.files();
            let failed = game.advance(&open);
            assert_eq!(failed.status, GodotClipStatus::Open);
            assert_eq!(failed.failure, Some(GodotClipFailure::WriteFailed.into()));
            assert_eq!(states(&failed)[failing], GodotClipFileState::Waiting);
            assert_eq!(game.files(), before);
            assert_eq!(game.view(next).deliveries[0], failed);

            fs::remove_dir(game.staging(&open)).unwrap();
            for _ in failing..2 {
                game.advance(&open);
            }
            let delivered = game.advance(&open);
            assert_eq!(delivered.status, GodotClipStatus::Delivered);
            assert_eq!(delivered.failure, None);
            assert_eq!(game.files().len(), 2);
        }
    }
}

#[test]
fn going_back_after_each_stage_leaves_the_files_as_they_were() {
    use GodotClipFileState::{Restored, Untouched};
    for replaces in [false, true] {
        for (written, expected) in [
            (0, [Untouched, Untouched]),
            (1, [Restored, Untouched]),
            (2, [Restored, Restored]),
        ] {
            let game = Game::new();
            let walk = game.walk();
            let first = replaces.then(|| game.deliver(walk, None));
            if replaces {
                game.edit_tres(resaved);
            }
            let before = game.files();
            let next = game.correct(walk, &[RAISED]);
            let open = game.start(next, first.as_ref());
            for step in 0..written {
                // Only a crash leaves both files written and the record open.
                if step == 1 {
                    game.crash_after(&open, || game.advance(&open));
                } else {
                    game.advance(&open);
                }
            }
            let returned = game.put_back(&open).unwrap();
            assert_eq!(returned.status, GodotClipStatus::Returned);
            assert_eq!(states(&returned), expected, "{replaces} {written}");
            assert_eq!(game.files(), before);
            assert_eq!(game.put_back(&open).unwrap(), returned);
            assert_eq!(
                game.godot().advance_clip(open.delivery_id),
                Err(GodotClipFailure::DeliveryChanged.into())
            );
            let view = game.view(next);
            assert_eq!(view.deliveries[0], returned);
            assert_eq!(
                view.disk,
                first.as_ref().map_or(GodotClipDisk::New, |first| {
                    delivered_disk(first.delivery_id)
                })
            );
            game.deliver(next, first.as_ref());
        }
    }
}

#[test]
fn a_crash_between_a_file_and_its_record_changes_nothing_for_the_user() {
    let game = Game::new();
    let walk = game.walk();
    let first = game.deliver(walk, None);
    let before = game.files();
    let next = game.correct(walk, &[RAISED]);
    let open = game.start(next, Some(&first));
    for part in 0..2 {
        game.crash_after(&open, || game.advance(&open));
        let written = game.files();
        // The staging file of a write that was cut short.
        let name = ["walk.png", "walk.tres"][part];
        let pending = &written[name];
        fs::write(game.staging(&open), &pending[..pending.len() / 2]).unwrap();
        let resumed = game.advance(&open);
        assert_eq!(states(&resumed)[part], GodotClipFileState::Written);
        assert_eq!(game.files(), written);
    }
    assert_eq!(
        game.view(next).deliveries[0].status,
        GodotClipStatus::Delivered
    );

    // Going back stops after the first file it put back.
    let open = game.start(walk, game.view(next).deliveries.first());
    let delivered = game.files();
    game.advance(&open);
    game.crash_after(&open, || game.put_back(&open).unwrap());
    let finished = game.finish(&open);
    assert_eq!(game.files()["walk.png"], before["walk.png"]);
    assert_ne!(game.files(), delivered);
    assert_eq!(finished.status, GodotClipStatus::Delivered);
}

#[test]
fn a_file_changed_after_the_plan_is_never_overwritten() {
    let game = Game::new();
    let walk = game.walk();
    let first = game.deliver(walk, None);
    let next = game.correct(walk, &[RAISED]);
    let open = game.start(next, Some(&first));
    let changed = Some(GodotClipFailure::FilesChanged.into());

    let picture = game.folder().join("walk.png");
    let original = fs::read(&picture).unwrap();
    fs::write(&picture, KNIGHT).unwrap();
    assert_eq!(game.advance(&open).failure, changed);
    assert_eq!(fs::read(&picture).unwrap(), KNIGHT);
    fs::write(&picture, &original).unwrap();
    assert_eq!(game.advance(&open).failure, None);

    game.edit_tres(|text| text.replace("12.5", "10.0"));
    let edited = game.tres();
    assert_eq!(game.advance(&open).failure, changed);
    assert_eq!(game.tres(), edited);
    // The picture we wrote is put back; their animation stays theirs.
    let returned = game.put_back(&open).unwrap();
    assert_eq!(returned.status, GodotClipStatus::Returned);
    assert_eq!(
        states(&returned),
        [GodotClipFileState::Restored, GodotClipFileState::Left]
    );
    assert_eq!(fs::read(&picture).unwrap(), original);
    assert_eq!(game.tres(), edited);
}

#[test]
fn a_file_that_appears_at_a_new_path_after_the_plan_is_kept() {
    let game = Game::new();
    let walk = game.walk();
    let open = game.start(walk, None);
    fs::create_dir(game.folder()).unwrap();
    fs::write(game.folder().join("walk.png"), "theirs").unwrap();
    let failed = game.advance(&open);
    assert_eq!(failed.failure, Some(GodotClipFailure::FilesChanged.into()));
    let returned = game.put_back(&open).unwrap();
    assert_eq!(
        states(&returned),
        [GodotClipFileState::Left, GodotClipFileState::Untouched]
    );
    assert_eq!(game.files()["walk.png"], b"theirs");
    // The next delivery takes other names, and this one is still told.
    let view = game.view(walk);
    assert_ne!(view.picture.name, "walk.png");
    assert_eq!(view.deliveries, [returned]);
}

#[test]
fn a_closed_project_ends_every_step() {
    let mut game = Game::new();
    let walk = game.walk();
    let open = game.start(walk, None);
    let godot = game.godot();
    game.studio.projects.close();
    let closed = Err(GodotTargetError::ProjectRequired.into());
    assert_eq!(godot.advance_clip(open.delivery_id), closed);
    assert_eq!(godot.return_clip(open.delivery_id), closed);
    assert_eq!(
        godot.clip(walk.asset_id, walk.revision_id).err(),
        Some(GodotTargetError::ProjectRequired.into())
    );
    assert!(!game.folder().exists());
    drop(godot);

    game.studio.reopen();
    let waiting = [GodotClipOpenFile::Before; 2];
    assert_eq!(game.view(walk).disk, open_disk(&open, waiting));
    game.finish(&open);
}

#[test]
fn opening_the_project_removes_only_our_own_interrupted_records() {
    let mut game = Game::new();
    let walk = game.walk();
    let delivery = game.deliver(walk, None);
    let clips = game.studio.folder().join("godot-clips");
    let ours = clips.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(&ours, b"{\n  \"schemaVersion\": 1,\n  \"proj").unwrap();
    let theirs = clips.join(format!(".{}.tmp", Uuid::new_v4()));
    fs::write(&theirs, "notes").unwrap();
    game.studio.reopen();
    assert!(!ours.exists() && theirs.exists());
    assert_eq!(game.view(walk).deliveries, std::slice::from_ref(&delivery));

    // A record that cannot be read may be open, so nothing is started.
    fs::write(game.record(&delivery), "{").unwrap();
    assert_eq!(
        game.godot().clip(walk.asset_id, walk.revision_id).err(),
        Some(GodotClipFailure::HistoryUnreadable.into())
    );
}

#[test]
fn an_open_delivery_can_be_settled_after_the_godot_project_moved() {
    for back in [true, false] {
        let mut game = Game::new();
        let walk = game.walk();
        let first = game.deliver(walk, None);
        let before = game.files();
        let next = game.correct(walk, &[RAISED]);
        let open = game.start(next, Some(&first));
        game.advance(&open);
        let moved = game.root.with_file_name("moved");
        fs::rename(&game.root, &moved).unwrap();
        assert_eq!(
            game.put_back(&open),
            Err(GodotTargetError::GodotRootMissing.into())
        );
        game.root = moved;
        game.godot().save_target(&game.root).unwrap();
        if back {
            game.put_back(&open).unwrap();
            assert_eq!(game.files(), before);
            let delivery_id = first.delivery_id;
            assert_eq!(game.view(next).disk, delivered_disk(delivery_id));
        } else {
            game.advance(&open);
            let delivery_id = open.delivery_id;
            assert_eq!(game.view(next).disk, delivered_disk(delivery_id));
        }
    }
}

#[test]
fn another_godot_project_starts_with_a_first_delivery() {
    let mut game = Game::new();
    let walk = game.walk();
    game.deliver(walk, None);
    game.root = game.root.with_file_name("other");
    fs::create_dir(&game.root).unwrap();
    fs::write(game.root.join("project.godot"), GODOT_PROJECT).unwrap();
    game.godot().save_target(&game.root).unwrap();
    let view = game.view(walk);
    assert_eq!(view.disk, GodotClipDisk::New);
    assert!(view.deliveries.is_empty());
    game.deliver(walk, None);
}

/// Gives the `SpriteFrames` the identity Godot adds when it saves the file.
fn with_uid(text: &str) -> String {
    text.replace("format=3]", "format=3 uid=\"uid://b7walk\"]")
}

#[test]
fn a_copy_of_the_game_without_our_files_keeps_feet_and_uid() {
    let mut game = Game::new();
    let small = game.walk();
    let large = game.correct(small, &[RAISED]);
    let first = game.deliver(small, None);
    let feet = feet_in_scene(&game.tres());
    game.edit_tres(with_uid);
    game.deliver(large, Some(&first));

    // A clone leaves `gameartcraft/` out, but its scenes still name our file.
    game.root = game.root.with_file_name("clone");
    fs::create_dir(&game.root).unwrap();
    fs::write(game.root.join("project.godot"), GODOT_PROJECT).unwrap();
    game.godot().save_target(&game.root).unwrap();
    assert_eq!(game.view(large).disk, GodotClipDisk::New);
    game.deliver(large, None);
    assert_eq!(feet_in_scene(&game.tres()), feet);
    assert!(game.tres().contains("uid=\"uid://b7walk\""));
}

#[test]
fn a_deleted_animation_gets_its_uid_back_unless_another_file_has_it() {
    let game = Game::new();
    let small = game.walk();
    let large = game.correct(small, &[RAISED]);
    let first = game.deliver(small, None);
    game.edit_tres(with_uid);
    let second = game.deliver(large, Some(&first));
    let scene = "[ext_resource uid=\"uid://b7walk\"]";
    fs::write(game.root.join("by_uid.tscn"), scene).unwrap();

    let path = game.folder().join("walk.tres");
    fs::remove_file(&path).unwrap();
    assert_eq!(game.view(large).scenes, found(&["by_uid.tscn"]));
    let third = game.deliver(large, Some(&second));
    assert!(game.tres().contains("uid=\"uid://b7walk\""));

    // Moved in Godot, the file takes its identity along.
    fs::create_dir(game.root.join("heroes")).unwrap();
    fs::rename(&path, game.root.join("heroes/walk.tres")).unwrap();
    assert_eq!(game.view(large).scenes, found(&[]));
    game.deliver(large, Some(&third));
    assert!(!game.tres().contains("uid="));
}

/// A name that is no Unicode text. macOS does not allow one.
#[cfg(any(windows, target_os = "linux"))]
fn odd_name() -> std::ffi::OsString {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStringExt;
        let mut name = vec![0xD800];
        name.extend("level.tscn".encode_utf16());
        std::ffi::OsString::from_wide(&name)
    }
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::ffi::OsStringExt;
        std::ffi::OsString::from_vec(b"\xFFlevel.tscn".to_vec())
    }
}

#[cfg(any(windows, target_os = "linux"))]
#[test]
fn a_scene_whose_name_is_no_unicode_text_is_found_too() {
    let game = Game::new();
    let walk = game.walk();
    let scene = "[ext_resource path=\"res://gameartcraft/walk.tres\"]";
    fs::write(game.root.join(odd_name()), scene).unwrap();
    game.deliver(walk, None);
    let scenes = game.view(walk).scenes;
    assert!(scenes.complete);
    assert_eq!(scenes.names.len(), 1);
    assert!(scenes.names[0].ends_with("level.tscn"));
}

#[test]
fn scenes_that_name_the_animation_are_found_by_path_or_uid() {
    let game = Game::new();
    let walk = game.walk();
    let path = "[ext_resource path=\"res://gameartcraft/walk.tres\"]";
    for (file, text) in [
        ("levels/forest.tscn", path),
        ("by_uid.tscn", "[ext_resource uid=\"uid://b7walk\"]"),
        (
            "other.tscn",
            "[ext_resource path=\"res://gameartcraft/walk.tres2\"]",
        ),
        (".godot/cached.tscn", path),
        ("notes.txt", path),
    ] {
        let file = game.root.join(file);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, text).unwrap();
    }
    game.deliver(walk, None);
    assert_eq!(game.view(walk).scenes, found(&["forest.tscn"]));
    game.edit_tres(resaved);
    let both = ["by_uid.tscn", "forest.tscn"];
    assert_eq!(game.view(walk).scenes, found(&both));

    // A scene too large to read leaves the count open.
    let large = fs::File::create(game.root.join("large.tscn")).unwrap();
    large.set_len(8 * 1024 * 1024 + 1).unwrap();
    let scenes = game.view(walk).scenes;
    assert_eq!(
        (scenes.names.as_slice(), scenes.complete),
        (&both.map(String::from)[..], false)
    );
}

#[test]
fn a_change_since_the_user_looked_stops_the_delivery() {
    let game = Game::new();
    let walk = game.walk();
    let looked = game.view(walk).seen;
    fs::create_dir(game.folder()).unwrap();
    fs::write(game.folder().join("notes.txt"), "theirs").unwrap();
    assert_eq!(game.view(walk).seen, looked, "only our two files count");
    let delivery = game.deliver(walk, None);

    let next = game.correct(walk, &[RAISED]);
    let replaces = Some(delivery.delivery_id);
    type Change = fn(&Game);
    let changes: [Change; 3] = [
        |game| game.edit_tres(|text| text.replace("12.5", "10.0")),
        |game| fs::write(game.folder().join("walk.png"), KNIGHT).unwrap(),
        |game| fs::remove_file(game.folder().join("walk.tres")).unwrap(),
    ];
    for change in changes {
        let looked = game.view(next).seen;
        change(&game);
        let changed = game.files();
        let kept = files_in(&game.studio.folder().join("godot-clips"));
        for timing in [GodotClipTiming::Clip, GodotClipTiming::Godot] {
            assert_eq!(
                game.start_seen(&looked, next, replaces, timing),
                Err(GodotClipFailure::DeliveryChanged.into())
            );
        }
        assert_eq!(game.files(), changed);
        assert_eq!(files_in(&game.studio.folder().join("godot-clips")), kept);
        assert_ne!(game.view(next).seen, looked);
    }
}

#[test]
fn an_open_delivery_shows_what_is_really_at_its_paths() {
    use GodotClipOpenFile::{After, Before, Missing, Other};
    let game = Game::new();
    let walk = game.walk();
    let first = game.deliver(walk, None);
    let next = game.correct(walk, &[RAISED]);
    let open = game.start(next, Some(&first));
    let disk = || game.view(next).disk;
    assert_eq!(disk(), open_disk(&open, [Before, Before]));
    game.crash_after(&open, || game.advance(&open));
    assert_eq!(
        states(&game.view(next).deliveries[0]),
        [GodotClipFileState::Waiting; 2]
    );
    assert_eq!(disk(), open_disk(&open, [After, Before]));
    game.edit_tres(|text| text.replace("12.5", "10.0"));
    assert_eq!(disk(), open_disk(&open, [After, Other]));
    fs::remove_file(game.folder().join("walk.png")).unwrap();
    assert_eq!(disk(), open_disk(&open, [Missing, Other]));
}

#[test]
fn a_file_that_reads_back_wrong_is_known_as_ours() {
    // Someone writes into the file right after it was published. The race is
    // tried again until the write falls before our look.
    for back in [true, false] {
        let game = Game::new();
        let walk = game.walk();
        let picture = game.folder().join("walk.png");
        let misread = (0..200).find_map(|_| {
            let open = game.start(walk, None);
            let advanced = std::thread::scope(|scope| {
                scope.spawn(|| {
                    let started = std::time::Instant::now();
                    while started.elapsed().as_secs() < 10 {
                        if let Ok(file) = fs::File::options().write(true).open(&picture) {
                            file.set_len(3).unwrap();
                            return;
                        }
                        std::hint::spin_loop();
                    }
                });
                game.advance(&open)
            });
            if advanced.failure == Some(GodotClipFailure::ReadBackFailed.into()) {
                return Some(open);
            }
            game.put_back(&open).unwrap();
            fs::remove_file(&picture).unwrap();
            None
        });
        let open = misread.expect("a write between publishing and reading back");
        let broken = fs::read(&picture).unwrap();
        assert_eq!(broken.len(), 3);
        assert_eq!(
            game.view(walk).disk,
            open_disk(
                &open,
                [GodotClipOpenFile::Misread, GodotClipOpenFile::Before]
            )
        );
        if back {
            let returned = game.put_back(&open).unwrap();
            assert_eq!(
                states(&returned),
                [GodotClipFileState::Restored, GodotClipFileState::Untouched]
            );
            assert!(game.files().is_empty());
        } else {
            game.finish(&open);
        }
        assert!(game.keeps(&broken), "a copy of what was there stays");
    }
}

#[test]
fn going_back_ends_a_delivery_whose_files_both_changed() {
    let game = Game::new();
    let walk = game.walk();
    let first = game.deliver(walk, None);
    let next = game.correct(walk, &[RAISED]);
    let open = game.start(next, Some(&first));
    game.advance(&open);
    fs::write(game.folder().join("walk.png"), KNIGHT).unwrap();
    game.edit_tres(|text| text.replace("12.5", "10.0"));
    let changed = game.files();
    let returned = game.put_back(&open).unwrap();
    assert_eq!(returned.status, GodotClipStatus::Returned);
    assert_eq!(returned.failure, None);
    assert_eq!(states(&returned), [GodotClipFileState::Left; 2]);
    assert_eq!(game.files(), changed);
    // The next look compares with the last delivery, as always.
    let GodotClipDisk::Edited {
        delivery_id,
        picture,
        animation,
        ..
    } = game.view(next).disk
    else {
        panic!("both files differ from the last delivery")
    };
    assert_eq!(delivery_id, first.delivery_id);
    assert_eq!([picture, animation], [GodotClipFileOnDisk::Edited; 2]);
    game.deliver(next, Some(&first));
}

#[test]
fn a_delivery_tells_which_files_it_changes() {
    use GodotClipFileBefore::{Delivered, Edited, Nothing, Same};
    let game = Game::new();
    let walk = game.walk();
    let expect =
        |walk, replaces: Option<&GodotClipDelivery>, expected: [GodotClipFileBefore; 2]| {
            let view = game.view(walk);
            assert_eq!([view.picture.before, view.animation.before], expected);
            let delivery = game.deliver(walk, replaces);
            assert_eq!(before(&delivery), expected);
            delivery
        };
    let first = expect(walk, None, [Nothing, Nothing]);
    let again = expect(walk, Some(&first), [Same, Same]);
    let retimed = game.correct(walk, &[duration(2, 90)]);
    let second = expect(retimed, Some(&again), [Same, Delivered]);
    let raised = game.correct(walk, &[RAISED]);
    fs::write(game.folder().join("walk.png"), KNIGHT).unwrap();
    expect(raised, Some(&second), [Edited, Delivered]);
}

#[test]
fn timing_kept_from_godot_is_never_replaced_silently() {
    let game = Game::new();
    let walk = game.walk();
    let first = game.deliver(walk, None);
    // Frame 1 is held for 240 ms in Godot.
    game.edit_tres(|text| text.replacen("\"duration\": 2.0", "\"duration\": 3.0", 1));
    let godot = GodotClipTiming::Godot;
    let started = game
        .try_start(walk, Some(first.delivery_id), godot)
        .unwrap();
    let kept = game.finish(&started);
    let held = frames(&[(1, 240), (2, 80), (4, 80)]);
    assert_eq!(kept.clip.frames, held);

    // Another approved Revision would write 160 ms again.
    let next = game.correct(walk, &[RAISED]);
    let offered = |on_disk: &[GodotClipFrame], kept: &[GodotClipFrame], kept_changes| {
        Some(GodotClipEditedTiming {
            on_disk: on_disk.to_vec(),
            kept: kept.to_vec(),
            kept_changes,
        })
    };
    let kept_four = frames(&[(1, 240), (2, 80), (4, 80)]);
    assert_eq!(
        game.view(next).disk,
        GodotClipDisk::Delivered {
            delivery_id: kept.delivery_id,
            timing: offered(&held, &kept_four, true),
        }
    );
    // So would the same one, whose animation already has the kept timing.
    assert_eq!(
        game.view(walk).disk,
        GodotClipDisk::Delivered {
            delivery_id: kept.delivery_id,
            timing: offered(&held, &held, false),
        }
    );

    // A second edit, of frame 2, does not lose the first one.
    game.edit_tres(|text| text.replacen("\"duration\": 1.0", "\"duration\": 2.0", 1));
    let both = frames(&[(1, 240), (2, 160), (4, 80)]);
    let edited = edited_disk(
        &kept,
        GodotClipFileOnDisk::Same,
        GodotClipFileOnDisk::Edited,
        offered(&both, &both, true),
    );
    assert_eq!(game.view(next).disk, edited);
    let started = game.try_start(next, Some(kept.delivery_id), godot).unwrap();
    let second = game.finish(&started);
    assert_eq!(second.clip.frames, both);

    // Asking for our timing ends it.
    let ours = game.deliver(next, Some(&second));
    assert_eq!(ours.clip.frames, frames(&[(1, 160), (2, 80), (4, 80)]));
    assert_eq!(game.view(next).disk, delivered_disk(ours.delivery_id));
}

#[test]
fn staging_that_is_in_use_or_not_ours_is_left_alone() {
    let game = Game::new();
    let walk = game.walk();
    let open = game.start(walk, None);
    fs::create_dir(game.folder()).unwrap();
    let staging = game.staging(&open);
    let (_, sheet) = game.studio.sprite_sheet(walk.target(), None).unwrap();
    let refused = Some(GodotClipFailure::WriteFailed.into());

    // A copy of the Project may be writing the same delivery.
    fs::write(&staging, &sheet[..20]).unwrap();
    let writer = fs::File::options()
        .read(true)
        .write(true)
        .open(&staging)
        .unwrap();
    writer.lock().unwrap();
    assert_eq!(game.advance(&open).failure, refused);
    assert!(staging.exists());
    drop(writer);

    fs::write(&staging, "theirs").unwrap();
    assert_eq!(game.advance(&open).failure, refused);
    assert_eq!(fs::read(&staging).unwrap(), b"theirs");

    fs::write(&staging, &sheet[..20]).unwrap();
    game.finish(&open);
    assert!(!staging.exists());
}

#[test]
fn closing_right_after_a_file_is_published_still_records_it() {
    // Closing lands before or after the record; the result is the same.
    let refused = (0..8).any(|_| {
        let mut game = Game::new();
        let walk = game.walk();
        let open = game.start(walk, None);
        let picture = game.folder().join("walk.png");
        let godot = game.godot();
        let projects = &mut game.studio.projects;
        let (advanced, next) = std::thread::scope(|scope| {
            let step = scope.spawn(|| {
                let advanced = godot.advance_clip(open.delivery_id);
                (advanced, godot.advance_clip(open.delivery_id))
            });
            while !picture.exists() && !step.is_finished() {
                std::hint::spin_loop();
            }
            projects.close();
            step.join().unwrap()
        });
        assert_eq!(advanced.unwrap().picture.state, GodotClipFileState::Written);
        drop(godot);
        game.studio.reopen();
        let recorded = game.view(walk).deliveries.remove(0);
        assert_eq!(recorded.picture.state, GodotClipFileState::Written);
        let refused = next == Err(GodotTargetError::ProjectRequired.into());
        let animation = game.folder().join("walk.tres");
        assert_eq!(animation.exists(), !refused);
        assert_eq!(
            recorded.animation.state == GodotClipFileState::Written,
            !refused
        );
        refused
    });
    assert!(refused, "no file is published after closing");
}

#[test]
fn closing_right_after_a_file_is_put_back_still_ends_the_delivery() {
    for _ in 0..4 {
        let mut game = Game::new();
        let walk = game.walk();
        let open = game.start(walk, None);
        game.advance(&open);
        let picture = game.folder().join("walk.png");
        let godot = game.godot();
        let projects = &mut game.studio.projects;
        let returned = std::thread::scope(|scope| {
            let step = scope.spawn(|| godot.return_clip(open.delivery_id));
            while picture.exists() && !step.is_finished() {
                std::hint::spin_loop();
            }
            projects.close();
            step.join().unwrap()
        });
        assert_eq!(returned.unwrap().status, GodotClipStatus::Returned);
        drop(godot);
        game.studio.reopen();
        let recorded = game.view(walk).deliveries.remove(0);
        assert_eq!(recorded.status, GodotClipStatus::Returned);
        assert_eq!(recorded.picture.state, GodotClipFileState::Restored);
    }
}

#[test]
fn an_inspection_tells_whether_godot_skips_our_working_files() {
    let mut game = Game::new();
    let look = |game: &Game| {
        let inspection = game.godot().inspect(GodotFolder::Saved, None).unwrap();
        inspection.working_files
    };
    assert_eq!(look(&game), GodotWorkingFiles::Outside);
    // The Project folder lies inside this Godot project.
    game.root = game.studio.root.path().canonicalize().unwrap();
    fs::write(game.root.join("project.godot"), GODOT_PROJECT).unwrap();
    let picked = game
        .godot()
        .inspect(GodotFolder::Picked, Some(&game.root))
        .unwrap();
    assert_eq!(picked.working_files, GodotWorkingFiles::Exposed);
    game.godot().save_target(&game.root).unwrap();
    assert_eq!(look(&game), GodotWorkingFiles::Excluded);
}

#[test]
fn a_check_in_godot_is_kept_on_its_own_delivery() {
    let game = Game::new();
    let walk = game.walk();
    let results = GodotCheckResults {
        import: GodotCheckResult::Ok,
        order: GodotCheckResult::Ok,
        timing: GodotCheckResult::Ok,
        foot_line: GodotCheckResult::Problem,
        trimmed_edges: GodotCheckResult::Unchecked,
    };
    let open = game.start(walk, None);
    let record = |delivery: &GodotClipDelivery| {
        game.godot()
            .record_clip_check(delivery.delivery_id, results)
    };
    assert_eq!(record(&open), Err(GodotClipFailure::DeliveryChanged.into()));
    let delivery = game.finish(&open);
    let check = record(&delivery).unwrap().check.unwrap();
    assert_eq!(check.results, results);
    assert_eq!(check.godot_version.as_deref(), Some("4.8"));
    let next = game.deliver(walk, Some(&delivery));
    assert_eq!(next.check, None);
    assert_eq!(game.view(walk).deliveries[1].check, Some(check));
}

#[test]
fn the_delivered_file_to_show_is_the_animation_or_else_the_picture() {
    let game = Game::new();
    let open = game.start(game.walk(), None);
    let shown = || game.godot().delivery_path(open.delivery_id).unwrap();
    assert_eq!(shown(), None);
    game.advance(&open);
    assert_eq!(shown(), Some(game.folder().join("walk.png")));
    game.advance(&open);
    assert_eq!(shown(), Some(game.folder().join("walk.tres")));
}

#[test]
fn the_view_tells_whether_the_game_shows_hard_pixels() {
    let game = Game::new();
    let walk = game.walk();
    for (setting, nearest) in [("", false), ("=0", true), ("=1", false), ("=3", true)] {
        let line = "[rendering]\ntextures/canvas_textures/default_texture_filter";
        let project = format!("{GODOT_PROJECT}\n{line}{setting}\n");
        fs::write(game.root.join("project.godot"), project).unwrap();
        assert_eq!(game.view(walk).target.nearest_filter, nearest, "{setting}");
    }
}

#[test]
fn a_folder_is_inspected_before_it_is_saved() {
    use GodotTargetCheck::{Fail, Pass, Unchecked};
    let game = Game::new();
    let outside = game.root.with_file_name("outside");
    for folder in ["art", ".hidden", "my game", "notes"] {
        fs::create_dir_all(outside.join(folder)).unwrap();
    }
    let inspect = |folder| game.godot().inspect(folder, Some(&outside));
    let checks = |inspection: &GodotTargetInspection| {
        let checks = inspection.checks;
        [checks.project, checks.access, checks.folder, checks.version]
    };
    assert_eq!(
        inspect(GodotFolder::Inside).err(),
        Some(GodotTargetError::NotGodotProject)
    );
    fs::write(outside.join("my game/project.godot"), GODOT_PROJECT).unwrap();
    fs::write(outside.join("a.txt"), "").unwrap();
    let picked = inspect(GodotFolder::Picked).unwrap();
    assert_eq!(picked.problem, Some(GodotTargetError::NotGodotProject));
    assert_eq!(checks(&picked), [Fail, Unchecked, Unchecked, Unchecked]);
    assert_eq!(picked.inside.as_deref(), Some("my game"));
    let names: Vec<_> = picked.entries.iter().map(|entry| &entry.name).collect();
    assert_eq!(names, ["art", "my game", "notes", "a.txt"]);

    let inside = inspect(GodotFolder::Inside).unwrap();
    assert_eq!((inside.problem, inside.tested), (None, true));
    assert_eq!(checks(&inside), [Pass; 4]);
    assert_eq!(inside.root, outside.join("my game"));
    assert_eq!(inside.res_folder, "res://gameartcraft");
    assert_eq!(files_in(&inside.root).len(), 1, "the probe is gone again");

    // Nothing was saved by looking.
    let saved = game.godot().inspect(GodotFolder::Saved, None).unwrap();
    assert_eq!((&saved.root, saved.delivered_files), (&game.root, 0));
    game.deliver(game.walk(), None);
    let saved = game.godot().inspect(GodotFolder::Saved, None).unwrap();
    assert_eq!(saved.delivered_files, 2);

    game.godot()
        .save_picked(&outside, Some(GodotFolder::Inside))
        .unwrap();
    let saved = game.godot().inspect(GodotFolder::Saved, None).unwrap();
    assert_eq!((saved.root, saved.delivered_files), (inside.root, 0));
}

#[test]
fn an_inspection_names_the_check_that_failed() {
    use GodotTargetCheck::{Fail, Pass, Unchecked};
    let game = Game::new();
    let picked = game.root.with_file_name("picked");
    fs::create_dir(&picked).unwrap();
    let project = |text: &str| fs::write(picked.join("project.godot"), text).unwrap();
    let inspect = |root: &Path| {
        game.godot()
            .inspect(GodotFolder::Picked, Some(root))
            .unwrap()
    };

    project("config_version=4\n\n[application]\nconfig/name=\"Old \\\"Knight\\\"\"\n");
    let old = inspect(&picked);
    assert_eq!(old.problem, Some(GodotTargetError::UnsupportedGodotVersion));
    assert_eq!((old.checks.folder, old.checks.version), (Pass, Fail));
    assert_eq!(old.game_name.as_deref(), Some("Old \"Knight\""));

    project(GODOT_PROJECT);
    fs::write(picked.join("gameartcraft"), "a file").unwrap();
    let blocked = inspect(&picked);
    assert_eq!(
        blocked.problem,
        Some(GodotTargetError::DeliveryFolderConflict)
    );
    assert_eq!((blocked.checks.access, blocked.checks.folder), (Pass, Fail));

    let own = game.studio.folder().canonicalize().unwrap();
    fs::write(own.join("project.godot"), GODOT_PROJECT).unwrap();
    let own = inspect(&own);
    assert_eq!(own.problem, Some(GodotTargetError::GodotRootInsideProject));
    assert_eq!((own.checks.access, own.checks.folder), (Unchecked, Fail));

    fs::remove_dir_all(&game.root).unwrap();
    let gone = game.godot().inspect(GodotFolder::Saved, None).unwrap();
    assert_eq!(gone.problem, Some(GodotTargetError::GodotRootMissing));
    assert_eq!(gone.checks.project, Fail);
}

/// Stops new files in a folder and returns how to allow them again.
#[cfg(unix)]
fn make_read_only(folder: &Path) -> impl FnOnce() + use<> {
    use std::os::unix::fs::PermissionsExt;
    let set = |folder: &Path, mode| {
        fs::set_permissions(folder, fs::Permissions::from_mode(mode)).unwrap();
    };
    set(folder, 0o555);
    let folder = folder.to_path_buf();
    move || set(&folder, 0o755)
}

#[cfg(windows)]
fn make_read_only(folder: &Path) -> impl FnOnce() + use<> {
    let icacls = |arguments: &[&str], folder: &Path| {
        let output = std::process::Command::new("icacls")
            .arg(folder.to_str().unwrap().trim_start_matches(r"\\?\"))
            .args(arguments)
            .output()
            .unwrap();
        assert!(output.status.success(), "{output:?}");
    };
    // "Everyone" may not add files or folders here.
    icacls(&["/deny", "*S-1-1-0:(WD,AD)"], folder);
    let folder = folder.to_path_buf();
    move || icacls(&["/remove:d", "*S-1-1-0"], &folder)
}

#[test]
fn a_read_only_folder_is_reported_and_the_delivery_waits() {
    let game = Game::new();
    let open = game.start(game.walk(), None);
    fs::create_dir(game.folder()).unwrap();
    let allow = make_read_only(&game.folder());
    if fs::write(game.folder().join("probe"), "").is_ok() {
        // The super user may write everywhere.
        allow();
        return;
    }
    let inspection = game.godot().inspect(GodotFolder::Saved, None).unwrap();
    let failed = game.advance(&open);
    allow();
    assert_eq!(
        inspection.problem,
        Some(GodotTargetError::GodotRootNotWritable)
    );
    assert_eq!(inspection.checks.access, GodotTargetCheck::Fail);
    assert_eq!(inspection.checks.folder, GodotTargetCheck::Unchecked);
    assert_eq!(failed.failure, Some(GodotClipFailure::WriteFailed.into()));
    game.finish(&open);
}

#[test]
fn a_delivery_moves_its_folder_to_a_second_godot_has_not_seen() {
    let game = Game::new();
    let open = game.start(game.walk(), None);
    let mut seen = second_of(&game.root);
    game.advance(&open);
    assert!(second_of(&game.root) > seen);
    seen = second_of(&game.folder());
    game.advance(&open);
    assert!(second_of(&game.folder()) > seen);
}

#[test]
fn clip_delivery_contract_matches_the_shared_examples() {
    fn round_trip<T: Serialize + DeserializeOwned>(examples: &Value) {
        for example in examples.as_array().unwrap() {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let one = |example: &Value| Value::Array(vec![example.clone()]);
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/godot-clip.json"
    ))
    .unwrap();
    round_trip::<GodotTargetInspection>(&examples["inspections"]);
    round_trip::<InspectGodotTargetInput>(&examples["inspectInputs"]);
    round_trip::<SaveGodotTargetInput>(&examples["saveInputs"]);
    round_trip::<GodotClipView>(&examples["views"]);
    round_trip::<GodotClipDelivery>(&examples["deliveries"]);
    round_trip::<GodotClipInput>(&one(&examples["input"]));
    round_trip::<StartGodotClipInput>(&examples["startInputs"]);
    round_trip::<GodotDeliveryInput>(&one(&examples["deliveryInput"]));
    round_trip::<RecordGodotCheckInput>(&one(&examples["checkInput"]));
    round_trip::<GodotClipError>(&examples["errors"]);
}
