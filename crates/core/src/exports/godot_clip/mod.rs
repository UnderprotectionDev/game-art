//! Delivers an approved clip as one PNG and one `SpriteFrames`.
mod model;
mod record;
pub(super) mod sprite_frames;

pub use model::*;
pub(super) use record::GodotClipRecord;

use super::{
    GodotDeliveryStatus, GodotExports, GodotFileOnDisk, GodotPlannedFile, GodotScenes,
    file_name::ascii_stem,
    godot::CheckedTarget,
    godot_files::{OnDisk, OnDiskPair, pair_names},
};
use crate::{
    animations::{
        ClipPlays,
        clip_editor::{ApprovedSheet, Canvas, Point},
    },
    storage::project_files::{GODOT_RECORD_VERSION, kept_godot_file, png_hash},
};
use GodotClipFailure::DeliveryChanged;
use sprite_frames::{Animation, Cell, Entry, Rect, SpriteFrames, Timing};
use std::sync::Arc;
use time::OffsetDateTime;
use uuid::Uuid;

type Place = super::godot_files::Place<GodotClipRecord>;

/// The `SpriteFrames` a delivery writes, but for its durations.
struct Draft {
    /// The anchor every delivery to this path keeps.
    first: Point,
    name: String,
    plays: ClipPlays,
    pivot: Point,
    cells: Vec<Cell>,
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
            name: clip.animation.clone(),
            plays: clip.plays,
            pivot: Point {
                x: clip.pivot.x + padding.left,
                y: clip.pivot.y + padding.top,
            },
            cells: cells(sheet, &place.picture_res_path(), padding),
            uid,
        }
    }

    fn text(&self, frames: &[GodotClipFrame]) -> Result<String, GodotClipError> {
        let animation = Animation {
            plays: self.plays,
            cells: self.cells.clone(),
            timing: Timing::of(frames),
        };
        let resource = SpriteFrames {
            pivot: self.pivot,
            animations: [(self.name.clone(), animation)].into(),
        };
        let entry = Entry {
            name: self.name.clone(),
            picture_id: "1".into(),
            cell_ids: frames
                .iter()
                .map(|frame| format!("frame_{}", frame.id))
                .collect(),
        };
        written(&resource, &[entry], self.uid.as_deref())
    }
}

