//! One action of a character in several directions, delivered to a Godot
//! project as one picture and one `SpriteFrames`, at the core seam.
#![cfg(any(unix, windows))]

use gameartcraft_core::{
    animations::{
        ClipOptions, ClipPlays, ClipPreset, Motion,
        clip_editor::{ApproveAs, ClipAction, ClipTarget, ClipTrack, Point},
    },
    characters::{CameraAngle, Facing, ViewIntent, ViewPlan},
    exports::{
        self, GodotCheckResult, GodotCheckResults, GodotClipError, GodotClipFailure,
        GodotClipFileOnDisk as OnDisk, GodotClipSetDelivery, GodotClipSetDisk, GodotClipSetInput,
        GodotClipSetView, GodotClipStatus, GodotClipTiming, GodotDirectionChange as Change,
        GodotDirectionPlan, GodotExports, StartGodotClipSetInput,
    },
};
use image::RgbaImage;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    process::Command,
};

mod support;
use support::*;

const GODOT_PROJECT: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-delivery/project.godot");
const GODOT_CHECK: &str =
    include_str!("../../../apps/desktop/tests/fixtures/godot-clip-set/check.gd");
const ALL: [Facing; 8] = [
    Facing::N,
    Facing::Ne,
    Facing::E,
    Facing::Se,
    Facing::S,
    Facing::Sw,
    Facing::W,
    Facing::Nw,
];
const NAMES: [&str; 8] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

/// Opaque pixels around the foot point.
type Drawing = BTreeMap<(i32, i32), [u8; 4]>;

struct Game {
    studio: Studio,
    root: PathBuf,
    action: &'static str,
    clips: BTreeMap<Facing, ClipTarget>,
}

const fn lift(frame: u32, root_offset: i32) -> ClipAction {
    ClipAction::SetRootOffset { frame, root_offset }
}

fn duration(frame: u32, duration_ms: u32) -> ClipAction {
    ClipAction::SetDuration { frame, duration_ms }
}

impl Game {
    fn new(action: &'static str) -> Self {
        let studio = Studio::new();
        let root = studio.root.path().canonicalize().unwrap().join("game");
        fs::create_dir(&root).unwrap();
        fs::write(root.join("project.godot"), GODOT_PROJECT).unwrap();
        let game = Self {
            studio,
            root,
            action,
            clips: BTreeMap::new(),
        };
        game.godot().save_target(&game.root).unwrap();
        game
    }

    /// Every direction stands on another column and lasts another time.
    fn walks(facings: &[Facing]) -> Self {
        let mut game = Self::new("Walk");
        for facing in facings {
            game.approve_walk(*facing);
        }
        game
    }

    fn approve_walk(&mut self, facing: Facing) {
        let at = facing as u32;
        let poses = [20, 24, 28, 24].map(|x| body(x + at, 53));
        let slow = duration(1 + at % 4, 100 + 10 * at);
        self.approve(facing, ClipPlays::Loop, poses, &[slow]);
    }

    /// Generates and approves the clip of one direction. Once it has one, this
    /// draws the direction again.
    fn approve(
        &mut self,
        facing: Facing,
        plays: ClipPlays,
        poses: [Body; 4],
        actions: &[ClipAction],
    ) {
        let view = ViewIntent {
            character_asset_id: KNIGHT_ASSET,
            character_name: "Knight".into(),
            facing,
            plan: ViewPlan {
                camera: CameraAngle::LowTopDown,
                equipment: Vec::new(),
            },
        };
        self.studio.approve_view(&view);
        let options = ClipOptions {
            preset: ClipPreset::Walk,
            name: self.action.into(),
            frames: 4,
            plays,
            view: Some(view.clone()),
            step: None,
        };
        let generated = self
            .studio
            .generate(Motion::Clip(options), &poses_facing(facing, poses));
        let clip = candidate(generated);
        for action in actions {
            self.studio.edit(clip, *action);
        }
        let approved = self
            .studio
            .approve_direction(&self.studio.open(clip), &view);
        self.clips.insert(facing, approved.target);
    }

    fn redraw_north_west(&mut self) {
        let first = self.clips[&Facing::Nw];
        let poses = [30, 34, 38, 34].map(|x| body(x, 50));
        self.approve(Facing::Nw, ClipPlays::Loop, poses, &LARGER);
        assert_eq!(self.clips[&Facing::Nw], first, "the same clip Asset");
    }

    /// Approves the next Revision of one direction.
    fn correct(&self, facing: Facing, actions: &[ClipAction]) {
        let clip = self.clips[&facing];
        for action in actions {
            self.studio.edit(clip, *action);
        }
        self.studio
            .approve(&self.studio.open(clip), ApproveAs::Revision);
    }

    fn track(&self, facing: Facing) -> ClipTrack {
        self.studio.open(self.clips[&facing]).base
    }

    fn godot(&self) -> GodotExports {
        exports::prepare_godot(&self.studio.projects, self.studio.project_id).unwrap()
    }

