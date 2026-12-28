//! Delivers an approved clip as one PNG and one `SpriteFrames`. The record in
//! the Project folder names what each file held before and after, so every step
//! can be repeated, finished or put back after a crash.
mod model;
mod scenes;
mod sprite_frames;
mod tres;

pub use model::*;

use super::{
    GodotExports, GodotTargetError,
    file_name::ascii_stem,
    godot::{CheckedTarget, TouchedFolders, hide_working_files},
    staging::{StagedFile, open_locked_temp, read_prefix, remove_opened, temp_metadata, temp_path},
    write_png::{advance_modified, check_destination, publish_new, read_unchanged},
};
use crate::{
    animations::clip_editor::{ApprovedSheet, Canvas, Point, WriteFailure},
    projects::ProjectError,
    storage::project_files::{
        self, GodotClipBytes, GodotClipRecord, RecordOf, keep_godot_file, kept_godot_file,
        png_hash, read_godot_clips, save_godot_clip,
    },
};
use GodotClipFailure::{
    DeliveryChanged, DeliveryUnavailable, FileOccupied, FilesChanged, ReadBackFailed,
};
use GodotClipFileState::{Left, Restored, Untouched, Waiting, Written};
use sprite_frames::{Cell, Rect, SpriteFrames, header_uid};
use std::{
    fs,
    io::{self, Seek, Write},
    path::{Path, PathBuf},
    sync::PoisonError,
    time::SystemTime,
};
use time::OffsetDateTime;
use uuid::Uuid;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Part {
    Picture,
    Animation,
}

/// In the order they are written.
const PARTS: [Part; 2] = [Part::Picture, Part::Animation];

impl Part {
    fn extension(self) -> &'static str {
        match self {
            Self::Picture => "png",
            Self::Animation => "tres",
        }
    }

    fn file(self, record: &GodotClipRecord) -> &GodotClipDeliveryFile {
        match self {
            Self::Picture => &record.delivery.picture,
            Self::Animation => &record.delivery.animation,
        }
    }

    fn bytes(self, record: &GodotClipRecord) -> &GodotClipBytes {
        match self {
            Self::Picture => &record.picture,
            Self::Animation => &record.animation,
        }
    }

    fn settle(self, record: &mut GodotClipRecord, state: GodotClipFileState) {
        let (file, bytes) = match self {
            Self::Picture => (&mut record.delivery.picture, &mut record.picture),
            Self::Animation => (&mut record.delivery.animation, &mut record.animation),
        };
        file.state = state;
        bytes.unconfirmed = false;
    }

    /// The file is on the disk, but not as we meant it.
    fn doubt(self, record: &mut GodotClipRecord) {
        match self {
            Self::Picture => record.picture.unconfirmed = true,
            Self::Animation => record.animation.unconfirmed = true,
        }
    }
}

enum OnDisk {
    Missing,
    File(DiskFile),
    /// A folder, a link or a file that cannot be read.
    Unusable,
}

struct DiskFile {
    bytes: Vec<u8>,
    sha256: String,
    version: String,
    modified: SystemTime,
}

impl OnDisk {
    fn read(path: &Path) -> Self {
        let metadata = match fs::symlink_metadata(path) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Self::Missing,
            Err(_) => return Self::Unusable,
        };
        match (read_unchanged(path, &metadata), metadata.modified()) {
            (Some((version, bytes)), Ok(modified)) => Self::File(DiskFile {
                sha256: png_hash(&bytes),
                bytes,
                version,
                modified,
            }),
            _ => Self::Unusable,
        }
    }

    fn holds(&self, sha256: Option<&String>) -> bool {
        match (self, sha256) {
            (Self::Missing, None) => true,
            (Self::File(file), Some(sha256)) => file.sha256 == *sha256,
            _ => false,
        }
    }

    /// What someone else, or a step that was cut short, made of our file.
    fn since(&self, bytes: &GodotClipBytes) -> GodotClipOpenFile {
        if self.holds(Some(&bytes.after)) {
            GodotClipOpenFile::After
        } else if self.holds(bytes.before.as_ref()) {
            GodotClipOpenFile::Before
        } else {
            match self {
                Self::Missing => GodotClipOpenFile::Missing,
                Self::File(_) if bytes.unconfirmed => GodotClipOpenFile::Misread,
                Self::File(_) | Self::Unusable => GodotClipOpenFile::Other,
            }
        }
    }
}

/// Where a clip goes in the Godot project, and what we know is there.
struct Place {
    target: CheckedTarget,
    /// The shared stem of both files.
    stem: String,
    open: Option<GodotClipRecord>,
    /// The last delivery to this path that was not put back.
    last: Option<GodotClipRecord>,
    /// Without a `last`, the delivery elsewhere whose names are used again.
    /// Scenes in a copy of that Godot project may still know its file.
    copied: Option<GodotClipRecord>,
    deliveries: Vec<GodotClipRecord>,
}

