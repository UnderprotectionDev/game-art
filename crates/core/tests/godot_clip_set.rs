//! One action of a character in several directions, delivered to a Godot
//! project as one picture for each and one `SpriteFrames`, at the core seam.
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
        GodotClipSetPicture, GodotClipSetView, GodotClipStatus, GodotClipTiming,
        GodotDirectionChange as Change, GodotDirectionPlan, GodotExports,
        GodotFileBefore as Before, GodotFileChange as FileChange, GodotFileState as State,
        GodotOpenFile as Now, StartGodotClipSetInput,
    },
};
use image::RgbaImage;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::SystemTime,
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

const RED: image::Rgba<u8> = image::Rgba([255, 0, 0, 255]);

/// Opaque pixels around the foot point.
type Drawing = BTreeMap<(i32, i32), [u8; 4]>;

/// A file's bytes and what a write to it would change.
#[derive(Clone, Debug, PartialEq)]
struct Kept {
    bytes: Vec<u8>,
    modified: SystemTime,
    #[cfg(unix)]
    inode: u64,
}

type Files = BTreeMap<String, Kept>;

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
            reskin: None,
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
                | GodotClipSetDisk::Edited { delivery_id }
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
        for _ in 1..delivery.files.len() {
            assert_eq!(self.advance(delivery).status, GodotClipStatus::Open);
        }
        let delivered = self.advance(delivery);
        assert_eq!(delivered.status, GodotClipStatus::Delivered);
        assert_eq!(delivered.failure, None);
        delivered
    }

    fn deliver(&self, facings: &[Facing]) -> GodotClipSetDelivery {
        self.finish(&self.start(facings))
    }

    fn folder(&self) -> PathBuf {
        self.root.join("gameartcraft/knight")
    }

    fn tres_path(&self) -> PathBuf {
        self.folder()
            .join(format!("knight_{}.tres", self.action.to_lowercase()))
    }

    fn picture_path(&self, facing: Facing) -> PathBuf {
        self.folder().join(format!("{}.png", self.name(facing)))
    }

    /// Everything in the character's folder.
    fn files(&self) -> Files {
        let Ok(entries) = fs::read_dir(self.folder()) else {
            return Files::new();
        };
        entries
            .map(|entry| {
                let entry = entry.unwrap();
                let metadata = entry.metadata().unwrap();
                let kept = Kept {
                    bytes: fs::read(entry.path()).unwrap(),
                    modified: metadata.modified().unwrap(),
                    #[cfg(unix)]
                    inode: std::os::unix::fs::MetadataExt::ino(&metadata),
                };
                (entry.file_name().into_string().unwrap(), kept)
            })
            .collect()
    }

    fn bytes(&self) -> BTreeMap<String, Vec<u8>> {
        bytes(&self.files())
    }

    fn tres(&self) -> String {
        fs::read_to_string(self.tres_path()).unwrap()
    }

    fn edit_tres(&self, from: &str, to: &str) {
        let text = self.tres();
        assert!(text.contains(from), "{from}");
        fs::write(self.tres_path(), text.replacen(from, to, 1)).unwrap();
    }

    /// Changes the text of one direction only.
    fn edit_direction(&self, facing: Facing, from: &str, to: &str) {
        let name = self.name(facing);
        let text = self.tres();
        let cell = text.find(&format!("id=\"{name}_1\"]")).unwrap();
        let at = cell + text[cell..].find(from).expect(from);
        let text = [&text[..at], to, &text[at + from.len()..]].concat();
        fs::write(self.tres_path(), text).unwrap();
    }

    /// Deletes an animation, as Godot does. Its cells go when Godot saves.
    fn delete_direction(&self, facing: Facing) {
        let name = format!("\"name\": &\"{}\"", self.name(facing));
        let text = self.tres();
        let (head, list) = text.split_once("animations = [{").unwrap();
        let (list, tail) = list.split_once("}]\nmetadata").unwrap();
        let kept: Vec<_> = list
            .split("}, {\n\"frames\"")
            .enumerate()
            .filter(|(_, entry)| !entry.contains(&name))
            .map(|(index, entry)| match index {
                0 => entry.to_owned(),
                _ => format!("\n\"frames\"{entry}"),
            })
            .collect();
        let list = kept.join("}, {");
        let text = format!("{head}animations = [{{{list}}}]\nmetadata{tail}");
        fs::write(self.tres_path(), text).unwrap();
    }

    fn picture(&self, facing: Facing) -> RgbaImage {
        image::open(self.picture_path(facing)).unwrap().into_rgba8()
    }

    fn paint(&self, facing: Facing) {
        let mut picture = self.picture(facing);
        picture.put_pixel(30, 40, RED);
        picture.save(self.picture_path(facing)).unwrap();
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
        let (tres, picture) = (self.tres(), self.picture(facing));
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

/// An animation as Godot reads it: each frame with the cell it shows, and its
/// rhythm. The ids of the cells mean nothing.
fn cells(tres: &str, name: &str) -> (Vec<String>, String) {
    let entry = &blocks(tres)[name];
    let frames = entry
        .split("SubResource(\"")
        .skip(1)
        .map(|frame| {
            let id = frame.split_once('"').unwrap().0;
            let (_, cell) = tres.split_once(&format!("id=\"{id}\"]\n")).unwrap();
            let cell = cell.split_once("\n\n").unwrap().0;
            let (atlas, areas) = cell.split_once('\n').unwrap();
            let picture = atlas.split('"').nth(1).unwrap();
            let picture = tres
                .lines()
                .find(|line| line.ends_with(&format!(" id=\"{picture}\"]")))
                .and_then(|line| line.split_once("path=\""))
                .and_then(|(_, path)| path.split_once('"'));
            format!("{} {areas}", picture.unwrap().0)
        })
        .collect();
    let (_, entry) = entry.split_once("\"duration\"").unwrap();
    let rhythm: Vec<_> = entry
        .lines()
        .filter(|line| !line.contains("SubResource"))
        .collect();
    (frames, rhythm.join("\n"))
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

fn bytes(files: &Files) -> BTreeMap<String, Vec<u8>> {
    let bytes = files
        .iter()
        .map(|(name, kept)| (name.clone(), kept.bytes.clone()));
    bytes.collect()
}

/// The names of the files whose bytes, time or identity are not the same.
fn touched(before: &Files, after: &Files) -> Vec<String> {
    let names: BTreeSet<_> = before.keys().chain(after.keys()).collect();
    names
        .into_iter()
        .filter(|name| before.get(*name) != after.get(*name))
        .cloned()
        .collect()
}

/// Only two files were written, and the other animations are as they were.
fn assert_only_renewed(
    game: &Game,
    before: (&Files, &GodotClipSetDelivery),
    after: &GodotClipSetDelivery,
    renewed: Facing,
) {
    let (files, delivery) = before;
    let name = game.name(renewed);
    let written = [String::from("knight_walk.tres"), format!("{name}.png")];
    assert_eq!(touched(files, &game.files()), written);
    let old = String::from_utf8(files["knight_walk.tres"].bytes.clone()).unwrap();
    let (old, new) = (blocks(&old), blocks(&game.tres()));
    for facing in ALL.into_iter().filter(|facing| *facing != renewed) {
        let name = game.name(facing);
        assert_eq!(old[&name], new[&name], "{name}");
        assert_eq!(
            delivery.directions[facing as usize],
            after.directions[facing as usize]
        );
    }
    assert_ne!(old[&name], new[&name]);
}

/// The files of a view as the screens list them.
fn listed(view: &GodotClipSetView) -> Vec<(&str, Before, FileChange)> {
    let files = view.files.iter();
    files
        .map(|file| (file.name.as_str(), file.before, file.change))
        .collect()
}

#[test]
fn eight_walks_arrive_clockwise_in_one_sprite_frames() {
    let mut game = Game::walks(&ALL);
    let view = game.view(None);
    assert_eq!(view.character_name, "Knight");
    assert_eq!(view.disk, GodotClipSetDisk::New);
    assert_eq!(view.target.res_folder, "res://gameartcraft");
    assert_eq!(view.folder.name, "knight");
    assert_eq!(view.folder.res_path, "res://gameartcraft/knight");
    assert!(!view.folder.exists);
    let res_paths: Vec<_> = view.files.iter().map(|file| &*file.res_path).collect();
    let pictures = NAMES.map(|name| format!("res://gameartcraft/knight/walk_{name}.png"));
    assert_eq!(res_paths[0], "res://gameartcraft/knight/knight_walk.tres");
    assert_eq!(res_paths[1..], pictures);
    assert_eq!((view.files[0].facing, view.files[0].picture), (None, None));
    for (file, facing) in view.files[1..].iter().zip(ALL) {
        assert_eq!(file.facing, Some(facing));
        let picture = GodotClipSetPicture {
            width: 256,
            height: 64,
            cells: 4,
            poses: 4,
        };
        assert_eq!(file.picture, Some(picture));
    }
    for (_, before, change) in listed(&view) {
        assert_eq!((before, change), (Before::Nothing, FileChange::New));
    }
    for direction in &view.directions {
        assert!(matches!(direction.change, Change::New { to } if to.number == 1));
        assert!(direction.selected);
        assert_eq!((direction.on_disk, &direction.before), (None, &None));
    }
    let started = game.start(&ALL);
    assert!(
        !game.root.join("gameartcraft").exists(),
        "starting writes nothing"
    );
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
        assert_eq!(clip.facing, facing);
        assert_eq!(f64::from(clip.length_ms), expected.iter().sum::<f64>());
        assert_eq!(game.picture(facing).dimensions(), (4 * 64, 64));
    }
    assert_eq!(game.files().len(), 9);
    assert_eq!(delivered.res_folder, "res://gameartcraft/knight");

    game.studio.reopen();
    let view = game.view(None);
    assert!(view.folder.exists);
    let delivery_id = delivered.delivery_id;
    assert_eq!(view.disk, GodotClipSetDisk::Delivered { delivery_id });
    assert_eq!(view.deliveries, [delivered]);
    for direction in &view.directions {
        assert!(matches!(direction.change, Change::Same { .. }));
        assert!(!direction.selected);
        assert_eq!(direction.on_disk, Some(OnDisk::Same));
        assert_eq!(direction.before, direction.after);
    }
    for (_, before, change) in listed(&view).into_iter().skip(1) {
        assert_eq!((before, change), (Before::Delivered, FileChange::LeftAlone));
    }
}

#[test]
fn only_the_renewed_north_west_changes() {
    let game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    // Godot adds an identity to the header.
    game.edit_tres("format=3]", "format=3 uid=\"uid://b3knightwalk\"]");
    let files = game.files();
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

    let written = [
        ("walk_nw.png", Before::Delivered, FileChange::Changes),
        ("knight_walk.tres", Before::Delivered, FileChange::Changes),
    ];
    let left = ["n", "ne", "e", "se", "s", "sw", "w"].map(|name| format!("walk_{name}.png"));
    assert_eq!(listed(&view)[..2], written);
    let unchanged = left
        .each_ref()
        .map(|name| (&**name, Before::Delivered, FileChange::LeftAlone));
    assert_eq!(listed(&view)[2..], unchanged);

    let second = game.deliver(&[Facing::Nw]);
    assert_only_renewed(&game, (&files, &first), &second, Facing::Nw);
    assert_eq!(second.facings, [Facing::Nw]);
    let names: Vec<_> = second.files.iter().map(|file| &*file.name).collect();
    assert_eq!(names, ["walk_nw.png", "knight_walk.tres"]);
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
    let files = game.files();
    game.redraw_north_west();

    let view = game.view(None);
    let selected = view.directions.iter().filter(|plan| plan.selected);
    assert_eq!(
        selected.map(|plan| plan.facing).collect::<Vec<_>>(),
        [Facing::Nw]
    );
    let second = game.deliver(&[Facing::Nw]);
    assert_only_renewed(&game, (&files, &first), &second, Facing::Nw);
    assert_eq!(second.directions[Facing::Nw as usize].revision.number, 2);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
}

/// The longer clip repeats a drawing and stands outside the first cell.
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
        let files = game.files();
        game.correct(renewed, &LARGER);
        let second = game.deliver(&[renewed]);
        assert_only_renewed(&game, (&files, &first), &second, renewed);
        let clip = &second.directions[renewed as usize];
        assert_eq!(clip.frames.len(), 5);
        assert!(clip.cell.height > 64 && clip.cell.width > 64);
        let picture = second.files[0].picture.unwrap();
        assert_eq!((picture.cells, picture.poses), (5, 4));
        assert_eq!(
            game.picture(renewed).dimensions(),
            (4 * clip.cell.width, clip.cell.height)
        );
        for facing in ALL {
            assert_eq!(game.drawn(facing), game.approved(facing), "{facing:?}");
        }
        // Back in its first form it has the first cell again.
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
    let mut game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    let delivery_id = first.delivery_id;
    let original = game.tres();
    fs::write(game.tres_path(), resaved(&original)).unwrap();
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
    let before = game.bytes();
    let started = game.start(&[Facing::Nw]);
    // Going back after the first file.
    game.advance(&started);
    assert_ne!(game.bytes(), before);
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert_eq!(game.bytes(), before);
    let started = game.start(&[Facing::Nw]);
    finish_through_crashes(&mut game, &started);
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
        let regions = numbers(block, "region");
        assert_eq!(regions.len(), 5);
        assert_eq!(regions[0], regions[4], "the neutral is in the picture once");
        assert_eq!(game.picture(facing).dimensions(), (256, 64));
        let file = &view.files[1 + facing as usize];
        let picture = GodotClipSetPicture {
            width: 256,
            height: 64,
            cells: 5,
            poses: 4,
        };
        assert_eq!(
            (&*file.name, file.picture),
            (&*format!("{}.png", game.name(facing)), Some(picture))
        );
        assert_eq!((view.cell.width, view.cell.height), (64, 64));
        let drawn = game.drawn(facing);
        assert_eq!(drawn, game.approved(facing));
        let lowest = |drawing: &Drawing| drawing.keys().map(|(_, y)| *y).max().unwrap();
        let feet: Vec<_> = drawn.iter().map(|frame| -1 - lowest(frame)).collect();
        assert_eq!(feet, offsets, "the root offset is inside the cell");
    }
}