    fn try_view(
        &self,
        facings: Option<&[Facing]>,
        timing: GodotClipTiming,
    ) -> Result<GodotClipSetView, GodotClipError> {
        self.godot().clip_set(&GodotClipSetInput {
            project_id: self.studio.project_id,
            character_asset_id: KNIGHT_ASSET,
            action: self.action.into(),
            facings: facings.map(<[_]>::to_vec),
            timing,
        })
    }

    fn view(&self, facings: Option<&[Facing]>) -> GodotClipSetView {
        self.try_view(facings, GodotClipTiming::Clip).unwrap()
    }

    fn start_seen(
        &self,
        view: &GodotClipSetView,
        facings: &[Facing],
        timing: GodotClipTiming,
    ) -> Result<GodotClipSetDelivery, GodotClipError> {
        self.godot().start_clip_set(&StartGodotClipSetInput {
            project_id: self.studio.project_id,
            character_asset_id: KNIGHT_ASSET,
            action: self.action.into(),
            facings: facings.to_vec(),
            timing,
            replaces: match view.disk {
                GodotClipSetDisk::New => None,
                GodotClipSetDisk::Delivered { delivery_id }
                | GodotClipSetDisk::Edited { delivery_id, .. }
                | GodotClipSetDisk::Open { delivery_id, .. } => Some(delivery_id),
            },
            seen: view.seen.clone(),
        })
    }

    fn start(&self, facings: &[Facing]) -> GodotClipSetDelivery {
        self.start_seen(&self.view(Some(facings)), facings, GodotClipTiming::Clip)
            .unwrap()
    }

    fn advance(&self, delivery: &GodotClipSetDelivery) -> GodotClipSetDelivery {
        self.godot().advance_clip_set(delivery.delivery_id).unwrap()
    }

    fn finish(&self, delivery: &GodotClipSetDelivery) -> GodotClipSetDelivery {
        self.advance(delivery);
        let delivered = self.advance(delivery);
        assert_eq!(delivered.status, GodotClipStatus::Delivered);
        assert_eq!(delivered.failure, None);
        delivered
    }

    fn deliver(&self, facings: &[Facing]) -> GodotClipSetDelivery {
        self.finish(&self.start(facings))
    }

    fn path(&self, extension: &str) -> PathBuf {
        let name = format!("knight_{}.{extension}", self.action.to_lowercase());
        self.root.join("gameartcraft").join(name)
    }

    fn files(&self) -> [Vec<u8>; 2] {
        ["png", "tres"].map(|extension| fs::read(self.path(extension)).unwrap())
    }

    fn tres(&self) -> String {
        fs::read_to_string(self.path("tres")).unwrap()
    }

    fn edit_tres(&self, from: &str, to: &str) {
        let text = self.tres();
        assert!(text.contains(from), "{from}");
        fs::write(self.path("tres"), text.replacen(from, to, 1)).unwrap();
    }

    fn picture(&self) -> RgbaImage {
        image::open(self.path("png")).unwrap().into_rgba8()
    }

    fn record(&self, delivery: &GodotClipSetDelivery) -> PathBuf {
        self.studio
            .folder()
            .join(format!("godot-clip-sets/{}.json", delivery.delivery_id))
    }

    fn name(&self, facing: Facing) -> String {
        format!("{}_{}", self.action.to_lowercase(), NAMES[facing as usize])
    }

    /// What Godot draws for each frame, measured from the foot point that the
    /// sprite keeps in every direction.
    fn drawn(&self, facing: Facing) -> Vec<Drawing> {
        let (tres, picture) = (self.tres(), self.picture());
        let pivot = numbers(&tres, "metadata/gameartcraft_pivot");
        let set = self.view(Some(&[])).cell;
        let anchor = [
            2 * pivot[0][0] - set.width.cast_signed(),
            2 * pivot[0][1] - set.height.cast_signed(),
        ];
        let block = &blocks(&tres)[&self.name(facing)];
        let regions = numbers(block, "region");
        let margins = numbers(block, "margin");
        assert_eq!(regions.len(), margins.len());
        regions
            .iter()
            .zip(&margins)
            .map(|(region, margin)| {
                let feet = |axis: usize| (anchor[axis] + region[axis + 2] + margin[axis + 2]) / 2;
                let own = image::imageops::crop_imm(
                    &picture,
                    region[0].cast_unsigned(),
                    region[1].cast_unsigned(),
                    region[2].cast_unsigned(),
                    region[3].cast_unsigned(),
                );
                let corner = Point {
                    x: feet(0) - margin[0],
                    y: feet(1) - margin[1],
                };
                opaque(&own.to_image(), corner)
            })
            .collect()
    }

    /// The approved frames, measured from their own foot point.
    fn approved(&self, facing: Facing) -> Vec<Drawing> {
        let track = self.track(facing);
        let (_, png) = self.studio.sprite_sheet(self.clips[&facing], None).unwrap();
        let sheet = image::load_from_memory(&png).unwrap().into_rgba8();
        let (width, height) = (track.canvas.width, track.canvas.height);
        (0..sheet.width() / width)
            .map(|column| {
                let cell = image::imageops::crop_imm(&sheet, column * width, 0, width, height);
                opaque(&cell.to_image(), track.root)
            })
            .collect()
    }
}