impl Place {
    /// The delivery that scenes at this path were set up with.
    fn known(&self) -> Option<&GodotClipRecord> {
        self.last.as_ref().or(self.copied.as_ref())
    }

    fn path(&self, part: Part) -> PathBuf {
        let name = format!("{}.{}", self.stem, part.extension());
        self.target.delivery_folder.join(name)
    }

    fn file(&self, part: Part, before: GodotClipFileBefore) -> GodotClipFile {
        GodotClipFile {
            name: format!("{}.{}", self.stem, part.extension()),
            res_path: self.target.res_path(Some(&self.path(part))),
            before,
        }
    }

    fn read(&self) -> OnDiskPair {
        OnDiskPair {
            picture: OnDisk::read(&self.path(Part::Picture)),
            animation: OnDisk::read(&self.path(Part::Animation)),
        }
    }

    /// Stands for both files as they were read.
    fn seen(&self, disk: &OnDiskPair) -> String {
        let files = [
            (Part::Picture, &disk.picture),
            (Part::Animation, &disk.animation),
        ];
        let text: String = files
            .into_iter()
            .map(|(part, disk)| {
                let content = match disk {
                    OnDisk::Missing => "missing",
                    OnDisk::Unusable => "unusable",
                    OnDisk::File(file) => &file.sha256,
                };
                format!("{}\n{content}\n", self.path(part).display())
            })
            .collect();
        png_hash(text.as_bytes())
    }
}

/// Both files, read once for one decision.
struct OnDiskPair {
    picture: OnDisk,
    animation: OnDisk,
}

/// The `SpriteFrames` a delivery writes, but for its durations.
struct Draft {
    /// The anchor every delivery to this path keeps.
    first: Point,
    resource: SpriteFrames,
    uid: Option<String>,
}

impl Draft {
    fn new(
        sheet: &ApprovedSheet,
        place: &Place,
        clip: &GodotClipContent,
        uid: Option<String>,
    ) -> Self {
        let own = anchor(clip.pivot, clip.cell);
        let first = place.known().map_or(own, |known| known.anchor);
        let padding = Padding::keeping(first, own);
        Self {
            first,
            resource: SpriteFrames {
                picture: place.target.res_path(Some(&place.path(Part::Picture))),
                animation: clip.animation.clone(),
                plays: clip.plays,
                pivot: Point {
                    x: clip.pivot.x + padding.left,
                    y: clip.pivot.y + padding.top,
                },
                cells: cells(sheet, padding),
                durations_ms: Vec::new(),
            },
            uid,
        }
    }

    fn text(&self, frames: &[GodotClipFrame]) -> Result<String, GodotClipError> {
        let resource = SpriteFrames {
            durations_ms: frames.iter().map(|frame| frame.duration_ms).collect(),
            ..self.resource.clone()
        };
        let text = resource.write(frames, self.uid.as_deref());
        if SpriteFrames::read(text.as_bytes()).as_ref() == Some(&resource) {
            Ok(text)
        } else {
            Err(GodotClipFailure::ClipUnavailable.into())
        }
    }
}