/// The resource's text, read back before anyone uses it.
pub(super) fn written(
    resource: &SpriteFrames,
    entries: &[Entry],
    uid: Option<&str>,
) -> Result<String, GodotClipError> {
    let text = resource.write(entries, uid);
    if SpriteFrames::read(text.as_bytes()).as_ref() == Some(resource) {
        Ok(text)
    } else {
        Err(GodotClipFailure::ClipUnavailable.into())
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

fn cells(sheet: &ApprovedSheet, picture: &str, padding: Padding) -> Vec<Cell> {
    let picture = Arc::<str>::from(picture);
    let Canvas { width, height } = sheet.track.canvas;
    (0..)
        .zip(drawn_areas(sheet))
        .map(|(column, drawn)| Cell {
            picture: Arc::clone(&picture),
            region: Rect {
                x: f64::from(column * width) + drawn.x,
                ..drawn
            },
            margin: Rect {
                x: drawn.x + f64::from(padding.left),
                y: drawn.y + f64::from(padding.top),
                width: f64::from(width) - drawn.width + f64::from(padding.left + padding.right),
                height: f64::from(height) - drawn.height + f64::from(padding.top + padding.bottom),
            },
        })
        .collect()
}

/// The part of each cell that holds pixels, in cell px. An empty cell counts
/// in full.
pub(super) fn drawn_areas(sheet: &ApprovedSheet) -> Vec<Rect> {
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
            Rect {
                x: left.into(),
                y: top.into(),
                width: (right - left).into(),
                height: (bottom - top).into(),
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

impl GodotExports {
    /// What is at the clip's Godot path, and what a delivery would write.
    pub fn clip(&self, asset_id: Uuid, revision_id: Uuid) -> Result<GodotClipView, GodotClipError> {
        self.step::<GodotClipRecord, _>("view", asset_id, || {
            let target = self.checked()?;
            let sheet = ApprovedSheet::pack(&self.project, asset_id, Some(revision_id))?;
            let place = self.clip_place(target, asset_id, &sheet)?;
            let clip = content(&sheet);
            let found = place.read_pair();
            let uid = self.uid(&place, &found.resource);
            let draft = Draft::new(&sheet, &place, &clip, uid);
            let after = [
                png_hash(&sheet.png),
                png_hash(draft.text(&clip.frames)?.as_bytes()),
            ];
            let [picture, animation] = self.clip_files(&place, &found, &after);
            let disk = self.look(&place, &found, &draft, &clip.frames)?;
            let scenes = if disk == GodotClipDisk::New {
                GodotScenes::none()
            } else {
                self.naming_scenes(&place, draft.uid)
            };
            Ok(GodotClipView {
                asset_id,
                name: sheet.name,
                target: place.describe_target(),
                picture,
                animation,
                seen: place.pair_seen(&found),
                clip,
                disk,
                scenes,
                deliveries: place.into_deliveries(),
            })
        })
    }

    fn clip_place(
        &self,
        target: CheckedTarget,
        asset_id: Uuid,
        sheet: &ApprovedSheet,
    ) -> Result<Place, GodotClipError> {
        let plain = sheet
            .file_name
            .strip_suffix(".png")
            .unwrap_or(&sheet.file_name);
        self.place(
            target,
            asset_id,
            pair_names(plain, asset_id),
            |record, disk| self.animation_state(record, disk) == AnimationState::Same,
        )
    }

    fn clip_files(
        &self,
        place: &Place,
        found: &OnDiskPair,
        after: &[String; 2],
    ) -> [GodotPlannedFile; 2] {
        place.pair(found, after, |last| {
            self.animation_state(last, &found.resource) == AnimationState::Same
        })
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
        let ours =
            kept_godot_file::<GodotClipRecord>(&self.project, &record.animation.after, "tres")
                .ok()
                .and_then(|bytes| SpriteFrames::read(&bytes));
        match SpriteFrames::read(&file.bytes).zip(ours) {
            Some((found, ours)) if found == ours => AnimationState::Same,
            Some((found, ours)) => {
                retimed(found, ours).map_or(AnimationState::Edited, AnimationState::Retimed)
            }
            None => AnimationState::Edited,
        }
    }

    fn look(
        &self,
        place: &Place,
        disk: &OnDiskPair,
        draft: &Draft,
        asked: &[GodotClipFrame],
    ) -> Result<GodotClipDisk, GodotClipError> {
        if let Some(open) = &place.open {
            let [picture, animation] = self.open_pair(open)?;
            return Ok(GodotClipDisk::Open {
                delivery_id: open.delivery.delivery_id,
                picture,
                animation,
            });
        }
        let Some(last) = &place.last else {
            return Ok(GodotClipDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let picture = disk.picture_since(last);
        let state = self.animation_state(last, &disk.resource);
        let animation = match state {
            AnimationState::Same => GodotFileOnDisk::Same,
            AnimationState::Missing => GodotFileOnDisk::Missing,
            AnimationState::Retimed(_) | AnimationState::Edited => GodotFileOnDisk::Edited,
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
                    kept_changes: !disk.resource.holds(Some(&png_hash(text.as_bytes()))),
                })
            })
            .transpose()?;
        if (picture, animation) == (GodotFileOnDisk::Same, GodotFileOnDisk::Same) {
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
        self.step::<GodotClipRecord, _>("start", input.asset_id, || {
            let target = self.checked()?;
            let sheet =
                ApprovedSheet::pack(&self.project, input.asset_id, Some(input.revision_id))?;
            let place = self.clip_place(target, input.asset_id, &sheet)?;
            let mut clip = content(&sheet);
            let approved = clip.frames.clone();
            let found = place.read_pair();
            let uid = self.uid(&place, &found.resource);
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
            if last != input.replaces || place.pair_seen(&found) != input.seen {
                return Err(DeliveryChanged.into());
            }
            if input.timing == GodotClipTiming::Godot {
                clip.frames = timing.ok_or(DeliveryChanged)?.kept;
            }
            let text = draft.text(&clip.frames)?;
            let after = [png_hash(&sheet.png), png_hash(text.as_bytes())];
            let files = self.clip_files(&place, &found, &after);
            let [picture_bytes, animation_bytes] =
                self.keep_pair::<GodotClipRecord>(&found, [&sheet.png, text.as_bytes()])?;
            let now = OffsetDateTime::now_utc();
            let [picture, animation] = files.map(GodotPlannedFile::waiting);
            Ok(self.save_started(GodotClipRecord {
                schema_version: GODOT_RECORD_VERSION,
                project_id: self.project.project.id,
                sequence: 0,
                asset_id: input.asset_id,
                root: place.target.root.clone(),
                anchor: draft.first,
                picture: picture_bytes,
                animation: animation_bytes,
                approved,
                delivery: GodotClipDelivery {
                    delivery_id: Uuid::new_v4(),
                    status: GodotDeliveryStatus::Open,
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
            })?)
        })
    }

    /// Writes the next waiting file and reads it back.
    pub fn advance_clip(&self, delivery_id: Uuid) -> Result<GodotClipDelivery, GodotClipError> {
        self.advance::<GodotClipRecord>(delivery_id)
    }

    /// Ends an open delivery and puts its files back.
    pub fn return_clip(&self, delivery_id: Uuid) -> Result<GodotClipDelivery, GodotClipError> {
        self.put_back::<GodotClipRecord>(delivery_id)
    }

    /// Stores what the user saw in Godot on its delivery.
    pub fn record_clip_check(
        &self,
        delivery_id: Uuid,
        results: GodotCheckResults,
    ) -> Result<GodotClipDelivery, GodotClipError> {
        self.record_check::<GodotClipRecord>(delivery_id, results)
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

/// The durations on disk, when nothing else differs.
fn retimed(mut found: SpriteFrames, ours: SpriteFrames) -> Option<Vec<u32>> {
    let (_, ours_only) = ours.animations.first_key_value()?;
    let mut only = found.animations.first_entry()?;
    let on_disk = std::mem::replace(&mut only.get_mut().timing, ours_only.timing.clone());
    (found == ours).then(|| on_disk.milliseconds())?
}

/// The delivered frames with the durations on disk, and the asked ones with
/// what was edited in Godot.
fn godot_timing(
    last: &GodotClipRecord,
    durations_ms: Option<&[u32]>,
    asked: &[GodotClipFrame],
) -> (Vec<GodotClipFrame>, Vec<GodotClipFrame>) {
    let mut on_disk = last.delivery.clip.frames.clone();
    for (frame, duration_ms) in on_disk.iter_mut().zip(durations_ms.unwrap_or_default()) {
        frame.duration_ms = *duration_ms;
    }
    let kept = keep_edited_timing(&on_disk, &last.approved, asked);
    (on_disk, kept)
}

/// The asked frames with the durations edited in Godot. An edit is judged
/// against the durations of the delivered Revision, so one that an earlier
/// delivery kept counts as well.
pub(super) fn keep_edited_timing(
    on_disk: &[GodotClipFrame],
    approved: &[GodotClipFrame],
    asked: &[GodotClipFrame],
) -> Vec<GodotClipFrame> {
    asked
        .iter()
        .map(|frame| {
            on_disk
                .iter()
                .find(|now| now.id == frame.id && !approved.contains(now))
                .map_or(*frame, |edited| *edited)
        })
        .collect()
}