/// A sheet whose every pose is a drawing of its own: the arm's height tells
/// the direction and its length the pose.
fn poses_facing(facing: Facing, poses: [Body; 4]) -> Vec<u8> {
    let mut image = RgbaImage::new(128, 128);
    for (index, pose) in (0..).zip(poses) {
        let cell = (index % 2 * 64, index / 2 * 64);
        draw(&mut image, cell, pose);
        let shoulder = pose.feet - 4 - 2 * facing as u32;
        for y in [shoulder, shoulder - 1] {
            for x in pose.x + 12..pose.x + 13 + index {
                image.put_pixel(cell.0 + x, cell.1 + y, knight_colour());
            }
        }
    }
    png(&image)
}

fn opaque(image: &RgbaImage, foot: Point) -> Drawing {
    image
        .enumerate_pixels()
        .filter(|(_, _, pixel)| pixel[3] != 0)
        .map(|(x, y, pixel)| {
            let at = (x.cast_signed() - foot.x, y.cast_signed() - foot.y);
            (at, pixel.0)
        })
        .collect()
}

fn numbers(text: &str, name: &str) -> Vec<Vec<i32>> {
    text.lines()
        .filter(|line| line.starts_with(name))
        .map(|line| {
            let (_, list) = line.split_once('(').unwrap();
            let list = list.trim_end_matches(')').split(", ");
            list.map(|number| number.parse().unwrap()).collect()
        })
        .collect()
}

/// The text of each animation: its atlas cells, then its entry.
fn blocks(tres: &str) -> BTreeMap<String, String> {
    let (cells, resource) = tres.split_once("[resource]").unwrap();
    let mut blocks = BTreeMap::new();
    for entry in resource.split("\"frames\": [").skip(1) {
        let end = entry.find("\n}, {\n\"frames\"").unwrap_or(entry.len());
        let entry = entry[..end].split("\"speed\": ").collect::<Vec<_>>();
        let speed = entry[1].lines().next().unwrap();
        let (_, name) = entry[0].split_once("\"name\": &\"").unwrap();
        let name = name.split_once('"').unwrap().0.to_owned();
        let own: Vec<_> = cells
            .split("\n[sub_resource ")
            .filter(|cell| cell.contains(&format!("id=\"{name}_")))
            .map(str::trim_end)
            .collect();
        let text = format!("{}\n{}\nspeed {speed}", own.join("\n"), entry[0]);
        blocks.insert(name, text);
    }
    blocks
}

/// Milliseconds of each frame of an animation, the way Godot plays them.
fn played_ms(block: &str) -> Vec<f64> {
    let (_, speed) = block.split_once("\nspeed ").unwrap();
    let speed: f64 = speed.parse().unwrap();
    block
        .lines()
        .filter_map(|line| line.strip_prefix("\"duration\": "))
        .map(|value| value.trim_end_matches(',').parse::<f64>().unwrap() / speed * 1000.0)
        .map(|ms| (ms * 1e6).round() / 1e6)
        .collect()
}

fn plan(view: &GodotClipSetView, facing: Facing) -> &GodotDirectionPlan {
    &view.directions[facing as usize]
}

/// The rows of one delivered direction, over the whole picture width.
fn band(picture: &RgbaImage, delivery: &GodotClipSetDelivery, facing: Facing) -> Vec<u8> {
    let clip = delivery
        .directions
        .iter()
        .find(|clip| clip.facing == facing)
        .unwrap();
    let width = clip.cell.width * u32::try_from(clip.frames.len()).unwrap();
    image::imageops::crop_imm(picture, 0, clip.top, width, clip.cell.height)
        .to_image()
        .into_raw()
}

/// Everything but the renewed direction is as it was, in text and pixels.
fn assert_others_unchanged(
    game: &Game,
    before: (&str, &RgbaImage, &GodotClipSetDelivery),
    after: &GodotClipSetDelivery,
    renewed: Facing,
) {
    let (tres, picture, delivery) = before;
    let (old, new) = (blocks(tres), blocks(&game.tres()));
    for facing in ALL.into_iter().filter(|facing| *facing != renewed) {
        let name = game.name(facing);
        assert_eq!(old[&name], new[&name], "{name}");
        assert_eq!(
            band(picture, delivery, facing),
            band(&game.picture(), after, facing),
            "{name}"
        );
        assert_eq!(
            delivery.directions[facing as usize],
            after.directions[facing as usize]
        );
    }
    let name = game.name(renewed);
    assert_ne!(old[&name], new[&name]);
}