/// The clear edges a redelivery adds around each cell.
#[derive(Clone, Copy)]
struct Padding {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

/// An `AnimatedSprite2D` centres its picture, so this offset decides where the
/// feet stand in the scene.
fn anchor(pivot: Point, cell: Canvas) -> Point {
    Point {
        x: 2 * pivot.x - cell.width.cast_signed(),
        y: 2 * pivot.y - cell.height.cast_signed(),
    }
}

impl Padding {
    fn keeping(first: Point, own: Point) -> Self {
        let (x, y) = (first.x - own.x, first.y - own.y);
        Self {
            left: x.max(0),
            top: y.max(0),
            right: (-x).max(0),
            bottom: (-y).max(0),
        }
    }
}

fn cells(sheet: &ApprovedSheet, padding: Padding) -> Vec<Cell> {
    let Canvas { width, height } = sheet.track.canvas;
    let count = sheet.raster.pixels.width() / width;
    (0..count)
        .map(|column| {
            let origin = column * width;
            let (mut left, mut top, mut right, mut bottom) = (width, height, 0, 0);
            for y in 0..height {
                for x in 0..width {
                    if sheet.raster.pixels.get_pixel(origin + x, y)[3] != 0 {
                        (left, top) = (left.min(x), top.min(y));
                        (right, bottom) = (right.max(x + 1), bottom.max(y + 1));
                    }
                }
            }
            if right == 0 {
                (left, top, right, bottom) = (0, 0, width, height);
            }
            Cell {
                region: Rect {
                    x: (origin + left).cast_signed(),
                    y: top.cast_signed(),
                    width: (right - left).cast_signed(),
                    height: (bottom - top).cast_signed(),
                },
                margin: Rect {
                    x: left.cast_signed() + padding.left,
                    y: top.cast_signed() + padding.top,
                    width: (width - (right - left)).cast_signed() + padding.left + padding.right,
                    height: (height - (bottom - top)).cast_signed() + padding.top + padding.bottom,
                },
            }
        })
        .collect()
}

fn content(sheet: &ApprovedSheet) -> GodotClipContent {
    let track = &sheet.track;
    let animation = ascii_stem(&sheet.name, '_', 40);
    GodotClipContent {
        revision: sheet.revision,
        animation: if animation.is_empty() {
            "clip".into()
        } else {
            animation
        },
        plays: track.plays,
        frames: track
            .frames
            .iter()
            .filter(|frame| !frame.hidden)
            .map(|frame| GodotClipFrame {
                id: frame.id,
                duration_ms: frame.duration_ms,
            })
            .collect(),
        hidden: track
            .frames
            .iter()
            .filter(|frame| frame.hidden)
            .map(|frame| frame.id)
            .collect(),
        cell: track.canvas,
        pivot: track.root,
        hard_edges: sheet.raster.hard_edges,
    }
}

fn write_failure(error: &io::Error) -> GodotClipError {
    match WriteFailure::from(error) {
        WriteFailure::DiskFull => GodotClipFailure::DiskFull,
        WriteFailure::WriteFailed => GodotClipFailure::WriteFailed,
    }
    .into()
}

impl GodotExports {
    /// Runs one step at a time. A closed Project ends every one of them.
    fn clip_step<T>(
        &self,
        operation: &'static str,
        id: Uuid,
        work: impl FnOnce() -> Result<T, GodotClipError>,
    ) -> Result<T, GodotClipError> {
        let _gate = self
            .project
            .godot_clips
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let project_id = self.project.project.id;
        let result = self
            .ensure_open()
            .map_err(GodotClipError::from)
            .and_then(|()| work())
            // Every write after closing is refused, whatever its step reports.
            .map_err(|error| self.ensure_open().err().map_or(error, Into::into));
        match &result {
            Ok(_) => tracing::info!(%project_id, %id, operation, "Godot clip step done"),
            Err(error) => {
                tracing::warn!(%project_id, %id, operation, ?error, "Godot clip step failed");
            }
        }
        result
    }

    /// What is at the clip's Godot path, and what a delivery would write.
    pub fn clip(&self, asset_id: Uuid, revision_id: Uuid) -> Result<GodotClipView, GodotClipError> {
        self.clip_step("view", asset_id, || {
            let target = self.checked()?;
            let sheet = ApprovedSheet::pack(&self.project, asset_id, Some(revision_id))?;
            let place = self.place(target, asset_id, &sheet)?;
            let clip = content(&sheet);
            let found = place.read();
            let uid = self.uid(&place, &found.animation);
            let draft = Draft::new(&sheet, &place, &clip, uid);
            let after = [
                png_hash(&sheet.png),
                png_hash(draft.text(&clip.frames)?.as_bytes()),
            ];
            let [picture, animation] = self.files(&place, &found, &after);
            let disk = self.look(&place, &found, &draft, &clip.frames)?;
            let scenes = if disk == GodotClipDisk::New {
                GodotClipScenes {
                    names: Vec::new(),
                    complete: true,
                }
            } else {
                let names: Vec<_> = std::iter::once(animation.res_path.clone())
                    .chain(draft.uid)
                    .collect();
                scenes::naming(&place.target.root, self.folder(), &names)
            };
            Ok(GodotClipView {
                asset_id,
                name: sheet.name,
                target: GodotClipTarget {
                    res_folder: place.target.res_path(None),
                    nearest_filter: place.target.nearest_filter,
                },
                picture,
                animation,
                seen: place.seen(&found),
                clip,
                disk,
                scenes,
                deliveries: place
                    .deliveries
                    .into_iter()
                    .map(|record| record.delivery)
                    .collect(),
            })
        })
    }

    /// The identity Godot gave the animation. A deleted file gets it back,
    /// unless Godot moved the file and its identity went along.
    fn uid(&self, place: &Place, disk: &OnDisk) -> Option<String> {
        match disk {
            OnDisk::File(file) => header_uid(&file.bytes),
            OnDisk::Unusable => None,
            OnDisk::Missing => {
                let known = &place.known()?.animation.after;
                let bytes = kept_godot_file(&self.project, known, "tres").ok()?;
                header_uid(&bytes)
                    .filter(|uid| scenes::uid_is_free(&place.target.root, self.folder(), uid))
            }
        }
    }