#[test]
fn a_repeat_with_its_own_height_survives_another_directions_delivery() {
    let game = Game::walks(&ALL);
    game.correct(
        Facing::Nw,
        &[
            ClipAction::Repeat { frame: 1 },
            lift(5, 6),
            duration(5, 210),
        ],
    );
    let first = game.deliver(&ALL);
    let north_west = &first.directions[Facing::Nw as usize];
    assert_eq!(north_west.frames[4].repeats, Some(1));
    assert_eq!(north_west.frames[4].root_offset, 6);

    game.correct(Facing::S, &[duration(1, 260)]);
    let second = game.deliver(&[Facing::S]);
    assert_eq!(&second.directions[Facing::Nw as usize], north_west);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
}

#[test]
fn a_repeated_drawing_edited_in_godot_keeps_its_own_timing() {
    let game = jumps();
    game.deliver(&ALL);
    let last = "\"duration\": 1.0,\n\"texture\": SubResource(\"jump_n_5\")";
    game.edit_tres(last, &last.replace("1.0", "3.0"));
    let view = game.view(Some(&[Facing::Nw]));
    let north = plan(&view, Facing::N);
    assert!(north.timing_edited);
    let clip = north.after.as_ref().unwrap();
    let frames: Vec<_> = clip
        .frames
        .iter()
        .map(|frame| (frame.id, frame.duration_ms, frame.repeats))
        .collect();
    assert_eq!(frames[0], (1, 80, None));
    assert_eq!(frames[4], (5, 240, Some(1)));
    assert_eq!(clip.length_ms, 4 * 80 + 240);
}