#[test]
fn eight_walks_arrive_clockwise_in_one_sprite_frames() {
    let mut game = Game::walks(&ALL);
    let view = game.view(None);
    assert_eq!(view.character_name, "Knight");
    assert_eq!(view.picture.res_path, "res://gameartcraft/knight_walk.png");
    assert_eq!(
        view.animation.res_path,
        "res://gameartcraft/knight_walk.tres"
    );
    assert_eq!(view.disk, GodotClipSetDisk::New);
    for direction in &view.directions {
        assert!(matches!(direction.change, Change::New { to } if to.number == 1));
        assert!(direction.selected);
        assert_eq!((direction.on_disk, &direction.before), (None, &None));
    }
    let started = game.start(&ALL);
    assert!(!game.path("png").exists(), "starting writes nothing");
    let delivered = game.finish(&started);

    let tres = game.tres();
    let names: Vec<_> = tres
        .lines()
        .filter_map(|line| line.strip_prefix("\"name\": &\"")?.strip_suffix("\","))
        .collect();
    assert_eq!(names, NAMES.map(|name| format!("walk_{name}")));
    let blocks = blocks(&tres);
    for facing in ALL {
        let at = facing as u32;
        let mut expected = [100.0; 4];
        let track = game.track(facing);
        for (frame, ms) in track.frames.iter().zip(&mut expected) {
            *ms = f64::from(frame.duration_ms);
        }
        assert_eq!(expected[at as usize % 4], f64::from(100 + 10 * at));
        let block = &blocks[&game.name(facing)];
        assert_eq!(played_ms(block), expected);
        assert!(block.contains("\"loop\": true"));
        assert_eq!(game.drawn(facing), game.approved(facing), "{facing:?}");
        let clip = &delivered.directions[facing as usize];
        assert_eq!((clip.top, clip.facing), (at * 64, facing));
    }
    assert_eq!(game.picture().dimensions(), (4 * 64, 8 * 64));

    game.studio.reopen();
    let view = game.view(None);
    let delivery_id = delivered.delivery_id;
    assert_eq!(view.disk, GodotClipSetDisk::Delivered { delivery_id });
    assert_eq!(view.deliveries, [delivered]);
    for direction in &view.directions {
        assert!(matches!(direction.change, Change::Same { .. }));
        assert!(!direction.selected);
        assert_eq!(direction.on_disk, Some(OnDisk::Same));
        assert_eq!(direction.before, direction.after);
    }
}

#[test]
fn only_the_renewed_north_west_changes() {
    let game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    // Godot adds an identity to the header.
    game.edit_tres("format=3]", "format=3 uid=\"uid://b3knightwalk\"]");
    let (tres, picture) = (game.tres(), game.picture());
    game.correct(Facing::Nw, &[duration(2, 300), lift(3, 4)]);
    // Approved as well, but the user does not ask for it now.
    game.correct(Facing::E, &[duration(1, 500)]);

    let view = game.view(Some(&[Facing::Nw]));
    let north_west = plan(&view, Facing::Nw);
    let Change::Changed { from, to } = north_west.change else {
        panic!("{:?}", north_west.change)
    };
    assert_eq!((from.number, to.number), (1, 2));
    let frames = |clip: &Option<exports::GodotDirectionClip>| {
        let clip = clip.as_ref().unwrap();
        clip.frames
            .iter()
            .map(|frame| (frame.duration_ms, frame.root_offset))
            .collect::<Vec<_>>()
    };
    let (before, after) = (frames(&north_west.before), frames(&north_west.after));
    assert_ne!(before[1].0, 300);
    assert_eq!((after[1].0, after[2].1), (300, 4));
    let east = plan(&view, Facing::E);
    assert!(matches!(east.change, Change::Changed { .. }));
    assert!(!east.selected);
    assert_eq!(east.before, east.after);

    let second = game.deliver(&[Facing::Nw]);
    assert_others_unchanged(&game, (&tres, &picture, &first), &second, Facing::Nw);
    assert_eq!(second.facings, [Facing::Nw]);
    assert_eq!(second.picture.res_path, first.picture.res_path);
    assert_eq!(second.animation.res_path, first.animation.res_path);
    assert!(
        game.tres()
            .starts_with("[gd_resource type=\"SpriteFrames\" format=3 uid=\"uid://b3knightwalk\"]")
    );
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
    assert_eq!(
        second.directions[Facing::E as usize].revision.number,
        1,
        "the record tells what the file holds"
    );
    let waiting = game.view(None);
    let selected = waiting.directions.iter().filter(|plan| plan.selected);
    assert_eq!(
        selected.map(|plan| plan.facing).collect::<Vec<_>>(),
        [Facing::E]
    );
}

#[test]
fn a_redrawn_north_west_replaces_only_its_own_clip() {
    let mut game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    let (tres, picture) = (game.tres(), game.picture());
    game.redraw_north_west();

    let view = game.view(None);
    let selected = view.directions.iter().filter(|plan| plan.selected);
    assert_eq!(
        selected.map(|plan| plan.facing).collect::<Vec<_>>(),
        [Facing::Nw]
    );
    let second = game.deliver(&[Facing::Nw]);
    assert_others_unchanged(&game, (&tres, &picture, &first), &second, Facing::Nw);
    assert_eq!(second.directions[Facing::Nw as usize].revision.number, 2);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
}

/// The longer clip needs a wider picture and stands outside the first cell.
const LARGER: [ClipAction; 3] = [
    ClipAction::Repeat { frame: 2 },
    lift(3, 45),
    ClipAction::SetPivot {
        frame: 2,
        pivot: Point { x: 0, y: 54 },
    },
];