    fn place(
        &self,
        target: CheckedTarget,
        asset_id: Uuid,
        sheet: &ApprovedSheet,
    ) -> Result<Place, GodotClipError> {
        let records = read_godot_clips(&self.project)?;
        let own = || records.iter().filter(|record| record.asset_id == asset_id);
        let stem = |record: &GodotClipRecord| {
            let name = &record.delivery.picture.name;
            name.strip_suffix(".png").unwrap_or(name).to_owned()
        };
        let open = own().find(|record| record.delivery.status == GodotClipStatus::Open);
        let delivered =
            || own().filter(|record| record.delivery.status == GodotClipStatus::Delivered);
        // A Godot project that moved with its deliveries keeps their paths.
        let last = delivered()
            .find(|record| record.root == target.root)
            .or_else(|| delivered().find(|record| self.holds_delivery(&target, record)));
        if let Some(known) = open.or(last) {
            let kept = stem(known);
            let deliveries = own()
                .filter(|record| {
                    stem(record) == kept
                        && (record.root == target.root
                            || record.root == known.root
                            || last.is_some_and(|last| record.root == last.root))
                })
                .cloned()
                .collect();
            return Ok(Place {
                stem: kept,
                open: open.cloned(),
                last: last.cloned(),
                copied: None,
                deliveries,
                target,
            });
        }
        let free = |candidate: &String| {
            let taken = records.iter().any(|record| {
                record.asset_id != asset_id
                    && record.root == target.root
                    && record.delivery.status != GodotClipStatus::Returned
                    && stem(record) == *candidate
            });
            !taken
                && ["png", "tres"].iter().all(|extension| {
                    let path = target
                        .delivery_folder
                        .join(format!("{candidate}.{extension}"));
                    matches!(OnDisk::read(&path), OnDisk::Missing)
                })
        };
        let plain = sheet
            .file_name
            .strip_suffix(".png")
            .unwrap_or(&sheet.file_name);
        let distinct = format!("{plain}_{}", &asset_id.simple().to_string()[..8]);
        // Scenes in a moved project may still name the earlier files.
        let copied = delivered().next().filter(|record| free(&stem(record)));
        let mut names = copied
            .map(stem)
            .into_iter()
            .chain([plain.to_owned(), distinct]);
        let stem = names.find(free).ok_or(FileOccupied)?;
        Ok(Place {
            // Going back may have left a foreign file, so the next delivery
            // gets other names. Its record still tells what happened.
            deliveries: own()
                .filter(|record| record.root == target.root)
                .cloned()
                .collect(),
            target,
            stem,
            open: None,
            last: None,
            copied: copied.cloned(),
        })
    }

    fn holds_delivery(&self, target: &CheckedTarget, record: &GodotClipRecord) -> bool {
        let on_disk = |name: &str| OnDisk::read(&target.delivery_folder.join(name));
        let picture = on_disk(&record.delivery.picture.name);
        picture.holds(Some(&record.picture.after))
            || self.animation_state(record, &on_disk(&record.delivery.animation.name))
                == AnimationState::Same
    }

    fn animation_state(&self, record: &GodotClipRecord, disk: &OnDisk) -> AnimationState {
        let file = match disk {
            OnDisk::Missing => return AnimationState::Missing,
            OnDisk::Unusable => return AnimationState::Edited,
            OnDisk::File(file) => file,
        };
        if file.sha256 == record.animation.after {
            return AnimationState::Same;
        }
        let ours = kept_godot_file(&self.project, &record.animation.after, "tres")
            .ok()
            .and_then(|bytes| SpriteFrames::read(&bytes));
        match SpriteFrames::read(&file.bytes).zip(ours) {
            Some((found, ours)) if found == ours => AnimationState::Same,
            Some((found, ours)) if found.differs_only_in_timing(&ours) => {
                AnimationState::Retimed(found.durations_ms)
            }
            _ => AnimationState::Edited,
        }
    }

    /// Both files at their paths, compared with the hashes they would get.
    fn files(&self, place: &Place, disk: &OnDiskPair, after: &[String; 2]) -> [GodotClipFile; 2] {
        let [picture, animation] = after;
        let last = place.last.as_ref();
        let compare =
            |disk: &OnDisk, after: &String, delivered: &dyn Fn(&GodotClipRecord) -> bool| {
                if matches!(disk, OnDisk::Missing) {
                    GodotClipFileBefore::Nothing
                } else if disk.holds(Some(after)) {
                    GodotClipFileBefore::Same
                } else if last.is_some_and(delivered) {
                    GodotClipFileBefore::Delivered
                } else {
                    GodotClipFileBefore::Edited
                }
            };
        let picture = compare(&disk.picture, picture, &|last| {
            disk.picture.holds(Some(&last.picture.after))
        });
        let animation = compare(&disk.animation, animation, &|last| {
            self.animation_state(last, &disk.animation) == AnimationState::Same
        });
        [
            place.file(Part::Picture, picture),
            place.file(Part::Animation, animation),
        ]
    }