#[test]
fn an_edited_first_cell_leaves_the_timing_of_its_repeat() {
    let game = jumps();
    game.deliver(&ALL);
    let last = "\"duration\": 1.0,\n\"texture\": SubResource(\"jump_n_5\")";
    game.edit_tres(last, &last.replace("1.0", "3.0"));
    let first = &numbers(&blocks(&game.tres())["jump_n"], "region")[0];
    let region = format!("region = Rect2({}, {},", first[0], first[1]);
    let moved = format!("region = Rect2({}, {},", first[0] + 1, first[1]);
    game.edit_direction(Facing::N, &region, &moved);
    let frames = |view: &GodotClipSetView| {
        let clip = plan(view, Facing::N).after.clone().unwrap();
        clip.frames
            .iter()
            .map(|frame| (frame.id, frame.duration_ms, frame.repeats))
            .collect::<Vec<_>>()
    };
    let edited = frames(&game.view(Some(&[Facing::Nw])));
    assert_eq!(edited[0], (1, 80, None));
    assert_eq!(edited[4], (5, 240, None), "it repeats the first no more");

    let kept = game.try_view(Some(&[Facing::N]), GodotClipTiming::Godot);
    let kept = frames(&kept.unwrap());
    assert_eq!(kept[0], (1, 80, None));
    assert_eq!(kept[4], (5, 240, Some(1)));
}