#[test]
fn a_longer_and_larger_clip_leaves_the_others_in_place() {
    for renewed in [Facing::Nw, Facing::Ne] {
        let game = Game::walks(&ALL);
        let first = game.deliver(&ALL);
        let (tres, picture) = (game.tres(), game.picture());
        game.correct(renewed, &LARGER);
        let second = game.deliver(&[renewed]);
        assert_others_unchanged(&game, (&tres, &picture, &first), &second, renewed);
        let clip = &second.directions[renewed as usize];
        assert_eq!(clip.frames.len(), 5);
        assert!(clip.cell.height > 64 && clip.cell.width > 64);
        assert_eq!(clip.top, if renewed == Facing::Nw { 7 * 64 } else { 512 });
        for facing in ALL {
            assert_eq!(game.drawn(facing), game.approved(facing), "{facing:?}");
        }
        // Back in its first form it takes the lowest free row again.
        game.correct(
            renewed,
            &[
                lift(3, 0),
                ClipAction::Delete { frame: 5 },
                ClipAction::SetPivot {
                    frame: 2,
                    pivot: Point { x: 32, y: 54 },
                },
            ],
        );
        let third = game.deliver(&[renewed]);
        let clip = &third.directions[renewed as usize];
        assert_eq!((clip.cell.width, clip.cell.height), (64, 64));
        assert_eq!(game.drawn(renewed), game.approved(renewed));
        assert_eq!(game.drawn(Facing::S), game.approved(Facing::S));
    }
}

/// The animations the way Godot saves them: by name, with a loop as 1.
fn resaved(text: &str) -> String {
    let (head, animations) = text.split_once("animations = [{").unwrap();
    let (animations, tail) = animations.split_once("}]\nmetadata").unwrap();
    let mut animations: Vec<_> = animations.split("\n}, {\n\"frames\"").collect();
    let first = animations[0].strip_prefix("\n\"frames\"").unwrap();
    animations[0] = first;
    let last = animations.len() - 1;
    animations[last] = animations[last].trim_end();
    animations.sort_by_key(|entry| entry.split_once("\"name\"").unwrap().1);
    format!(
        "{head}animations = [{{\n\"frames\"{}\n}}]\nmetadata{tail}",
        animations.join("\n}, {\n\"frames\"")
    )
    .replace("\"loop\": true", "\"loop\": 1")
}

#[test]
fn timing_edited_in_godot_stays_on_the_directions_not_renewed() {
    let game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    let delivery_id = first.delivery_id;
    let original = game.tres();
    fs::write(game.path("tres"), resaved(&original)).unwrap();
    assert_ne!(game.tres(), original);
    let view = game.view(None);
    assert_eq!(view.disk, GodotClipSetDisk::Delivered { delivery_id });

    // South plays at 7 frames a second, no whole number of milliseconds.
    let south = blocks(&game.tres())["walk_s"].clone();
    let (_, speed) = south.split_once("\nspeed ").unwrap();
    game.edit_tres(
        &format!("\"name\": &\"walk_s\",\n\"speed\": {speed}"),
        "\"name\": &\"walk_s\",\n\"speed\": 7.0",
    );
    let edited = played_ms(&blocks(&game.tres())["walk_s"]);
    let view = game.view(Some(&[Facing::Nw]));
    let south = plan(&view, Facing::S);
    assert_eq!(south.on_disk, Some(OnDisk::Same));
    assert!(south.timing_edited && !south.loses_edit);
    assert!(!plan(&view, Facing::Sw).timing_edited);

    game.correct(Facing::Nw, &LARGER);
    let before = game.files();
    let started = game.start(&[Facing::Nw]);
    // Going back after the first file.
    game.advance(&started);
    assert_ne!(game.files()[0], before[0]);
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert_eq!(game.files(), before);

    // A crash between each file and its record.
    let started = game.start(&[Facing::Nw]);
    for _ in 0..2 {
        let record = fs::read(game.record(&started)).unwrap();
        game.advance(&started);
        fs::write(game.record(&started), record).unwrap();
        game.advance(&started);
    }
    let finished = game.advance(&started);
    assert_eq!(finished.status, GodotClipStatus::Delivered);
    assert_eq!(played_ms(&blocks(&game.tres())["walk_s"]), edited);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));

    // The edit is still known when its own direction is renewed.
    game.correct(Facing::S, &[duration(1, 90)]);
    let clip = game.view(Some(&[Facing::S]));
    assert!(plan(&clip, Facing::S).timing_edited);
    let timing = GodotClipTiming::Godot;
    let godot = game.try_view(Some(&[Facing::S]), timing).unwrap();
    let kept = game.start_seen(&godot, &[Facing::S], timing).unwrap();
    game.finish(&kept);
    let rounded: Vec<_> = edited.iter().map(|ms| ms.round()).collect();
    assert_eq!(played_ms(&blocks(&game.tres())["walk_s"]), rounded);
}

/// Neutral, rise, peak and fall, then the neutral once more. Each direction
/// jumps to another height.
fn jumps() -> Game {
    let mut game = Game::new("Jump");
    for facing in ALL {
        let height = 6 + facing as i32;
        game.approve(
            facing,
            ClipPlays::Once,
            [body(26, 53), body(24, 53), body(28, 53), body(30, 53)],
            &[
                ClipAction::Repeat { frame: 1 },
                lift(2, height),
                lift(3, 2 * height),
                lift(4, height / 2),
            ],
        );
    }
    game
}

