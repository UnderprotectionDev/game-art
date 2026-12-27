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
    staging::{StagedFile, temp_path},
    write_png::{advance_modified, check_destination, publish_new, read_unchanged},
};
use crate::{
    animations::clip_editor::{ApprovedSheet, Canvas, Point, WriteFailure},
    projects::ProjectError,
    storage::project_files::{
        self, GodotClipBytes, GodotClipRecord, keep_godot_file, kept_godot_file, png_hash,
        read_godot_clips, save_godot_clip,
    },
};
use GodotClipFailure::{
    DeliveryChanged, DeliveryUnavailable, FileOccupied, FilesChanged, HistoryUnreadable,
    ReadBackFailed,
};
use GodotClipFileState::{Restored, Untouched, Waiting, Written};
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

impl Part {
    fn extension(self) -> &'static str {
        match self {
            Self::Picture => "png",
            Self::Animation => "tres",
        }
    }

    fn file(self, record: &mut GodotClipRecord) -> &mut GodotClipDeliveryFile {
        match self {
            Self::Picture => &mut record.delivery.picture,
            Self::Animation => &mut record.delivery.animation,
        }
    }

    fn bytes(self, record: &GodotClipRecord) -> &GodotClipBytes {
        match self {
            Self::Picture => &record.picture,
            Self::Animation => &record.animation,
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
}

/// Where a clip goes in the Godot project, and what we know is there.
struct Place {
    target: CheckedTarget,
    /// The shared stem of both files.
    stem: String,
    open: Option<Uuid>,
    /// The last delivery to this path that was not put back.
    last: Option<GodotClipRecord>,
    deliveries: Vec<GodotClipRecord>,
}

impl Place {
    fn path(&self, part: Part) -> PathBuf {
        let name = format!("{}.{}", self.stem, part.extension());
        self.target.delivery_folder.join(name)
    }

    fn file(&self, part: Part) -> GodotClipFile {
        let path = self.path(part);
        GodotClipFile {
            name: format!("{}.{}", self.stem, part.extension()),
            res_path: self.target.res_path(Some(&path)),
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
            let disk = self.look(&place, &clip.frames);
            let animation = place.file(Part::Animation);
            let scenes = if disk == GodotClipDisk::New {
                Vec::new()
            } else {
                let uid = match OnDisk::read(&place.path(Part::Animation)) {
                    OnDisk::File(file) => header_uid(&file.bytes),
                    _ => None,
                };
                let names: Vec<_> = std::iter::once(animation.res_path.clone())
                    .chain(uid)
                    .collect();
                scenes::naming(&place.target.root, self.folder(), &names)
            };
            Ok(GodotClipView {
                asset_id,
                name: sheet.name,
                target: GodotClipTarget {
                    root: place.target.root.clone(),
                    res_folder: place.target.res_path(None),
                    nearest_filter: place.target.nearest_filter,
                },
                picture: place.file(Part::Picture),
                animation,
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
                open: open.map(|record| record.delivery.delivery_id),
                last: last.cloned(),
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
        let stem = delivered()
            .next()
            .map(stem)
            .into_iter()
            .chain([plain.to_owned(), distinct])
            .find(free)
            .ok_or(FileOccupied)?;
        Ok(Place {
            deliveries: own()
                .filter(|record| {
                    record.root == target.root
                        && record.delivery.picture.name == format!("{stem}.png")
                })
                .cloned()
                .collect(),
            target,
            stem,
            open: None,
            last: None,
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

    fn look(&self, place: &Place, asked: &[GodotClipFrame]) -> GodotClipDisk {
        if let Some(delivery_id) = place.open {
            return GodotClipDisk::Open { delivery_id };
        }
        let Some(last) = &place.last else {
            return GodotClipDisk::New;
        };
        let delivery_id = last.delivery.delivery_id;
        let picture = match OnDisk::read(&place.path(Part::Picture)) {
            OnDisk::Missing => GodotClipFileOnDisk::Missing,
            disk if disk.holds(Some(&last.picture.after)) => GodotClipFileOnDisk::Same,
            _ => GodotClipFileOnDisk::Edited,
        };
        let state = self.animation_state(last, &OnDisk::read(&place.path(Part::Animation)));
        let animation = match state {
            AnimationState::Same => GodotClipFileOnDisk::Same,
            AnimationState::Missing => GodotClipFileOnDisk::Missing,
            AnimationState::Retimed(_) | AnimationState::Edited => GodotClipFileOnDisk::Edited,
        };
        if (picture, animation) == (GodotClipFileOnDisk::Same, GodotClipFileOnDisk::Same) {
            return GodotClipDisk::Delivered { delivery_id };
        }
        let timing = match state {
            AnimationState::Retimed(durations) if picture == GodotClipFileOnDisk::Same => {
                Some(edited_timing(&last.delivery.clip.frames, &durations, asked))
            }
            _ => None,
        };
        GodotClipDisk::Edited {
            delivery_id,
            picture,
            animation,
            timing,
        }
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
            let (seen, timing) = match self.look(&place, &clip.frames) {
                GodotClipDisk::Open { .. } => return Err(DeliveryChanged.into()),
                GodotClipDisk::New => (None, None),
                GodotClipDisk::Delivered { delivery_id } => (Some(delivery_id), None),
                GodotClipDisk::Edited {
                    delivery_id,
                    timing,
                    ..
                } => (Some(delivery_id), timing),
            };
            if seen != input.replaces {
                return Err(DeliveryChanged.into());
            }
            if input.timing == GodotClipTiming::Godot {
                clip.frames = timing.ok_or(DeliveryChanged)?.kept;
            }

            let own = anchor(clip.pivot, clip.cell);
            let first = place.last.as_ref().map_or(own, |last| last.anchor);
            let padding = Padding::keeping(first, own);
            let (picture, animation) = (place.file(Part::Picture), place.file(Part::Animation));
            let previous = [Part::Picture, Part::Animation].map(|part| {
                match OnDisk::read(&place.path(part)) {
                    OnDisk::Missing => Ok(None),
                    OnDisk::File(file) => Ok(Some(file.bytes)),
                    OnDisk::Unusable => Err(FileOccupied),
                }
            });
            let [previous_picture, previous_animation] = previous;
            let (previous_picture, previous_animation) = (previous_picture?, previous_animation?);
            let frames = SpriteFrames {
                picture: picture.res_path.clone(),
                animation: clip.animation.clone(),
                plays: clip.plays,
                pivot: Point {
                    x: clip.pivot.x + padding.left,
                    y: clip.pivot.y + padding.top,
                },
                cells: cells(&sheet, padding),
                durations_ms: clip.frames.iter().map(|frame| frame.duration_ms).collect(),
            };
            let uid = previous_animation.as_deref().and_then(header_uid);
            let text = frames.write(&clip.frames, uid.as_deref());
            if SpriteFrames::read(text.as_bytes()).as_ref() != Some(&frames) {
                return Err(GodotClipFailure::ClipUnavailable.into());
            }

            let keep = |part: Part, before: Option<Vec<u8>>, after: &[u8]| {
                let keep = |bytes: &[u8]| keep_godot_file(&self.project, bytes, part.extension());
                Ok(GodotClipBytes {
                    before: before.as_deref().map(keep).transpose()?,
                    after: keep(after)?,
                })
            };
            let kept = keep(Part::Picture, previous_picture, &sheet.png)
                .and_then(|picture| {
                    let animation = keep(Part::Animation, previous_animation, text.as_bytes())?;
                    Ok([picture, animation])
                })
                .map_err(|error: io::Error| match WriteFailure::from(&error) {
                    WriteFailure::DiskFull => GodotClipFailure::DiskFull,
                    WriteFailure::WriteFailed => HistoryUnreadable,
                })?;
            let now = OffsetDateTime::now_utc();
            let waiting = |file: GodotClipFile| GodotClipDeliveryFile {
                name: file.name,
                res_path: file.res_path,
                state: Waiting,
            };
            let mut record = GodotClipRecord::new(
                self.project.project.id,
                input.asset_id,
                place.target.root.clone(),
                first,
                kept,
                GodotClipDelivery {
                    delivery_id: Uuid::new_v4(),
                    status: GodotClipStatus::Open,
                    started_at: now,
                    updated_at: now,
                    clip,
                    timing: input.timing,
                    replaces: input.replaces,
                    res_folder: place.target.res_path(None),
                    picture: waiting(picture),
                    animation: waiting(animation),
                    failure: None,
                    check: None,
                },
            );
            record.sequence = read_godot_clips(&self.project)?
                .first()
                .map_or(1, |newest| newest.sequence.saturating_add(1));
            save_godot_clip(&self.project, &record)?;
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
            let failure = self.write_next(&mut record).err();
            self.ensure_open()?;
            if let Some(error) = failure {
                tracing::warn!(%delivery_id, ?error, "Godot clip file not written");
            }
            record.delivery.failure = failure;
            record.delivery.updated_at = OffsetDateTime::now_utc();
            save_godot_clip(&self.project, &record)?;
            Ok(record.delivery)
        })
    }

    fn write_next(&self, record: &mut GodotClipRecord) -> Result<(), GodotClipError> {
        let target = self.target_of(record)?;
        record.root.clone_from(&target.root);
        clean_staging(&target, record.delivery.delivery_id);
        let mut next = None;
        for part in [Part::Animation, Part::Picture] {
            let path = target.delivery_folder.join(&part.file(record).name);
            let bytes = part.bytes(record).clone();
            // Going back may have stopped between the file and the record.
            if part.file(record).state == Written
                && bytes.before.as_ref() != Some(&bytes.after)
                && OnDisk::read(&path).holds(bytes.before.as_ref())
            {
                part.file(record).state = Restored;
            }
            if part.file(record).state != Written {
                next = Some((part, path, bytes));
            }
        }
        if let Some((part, path, bytes)) = next {
            let disk = OnDisk::read(&path);
            // A crash after the write leaves only the record to catch up.
            if !disk.holds(Some(&bytes.after)) {
                if !disk.holds(bytes.before.as_ref()) {
                    return Err(FilesChanged.into());
                }
                let after = kept_godot_file(&self.project, &bytes.after, part.extension())?;
                let id = record.delivery.delivery_id;
                self.replace(&target, &path, &disk, Some(&after), id)?;
            }
            part.file(record).state = Written;
        }
        if record.delivery.picture.state == Written && record.delivery.animation.state == Written {
            record.delivery.status = GodotClipStatus::Delivered;
        }
        Ok(())
    }

    /// Puts every written file back as it was before an open delivery.
    pub fn return_clip(&self, delivery_id: Uuid) -> Result<GodotClipDelivery, GodotClipError> {
        self.clip_step("return", delivery_id, || {
            let mut record = self.record(delivery_id)?;
            match record.delivery.status {
                GodotClipStatus::Open => {}
                GodotClipStatus::Returned => return Ok(record.delivery),
                GodotClipStatus::Delivered => return Err(DeliveryChanged.into()),
            }
            let target = self.target_of(&record)?;
            let moved = target.root != record.root;
            clean_staging(&target, delivery_id);
            let mut undo = Vec::new();
            // The other way round than they were written, so the animation
            // never names cells of an older picture on its own.
            for part in [Part::Animation, Part::Picture] {
                let path = target.delivery_folder.join(&part.file(&mut record).name);
                let disk = OnDisk::read(&path);
                let GodotClipBytes { before, after } = part.bytes(&record).clone();
                let ours = part.file(&mut record).state == Written;
                if disk.holds(before.as_ref()) || (moved && matches!(disk, OnDisk::Missing)) {
                    if ours {
                        part.file(&mut record).state = Restored;
                    }
                } else if disk.holds(Some(&after)) || (ours && matches!(disk, OnDisk::Missing)) {
                    undo.push((part, path, disk, before));
                } else if ours {
                    return Err(FilesChanged.into());
                }
            }
            for (part, path, disk, before) in undo {
                let before = before
                    .map(|sha256| kept_godot_file(&self.project, &sha256, part.extension()))
                    .transpose()?;
                self.replace(&target, &path, &disk, before.as_deref(), delivery_id)?;
                part.file(&mut record).state = Restored;
                record.delivery.updated_at = OffsetDateTime::now_utc();
                save_godot_clip(&self.project, &record)?;
            }
            for part in [Part::Picture, Part::Animation] {
                let file = part.file(&mut record);
                if file.state == Waiting {
                    file.state = Untouched;
                }
            }
            record.delivery.status = GodotClipStatus::Returned;
            record.delivery.failure = None;
            record.delivery.updated_at = OffsetDateTime::now_utc();
            save_godot_clip(&self.project, &record)?;
            Ok(record.delivery)
        })
    }

    /// Makes `path` hold `bytes`, or nothing, if it still is what `seen` read.
    fn replace(
        &self,
        target: &CheckedTarget,
        path: &Path,
        seen: &OnDisk,
        bytes: Option<&[u8]>,
        delivery_id: Uuid,
    ) -> Result<(), GodotClipError> {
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
            project_files::sync_directory(folder).map_err(io)?;
            let read_back = match (OnDisk::read(path), bytes) {
                (OnDisk::File(file), Some(bytes)) => file.bytes == bytes,
                (OnDisk::Missing, None) => true,
                _ => false,
            };
            read_back.then_some(()).ok_or_else(|| ReadBackFailed.into())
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
            save_godot_clip(&self.project, &record)?;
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

fn edited_timing(
    delivered: &[GodotClipFrame],
    durations_ms: &[u32],
    asked: &[GodotClipFrame],
) -> GodotClipEditedTiming {
    let on_disk: Vec<_> = delivered
        .iter()
        .zip(durations_ms)
        .map(|(frame, &duration_ms)| GodotClipFrame {
            id: frame.id,
            duration_ms,
        })
        .collect();
    let kept = asked
        .iter()
        .map(|frame| {
            on_disk
                .iter()
                .zip(delivered)
                .find(|(edited, delivered)| edited.id == frame.id && edited != delivered)
                .map_or(*frame, |(edited, _)| *edited)
        })
        .collect();
    GodotClipEditedTiming { on_disk, kept }
}

/// A crash leaves at most this one file beside the destination. Its name holds
/// the id of the delivery whose record is still open.
fn clean_staging(target: &CheckedTarget, delivery_id: Uuid) {
    let path = temp_path(&target.delivery_folder, delivery_id);
    if fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file())
        && let Err(error) = fs::remove_file(&path)
    {
        tracing::warn!(%delivery_id, kind = ?error.kind(), "Godot clip staging cleanup failed");
    }
}
