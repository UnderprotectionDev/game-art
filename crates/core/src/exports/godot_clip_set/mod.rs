//! Delivers one action of a character in up to eight directions as one PNG and
//! one `SpriteFrames`. A delivery renews the selected directions only. The
//! others stay as the Godot project holds them, edits included.
mod atlas;
mod model;
mod record;

pub use model::*;
pub(super) use record::GodotClipSetRecord;

use super::{
    GodotCheckResults, GodotClipError, GodotClipFailure, GodotClipFrame, GodotClipTiming,
    GodotDeliveryStatus, GodotExports, GodotFileFailure, GodotFileOnDisk, GodotPlannedFile,
    GodotScenes,
    file_name::ascii_stem,
    godot_clip::{
        keep_edited_timing,
        sprite_frames::{Animation, Entry, SpriteFrames, Timing},
        written,
    },
    godot_files::{OnDisk, OnDiskPair},
};
use crate::{
    animations::{
        clip_editor::{ApprovedDirections, ApprovedSheet, sprite_sheet},
        decode,
    },
    characters::Facing,
    storage::project_files::{GODOT_RECORD_VERSION, kept_godot_file, png_hash},
};
use GodotClipFailure::{ClipUnavailable, DeliveryChanged, FilesChanged};
use atlas::{Atlas, Band, Frame};
use image::RgbaImage;
use std::collections::BTreeMap;
use time::OffsetDateTime;
use uuid::Uuid;

type Place = super::godot_files::Place<GodotClipSetRecord>;

/// Clockwise from north, with the ending each gives its animation.
const DIRECTIONS: [(Facing, &str); 8] = [
    (Facing::N, "n"),
    (Facing::Ne, "ne"),
    (Facing::E, "e"),
    (Facing::Se, "se"),
    (Facing::S, "s"),
    (Facing::Sw, "sw"),
    (Facing::W, "w"),
    (Facing::Nw, "nw"),
];

fn animation_name(action: &str, ending: &str) -> String {
    let action = ascii_stem(action, '_', 40);
    let action = if action.is_empty() { "clip" } else { &action };
    format!("{action}_{ending}")
}

/// Each action of a character has its own files.
fn set_id(character_asset_id: Uuid, action: &str) -> Uuid {
    let hash = png_hash(format!("{character_asset_id}\n{action}").as_bytes());
    // 32 hex digits always are an id.
    Uuid::parse_str(&hash[..32]).unwrap_or_default()
}

fn timed(frames: &[GodotClipSetFrame]) -> Vec<GodotClipFrame> {
    frames.iter().map(GodotClipSetFrame::timed).collect()
}

fn approved_frames(sheet: &ApprovedSheet) -> Vec<GodotClipSetFrame> {
    let visible: Vec<_> = sheet
        .track
        .frames
        .iter()
        .filter(|frame| !frame.hidden)
        .collect();
    visible
        .iter()
        .enumerate()
        .map(|(index, frame)| GodotClipSetFrame {
            id: frame.id,
            duration_ms: frame.duration_ms,
            root_offset: frame.root_offset,
            repeats: visible[..index]
                .iter()
                .find(|earlier| earlier.picture == frame.picture)
                .map(|earlier| earlier.id),
        })
        .collect()
}

/// A delivered direction as the Godot project holds it now.
struct Held {
    /// What stays when the direction is not renewed. The clip is as delivered
    /// where an edit cannot be read.
    clip: GodotDirectionClip,
    /// None when it was removed from the `SpriteFrames`. It stays removed.
    animation: Option<Animation>,
    on_disk: GodotFileOnDisk,
    /// An edit that cannot stay.
    unreadable: bool,
}

impl Held {
    fn band(&self) -> Band {
        Band {
            top: self.clip.top,
            height: self.clip.cell.height,
        }
    }

    /// Takes over an edited animation, if all of its cells are still ours.
    fn adopt(&mut self, found: &Animation) -> bool {
        let Some(ours) = &self.animation else {
            return false;
        };
        let frames: Option<Vec<_>> = found
            .cells
            .iter()
            .zip(found.timing.milliseconds().unwrap_or_default())
            .map(|(cell, duration_ms)| {
                let index = ours.cells.iter().position(|ours| ours == cell)?;
                Some(GodotClipSetFrame {
                    duration_ms,
                    ..*self.clip.frames.get(index)?
                })
            })
            .collect();
        let Some(frames) = frames.filter(|frames| !frames.is_empty()) else {
            return false;
        };
        self.clip.frames = frames;
        self.clip.plays = found.plays;
        self.animation = Some(found.clone());
        true
    }
}