#[test]
fn a_jump_plays_five_cells_from_three_new_keyposes_and_the_neutral() {
    let game = jumps();
    let view = game.view(None);
    game.deliver(&ALL);
    let blocks = blocks(&game.tres());
    for facing in ALL {
        let height = 6 + facing as i32;
        let clip = plan(&view, facing).after.as_ref().unwrap();
        assert_eq!(clip.plays, ClipPlays::Once);
        let offsets: Vec<_> = clip.frames.iter().map(|frame| frame.root_offset).collect();
        assert_eq!(offsets, [0, height, 2 * height, height / 2, 0]);
        let repeats: Vec<_> = clip.frames.iter().map(|frame| frame.repeats).collect();
        assert_eq!(repeats, [None, None, None, None, Some(1)]);
        let block = &blocks[&game.name(facing)];
        assert!(block.contains("\"loop\": false"));
        assert_eq!(numbers(block, "region").len(), 5);
        assert_eq!((view.cell.width, view.cell.height), (64, 64));
        let drawn = game.drawn(facing);
        assert_eq!(drawn, game.approved(facing));
        let lowest = |drawing: &Drawing| drawing.keys().map(|(_, y)| *y).max().unwrap();
        let feet: Vec<_> = drawn.iter().map(|frame| -1 - lowest(frame)).collect();
        assert_eq!(feet, offsets, "the root offset is inside the cell");
    }
}

#[test]
fn fewer_directions_can_be_delivered_and_others_added_later() {
    let four = [Facing::N, Facing::E, Facing::S, Facing::W];
    let mut game = Game::walks(&four);
    let view = game.view(None);
    for facing in ALL {
        let plan = plan(&view, facing);
        assert_eq!(plan.selected, four.contains(&facing));
        assert_eq!(plan.after.is_some(), four.contains(&facing));
        assert_eq!(plan.change == Change::Missing, !four.contains(&facing));
    }
    let missing = game.try_view(Some(&[Facing::N, Facing::Ne]), GodotClipTiming::Clip);
    assert_eq!(missing, Err(GodotClipFailure::ClipUnavailable.into()));
    game.deliver(&four);
    let old = blocks(&game.tres());
    assert_eq!(old.len(), 4);

    game.approve_walk(Facing::Nw);
    let delivered = game.deliver(&[Facing::Nw]);
    let new = blocks(&game.tres());
    assert_eq!(new.len(), 5);
    assert!(old.iter().all(|(name, block)| new[name] == *block));
    assert_eq!(delivered.directions[4].top, 4 * 64);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
}

#[test]
fn an_edit_beyond_timing_is_reported_and_never_replaced_silently() {
    let game = Game::walks(&ALL);
    game.deliver(&ALL);
    game.correct(Facing::Nw, &[duration(2, 300)]);
    game.correct(Facing::S, &[duration(2, 300)]);
    let once = |tres: &str| blocks(tres)["walk_s"].contains("\"loop\": false");
    game.edit_tres(
        "\"loop\": true,\n\"name\": &\"walk_s\"",
        "\"loop\": false,\n\"name\": &\"walk_s\"",
    );
    let view = game.view(Some(&[Facing::Nw]));
    let south = plan(&view, Facing::S);
    assert_eq!(south.on_disk, Some(OnDisk::Edited));
    assert!(!south.loses_edit);
    assert_eq!(plan(&view, Facing::Sw).on_disk, Some(OnDisk::Same));
    game.deliver(&[Facing::Nw]);
    assert!(once(&game.tres()), "it stays on a direction not renewed");
    let view = game.view(Some(&[Facing::S]));
    assert!(matches!(view.disk, GodotClipSetDisk::Delivered { .. }));
    assert!(plan(&view, Facing::S).loses_edit, "it is still known");
    game.deliver(&[Facing::S]);
    assert!(!once(&game.tres()));
    let view = game.view(Some(&[Facing::S]));
    assert!(!plan(&view, Facing::S).loses_edit);

    // A direction removed in Godot stays removed.
    let text = game.tres();
    let from =
        text.find("}, {\n\"frames\": [{\n\"duration\": 1.0,\n\"texture\": SubResource(\"walk_w_1");
    let to =
        text.find("}, {\n\"frames\": [{\n\"duration\": 1.0,\n\"texture\": SubResource(\"walk_nw_1");
    let (from, to) = (from.unwrap(), to.unwrap());
    fs::write(game.path("tres"), [&text[..from], &text[to..]].concat()).unwrap();
    game.correct(Facing::Nw, &[duration(2, 200)]);
    let view = game.view(Some(&[Facing::Nw]));
    assert_eq!(plan(&view, Facing::W).on_disk, Some(OnDisk::Missing));
    assert_eq!(plan(&view, Facing::W).after, None);
    game.deliver(&[Facing::Nw]);
    assert_eq!(blocks(&game.tres()).len(), 7);

    // One of the user's own animations cannot stay, so nothing is written
    // until every direction is selected.
    let own = "animations = [{\n\"frames\": [],\n\"loop\": true,\n\"name\": &\"idle\",\n\"speed\": 5.0\n}, {";
    game.edit_tres("animations = [{", own);
    let edited = game.files();
    let view = game.view(Some(&[Facing::Nw]));
    assert!(plan(&view, Facing::E).loses_edit);
    let refused = game.start_seen(&view, &[Facing::Nw], GodotClipTiming::Clip);
    assert_eq!(refused, Err(GodotClipFailure::FilesChanged.into()));
    assert_eq!(game.files(), edited);
    game.deliver(&ALL);
    assert_eq!(blocks(&game.tres()).len(), 8);
}