#[test]
fn a_cell_from_a_renewed_picture_is_never_changed_silently() {
    let game = Game::walks(&ALL);
    game.deliver(&ALL);
    game.edit_tres("SubResource(\"walk_s_2\")", "SubResource(\"walk_nw_2\")");
    let files = game.files();
    // The picture stays the same, so south does as well.
    let view = game.view(Some(&[Facing::Nw]));
    assert!(!plan(&view, Facing::S).loses_edit);

    game.correct(Facing::Nw, &[lift(2, 8)]);
    let view = game.view(Some(&[Facing::Nw]));
    assert!(plan(&view, Facing::S).loses_edit);
    let refused = game.start_seen(&view, &[Facing::Nw], GodotClipTiming::Clip);
    assert_eq!(refused, Err(GodotClipFailure::FilesChanged.into()));
    assert_eq!(game.files(), files);

    game.deliver(&[Facing::Nw, Facing::S]);
    assert_eq!(game.drawn(Facing::S), game.approved(Facing::S));
}

#[test]
fn a_set_without_any_animation_left_can_be_picked_from() {
    let game = Game::walks(&ALL);
    game.deliver(&ALL);
    let text = game.tres();
    let (head, rest) = text.split_once("animations = [").unwrap();
    let (_, tail) = rest.split_once("]\nmetadata").unwrap();
    let text = format!("{head}animations = []\nmetadata{tail}");
    fs::write(game.tres_path(), text).unwrap();
    let view = game.view(Some(&[]));
    assert!(view.directions.iter().all(|plan| !plan.selected));
    let refused = game.start_seen(&view, &[], GodotClipTiming::Clip);
    assert_eq!(refused, Err(GodotClipFailure::DeliveryChanged.into()));
    game.deliver(&[Facing::W]);
    assert_eq!(game.drawn(Facing::W), game.approved(Facing::W));
}