struct HeldSet {
    picture: RgbaImage,
    directions: BTreeMap<Facing, Held>,
}

/// What a delivery would do, for one state of the disk and the approvals.
struct Plan {
    character_name: String,
    place: Place,
    found: OnDiskPair,
    files: [GodotPlannedFile; 2],
    uid: Option<String>,
    seen: String,
    first: Frame,
    directions: Vec<GodotDirectionPlan>,
    approved: BTreeMap<Facing, Vec<GodotClipFrame>>,
    png: Vec<u8>,
    text: String,
    disk: GodotClipSetDisk,
}

impl GodotExports {
    /// What is at the set's Godot path, and what a delivery would write.
    pub fn clip_set(&self, input: &GodotClipSetInput) -> Result<GodotClipSetView, GodotClipError> {
        let GodotClipSetInput {
            character_asset_id,
            action,
            facings,
            timing,
            ..
        } = input;
        let id = set_id(*character_asset_id, action);
        self.step::<GodotClipSetRecord, _>("view", id, || {
            let plan =
                self.plan_clip_set(*character_asset_id, action, facings.as_deref(), *timing)?;
            let [picture, animation] = plan.files;
            let scenes = if plan.disk == GodotClipSetDisk::New {
                GodotScenes::none()
            } else {
                self.naming_scenes(&plan.place, &animation, plan.uid)
            };
            Ok(GodotClipSetView {
                character_asset_id: *character_asset_id,
                character_name: plan.character_name,
                action: action.clone(),
                target: plan.place.describe_target(),
                picture,
                animation,
                seen: plan.seen,
                cell: plan.first.cell,
                pivot: plan.first.pivot,
                directions: plan.directions,
                disk: plan.disk,
                deliveries: plan.place.into_deliveries(),
                scenes,
            })
        })
    }