#[test]
fn pixels_painted_in_godot_stay_on_the_directions_not_renewed() {
    let game = Game::walks(&ALL);
    game.deliver(&ALL);
    let mut picture = game.picture();
    // A red pixel in the north-east row and one in the north-west row.
    for facing in [Facing::Ne, Facing::Nw] {
        picture.put_pixel(30, facing as u32 * 64 + 40, image::Rgba([255, 0, 0, 255]));
    }
    picture.save(game.path("png")).unwrap();
    let view = game.view(Some(&[Facing::Nw]));
    for facing in ALL {
        let painted = [Facing::Ne, Facing::Nw].contains(&facing);
        let expected = if painted {
            OnDisk::Edited
        } else {
            OnDisk::Same
        };
        assert_eq!(plan(&view, facing).on_disk, Some(expected));
        assert_eq!(plan(&view, facing).loses_edit, facing == Facing::Nw);
    }
    game.deliver(&[Facing::Nw]);
    assert_eq!(game.picture().get_pixel(30, 64 + 40).0, [255, 0, 0, 255]);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));

    // A deleted picture comes back from what the Project keeps.
    let files = game.files();
    fs::remove_file(game.path("png")).unwrap();
    let view = game.view(Some(&[Facing::N]));
    assert_eq!(plan(&view, Facing::N).on_disk, Some(OnDisk::Missing));
    game.deliver(&[Facing::N]);
    assert_eq!(game.files(), files);
}

#[test]
fn a_start_needs_the_plan_the_user_saw() {
    let game = Game::walks(&[Facing::N, Facing::S]);
    let facings = [Facing::N, Facing::S];
    let changed = Err(GodotClipFailure::DeliveryChanged.into());
    let view = game.view(None);
    game.correct(Facing::S, &[duration(2, 300)]);
    let clip = GodotClipTiming::Clip;
    assert_eq!(game.start_seen(&view, &facings, clip), changed);
    let view = game.view(None);
    assert_eq!(game.start_seen(&view, &[Facing::N], clip), changed);
    let open = game.start_seen(&view, &facings, clip).unwrap();
    let again = game.view(None);
    assert!(matches!(again.disk, GodotClipSetDisk::Open { .. }));
    assert_eq!(game.start_seen(&again, &facings, clip), changed);
    let delivered = game.finish(&open);

    let ok = GodotCheckResult::Ok;
    let results = GodotCheckResults {
        import: ok,
        order: ok,
        timing: ok,
        foot_line: ok,
        trimmed_edges: ok,
    };
    let id = delivered.delivery_id;
    let checked = game.godot().record_clip_set_check(id, results).unwrap();
    assert_eq!(checked.check.unwrap().results, results);
    let shown = game.godot().delivery_path(id).unwrap();
    assert_eq!(shown, Some(game.path("tres")));
}

#[test]
fn each_action_and_each_single_clip_keep_their_own_files() {
    let mut game = Game::walks(&[Facing::N]);
    game.deliver(&[Facing::N]);
    let walk = game.files();
    let ClipTarget::Asset { asset_id } = game.clips[&Facing::N] else {
        panic!("an approved clip is an Asset")
    };
    let revision_id = game.track(Facing::N).revision.unwrap().revision_id;
    game.action = "Jump";
    game.approve(Facing::N, ClipPlays::Once, STILL, &[]);
    game.deliver(&[Facing::N]);
    assert!(game.path("tres").exists());
    game.action = "Walk";
    assert_eq!(game.files(), walk);

    // The same clip on its own never plans the set's names.
    let single = game.godot().clip(asset_id, revision_id).unwrap();
    assert_ne!(single.picture.name, "knight_walk.png");
}

#[test]
fn clip_set_contract_matches_the_shared_examples() {
    fn round_trip<T: Serialize + DeserializeOwned>(examples: &Value) {
        for example in examples.as_array().unwrap() {
            let parsed: T = serde_json::from_value(example.clone()).unwrap();
            assert_eq!(&serde_json::to_value(parsed).unwrap(), example);
        }
    }
    let examples: Value = serde_json::from_str(include_str!(
        "../../../packages/contracts/tests/fixtures/godot-clip-set.json"
    ))
    .unwrap();
    round_trip::<GodotClipSetInput>(&examples["inputs"]);
    round_trip::<StartGodotClipSetInput>(&examples["startInputs"]);
    round_trip::<GodotClipSetView>(&examples["views"]);
    round_trip::<GodotClipSetDelivery>(&examples["deliveries"]);
}