    fn look(
        &self,
        place: &Place,
        disk: &OnDiskPair,
        draft: &Draft,
        asked: &[GodotClipFrame],
    ) -> Result<GodotClipDisk, GodotClipError> {
        if let Some(open) = &place.open {
            // Finishing and going back work in the project it was started for.
            let folder = self.target_of(open)?.delivery_folder;
            let now = |part: Part| {
                OnDisk::read(&folder.join(&part.file(open).name)).since(part.bytes(open))
            };
            return Ok(GodotClipDisk::Open {
                delivery_id: open.delivery.delivery_id,
                picture: now(Part::Picture),
                animation: now(Part::Animation),
            });
        }
        let Some(last) = &place.last else {
            return Ok(GodotClipDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let picture = match &disk.picture {
            OnDisk::Missing => GodotClipFileOnDisk::Missing,
            disk if disk.holds(Some(&last.picture.after)) => GodotClipFileOnDisk::Same,
            _ => GodotClipFileOnDisk::Edited,
        };
        let state = self.animation_state(last, &disk.animation);
        let animation = match state {
            AnimationState::Same => GodotClipFileOnDisk::Same,
            AnimationState::Missing => GodotClipFileOnDisk::Missing,
            AnimationState::Retimed(_) | AnimationState::Edited => GodotClipFileOnDisk::Edited,
        };
        let timing = match state {
            AnimationState::Retimed(durations) => Some(godot_timing(last, Some(&durations), asked)),
            // Timing that an earlier delivery kept is lost just as silently.
            AnimationState::Same => {
                Some(godot_timing(last, None, asked)).filter(|(_, kept)| kept != asked)
            }
            AnimationState::Edited | AnimationState::Missing => None,
        };
        let timing = timing
            .map(|(on_disk, kept)| -> Result<_, GodotClipError> {
                let text = draft.text(&kept)?;
                Ok(GodotClipEditedTiming {
                    on_disk,
                    kept,
                    kept_changes: !disk.animation.holds(Some(&png_hash(text.as_bytes()))),
                })
            })
            .transpose()?;
        if (picture, animation) == (GodotClipFileOnDisk::Same, GodotClipFileOnDisk::Same) {
            return Ok(GodotClipDisk::Delivered {
                delivery_id,
                timing,
            });
        }
        Ok(GodotClipDisk::Edited {
            delivery_id,
            picture,
            animation,
            timing,
        })
    }

    /// Records the delivery and keeps the files it replaces. Nothing in the
    /// Godot project changes yet.
    pub fn start_clip(
        &self,
        input: &StartGodotClipInput,
    ) -> Result<GodotClipDelivery, GodotClipError> {
        self.clip_step("start", input.asset_id, || {
            let target = self.checked()?;
            let sheet =
                ApprovedSheet::pack(&self.project, input.asset_id, Some(input.revision_id))?;
            let place = self.place(target, input.asset_id, &sheet)?;
            let mut clip = content(&sheet);
            let approved = clip.frames.clone();
            let found = place.read();
            let uid = self.uid(&place, &found.animation);
            let draft = Draft::new(&sheet, &place, &clip, uid);
            let (last, timing) = match self.look(&place, &found, &draft, &approved)? {
                GodotClipDisk::Open { .. } => return Err(DeliveryChanged.into()),
                GodotClipDisk::New => (None, None),
                GodotClipDisk::Delivered {
                    delivery_id,
                    timing,
                }
                | GodotClipDisk::Edited {
                    delivery_id,
                    timing,
                    ..
                } => (Some(delivery_id), timing),
            };
            if last != input.replaces || place.seen(&found) != input.seen {
                return Err(DeliveryChanged.into());
            }
            if input.timing == GodotClipTiming::Godot {
                clip.frames = timing.ok_or(DeliveryChanged)?.kept;
            }
            let text = draft.text(&clip.frames)?;
            let after = [png_hash(&sheet.png), png_hash(text.as_bytes())];
            let files = self.files(&place, &found, &after);

            let keep = |part: Part, before: &OnDisk, after: &[u8]| {
                let keep = |bytes: &[u8]| keep_godot_file(&self.project, bytes, part.extension());
                Ok::<_, GodotClipError>(GodotClipBytes {
                    before: match before {
                        OnDisk::Missing => None,
                        OnDisk::File(file) => Some(keep(&file.bytes)?),
                        OnDisk::Unusable => return Err(FileOccupied.into()),
                    },
                    after: keep(after)?,
                    unconfirmed: false,
                })
            };
            let kept = [
                keep(Part::Picture, &found.picture, &sheet.png)?,
                keep(Part::Animation, &found.animation, text.as_bytes())?,
            ];
            let now = OffsetDateTime::now_utc();
            let [picture, animation] = files.map(|file| GodotClipDeliveryFile {
                name: file.name,
                res_path: file.res_path,
                before: file.before,
                state: Waiting,
            });
            let mut record = GodotClipRecord::new(
                self.project.project.id,
                input.asset_id,
                place.target.root.clone(),
                draft.first,
                kept,
                approved,
                GodotClipDelivery {
                    delivery_id: Uuid::new_v4(),
                    status: GodotClipStatus::Open,
                    started_at: now,
                    updated_at: now,
                    clip,
                    timing: input.timing,
                    replaces: input.replaces,
                    res_folder: place.target.res_path(None),
                    picture,
                    animation,
                    failure: None,
                    check: None,
                },
            );
            record.sequence = read_godot_clips(&self.project)?
                .first()
                .map_or(1, |newest| newest.sequence.saturating_add(1));
            save_godot_clip(&self.project, &record, RecordOf::Plan)?;
            Ok(record.delivery)
        })
    }

    fn record(&self, delivery_id: Uuid) -> Result<GodotClipRecord, GodotClipError> {
        read_godot_clips(&self.project)?
            .into_iter()
            .find(|record| record.delivery.delivery_id == delivery_id)
            .ok_or_else(|| DeliveryUnavailable.into())
    }

    /// The Godot project of an open delivery. When that folder is gone, the
    /// target chosen since then takes its place, so no delivery stays stuck.
    fn target_of(&self, record: &GodotClipRecord) -> Result<CheckedTarget, GodotTargetError> {
        CheckedTarget::check(&record.root, self.folder()).or_else(|error| match error {
            GodotTargetError::GodotRootMissing | GodotTargetError::NotGodotProject => {
                self.checked().map_err(|_| error)
            }
            _ => Err(error),
        })
    }

    /// Writes the next waiting file and reads it back.
    pub fn advance_clip(&self, delivery_id: Uuid) -> Result<GodotClipDelivery, GodotClipError> {
        self.clip_step("advance", delivery_id, || {
            let mut record = self.record(delivery_id)?;
            match record.delivery.status {
                GodotClipStatus::Open => {}
                GodotClipStatus::Delivered => return Ok(record.delivery),
                GodotClipStatus::Returned => return Err(DeliveryChanged.into()),
            }
            let result = self.write_next(&mut record);
            // A published file is recorded even when the Project closed
            // meanwhile. Its lease is still held.
            let of = match result {
                Ok(Step::Published | Step::Misread) => RecordOf::Publication,
                Ok(Step::Known) | Err(_) => {
                    self.ensure_open()?;
                    RecordOf::Plan
                }
            };
            let failure = match result {
                Ok(Step::Published | Step::Known) => None,
                Ok(Step::Misread) => Some(ReadBackFailed.into()),
                Err(error) => Some(error),
            };
            if let Some(error) = failure {
                tracing::warn!(%delivery_id, ?error, "Godot clip file not written");
            }
            record.delivery.failure = failure;
            record.delivery.updated_at = OffsetDateTime::now_utc();
            save_godot_clip(&self.project, &record, of)?;
            Ok(record.delivery)
        })
    }

    fn write_next(&self, record: &mut GodotClipRecord) -> Result<Step, GodotClipError> {
        let target = self.target_of(record)?;
        record.root.clone_from(&target.root);
        self.clean_staging(&target, record);
        let mut next = None;
        for part in PARTS {
            let path = target.delivery_folder.join(&part.file(record).name);
            let disk = OnDisk::read(&path);
            let now = disk.since(part.bytes(record));
            // Either one makes a pair that does not belong together.
            if matches!(now, GodotClipOpenFile::Other | GodotClipOpenFile::Missing) {
                return Err(FilesChanged.into());
            }
            if part.file(record).state != Written || now != GodotClipOpenFile::After {
                next.get_or_insert((part, path, disk, now));
            }
        }
        let mut step = Step::Known;
        if let Some((part, path, disk, now)) = next {
            // A crash after the write leaves only the record to catch up.
            if now != GodotClipOpenFile::After {
                if now == GodotClipOpenFile::Misread {
                    self.keep_misread(part, &disk)?;
                }
                let after = &part.bytes(record).after;
                let after = kept_godot_file(&self.project, after, part.extension())?;
                let id = record.delivery.delivery_id;
                if !self.replace(&target, &path, &disk, Some(&after), id)? {
                    part.doubt(record);
                    return Ok(Step::Misread);
                }
                step = Step::Published;
            }
            part.settle(record, Written);
        }
        if PARTS.iter().all(|part| part.file(record).state == Written) {
            record.delivery.status = GodotClipStatus::Delivered;
        }
        Ok(step)
    }

    /// Whatever is where our file should be may be worth something to the user.
    fn keep_misread(&self, part: Part, disk: &OnDisk) -> Result<(), GodotClipError> {
        if let OnDisk::File(file) = disk {
            keep_godot_file(&self.project, &file.bytes, part.extension())?;
        }
        Ok(())
    }

    /// Ends an open delivery. Its files are put back as they were before it,
    /// except the ones someone else changed.
    pub fn return_clip(&self, delivery_id: Uuid) -> Result<GodotClipDelivery, GodotClipError> {
        self.clip_step("return", delivery_id, || {
            let mut record = self.record(delivery_id)?;
            match record.delivery.status {
                GodotClipStatus::Open => {}
                GodotClipStatus::Returned => return Ok(record.delivery),
                GodotClipStatus::Delivered => return Err(DeliveryChanged.into()),
            }
            let target = self.target_of(&record)?;
            self.clean_staging(&target, &record);
            let mut of = RecordOf::Plan;
            // The other way round than they were written, so the animation
            // never names cells of an older picture on its own.
            for part in PARTS.into_iter().rev() {
                let path = target.delivery_folder.join(&part.file(&record).name);
                let disk = OnDisk::read(&path);
                let GodotClipBytes { before, after, .. } = part.bytes(&record).clone();
                let now = disk.since(part.bytes(&record));
                let state = match now {
                    GodotClipOpenFile::Other | GodotClipOpenFile::Missing => Left,
                    GodotClipOpenFile::Before
                        if part.bytes(&record).unconfirmed
                            || matches!(part.file(&record).state, Written | Restored) =>
                    {
                        Restored
                    }
                    GodotClipOpenFile::Before => Untouched,
                    GodotClipOpenFile::After if before.as_ref() == Some(&after) => Untouched,
                    GodotClipOpenFile::After | GodotClipOpenFile::Misread => {
                        if now == GodotClipOpenFile::Misread {
                            self.keep_misread(part, &disk)?;
                        }
                        let before = before
                            .map(|sha256| kept_godot_file(&self.project, &sha256, part.extension()))
                            .transpose()?;
                        if !self.replace(&target, &path, &disk, before.as_deref(), delivery_id)? {
                            if before.is_some() {
                                part.doubt(&mut record);
                                save_godot_clip(&self.project, &record, RecordOf::Publication)?;
                            }
                            return Err(ReadBackFailed.into());
                        }
                        of = RecordOf::Publication;
                        Restored
                    }
                };
                part.settle(&mut record, state);
                if of == RecordOf::Publication {
                    record.delivery.updated_at = OffsetDateTime::now_utc();
                    save_godot_clip(&self.project, &record, of)?;
                }
            }
            record.delivery.status = GodotClipStatus::Returned;
            record.delivery.failure = None;
            record.delivery.updated_at = OffsetDateTime::now_utc();
            save_godot_clip(&self.project, &record, of)?;
            Ok(record.delivery)
        })
    }

    /// A crash leaves at most this one file beside the destination. Its name
    /// holds the id of an open delivery, but a copy of the Project may be
    /// writing that delivery too.
    fn clean_staging(&self, target: &CheckedTarget, record: &GodotClipRecord) {
        let delivery_id = record.delivery.delivery_id;
        let path = temp_path(&target.delivery_folder, delivery_id);
        let clean = || -> io::Result<()> {
            let Some(metadata) = temp_metadata(&path)?.filter(fs::Metadata::is_file) else {
                return Ok(());
            };
            let Some(file) = open_locked_temp(&path, &metadata)? else {
                return Ok(());
            };
            for part in PARTS {
                let bytes = part.bytes(record);
                for sha256 in std::iter::once(&bytes.after).chain(&bytes.before) {
                    let Ok(pending) = kept_godot_file(&self.project, sha256, part.extension())
                    else {
                        continue;
                    };
                    (&file).rewind()?;
                    if read_prefix(&file, &pending)? {
                        return remove_opened(&path, &file);
                    }
                }
            }
            Ok(())
        };
        if let Err(error) = clean() {
            tracing::warn!(%delivery_id, kind = ?error.kind(), "Godot clip staging cleanup failed");
        }
    }

    /// Makes `path` hold `bytes`, or nothing, if it still is what `seen` read.
    /// An error means nothing was published. Otherwise tells whether it read
    /// back right.
    fn replace(
        &self,
        target: &CheckedTarget,
        path: &Path,
        seen: &OnDisk,
        bytes: Option<&[u8]>,
        delivery_id: Uuid,
    ) -> Result<bool, GodotClipError> {
        hide_working_files(self.folder(), target)?;
        let folders = TouchedFolders::open(target).map_err(|error| write_failure(&error))?;
        let folder = &target.delivery_folder;
        let seen = match seen {
            OnDisk::File(file) => Some(file),
            _ => None,
        };
        let result = (|| {
            let io = |error: io::Error| write_failure(&error);
            let staged = bytes
                .map(|bytes| -> Result<StagedFile, GodotClipError> {
                    let mut staged = StagedFile::begin(folder, delivery_id, None).map_err(io)?;
                    let file = &mut staged.file;
                    file.write_all(bytes)
                        .and_then(|()| file.sync_all())
                        .map_err(io)?;
                    if let Some(seen) = seen {
                        advance_modified(file, seen.modified).map_err(io)?;
                    }
                    file.rewind().map_err(io)?;
                    let stored =
                        project_files::read_file_bounded(file, project_files::MAX_PNG_BYTES);
                    if stored.map_err(io)? != bytes {
                        return Err(ReadBackFailed.into());
                    }
                    Ok(staged)
                })
                .transpose()?;
            self.project
                .commit_publication(|| {
                    if check_destination(path, seen.map(|file| file.version.as_str())).is_err() {
                        return Ok(Err(FilesChanged.into()));
                    }
                    let published = match (&staged, seen) {
                        (Some(staged), Some(_)) => fs::rename(&staged.path, path),
                        (Some(staged), None) => publish_new(&staged.path, path),
                        (None, _) => fs::remove_file(path),
                    };
                    Ok(published.map_err(|error| {
                        if error.kind() == io::ErrorKind::AlreadyExists {
                            FilesChanged.into()
                        } else {
                            write_failure(&error)
                        }
                    }))
                })
                .map_err(|_: ProjectError| GodotTargetError::ProjectRequired)
                .map_err(GodotClipError::from)??;
            // Its lock would stop the read below on Windows.
            drop(staged);
            let synced = project_files::sync_directory(folder).is_ok();
            let read_back = match (OnDisk::read(path), bytes) {
                (OnDisk::File(file), Some(bytes)) => file.bytes == bytes,
                (OnDisk::Missing, None) => true,
                _ => false,
            };
            Ok(synced && read_back)
        })();
        folders.show_change(self.project.project.id);
        result
    }

    /// Stores what the user saw in Godot on its delivery.
    pub fn record_clip_check(
        &self,
        delivery_id: Uuid,
        results: GodotCheckResults,
    ) -> Result<GodotClipDelivery, GodotClipError> {
        self.clip_step("check", delivery_id, || {
            let mut record = self.record(delivery_id)?;
            if record.delivery.status != GodotClipStatus::Delivered {
                return Err(DeliveryChanged.into());
            }
            let godot_version = self
                .target_of(&record)
                .ok()
                .and_then(|target| target.version)
                .map(|version| version.to_string());
            record.delivery.check = Some(GodotCheck {
                recorded_at: OffsetDateTime::now_utc(),
                godot_version,
                results,
            });
            save_godot_clip(&self.project, &record, RecordOf::Plan)?;
            Ok(record.delivery)
        })
    }

    /// The delivered file to show in its folder: the animation, or the picture
    /// when only that one exists.
    pub fn clip_delivery_path(&self, delivery_id: Uuid) -> Result<Option<PathBuf>, GodotClipError> {
        self.clip_step("path", delivery_id, || {
            let record = self.record(delivery_id)?;
            let target = self.target_of(&record)?;
            Ok([&record.delivery.animation, &record.delivery.picture]
                .into_iter()
                .map(|file| target.delivery_folder.join(&file.name))
                .find(|path| fs::symlink_metadata(path).is_ok_and(|found| found.is_file())))
        })
    }

    /// The clip files of this Project that are at their path in `folder`.
    pub(super) fn clip_files_in(&self, root: &Path, folder: &Path) -> Vec<PathBuf> {
        let records = read_godot_clips(&self.project).unwrap_or_default();
        let mut found = Vec::new();
        for record in &records {
            for (file, bytes) in [
                (&record.delivery.picture, &record.picture),
                (&record.delivery.animation, &record.animation),
            ] {
                if file.state != Written {
                    continue;
                }
                let path = folder.join(&file.name);
                let disk = OnDisk::read(&path);
                if disk.holds(Some(&bytes.after))
                    || (record.root == root && !matches!(disk, OnDisk::Missing))
                {
                    found.push(path);
                }
            }
        }
        found
    }
}

#[derive(PartialEq, Eq)]
enum AnimationState {
    Same,
    /// Only durations differ; these are the ones on disk.
    Retimed(Vec<u32>),
    Edited,
    Missing,
}

/// How one step of a delivery ended.
#[derive(Clone, Copy)]
enum Step {
    Published,
    /// A file was published, but it did not read back right.
    Misread,
    /// The file was already there; only the record had to follow.
    Known,
}

/// The delivered frames with the durations on disk, and the asked ones with
/// what was edited in Godot. An edit is judged against the durations of the
/// delivered Revision, so one that an earlier delivery kept counts as well.
fn godot_timing(
    last: &GodotClipRecord,
    durations_ms: Option<&[u32]>,
    asked: &[GodotClipFrame],
) -> (Vec<GodotClipFrame>, Vec<GodotClipFrame>) {
    let mut on_disk = last.delivery.clip.frames.clone();
    for (frame, duration_ms) in on_disk.iter_mut().zip(durations_ms.unwrap_or_default()) {
        frame.duration_ms = *duration_ms;
    }
    let kept = asked
        .iter()
        .map(|frame| {
            on_disk
                .iter()
                .find(|now| now.id == frame.id && !last.approved.contains(now))
                .map_or(*frame, |edited| *edited)
        })
        .collect();
    (on_disk, kept)
}