#[test]
fn two_characters_of_one_name_get_a_folder_each() {
    let mut game = Game::walks(&[Facing::N]);
    let first = game.deliver(&[Facing::N]);
    assert_eq!(first.res_folder, "res://gameartcraft/knight");
    // This walk was another character's, who is called Knight as well.
    let record = game.record(&first);
    let mut saved: Value = serde_json::from_slice(&fs::read(&record).unwrap()).unwrap();
    let other = "0a3aa6cb-9b4a-4f9c-9a16-81cde468df0f";
    saved["setId"] = json!(other);
    saved["delivery"]["characterAssetId"] = json!(other);
    fs::write(&record, saved.to_string()).unwrap();
    let files = game.files();

    game.action = "Jump";
    game.approve(Facing::N, ClipPlays::Once, STILL, &[]);
    let jump = game.deliver(&[Facing::N]);
    assert_eq!(jump.res_folder, "res://gameartcraft/knight_81ca6336");
    assert_eq!(jump.files[0].name, "knight_jump.tres");
    assert_eq!(game.files(), files);
    game.action = "Walk";
    assert_eq!(game.view(None).folder.name, "knight_81ca6336");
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
    assert_eq!(delivered.directions[4].facing, Facing::Nw);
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
    fs::write(game.tres_path(), [&text[..from], &text[to..]].concat()).unwrap();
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
fn cells_edited_in_godot_stay_on_the_directions_not_renewed() {
    let game = jumps();
    game.deliver(&ALL);
    let regions =
        |game: &Game, facing| numbers(&blocks(&game.tres())[&game.name(facing)], "region");
    // South: a cell cut smaller, another one moved, and its own rhythm.
    let [_, second, third, ..] = &regions(&game, Facing::S)[..] else {
        panic!("a jump has five cells")
    };
    let rect = |numbers: &[i32]| {
        numbers
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(", ")
    };
    game.edit_direction(
        Facing::S,
        &format!("region = Rect2({})", rect(second)),
        "region = Rect2(70.5, 9, 40, 44)",
    );
    let margins = numbers(&blocks(&game.tres())["jump_s"], "margin");
    game.edit_direction(
        Facing::S,
        &format!(
            "region = Rect2({})\nmargin = Rect2({})",
            rect(third),
            rect(&margins[2])
        ),
        &format!(
            "region = Rect2({})\nmargin = Rect2(3, 4, 20, 20)",
            rect(third)
        ),
    );
    game.edit_tres(
        "\"loop\": false,\n\"name\": &\"jump_s\",\n\"speed\": 12.5",
        "\"loop\": true,\n\"name\": &\"jump_s\",\n\"speed\": 7.0",
    );
    // East: its first cell twice, then a cell of another direction's picture.
    game.edit_tres("SubResource(\"jump_e_2\")", "SubResource(\"jump_e_1\")");
    game.edit_tres("SubResource(\"jump_e_3\")", "SubResource(\"jump_n_3\")");

    for height in [3, 5] {
        game.correct(Facing::Nw, &[lift(2, height)]);
        let before = game.tres();
        let view = game.view(Some(&[Facing::Nw]));
        for facing in ALL {
            let edited = matches!(facing, Facing::S | Facing::E);
            let plan = plan(&view, facing);
            assert_eq!(plan.on_disk == Some(OnDisk::Edited), edited);
            assert!(!plan.loses_edit, "{facing:?}");
        }
        game.deliver(&[Facing::Nw]);
        for facing in ALL.into_iter().filter(|facing| *facing != Facing::Nw) {
            let name = game.name(facing);
            assert_eq!(cells(&game.tres(), &name), cells(&before, &name), "{name}");
        }
        assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
    }

    // Only picking the direction replaces its edit.
    let view = game.view(Some(&[Facing::S]));
    assert!(plan(&view, Facing::S).loses_edit);
    game.deliver(&[Facing::S]);
    assert_eq!(game.drawn(Facing::S), game.approved(Facing::S));

    // A property we don't know would be lost, so nothing is written.
    game.edit_direction(Facing::W, "\nregion", "\nfilter_clip = true\nregion");
    game.correct(Facing::Nw, &[lift(2, 8)]);
    let view = game.view(Some(&[Facing::Nw]));
    assert!(plan(&view, Facing::W).loses_edit);
    let refused = game.start_seen(&view, &[Facing::Nw], GodotClipTiming::Clip);
    assert_eq!(refused, Err(GodotClipFailure::FilesChanged.into()));
}

#[test]
fn a_direction_deleted_in_godot_only_comes_back_when_it_is_picked() {
    let game = Game::walks(&ALL);
    game.deliver(&ALL);
    game.delete_direction(Facing::W);
    fs::remove_file(game.picture_path(Facing::W)).unwrap();
    for (time, longer) in [200, 300, 400].into_iter().enumerate() {
        game.correct(Facing::Nw, &[duration(2, longer)]);
        if time == 1 {
            // Not even a newer approval brings it back.
            game.correct(Facing::W, &[duration(2, longer)]);
        }
        let view = game.view(None);
        let selected = view.directions.iter().filter(|plan| plan.selected);
        let selected: Vec<_> = selected.map(|plan| plan.facing).collect();
        assert_eq!(selected, [Facing::Nw]);
        let west = plan(&view, Facing::W);
        assert_eq!((west.on_disk, &west.after), (Some(OnDisk::Missing), &None));
        game.deliver(&[Facing::Nw]);
        assert!(!blocks(&game.tres()).contains_key("walk_w"));
        assert!(!game.picture_path(Facing::W).exists());
    }
    game.deliver(&[Facing::W]);
    assert_eq!(game.drawn(Facing::W), game.approved(Facing::W));
    assert_eq!(
        plan(&game.view(None), Facing::W).on_disk,
        Some(OnDisk::Same)
    );
}

#[test]
fn edits_to_a_picture_only_concern_its_own_direction() {
    let game = Game::walks(&ALL);
    let first = game.deliver(&ALL);
    let north_east = fs::read(game.picture_path(Facing::Ne)).unwrap();
    game.paint(Facing::Ne);
    game.paint(Facing::Nw);
    fs::remove_file(game.picture_path(Facing::S)).unwrap();
    let delivery_id = first.delivery_id;
    game.correct(Facing::Nw, &[duration(2, 300), lift(3, 4)]);
    let view = game.view(Some(&[Facing::Nw]));
    assert_eq!(view.disk, GodotClipSetDisk::Edited { delivery_id });
    for facing in ALL {
        let (on_disk, before) = match facing {
            Facing::Ne | Facing::Nw => (OnDisk::Edited, Before::Edited),
            Facing::S => (OnDisk::Missing, Before::Nothing),
            _ => (OnDisk::Same, Before::Delivered),
        };
        assert_eq!(plan(&view, facing).on_disk, Some(on_disk));
        assert_eq!(plan(&view, facing).loses_edit, facing == Facing::Nw);
        let mut files = view.files.iter();
        let file = files.find(|file| file.facing == Some(facing)).unwrap();
        let change = if facing == Facing::Nw {
            FileChange::Changes
        } else {
            FileChange::LeftAlone
        };
        assert_eq!((file.before, file.change), (before, change));
    }

    // An edit that comes after the user looked does not stop the delivery.
    game.paint(Facing::W);
    let files = game.files();
    let started = game
        .start_seen(&view, &[Facing::Nw], GodotClipTiming::Clip)
        .unwrap();
    game.paint(Facing::E);
    let east = game.picture(Facing::E);
    let second = game.finish(&started);
    assert_eq!(
        touched(&files, &game.files()),
        ["knight_walk.tres", "walk_e.png", "walk_nw.png"]
    );
    assert_eq!(game.picture(Facing::E), east);
    assert_eq!(game.drawn(Facing::Nw), game.approved(Facing::Nw));
    let delivery_id = second.delivery_id;
    let view = game.view(None);
    assert_eq!(
        view.disk,
        GodotClipSetDisk::Edited { delivery_id },
        "the edits are still known"
    );

    // Without the edit nothing is left of it.
    let painted = fs::read(game.picture_path(Facing::Ne)).unwrap();
    fs::write(game.picture_path(Facing::Ne), &north_east).unwrap();
    assert_eq!(
        plan(&game.view(None), Facing::Ne).on_disk,
        Some(OnDisk::Same)
    );
    fs::write(game.picture_path(Facing::Ne), painted).unwrap();

    // The missing picture is offered again, and comes back as it was.
    let selected = view.directions.iter().filter(|plan| plan.selected);
    assert_eq!(
        selected.map(|plan| plan.facing).collect::<Vec<_>>(),
        [Facing::S]
    );
    assert_eq!(
        listed(&view)[0],
        ("walk_s.png", Before::Nothing, FileChange::New)
    );
    game.deliver(&[Facing::S]);
    assert_eq!(game.drawn(Facing::S), game.approved(Facing::S));
    game.deliver(&[Facing::Ne, Facing::E, Facing::W]);
    let view = game.view(None);
    assert!(matches!(view.disk, GodotClipSetDisk::Delivered { .. }));

    // An edit of a picture that is about to be written stops the delivery.
    let started = game.start(&[Facing::Nw]);
    game.paint(Facing::Nw);
    let stopped = game.advance(&started);
    assert_eq!(stopped.failure, Some(GodotClipFailure::FilesChanged.into()));
}

/// What an open delivery finds at each of its files.
fn now(game: &Game) -> Vec<Now> {
    let GodotClipSetDisk::Open { files, .. } = game.view(None).disk else {
        panic!("no delivery is open")
    };
    files.into_iter().map(|file| file.now).collect()
}

/// A crash between each file and its record, and then between each step.
fn finish_through_crashes(game: &mut Game, started: &GodotClipSetDelivery) {
    for written in 1..=started.files.len() {
        let record = fs::read(game.record(started)).unwrap();
        game.advance(started);
        assert_eq!(now_or_done(game, started), written);
        fs::write(game.record(started), record).unwrap();
        game.studio.reopen();
        game.advance(started);
    }
    let finished = game.advance(started);
    assert_eq!(finished.status, GodotClipStatus::Delivered);
    assert!(
        finished
            .files
            .iter()
            .all(|file| file.state == State::Written)
    );
}

/// How many files an open or finished delivery has written.
fn now_or_done(game: &Game, delivery: &GodotClipSetDelivery) -> usize {
    match game.view(None).disk {
        GodotClipSetDisk::Open { files, .. } => {
            files.iter().filter(|file| file.now == Now::After).count()
        }
        _ => delivery.files.len(),
    }
}

#[test]
fn nine_files_arrive_pictures_first_through_any_crash() {
    let mut game = Game::walks(&ALL);
    let started = game.start(&ALL);
    assert_eq!(started.files[0].name, "knight_walk.tres");
    for written in 0..8 {
        assert!(!game.tres_path().exists(), "every picture comes first");
        assert_eq!(game.files().len(), written);
        game.advance(&started);
        let mut expected = vec![Now::Before; 9];
        expected[..=written].fill(Now::After);
        assert_eq!(now(&game), expected);
    }
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert!(!game.folder().exists());

    let started = game.start(&ALL);
    finish_through_crashes(&mut game, &started);
    for facing in ALL {
        assert_eq!(game.drawn(facing), game.approved(facing), "{facing:?}");
    }

    // The same for two files out of nine.
    let files = game.files();
    game.correct(Facing::Nw, &LARGER);
    let started = game.start(&[Facing::Nw]);
    finish_through_crashes(&mut game, &started);
    assert_eq!(
        touched(&files, &game.files()),
        ["knight_walk.tres", "walk_nw.png"]
    );
}

#[test]
fn stopping_after_any_file_puts_everything_back() {
    let game = Game::walks(&ALL);
    for written in 0..=8 {
        let started = game.start(&ALL);
        for _ in 0..written {
            game.advance(&started);
        }
        // A crash while going back leaves the record as it was.
        let record = fs::read(game.record(&started)).unwrap();
        game.godot().return_clip_set(started.delivery_id).unwrap();
        assert!(!game.folder().exists(), "after {written} files");
        fs::write(game.record(&started), record).unwrap();
        let returned = game.godot().return_clip_set(started.delivery_id).unwrap();
        assert_eq!(returned.status, GodotClipStatus::Returned);
        let restored = returned.files.iter();
        let restored = restored.filter(|file| file.state == State::Restored);
        assert_eq!(restored.count(), written);
        assert!(!game.folder().exists());
        assert_eq!(game.view(None).disk, GodotClipSetDisk::New);
    }

    let first = game.deliver(&ALL);
    let before = game.bytes();
    for facing in ALL {
        game.correct(facing, &[duration(2, 300), lift(3, 4)]);
    }
    for written in 0..=8 {
        let started = game.start(&ALL);
        for _ in 0..written {
            game.advance(&started);
        }
        assert_eq!(game.bytes() != before, written > 0);
        game.godot().return_clip_set(started.delivery_id).unwrap();
        assert_eq!(game.bytes(), before, "after {written} files");
    }
    let delivery_id = first.delivery_id;
    assert_eq!(
        game.view(None).disk,
        GodotClipSetDisk::Delivered { delivery_id }
    );

    // Going back never touches the pictures that were not to be written.
    let files = game.files();
    let started = game.start(&[Facing::Nw]);
    game.advance(&started);
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert_eq!(touched(&files, &game.files()), ["walk_nw.png"]);
    assert_eq!(game.bytes(), before);
}

#[test]
fn going_back_leaves_a_folder_that_is_not_only_ours() {
    // The user's own folder, even when it is empty.
    let game = Game::walks(&[Facing::N]);
    fs::create_dir_all(game.folder()).unwrap();
    assert!(game.view(None).folder.exists);
    let started = game.start(&[Facing::N]);
    game.advance(&started);
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert!(game.folder().is_dir());

    // Ours, but Godot or the user put something in it.
    fs::remove_dir(game.folder()).unwrap();
    let started = game.start(&[Facing::N]);
    game.advance(&started);
    let import = game.folder().join("walk_n.png.import");
    fs::write(&import, "[remap]").unwrap();
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert!(import.exists());
    assert_eq!(game.files().len(), 1);
}

#[test]
fn foreign_files_and_folders_are_never_taken_over() {
    // A file in the way of one picture gives all of them another name.
    let mut game = Game::walks(&[Facing::N]);
    fs::create_dir_all(game.folder()).unwrap();
    fs::write(game.picture_path(Facing::S), "mine").unwrap();
    let delivered = game.deliver(&[Facing::N]);
    assert_eq!(delivered.res_folder, "res://gameartcraft/knight");
    let names: Vec<_> = delivered.files.iter().map(|file| &*file.name).collect();
    assert!(names[0].starts_with("knight_walk_"), "{names:?}");
    assert!(names[1].starts_with("walk_") && names[1].ends_with("_n.png"));
    assert_eq!(delivered.directions[0].animation, "walk_n");

    // One that appears later, where a new direction goes, is an edit.
    let north = game.folder().join(names[1]);
    let east = north.with_file_name(names[1].replace("_n.png", "_e.png"));
    fs::write(&east, "mine").unwrap();
    game.approve_walk(Facing::E);
    let view = game.view(None);
    assert!(plan(&view, Facing::E).loses_edit);
    assert_eq!(view.files[0].before, Before::Edited);
    let started = game.start(&[Facing::E]);
    game.advance(&started);
    assert_ne!(fs::read(&east).unwrap(), b"mine");
    game.godot().return_clip_set(started.delivery_id).unwrap();
    assert_eq!(fs::read(&east).unwrap(), b"mine");

    // A folder that Godot does not import is no place for a delivery.
    let game = Game::walks(&[Facing::N]);
    fs::create_dir_all(game.folder()).unwrap();
    fs::write(game.folder().join(".gdignore"), "").unwrap();
    let other = game.deliver(&[Facing::N]).res_folder;
    assert!(other.starts_with("res://gameartcraft/knight_"), "{other}");
    assert_eq!(game.files().len(), 1);

    // Neither is a link that leads somewhere else.
    #[cfg(unix)]
    {
        let game = Game::walks(&[Facing::N]);
        let elsewhere = game.root.join("elsewhere");
        fs::create_dir(&elsewhere).unwrap();
        game.deliver(&[Facing::N]);
        fs::remove_dir_all(game.folder()).unwrap();
        std::os::unix::fs::symlink(&elsewhere, game.folder()).unwrap();
        assert_eq!(
            game.try_view(None, GodotClipTiming::Clip),
            Err(gameartcraft_core::exports::GodotTargetError::DeliveryFolderConflict.into())
        );
        assert_eq!(fs::read_dir(&elsewhere).unwrap().count(), 0);
    }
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
    assert_eq!(shown, Some(game.tres_path()));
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
    assert!(game.tres_path().exists());
    let both = game.files();
    assert_eq!(both.len(), 4, "the actions share the character's folder");
    assert!(walk.iter().all(|(name, kept)| both[name] == *kept));
    game.action = "Walk";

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
        "res://gameartcraft/knight/{}",
        game.tres_path().file_name().unwrap().display()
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
    fs::copy(game.tres_path(), evidence.join(format!("{step}.tres"))).unwrap();
    for facing in ALL {
        let name = format!("{step}-{}.png", game.name(facing));
        fs::copy(game.picture_path(facing), evidence.join(name)).unwrap();
    }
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

    // Someone moves a cell of south by half a pixel.
    let x = numbers(&blocks(&game.tres())["walk_s"], "region")[0][0];
    game.edit_direction(
        Facing::S,
        &format!("region = Rect2({x},"),
        &format!("region = Rect2({x}.5,"),
    );
    let first = play_in_godot(&game, &godot, &evidence, "walk-2-south-edited", true);
    let south = &first["animations"]["walk_s"]["frames"][0]["region"];
    assert!(south.as_str().unwrap().contains(".5"), "{south}");

    let saved = game.tres();

    // Godot's own files for each picture are in the folder as well now.
    let files = game.files();
    game.redraw_north_west();
    game.deliver(&[Facing::Nw]);
    assert_eq!(
        touched(&files, &game.files()),
        ["knight_walk.tres", "walk_nw.png"]
    );
    let uid = |text: &str| text.split_once("uid=\"").unwrap().1[..20].to_owned();
    assert_eq!(uid(&game.tres()), uid(&saved));
    let second = play_in_godot(&game, &godot, &evidence, "walk-3-north-west-renewed", false);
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