/// Godot imports the delivered files, plays every direction and tells what it
/// loaded.
fn play_in_godot(game: &Game, godot: &Path, evidence: &Path, step: &str, resave: bool) -> Value {
    let animations: serde_json::Map<_, _> = blocks(&game.tres())
        .into_iter()
        .map(|(name, block)| {
            let looping = block.contains("\"loop\": true") || block.contains("\"loop\": 1");
            (name, json!({ "ms": played_ms(&block), "loop": looping }))
        })
        .collect();
    let resource = format!(
        "res://gameartcraft/{}",
        game.path("tres").file_name().unwrap().display()
    );
    let expected = json!({ "resource": resource, "animations": animations, "resave": resave });
    fs::write(game.root.join("expected.json"), expected.to_string()).unwrap();
    fs::write(game.root.join("check.gd"), GODOT_CHECK).unwrap();
    let scene = format!(
        "[gd_scene format=3]\n\n\
         [ext_resource type=\"SpriteFrames\" path=\"{resource}\" id=\"1\"]\n\n\
         [node name=\"Hero\" type=\"AnimatedSprite2D\"]\nsprite_frames = ExtResource(\"1\")\n"
    );
    fs::write(game.root.join("proof.tscn"), scene).unwrap();
    let run = |arguments: &[&str]| {
        let output = Command::new(godot)
            .args(["--headless", "--path"])
            .arg(&game.root)
            .args(arguments)
            .output()
            .unwrap();
        let text = [output.stdout, output.stderr].map(|text| String::from_utf8(text).unwrap());
        let [stdout, stderr] = text;
        assert!(!stderr.contains("ERROR:"), "{step}: {stderr}");
        (output.status.success(), stdout)
    };
    let (imported, _) = run(&["--import"]);
    assert!(imported, "{step}");
    let picture = evidence.join(format!("{step}.png"));
    let (passed, stdout) = run(&[
        "--fixed-fps",
        "240",
        "--script",
        "res://check.gd",
        "--",
        "res://expected.json",
        picture.to_str().unwrap(),
    ]);
    let line = stdout.lines().find(|line| line.starts_with('{')).unwrap();
    let report: Value = serde_json::from_str(line).unwrap();
    let text = serde_json::to_string_pretty(&report).unwrap();
    fs::write(evidence.join(format!("{step}.json")), text).unwrap();
    fs::copy(game.path("tres"), evidence.join(format!("{step}.tres"))).unwrap();
    fs::copy(game.path("png"), evidence.join(format!("{step}-atlas.png"))).unwrap();
    assert_eq!(report["errors"], json!([]));
    assert!(passed, "{step}");
    assert!(report["engine"].as_str().unwrap().starts_with("4.8"));
    report
}

/// `GODOT=<Godot 4.8> EVIDENCE=<folder> cargo test --test godot_clip_set -- --ignored`
#[test]
#[ignore = "needs a Godot 4.8 executable"]
fn godot_plays_every_direction_and_a_redelivery_changes_only_north_west() {
    let godot = PathBuf::from(std::env::var_os("GODOT").expect("GODOT names the executable"));
    let evidence = PathBuf::from(std::env::var_os("EVIDENCE").expect("EVIDENCE names a folder"));
    fs::create_dir_all(&evidence).unwrap();

    let mut game = Game::walks(&ALL);
    game.deliver(&ALL);
    let first = play_in_godot(&game, &godot, &evidence, "walk-1-delivered", true);
    assert_eq!(first["sameAfterSave"], true);
    let saved = game.tres();
    let header = saved.lines().next().unwrap();
    assert!(header.contains("uid=\"uid://"), "Godot gave it an identity");
    let view = game.view(None);
    assert!(matches!(view.disk, GodotClipSetDisk::Delivered { .. }));

    game.redraw_north_west();
    game.deliver(&[Facing::Nw]);
    let uid = |text: &str| text.split_once("uid=\"").unwrap().1[..20].to_owned();
    assert_eq!(uid(&game.tres()), uid(&saved));
    let second = play_in_godot(&game, &godot, &evidence, "walk-2-north-west-renewed", false);
    assert_eq!(first["pivot"], second["pivot"]);
    for facing in ALL {
        let name = game.name(facing);
        let (before, after) = (&first["animations"][&name], &second["animations"][&name]);
        assert!(second["played"][&name].is_array());
        for frame in after["frames"].as_array().unwrap() {
            assert_eq!(frame["visible"], true);
        }
        if facing == Facing::Nw {
            assert_ne!(before, after);
            assert_eq!(after["frames"].as_array().unwrap().len(), 5);
        } else {
            assert_eq!(before, after, "{name}");
            assert_eq!(first["played"][&name], second["played"][&name]);
        }
    }

    game = jumps();
    game.deliver(&ALL);
    let jump = play_in_godot(&game, &godot, &evidence, "jump", true);
    for facing in ALL {
        let animation = &jump["animations"][&game.name(facing)];
        assert_eq!(animation["loop"], false);
        let frames = animation["frames"].as_array().unwrap();
        assert_eq!(frames.len(), 5);
        assert_eq!(frames[0]["pixels"], frames[4]["pixels"]);
        assert_ne!(frames[0]["pixels"], frames[2]["pixels"]);
    }
}