    fn plan_clip_set(
        &self,
        character_asset_id: Uuid,
        action: &str,
        facings: Option<&[Facing]>,
        timing: GodotClipTiming,
    ) -> Result<Plan, GodotClipError> {
        let target = self.checked()?;
        let approvals = ApprovedDirections::read(&self.project, character_asset_id, action)?;
        let character_name = approvals
            .character_name()
            .ok_or(ClipUnavailable)?
            .to_owned();
        let plain = sprite_sheet::file_name(&character_name, action);
        let plain = plain.strip_suffix(".png").unwrap_or(&plain);
        let place = self.place(
            target,
            set_id(character_asset_id, action),
            plain,
            |record, disk| self.set_state(record, disk) == GodotFileOnDisk::Same,
        )?;
        let found = place.read();
        let held = match &place.last {
            Some(last) => Some(self.held_set(last, &found, place.open.is_some())?),
            None => None,
        };
        let held_directions = || held.iter().flat_map(|held| &held.directions);

        let selected: Vec<_> = DIRECTIONS
            .into_iter()
            .map(|(facing, _)| facing)
            .filter(|facing| match facings {
                Some(facings) => facings.contains(facing),
                None => approvals.approved(*facing).is_some_and(|(_, revision)| {
                    held_directions()
                        .all(|(held, now)| held != facing || now.clip.revision != revision)
                }),
            })
            .collect();
        let sheets = selected
            .iter()
            .map(|facing| Ok((*facing, approvals.sheet(*facing)?)))
            .collect::<Result<BTreeMap<_, _>, GodotClipError>>()?;
        let first = place.known().map_or_else(
            || Frame::around(sheets.values()),
            |known| Frame {
                cell: known.delivery.cell,
                pivot: known.delivery.pivot,
            },
        );

        let stays = held_directions()
            .filter(|(facing, held)| !selected.contains(facing) && held.animation.is_some())
            .map(|(_, held)| held.band())
            .collect();
        let mut atlas = Atlas::new(first, held.as_ref().map(|held| &held.picture), stays);
        let mut resource = SpriteFrames {
            picture: place.picture_res_path(),
            pivot: first.pivot,
            animations: BTreeMap::new(),
        };
        let mut directions = Vec::with_capacity(DIRECTIONS.len());
        let mut approved = BTreeMap::new();
        let (mut rows, mut entries) = (Vec::new(), Vec::new());
        for (facing, ending) in DIRECTIONS {
            let name = animation_name(action, ending);
            let now = held.as_ref().and_then(|held| held.directions.get(&facing));
            let approval = approvals.approved(facing);
            let delivered = place
                .last
                .as_ref()
                .and_then(|last| last.approved.get(&facing));
            let mut after = None;
            if let Some((sheet, (asset_id, revision))) = sheets.get(&facing).zip(approval) {
                let mut frames = approved_frames(sheet);
                let asked = timed(&frames);
                if let (GodotClipTiming::Godot, Some(now), Some(delivered)) =
                    (timing, now, delivered)
                {
                    let kept = keep_edited_timing(&timed(&now.clip.frames), delivered, &asked);
                    for (frame, kept) in frames.iter_mut().zip(kept) {
                        frame.duration_ms = kept.duration_ms;
                    }
                }
                let row = atlas.row(sheet, now.map(|now| now.clip.top));
                let animation = Animation {
                    plays: sheet.track.plays,
                    cells: row.cells.clone(),
                    timing: Timing::of(&timed(&frames)),
                };
                resource.animations.insert(name.clone(), animation);
                approved.insert(facing, asked);
                after = Some(GodotDirectionClip {
                    facing,
                    animation: name.clone(),
                    asset_id,
                    revision,
                    plays: sheet.track.plays,
                    frames,
                    hidden: sheet
                        .track
                        .frames
                        .iter()
                        .filter(|frame| frame.hidden)
                        .map(|frame| frame.id)
                        .collect(),
                    top: row.top,
                    cell: row.frame.cell,
                    pivot: row.frame.pivot,
                    hard_edges: sheet.raster.hard_edges,
                });
                rows.push(row);
            } else if let Some((now, animation)) =
                now.and_then(|now| Some((now, now.animation.as_ref()?)))
            {
                resource.animations.insert(name.clone(), animation.clone());
                approved.extend(delivered.map(|frames| (facing, frames.clone())));
                after = Some(now.clip.clone());
            }
            if let Some(clip) = &after {
                let ids = clip.frames.iter();
                entries.push(Entry {
                    name: name.clone(),
                    cell_ids: ids.map(|frame| format!("{name}_{}", frame.id)).collect(),
                });
            }
            let selected = sheets.contains_key(&facing);
            directions.push(GodotDirectionPlan {
                facing,
                animation: name,
                change: match (approval, now) {
                    (None, _) => GodotDirectionChange::Missing,
                    (Some((_, to)), None) => GodotDirectionChange::New { to },
                    (Some((_, to)), Some(now)) if now.clip.revision == to => {
                        GodotDirectionChange::Same { revision: to }
                    }
                    (Some((_, to)), Some(now)) => GodotDirectionChange::Changed {
                        from: now.clip.revision,
                        to,
                    },
                },
                selected,
                on_disk: now.map(|now| now.on_disk),
                timing_edited: now.zip(delivered).is_some_and(|(now, delivered)| {
                    let frames = timed(&now.clip.frames);
                    !frames.iter().all(|frame| delivered.contains(frame))
                }),
                loses_edit: now.is_some_and(|now| {
                    now.on_disk == GodotFileOnDisk::Edited && (selected || now.unreadable)
                }),
                before: now.map(|now| now.clip.clone()),
                after,
            });
        }
        if entries.is_empty() {
            return Err(ClipUnavailable.into());
        }
        let png = atlas.png(&rows)?;
        let uid = self.uid(&place, &found.resource);
        let text = written(&resource, &entries, uid.as_deref())?;
        let after = [png_hash(&png), png_hash(text.as_bytes())];
        let files = place.files(&found, &after, |last| {
            self.set_state(last, &found.resource) == GodotFileOnDisk::Same
        });
        let revisions: String = sheets
            .iter()
            .map(|(facing, sheet)| format!("{facing:?} {}\n", sheet.revision.revision_id))
            .collect();
        Ok(Plan {
            character_name,
            seen: png_hash(format!("{}\n{revisions}", place.seen(&found)).as_bytes()),
            disk: self.look_at_set(&place, &found)?,
            place,
            found,
            files,
            uid,
            first,
            directions,
            approved,
            png,
            text,
        })
    }

    /// The `SpriteFrames` a delivery wrote, from the bytes the Project keeps.
    fn delivered_frames(
        &self,
        record: &GodotClipSetRecord,
    ) -> Result<SpriteFrames, GodotClipError> {
        let bytes =
            kept_godot_file::<GodotClipSetRecord>(&self.project, &record.animation.after, "tres")?;
        SpriteFrames::read(&bytes).ok_or_else(|| GodotFileFailure::HistoryUnreadable.into())
    }

