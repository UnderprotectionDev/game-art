//! Delivers one action of a character in up to eight directions as one PNG for
//! each and one `SpriteFrames`, in a folder of the character. A delivery writes
//! the pictures of the selected directions and the `SpriteFrames`. The others
//! stay as the Godot project holds them, edits included.
mod model;
mod picture;
mod record;

pub use model::*;
pub(super) use record::GodotClipSetRecord;

use super::{
    GodotCheckResults, GodotClipError, GodotClipFailure, GodotClipFrame, GodotClipTiming,
    GodotDeliveryStatus, GodotExports, GodotFileBefore, GodotFileFailure, GodotFileOnDisk,
    GodotFileState, GodotScenes,
    file_name::{ascii_stem, reserved_stem},
    godot_clip::{
        keep_edited_timing,
        sprite_frames::{Animation, Cell, Entry, SpriteFrames, Timing},
        written,
    },
    godot_files::{OnDisk, distinct},
};
use crate::{
    animations::clip_editor::{ApprovedDirections, ApprovedSheet, sprite_sheet},
    characters::Facing,
    storage::project_files::{
        GODOT_RECORD_VERSION, GodotFileNames, kept_godot_file, png_hash, read_godot_records,
    },
};
use GodotClipFailure::{ClipUnavailable, DeliveryChanged, FilesChanged};
use picture::{CellBox, DirectionPicture};
use record::DeliveredPicture;
use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path,
};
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

fn action_stem(action: &str) -> String {
    let stem = ascii_stem(action, '_', 40);
    if stem.is_empty() { "clip".into() } else { stem }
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

fn length_ms(frames: &[GodotClipSetFrame]) -> u32 {
    frames.iter().map(|frame| frame.duration_ms).sum()
}

/// A delivered direction as the Godot project holds it now.
struct Held {
    /// What stays when the direction is not renewed. The clip is as delivered
    /// where an edit cannot be read.
    clip: GodotDirectionClip,
    /// None when it was removed from the `SpriteFrames`. It stays removed.
    animation: Option<Animation>,
    /// The animation in the `SpriteFrames`.
    state: GodotFileOnDisk,
    picture_state: GodotFileOnDisk,
    /// An edit that cannot stay.
    unreadable: bool,
}

impl Held {
    /// Both together. Without its animation the direction is gone. Else an
    /// edit outweighs a file that is gone.
    fn on_disk(&self) -> GodotFileOnDisk {
        if self.animation.is_none() {
            return GodotFileOnDisk::Missing;
        }
        let both = [self.state, self.picture_state];
        [GodotFileOnDisk::Edited, GodotFileOnDisk::Missing]
            .into_iter()
            .find(|state| both.contains(state))
            .unwrap_or(GodotFileOnDisk::Same)
    }

    fn mark_unreadable(&mut self) {
        self.state = GodotFileOnDisk::Edited;
        self.unreadable = true;
    }

    /// Takes over the animation as the file holds it. False when it holds no
    /// frame.
    fn adopt(&mut self, found: &Animation) -> bool {
        let Some(ours) = &self.animation else {
            return false;
        };
        // Repeated drawings can have equal cells. The play order tells them apart,
        // and a cell that was moved stands for one that is left.
        let mut known = in_order(&ours.cells, &found.cells);
        let mut used: BTreeSet<_> = known.iter().flatten().copied().collect();
        for (cell, known) in found.cells.iter().zip(&mut known) {
            if known.is_none() {
                let mut same = (0..ours.cells.len()).filter(|index| ours.cells[*index] == *cell);
                *known = same
                    .clone()
                    .find(|index| !used.contains(index))
                    .or_else(|| same.next());
                used.extend(*known);
            }
        }
        // An edited cell stands for the frame it was made from: the one at its
        // place, else the next that no other cell shows.
        let frames: Option<Vec<_>> = (0..)
            .zip(known)
            .zip(found.timing.milliseconds().unwrap_or_default())
            .map(|((place, known), duration_ms)| {
                let index = known.or_else(|| {
                    let mut free = (0..ours.cells.len()).filter(|index| !used.contains(index));
                    free.clone()
                        .find(|index| *index == place)
                        .or_else(|| free.next())
                });
                used.extend(index);
                let frame = *self.clip.frames.get(index.unwrap_or(0))?;
                Some(GodotClipSetFrame {
                    duration_ms,
                    repeats: frame.repeats.filter(|_| known.is_some()),
                    ..frame
                })
            })
            .collect();
        let Some(mut frames) = frames.filter(|frames| !frames.is_empty()) else {
            return false;
        };
        // A repeat can have its own root offset. The margin places the drawing,
        // while the atlas and region identify which drawing it repeats.
        for index in 0..frames.len() {
            let (earlier, rest) = frames.split_at_mut(index);
            rest[0].repeats = rest[0].repeats.filter(|repeated| {
                let current = &found.cells[index];
                earlier.iter().zip(&found.cells).any(|(frame, cell)| {
                    frame.id == *repeated
                        && cell.picture == current.picture
                        && cell.region == current.region
                })
            });
        }
        self.clip.length_ms = length_ms(&frames);
        self.clip.frames = frames;
        self.clip.plays = found.plays;
        self.animation = Some(found.clone());
        true
    }
}

/// For each found cell, the equal one of ours in the longest run that both play
/// in the same order. Of two such runs, the one with more cells at their place.
fn in_order(ours: &[Cell], found: &[Cell]) -> Vec<Option<usize>> {
    // The best run from each pair of places on: its cells, and those in place.
    let mut best = vec![vec![(0_usize, 0_usize); found.len() + 1]; ours.len() + 1];
    let with = |best: &[Vec<(usize, usize)>], own: usize, there: usize| {
        let (cells, placed) = best[own + 1][there + 1];
        (ours[own] == found[there]).then_some((cells + 1, placed + usize::from(own == there)))
    };
    for own in (0..ours.len()).rev() {
        for there in (0..found.len()).rev() {
            let without = best[own + 1][there].max(best[own][there + 1]);
            best[own][there] = with(&best, own, there).map_or(without, |run| run.max(without));
        }
    }
    let mut run = vec![None; found.len()];
    let (mut own, mut there) = (0, 0);
    while own < ours.len() && there < found.len() {
        let here = best[own][there];
        if with(&best, own, there) == Some(here) {
            run[there] = Some(own);
            own += 1;
            there += 1;
        } else if best[own + 1][there] == here {
            own += 1;
        } else {
            there += 1;
        }
    }
    run
}

/// An id for the cell of each frame. Frames share one only when they show the
/// same cell, which an edit in Godot may have changed.
fn cell_ids(name: &str, frames: &[GodotClipSetFrame], cells: &[Cell]) -> Vec<String> {
    let mut ids = Vec::<String>::with_capacity(frames.len());
    for (index, (frame, cell)) in frames.iter().zip(cells).enumerate() {
        let id = format!("{name}_{}", frame.id);
        let taken = (0..index).any(|other| ids[other] == id && cells[other] != *cell);
        ids.push(if taken {
            format!("{id}_{}", index + 1)
        } else {
            id
        });
    }
    ids
}

type HeldSet = BTreeMap<Facing, Held>;

/// Every file of the set, read once for one decision.
struct Found {
    /// All eight, clockwise from north.
    pictures: Vec<OnDisk>,
    resource: OnDisk,
}

impl Found {
    /// The picture of a direction, compared with the last delivered one.
    fn picture_since(&self, last: &GodotClipSetRecord, facing: Facing) -> GodotFileOnDisk {
        let delivered = last.pictures.get(&facing).map(|picture| &picture.sha256);
        self.pictures[facing as usize].compared(delivered)
    }
}

/// What a delivery would do, for one state of the disk and the approvals.
struct Plan {
    character_name: String,
    place: Place,
    found: Found,
    /// In the order the view lists them.
    files: Vec<GodotClipSetFile>,
    uid: Option<String>,
    seen: String,
    first: CellBox,
    directions: Vec<GodotDirectionPlan>,
    approved: BTreeMap<Facing, Vec<GodotClipFrame>>,
    /// Directions that stay with an edited animation.
    edited: BTreeSet<Facing>,
    /// Of the selected directions.
    pictures: BTreeMap<Facing, DirectionPicture>,
    text: String,
    disk: GodotClipSetDisk,
}

/// Lists the files the way the screens show them.
fn listed(pictures: Vec<GodotClipSetFile>, animation: GodotClipSetFile) -> Vec<GodotClipSetFile> {
    let (left, mut files): (Vec<_>, Vec<_>) = pictures
        .into_iter()
        .partition(|file| file.change == GodotFileChange::LeftAlone);
    let first = animation.change == GodotFileChange::New;
    files.insert(if first { 0 } else { files.len() }, animation);
    files.extend(left);
    files
}

fn change_of(before: GodotFileBefore) -> GodotFileChange {
    match before {
        GodotFileBefore::Nothing => GodotFileChange::New,
        GodotFileBefore::Same => GodotFileChange::LeftAlone,
        GodotFileBefore::Delivered | GodotFileBefore::Edited => GodotFileChange::Changes,
    }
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
            let scenes = if plan.disk == GodotClipSetDisk::New {
                GodotScenes::none()
            } else {
                self.naming_scenes(&plan.place, plan.uid)
            };
            Ok(GodotClipSetView {
                character_asset_id: *character_asset_id,
                character_name: plan.character_name,
                action: action.clone(),
                target: plan.place.describe_target(),
                folder: GodotClipSetFolder {
                    name: plan.place.names.folder.clone(),
                    res_path: plan.place.target.res_path(Some(&plan.place.folder)),
                    exists: plan.place.folder.is_dir(),
                },
                files: plan.files,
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

    /// Names for the files of a character's action. Its actions share one
    /// folder, which no other character gets.
    fn set_names(
        &self,
        root: &Path,
        character_asset_id: Uuid,
        character_name: &str,
        action: &str,
    ) -> Result<Vec<GodotFileNames>, GodotClipError> {
        let records = read_godot_records::<GodotClipSetRecord>(&self.project)?;
        let (own, others): (Vec<_>, Vec<_>) = records
            .iter()
            .partition(|record| record.delivery.character_asset_id == character_asset_id);
        let is_free = |folder: &String| {
            !others.iter().any(|record| {
                record.root == root
                    && record.delivery.status != GodotDeliveryStatus::Returned
                    && record.names.folder == *folder
            })
        };
        let plain = Some(ascii_stem(character_name, '_', 40))
            .filter(|stem| !stem.is_empty() && !reserved_stem(stem))
            .unwrap_or_else(|| "character".into());
        let here = own.iter().filter(|record| record.root == root);
        let folders = here
            .chain(&own)
            .map(|record| record.names.folder.clone())
            .chain([plain.clone(), distinct(&plain, character_asset_id)])
            .filter(is_free);
        let id = set_id(character_asset_id, action);
        let resource = sprite_sheet::file_name(character_name, action);
        let resource = resource.strip_suffix(".png").unwrap_or(&resource);
        let picture = action_stem(action);
        let stems = [
            (resource.to_owned(), picture.clone()),
            (distinct(resource, id), distinct(&picture, id)),
        ];
        Ok(folders
            .flat_map(|folder| {
                stems.each_ref().map(|(resource, picture)| GodotFileNames {
                    theme: None,
                    folder: folder.clone(),
                    pictures: DIRECTIONS
                        .map(|(_, ending)| format!("{picture}_{ending}.png"))
                        .into(),
                    resource: format!("{resource}.tres"),
                })
            })
            .collect())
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
        let names = self.set_names(&target.root, character_asset_id, &character_name, action)?;
        let place = self.place(
            target,
            set_id(character_asset_id, action),
            names,
            |record, disk| self.set_state(record, disk) == GodotFileOnDisk::Same,
        )?;
        let found = Found {
            pictures: place
                .names
                .pictures
                .iter()
                .map(|name| place.read(name))
                .collect(),
            resource: place.read(&place.names.resource),
        };
        let held = match &place.last {
            Some(last) => self.held_set(last, &found, place.open.is_some())?,
            None => HeldSet::new(),
        };

        // The user deleted it in Godot, before the last delivery or after it.
        let deleted = |facing: &Facing| match held.get(facing) {
            Some(now) => now.animation.is_none(),
            None => (place.last.as_ref()).is_some_and(|last| last.pictures.contains_key(facing)),
        };
        let nothing_left = held.values().all(|now| now.animation.is_none());
        let selected: Vec<_> = DIRECTIONS
            .into_iter()
            .map(|(facing, _)| facing)
            .filter(|facing| match facings {
                Some(facings) => facings.contains(facing),
                None if deleted(facing) && !nothing_left => false,
                None => approvals.approved(*facing).is_some_and(|(_, revision)| {
                    held.get(facing)
                        .is_none_or(|now| now.animation.is_none() || now.clip.revision != revision)
                        || matches!(found.pictures[*facing as usize], OnDisk::Missing)
                }),
            })
            .collect();
        let sheets = selected
            .iter()
            .map(|facing| Ok((*facing, approvals.sheet(*facing)?)))
            .collect::<Result<BTreeMap<_, _>, GodotClipError>>()?;
        let first = place.known().map_or_else(
            || CellBox::around(sheets.values()),
            |known| CellBox {
                cell: known.delivery.cell,
                pivot: known.delivery.pivot,
            },
        );

        let mut resource = SpriteFrames {
            pivot: first.pivot,
            animations: BTreeMap::new(),
        };
        let mut directions = Vec::with_capacity(DIRECTIONS.len());
        let mut approved = BTreeMap::new();
        let mut pictures = BTreeMap::new();
        let mut entries = Vec::new();
        let mut files = Vec::new();
        let action = action_stem(action);
        for (facing, ending) in DIRECTIONS {
            let name = format!("{action}_{ending}");
            let picture_name = &place.names.pictures[facing as usize];
            let on_disk = &found.pictures[facing as usize];
            let was = place
                .last
                .as_ref()
                .and_then(|last| last.pictures.get(&facing));
            let picture_is_ours = on_disk.holds(was.map(|was| &was.sha256));
            let now = held.get(&facing);
            let approval = approvals.approved(facing);
            let delivered = place
                .last
                .as_ref()
                .and_then(|last| last.approved.get(&facing));
            let mut after = None;
            let mut replaced_picture = false;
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
                let picture =
                    DirectionPicture::draw(first, sheet, &frames, &place.res_path(picture_name))?;
                let before = on_disk.before(&png_hash(&picture.png), picture_is_ours);
                replaced_picture = before == GodotFileBefore::Edited && place.open.is_none();
                files.push(GodotClipSetFile {
                    name: picture_name.clone(),
                    res_path: place.res_path(picture_name),
                    facing: Some(facing),
                    picture: Some(picture.facts),
                    before,
                    change: change_of(before),
                });
                let animation = Animation {
                    plays: sheet.track.plays,
                    cells: picture.cells.clone(),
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
                    length_ms: length_ms(&frames),
                    frames,
                    hidden: sheet
                        .track
                        .frames
                        .iter()
                        .filter(|frame| frame.hidden)
                        .map(|frame| frame.id)
                        .collect(),
                    cell: picture.cell_box.cell,
                    pivot: picture.cell_box.pivot,
                    hard_edges: sheet.raster.hard_edges,
                });
                pictures.insert(facing, picture);
            } else if let Some(now) = now {
                if let Some(animation) = &now.animation {
                    resource.animations.insert(name.clone(), animation.clone());
                    approved.extend(delivered.map(|frames| (facing, frames.clone())));
                    after = Some(now.clip.clone());
                }
                files.push(GodotClipSetFile {
                    name: picture_name.clone(),
                    res_path: place.res_path(picture_name),
                    facing: Some(facing),
                    picture: was.map(|was| was.facts),
                    before: match on_disk {
                        OnDisk::Missing => GodotFileBefore::Nothing,
                        _ if picture_is_ours => GodotFileBefore::Delivered,
                        _ => GodotFileBefore::Edited,
                    },
                    change: GodotFileChange::LeftAlone,
                });
            }
            if let Some((clip, animation)) = after.as_ref().zip(resource.animations.get(&name)) {
                entries.push(Entry {
                    name: name.clone(),
                    picture_id: name.clone(),
                    cell_ids: cell_ids(&name, &clip.frames, &animation.cells),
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
                on_disk: now
                    .map(Held::on_disk)
                    .or_else(|| deleted(&facing).then_some(GodotFileOnDisk::Missing)),
                timing_edited: now.zip(delivered).is_some_and(|(now, delivered)| {
                    let frames = timed(&now.clip.frames);
                    !frames.iter().all(|frame| delivered.contains(frame))
                }),
                loses_edit: replaced_picture
                    || now.is_some_and(|now| {
                        now.state == GodotFileOnDisk::Edited && (selected || now.unreadable)
                    }),
                before: now.map(|now| now.clip.clone()),
                after,
            });
        }
        // Once delivered, a set shows its directions even when none is picked
        // and all were deleted in Godot.
        if entries.is_empty() && place.last.is_none() {
            return Err(ClipUnavailable.into());
        }
        // A cell may show another direction's picture since an edit in Godot.
        // It can't stay as it is when this delivery changes that picture.
        for direction in directions.iter_mut().filter(|plan| !plan.selected) {
            direction.loses_edit |= (resource.animations.get(&direction.animation))
                .into_iter()
                .flat_map(|animation| &animation.cells)
                .any(|cell| {
                    files.iter().any(|file| {
                        file.change != GodotFileChange::LeftAlone && file.res_path == *cell.picture
                    })
                });
        }
        let uid = self.uid(&place, &found.resource);
        let text = written(&resource, &entries, uid.as_deref())?;
        let is_ours = place
            .last
            .as_ref()
            .is_some_and(|last| self.set_state(last, &found.resource) == GodotFileOnDisk::Same);
        let before = found.resource.before(&png_hash(text.as_bytes()), is_ours);
        let animation = GodotClipSetFile {
            name: place.names.resource.clone(),
            res_path: place.res_path(&place.names.resource),
            facing: None,
            picture: None,
            before,
            change: change_of(before),
        };
        // Files that this delivery leaves alone may change until it starts.
        let written_files = pictures
            .keys()
            .map(|facing| *facing as usize)
            .map(|index| (&place.names.pictures[index], &found.pictures[index]))
            .chain([(&place.names.resource, &found.resource)]);
        let seen = place.seen(written_files);
        let revisions: String = sheets
            .iter()
            .map(|(facing, sheet)| format!("{facing:?} {}\n", sheet.revision.revision_id))
            .collect();
        Ok(Plan {
            character_name,
            seen: png_hash(format!("{seen}\n{revisions}").as_bytes()),
            disk: self.look_at_set(&place, &found)?,
            files: listed(files, animation),
            place,
            found,
            uid,
            first,
            directions,
            approved,
            edited: held
                .iter()
                .filter(|(facing, held)| {
                    !selected.contains(facing) && held.state == GodotFileOnDisk::Edited
                })
                .map(|(facing, _)| *facing)
                .collect(),
            pictures,
            text,
        })
    }

    /// The `SpriteFrames` a delivery wrote, from the bytes the Project keeps.
    fn delivered_frames(
        &self,
        record: &GodotClipSetRecord,
    ) -> Result<SpriteFrames, GodotClipError> {
        let unreadable = GodotFileFailure::HistoryUnreadable;
        let animation = &record.files.last().ok_or(unreadable)?.after;
        let bytes = kept_godot_file::<GodotClipSetRecord>(&self.project, animation, "tres")?;
        SpriteFrames::read(&bytes).ok_or_else(|| unreadable.into())
    }

    fn set_state(&self, record: &GodotClipSetRecord, disk: &OnDisk) -> GodotFileOnDisk {
        let file = match disk {
            OnDisk::Missing => return GodotFileOnDisk::Missing,
            OnDisk::Unusable => return GodotFileOnDisk::Edited,
            OnDisk::File(file) => file,
        };
        let same = disk.holds(record.files.last().map(|bytes| &bytes.after))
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
        found: &Found,
    ) -> Result<GodotClipSetDisk, GodotClipError> {
        if let Some(open) = &place.open {
            let names = open.delivery.files.iter().map(|file| file.name.clone());
            return Ok(GodotClipSetDisk::Open {
                delivery_id: open.delivery.delivery_id,
                files: names
                    .zip(self.open_files(open)?)
                    .map(|(name, now)| GodotClipSetOpenFile { name, now })
                    .collect(),
            });
        }
        let Some(last) = &place.last else {
            return Ok(GodotClipSetDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let unchanged = self.set_state(last, &found.resource) == GodotFileOnDisk::Same
            && last
                .delivery
                .directions
                .iter()
                .all(|clip| found.picture_since(last, clip.facing) == GodotFileOnDisk::Same);
        Ok(if unchanged {
            GodotClipSetDisk::Delivered { delivery_id }
        } else {
            GodotClipSetDisk::Edited { delivery_id }
        })
    }

    /// Every direction of the last delivery, compared with the disk. An open
    /// delivery is half written, so then they count as last delivered.
    fn held_set(
        &self,
        last: &GodotClipSetRecord,
        found: &Found,
        open: bool,
    ) -> Result<HeldSet, GodotClipError> {
        let mut ours = self.delivered_frames(last)?;
        let mut set = HeldSet::new();
        for clip in &last.delivery.directions {
            let animation = ours
                .animations
                .remove(&clip.animation)
                .ok_or(GodotFileFailure::HistoryUnreadable)?;
            let held = Held {
                clip: clip.clone(),
                animation: Some(animation),
                state: if last.edited.contains(&clip.facing) {
                    GodotFileOnDisk::Edited
                } else {
                    GodotFileOnDisk::Same
                },
                picture_state: if open {
                    GodotFileOnDisk::Same
                } else {
                    found.picture_since(last, clip.facing)
                },
                unreadable: false,
            };
            set.insert(clip.facing, held);
        }
        if open {
            return Ok(set);
        }
        let compared = match &found.resource {
            OnDisk::Missing => {
                for held in set.values_mut() {
                    if held.state != GodotFileOnDisk::Edited {
                        held.state = GodotFileOnDisk::Missing;
                    }
                }
                true
            }
            OnDisk::Unusable => false,
            OnDisk::File(file) => SpriteFrames::read(&file.bytes)
                .filter(|found| found.pivot == ours.pivot)
                .is_some_and(|found| compare_animations(&mut set, found)),
        };
        if !compared {
            set.values_mut().for_each(Held::mark_unreadable);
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
                | GodotClipSetDisk::Edited { delivery_id } => Some(delivery_id),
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
            let mut pictures = plan
                .place
                .last
                .map_or_else(BTreeMap::new, |last| last.pictures);
            let mut bytes = Vec::new();
            for (facing, picture) in &plan.pictures {
                let before = &plan.found.pictures[*facing as usize];
                let kept = self.keep_file::<GodotClipSetRecord>(before, &picture.png, "png")?;
                pictures.insert(
                    *facing,
                    DeliveredPicture {
                        sha256: kept.after.clone(),
                        facts: picture.facts,
                    },
                );
                bytes.push(kept);
            }
            bytes.push(self.keep_file::<GodotClipSetRecord>(
                &plan.found.resource,
                plan.text.as_bytes(),
                "tres",
            )?);
            let mut files: Vec<_> = plan
                .files
                .into_iter()
                .filter(|file| file.facing.is_none_or(|facing| facings.contains(&facing)))
                .map(|file| GodotClipSetDeliveryFile {
                    name: file.name,
                    res_path: file.res_path,
                    facing: file.facing,
                    picture: file.picture,
                    before: file.before,
                    state: GodotFileState::Waiting,
                })
                .collect();
            files.sort_by_key(|file| {
                file.facing
                    .map_or(DIRECTIONS.len(), |facing| facing as usize)
            });
            let now = OffsetDateTime::now_utc();
            let target = &plan.place.target;
            Ok(self.save_started(GodotClipSetRecord {
                schema_version: GODOT_RECORD_VERSION,
                project_id: self.project.project.id,
                sequence: 0,
                set_id,
                root: target.root.clone(),
                names: plan.place.names,
                made_folder: false,
                files: bytes,
                pictures,
                approved: plan.approved,
                edited: plan.edited,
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
                    res_folder: target.res_path(Some(&plan.place.folder)),
                    files,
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

/// False when the file holds an animation of the user's own, which every
/// delivery would lose.
fn compare_animations(set: &mut HeldSet, mut found: SpriteFrames) -> bool {
    let known: Vec<_> = set.values().map(|held| &held.clip.animation).collect();
    if found.animations.keys().any(|name| !known.contains(&name)) {
        return false;
    }
    for held in set.values_mut() {
        let Some(found) = found.animations.remove(&held.clip.animation) else {
            held.animation = None;
            held.state = GodotFileOnDisk::Missing;
            continue;
        };
        let only_timing = held
            .animation
            .as_ref()
            .is_some_and(|ours| ours.plays == found.plays && ours.cells == found.cells);
        if !only_timing {
            held.state = GodotFileOnDisk::Edited;
        }
        held.unreadable = !held.adopt(&found);
    }
    true
}