    fn set_state(&self, record: &GodotClipSetRecord, disk: &OnDisk) -> GodotFileOnDisk {
        let file = match disk {
            OnDisk::Missing => return GodotFileOnDisk::Missing,
            OnDisk::Unusable => return GodotFileOnDisk::Edited,
            OnDisk::File(file) => file,
        };
        let same = file.sha256 == record.animation.after
            || SpriteFrames::read(&file.bytes).is_some_and(|found| {
                self.delivered_frames(record)
                    .is_ok_and(|ours| ours == found)
            });
        if same {
            GodotFileOnDisk::Same
        } else {
            GodotFileOnDisk::Edited
        }
    }

    fn look_at_set(
        &self,
        place: &Place,
        disk: &OnDiskPair,
    ) -> Result<GodotClipSetDisk, GodotClipError> {
        if let Some(open) = &place.open {
            let [picture, animation] = self.open_files(open)?;
            return Ok(GodotClipSetDisk::Open {
                delivery_id: open.delivery.delivery_id,
                picture,
                animation,
            });
        }
        let Some(last) = &place.last else {
            return Ok(GodotClipSetDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let picture = disk.picture_since(last);
        let animation = self.set_state(last, &disk.resource);
        Ok(
            if (picture, animation) == (GodotFileOnDisk::Same, GodotFileOnDisk::Same) {
                GodotClipSetDisk::Delivered { delivery_id }
            } else {
                GodotClipSetDisk::Edited {
                    delivery_id,
                    picture,
                    animation,
                }
            },
        )
    }

    /// Every direction of the last delivery, compared with the disk. An open
    /// delivery is half written, so then they count as last delivered.
    fn held_set(
        &self,
        last: &GodotClipSetRecord,
        disk: &OnDiskPair,
        open: bool,
    ) -> Result<HeldSet, GodotClipError> {
        let mut ours = self.delivered_frames(last)?;
        let bytes =
            kept_godot_file::<GodotClipSetRecord>(&self.project, &last.picture.after, "png")?;
        let ours_picture = decode(&bytes).map_err(|_| GodotFileFailure::HistoryUnreadable)?;
        let mut directions = BTreeMap::new();
        for clip in &last.delivery.directions {
            let animation = ours
                .animations
                .remove(&clip.animation)
                .ok_or(GodotFileFailure::HistoryUnreadable)?;
            let held = Held {
                clip: clip.clone(),
                animation: Some(animation),
                on_disk: if last.edited.contains(&clip.facing) {
                    GodotFileOnDisk::Edited
                } else {
                    GodotFileOnDisk::Same
                },
                unreadable: false,
            };
            directions.insert(clip.facing, held);
        }
        let mut set = HeldSet {
            picture: ours_picture,
            directions,
        };
        if open {
            return Ok(set);
        }
        match &disk.resource {
            OnDisk::Missing => set.mark(GodotFileOnDisk::Missing),
            OnDisk::Unusable => set.mark_unreadable(),
            OnDisk::File(file) => match SpriteFrames::read(&file.bytes)
                .filter(|found| found.picture == ours.picture && found.pivot == ours.pivot)
            {
                Some(found) => set.compare_animations(found),
                None => set.mark_unreadable(),
            },
        }
        match &disk.picture {
            OnDisk::Missing => set.mark(GodotFileOnDisk::Missing),
            OnDisk::File(file) if file.sha256 == last.picture.after => {}
            OnDisk::File(file) => match decode(&file.bytes) {
                Ok(found) if found.dimensions() == set.picture.dimensions() => {
                    set.compare_pixels(found);
                }
                _ => set.mark_unreadable(),
            },
            OnDisk::Unusable => set.mark_unreadable(),
        }
        Ok(set)
    }

    /// Records the delivery and keeps the files it replaces. Nothing in the
    /// Godot project changes yet.
    pub fn start_clip_set(
        &self,
        input: &StartGodotClipSetInput,
    ) -> Result<GodotClipSetDelivery, GodotClipError> {
        let set_id = set_id(input.character_asset_id, &input.action);
        self.step::<GodotClipSetRecord, _>("start", set_id, || {
            let plan = self.plan_clip_set(
                input.character_asset_id,
                &input.action,
                Some(&input.facings),
                input.timing,
            )?;
            let last = match plan.disk {
                GodotClipSetDisk::Open { .. } => return Err(DeliveryChanged.into()),
                GodotClipSetDisk::New => None,
                GodotClipSetDisk::Delivered { delivery_id }
                | GodotClipSetDisk::Edited { delivery_id, .. } => Some(delivery_id),
            };
            let facings: Vec<_> = plan
                .directions
                .iter()
                .filter(|direction| direction.selected)
                .map(|direction| direction.facing)
                .collect();
            if last != input.replaces || plan.seen != input.seen || facings.is_empty() {
                return Err(DeliveryChanged.into());
            }
            // Only selecting a direction agrees to replacing its edit.
            if plan
                .directions
                .iter()
                .any(|direction| direction.loses_edit && !direction.selected)
            {
                return Err(FilesChanged.into());
            }
            let [picture_bytes, animation_bytes] = self
                .keep_files::<GodotClipSetRecord>(&plan.found, [&plan.png, plan.text.as_bytes()])?;
            let now = OffsetDateTime::now_utc();
            let [picture, animation] = plan.files.map(GodotPlannedFile::waiting);
            let target = &plan.place.target;
            Ok(self.save_started(GodotClipSetRecord {
                schema_version: GODOT_RECORD_VERSION,
                project_id: self.project.project.id,
                sequence: 0,
                set_id,
                root: target.root.clone(),
                picture: picture_bytes,
                animation: animation_bytes,
                approved: plan.approved,
                edited: plan
                    .directions
                    .iter()
                    .filter(|direction| {
                        !direction.selected && direction.on_disk == Some(GodotFileOnDisk::Edited)
                    })
                    .map(|direction| direction.facing)
                    .collect(),
                delivery: GodotClipSetDelivery {
                    delivery_id: Uuid::new_v4(),
                    status: GodotDeliveryStatus::Open,
                    started_at: now,
                    updated_at: now,
                    character_asset_id: input.character_asset_id,
                    action: input.action.clone(),
                    facings,
                    timing: input.timing,
                    cell: plan.first.cell,
                    pivot: plan.first.pivot,
                    directions: plan
                        .directions
                        .into_iter()
                        .filter_map(|direction| direction.after)
                        .collect(),
                    replaces: input.replaces,
                    res_folder: target.res_path(None),
                    picture,
                    animation,
                    failure: None,
                    check: None,
                },
            })?)
        })
    }

    /// Writes the next waiting file and reads it back.
    pub fn advance_clip_set(
        &self,
        delivery_id: Uuid,
    ) -> Result<GodotClipSetDelivery, GodotClipError> {
        self.advance::<GodotClipSetRecord>(delivery_id)
    }

    /// Ends an open delivery and puts its files back.
    pub fn return_clip_set(
        &self,
        delivery_id: Uuid,
    ) -> Result<GodotClipSetDelivery, GodotClipError> {
        self.put_back::<GodotClipSetRecord>(delivery_id)
    }

    /// Stores what the user saw in Godot on its delivery.
    pub fn record_clip_set_check(
        &self,
        delivery_id: Uuid,
        results: GodotCheckResults,
    ) -> Result<GodotClipSetDelivery, GodotClipError> {
        self.record_check::<GodotClipSetRecord>(delivery_id, results)
    }
}

impl HeldSet {
    /// An edit outweighs a file that is gone.
    fn mark(&mut self, state: GodotFileOnDisk) {
        for held in self.directions.values_mut() {
            if held.on_disk != GodotFileOnDisk::Edited {
                held.on_disk = state;
            }
        }
    }

    fn mark_unreadable(&mut self) {
        for held in self.directions.values_mut() {
            held.on_disk = GodotFileOnDisk::Edited;
            held.unreadable = true;
        }
    }

    fn compare_animations(&mut self, mut found: SpriteFrames) {
        let known: Vec<_> = self
            .directions
            .values()
            .map(|held| held.clip.animation.clone())
            .collect();
        // One of the user's own would be lost with every delivery.
        if found.animations.keys().any(|name| !known.contains(name)) {
            self.mark_unreadable();
            return;
        }
        for held in self.directions.values_mut() {
            let Some(found) = found.animations.remove(&held.clip.animation) else {
                held.animation = None;
                held.on_disk = GodotFileOnDisk::Missing;
                continue;
            };
            let only_timing = held
                .animation
                .as_ref()
                .is_some_and(|ours| ours.plays == found.plays && ours.cells == found.cells);
            if !only_timing {
                held.on_disk = GodotFileOnDisk::Edited;
            }
            held.unreadable = !held.adopt(&found);
        }
    }

    fn compare_pixels(&mut self, found: RgbaImage) {
        for held in self.directions.values_mut() {
            let band = held.band();
            if band.of(&found) != band.of(&self.picture) {
                held.on_disk = GodotFileOnDisk::Edited;
            }
        }
        self.picture = found;
    }
}
