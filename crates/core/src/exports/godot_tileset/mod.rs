//! Delivers an approved platform set or terrain as one PNG and one `TileSet`
//! for Godot's terrain brush.
mod model;
mod record;
mod tile_set;

pub use model::*;
pub(super) use record::GodotTilesetRecord;

use super::{
    GodotDeliveryStatus, GodotExports, GodotFileOnDisk, GodotPlannedFile, GodotScenes,
    file_name::{ascii_stem, reserved_stem},
    godot::CheckedTarget,
    godot_files::{OnDisk, OnDiskPair},
};
use crate::{
    storage::project_files::{GODOT_RECORD_VERSION, png_hash, read_godot_records},
    tilesets::{
        ATLAS_COLUMNS, ApprovedKind, ApprovedTileset, AtlasGrid, ProjectTilesets, SourceNow,
        TERRAIN_COLUMNS, TERRAIN_ROWS, TerrainOrigin, TileNumber,
    },
};
use GodotTilesetFailure::{TilesetBreaksMaps, TilesetOutOfDate, TilesetUnavailable};
use image::{GenericImageView, RgbaImage, SubImage, imageops};
use std::{collections::HashSet, sync::Arc};
use tile_set::{OurTiles, platform_cells};
use time::OffsetDateTime;
use uuid::Uuid;

type Place = super::godot_files::Place<GodotTilesetRecord>;

/// An approved Revision as a delivery writes it.
struct Approved {
    name: String,
    content: GodotTilesetContent,
    png: Vec<u8>,
    image: RgbaImage,
    origin: Option<TerrainOrigin>,
}

impl Approved {
    fn new(revision_id: Uuid, approved: ApprovedTileset) -> Result<Self, GodotTilesetError> {
        let ApprovedTileset {
            name,
            number,
            tile_size,
            png,
            image,
            kind,
        } = approved;
        let (rules, columns, rows, origin) = match kind {
            ApprovedKind::Terrain {
                upper,
                lower,
                origin,
            } => {
                let terrain = |name: &str, texture: &RgbaImage| GodotTerrain {
                    name: name.to_owned(),
                    color: average_color(texture.view(0, 0, texture.width(), texture.height())),
                };
                let rules = GodotTilesetRules::Corners {
                    upper: terrain(&origin.upper.name, &upper),
                    lower: terrain(&origin.lower.name, &lower),
                };
                (rules, TERRAIN_COLUMNS, TERRAIN_ROWS, Some(*origin))
            }
            ApprovedKind::Platform { set, extras } => {
                let solid = u32::from(TileNumber::SOLID.get()) - 1;
                let rules = GodotTilesetRules::Sides {
                    ground: GodotTerrain {
                        name: name.clone(),
                        color: average_color(cell(&image, solid, tile_size)),
                    },
                    set,
                    extras,
                };
                let last = platform_cells(&rules).last().map_or(0, |(cell, _)| *cell);
                (rules, ATLAS_COLUMNS, last / ATLAS_COLUMNS + 1, None)
            }
        };
        let content = GodotTilesetContent {
            revision: GodotTilesetRevision {
                revision_id,
                number,
            },
            tile_size,
            atlas: AtlasGrid { columns, rows },
            tiles: u32::try_from(rules.places().len()).map_err(|_| TilesetUnavailable)?,
            rules,
        };
        let mut approved = Self {
            name,
            content,
            png,
            image,
            origin,
        };
        approved.keep_places()?;
        Ok(approved)
    }

    /// The approved picture of a set of 23 has its extra pictures right behind
    /// tile 23, where the thin pieces will go.
    fn keep_places(&mut self) -> Result<(), GodotTilesetError> {
        let size = self.content.tile_size;
        let moved: Vec<_> = (0..)
            .zip(platform_cells(&self.content.rules))
            .map(|(approved, (delivered, _))| (approved, delivered))
            .collect();
        if moved
            .iter()
            .all(|(approved, delivered)| approved == delivered)
        {
            return Ok(());
        }
        let AtlasGrid { columns, rows } = self.content.atlas;
        let mut atlas = RgbaImage::new(columns * size, rows * size);
        for (approved, delivered) in moved {
            let picture = cell(&self.image, approved, size).to_image();
            let (x, y) = (delivered % columns * size, delivered / columns * size);
            imageops::replace(&mut atlas, &picture, i64::from(x), i64::from(y));
        }
        self.png = ApprovedTileset::encode(atlas.clone())?;
        self.image = atlas;
        Ok(())
    }

    fn out_of_date(&self) -> bool {
        self.origin.as_ref().is_some_and(|origin| {
            [&origin.upper, &origin.lower]
                .iter()
                .any(|source| matches!(source.now, SourceNow::Changed { .. }))
        })
    }

    /// `last` is the delivery that painted maps may still use.
    fn problems(&self, last: Option<&GodotTilesetContent>) -> Vec<GodotTilesetProblem> {
        let size = self.content.tile_size;
        let places = self.content.rules.places();
        let is_empty = |place: &&GodotAtlasPlace| {
            self.image
                .view(place.x * size, place.y * size, size, size)
                .pixels()
                .all(|(_, _, pixel)| pixel[3] == 0)
        };
        let empty: Vec<_> = places.iter().filter(is_empty).copied().collect();
        let gone: Vec<_> = last
            .map(|last| last.rules.places())
            .unwrap_or_default()
            .into_iter()
            .filter(|place| !places.contains(place))
            .collect();
        let other_size = last
            .map(|last| last.tile_size)
            .filter(|delivered| *delivered != size);
        [
            (!empty.is_empty()).then_some(GodotTilesetProblem::Empty { places: empty }),
            (!gone.is_empty()).then_some(GodotTilesetProblem::Gone { places: gone }),
            other_size.map(|delivered| GodotTilesetProblem::TileSize { delivered }),
        ]
        .into_iter()
        .flatten()
        .collect()
    }
}

/// One cell of an atlas with the columns of a platform set.
fn cell(atlas: &RgbaImage, index: u32, size: u32) -> SubImage<&RgbaImage> {
    let (x, y) = (index % ATLAS_COLUMNS * size, index / ATLAS_COLUMNS * size);
    atlas.view(x, y, size, size)
}

fn average_color(picture: SubImage<&RgbaImage>) -> String {
    let (mut sums, mut count) = ([0_u64; 3], 0_u64);
    for (_, _, pixel) in picture.pixels().filter(|(_, _, pixel)| pixel[3] == 255) {
        for (sum, channel) in sums.iter_mut().zip(pixel.0) {
            *sum += u64::from(channel);
        }
        count += 1;
    }
    let count = count.max(1);
    // An average of bytes is a byte.
    hex(sums.map(|sum| u8::try_from((sum + count / 2) / count).unwrap_or(u8::MAX)))
}

fn hex([red, green, blue]: [u8; 3]) -> String {
    format!("#{red:02x}{green:02x}{blue:02x}")
}

/// The `TileSet` on the disk, and what a delivery makes of it.
struct Draft {
    now: GodotFileOnDisk,
    /// It also holds something the user added in Godot.
    extended: bool,
    /// The bytes on the disk when they lack nothing.
    after: Vec<u8>,
    uid: Option<String>,
}

impl GodotTilesetRecord {
    fn tiles(&self) -> OurTiles<'_> {
        OurTiles {
            picture: &self.delivery.picture.res_path,
            content: &self.delivery.tileset,
        }
    }

    fn still_in(&self, disk: &OnDisk) -> bool {
        matches!(disk, OnDisk::File(file)
            if self.tiles().read(&file.bytes, &[]).is_some_and(|found| found.complete()))
    }
}

impl GodotExports {
    fn approved_tileset(
        &self,
        asset_id: Uuid,
        revision_id: Uuid,
    ) -> Result<Approved, GodotTilesetError> {
        let tilesets = ProjectTilesets {
            project: Arc::clone(&self.project),
        };
        Approved::new(revision_id, tilesets.approved(asset_id, revision_id)?)
    }

    fn tileset_place(
        &self,
        target: CheckedTarget,
        asset_id: Uuid,
        name: &str,
    ) -> Result<Place, GodotTilesetError> {
        let stem = ascii_stem(name, '_', 40);
        let plain = if stem.is_empty() || reserved_stem(&stem) {
            "tileset"
        } else {
            &stem
        };
        self.place(target, asset_id, plain, GodotTilesetRecord::still_in)
    }

    fn tile_set_draft(
        &self,
        place: &Place,
        disk: &OnDisk,
        content: &GodotTilesetContent,
    ) -> Result<Draft, GodotTilesetError> {
        let picture = place.picture_res_path();
        let asked = OurTiles {
            picture: &picture,
            content,
        };
        let uid = self.uid(place, disk);
        let fresh = |now| {
            let text = asked.write(uid.as_deref()).into_bytes();
            let reads = asked.read(&text, &[content]);
            if !reads.is_some_and(|found| found.complete() && !found.extended) {
                return Err(TilesetUnavailable.into());
            }
            Ok(Draft {
                now,
                extended: false,
                after: text,
                uid: uid.clone(),
            })
        };
        let file = match disk {
            OnDisk::Missing => return fresh(GodotFileOnDisk::Missing),
            OnDisk::Unusable => return fresh(GodotFileOnDisk::Edited),
            OnDisk::File(file) => file,
        };
        let delivered: Vec<_> = place
            .deliveries
            .iter()
            .map(|record| &record.delivery.tileset)
            .collect();
        let found = place
            .last
            .as_ref()
            .and_then(|last| last.tiles().read(&file.bytes, &delivered))
            .filter(|found| found.complete());
        let Some(found) = found else {
            return fresh(GodotFileOnDisk::Edited);
        };
        match asked.complete(&file.bytes) {
            Some(after) => Ok(Draft {
                now: GodotFileOnDisk::Same,
                extended: found.extended,
                after,
                uid,
            }),
            // Another tile size is a problem of the Revision, not an edit.
            None if place
                .last
                .as_ref()
                .is_some_and(|last| last.delivery.tileset.tile_size != content.tile_size) =>
            {
                Ok(Draft {
                    extended: found.extended,
                    ..fresh(GodotFileOnDisk::Same)?
                })
            }
            // Something the user made is where a new tile has to go.
            None => fresh(GodotFileOnDisk::Edited),
        }
    }

    fn look_at_tileset(
        &self,
        place: &Place,
        found: &OnDiskPair,
        draft: &Draft,
    ) -> Result<GodotTilesetDisk, GodotTilesetError> {
        if let Some(open) = &place.open {
            let [picture, tile_set] = self.open_files(open)?;
            return Ok(GodotTilesetDisk::Open {
                delivery_id: open.delivery.delivery_id,
                picture,
                tile_set,
            });
        }
        let Some(last) = &place.last else {
            return Ok(GodotTilesetDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let picture = found.picture_since(last);
        Ok(
            if (picture, draft.now) == (GodotFileOnDisk::Same, GodotFileOnDisk::Same) {
                GodotTilesetDisk::Delivered {
                    delivery_id,
                    extended: draft.extended,
                }
            } else {
                GodotTilesetDisk::Edited {
                    delivery_id,
                    picture,
                    tile_set: draft.now,
                }
            },
        )
    }

    /// Everything a delivery is decided on, read once.
    fn plan_tileset(&self, asset_id: Uuid, revision_id: Uuid) -> Result<Plan, GodotTilesetError> {
        let target = self.checked()?;
        let approved = self.approved_tileset(asset_id, revision_id)?;
        let place = self.tileset_place(target, asset_id, &approved.name)?;
        let found = place.read();
        let draft = self.tile_set_draft(&place, &found.resource, &approved.content)?;
        let disk = self.look_at_tileset(&place, &found, &draft)?;
        let after = [png_hash(&approved.png), png_hash(&draft.after)];
        let files = place.files(&found, &after, |_| draft.now == GodotFileOnDisk::Same);
        let no_map_can_use_it = || {
            let scenes = self.naming_scenes(&place, &files[1], self.delivered_uid(&place));
            scenes.complete && scenes.names.is_empty()
        };
        let last = place
            .last
            .as_ref()
            .filter(|_| !(found.both_missing() && no_map_can_use_it()))
            .map(|last| &last.delivery.tileset);
        Ok(Plan {
            problems: approved.problems(last),
            approved,
            place,
            found,
            draft,
            disk,
            files,
        })
    }

    /// What is at the tileset's Godot path, and what a delivery would write.
    pub fn tileset(
        &self,
        asset_id: Uuid,
        revision_id: Uuid,
    ) -> Result<GodotTilesetView, GodotTilesetError> {
        self.step::<GodotTilesetRecord, _>("view", asset_id, || {
            let Plan {
                approved,
                place,
                found,
                draft,
                disk,
                files: [picture, tile_set],
                problems,
            } = self.plan_tileset(asset_id, revision_id)?;
            let scenes = if disk == GodotTilesetDisk::New {
                GodotScenes::none()
            } else {
                self.naming_scenes(&place, &tile_set, draft.uid)
            };
            Ok(GodotTilesetView {
                asset_id,
                name: approved.name,
                target: place.describe_target(),
                picture,
                tile_set,
                seen: place.seen(&found),
                tileset: approved.content,
                origin: approved.origin,
                problems,
                disk,
                deliveries: place.into_deliveries(),
                scenes,
            })
        })
    }

    /// The very picture a delivery of this Revision writes.
    pub fn tileset_picture(
        &self,
        asset_id: Uuid,
        revision_id: Uuid,
    ) -> Result<(GodotTilesetPicture, Vec<u8>), GodotTilesetError> {
        self.step::<GodotTilesetRecord, _>("picture", asset_id, || {
            let Approved { png, image, .. } = self.approved_tileset(asset_id, revision_id)?;
            let picture = GodotTilesetPicture {
                sha256: png_hash(&png),
                width: image.width(),
                height: image.height(),
            };
            Ok((picture, png))
        })
    }

    /// Records the delivery and keeps the files it replaces. Nothing in the
    /// Godot project changes yet.
    pub fn start_tileset(
        &self,
        input: &StartGodotTilesetInput,
    ) -> Result<GodotTilesetDelivery, GodotTilesetError> {
        self.step::<GodotTilesetRecord, _>("start", input.asset_id, || {
            let plan = self.plan_tileset(input.asset_id, input.revision_id)?;
            let last = match plan.disk {
                GodotTilesetDisk::Open { .. } => {
                    return Err(super::GodotFileFailure::DeliveryChanged.into());
                }
                GodotTilesetDisk::New => None,
                GodotTilesetDisk::Delivered { delivery_id, .. }
                | GodotTilesetDisk::Edited { delivery_id, .. } => Some(delivery_id),
            };
            if last != input.replaces || plan.place.seen(&plan.found) != input.seen {
                return Err(super::GodotFileFailure::DeliveryChanged.into());
            }
            if plan.approved.out_of_date() {
                return Err(TilesetOutOfDate.into());
            }
            if !plan.problems.is_empty() {
                return Err(TilesetBreaksMaps.into());
            }
            let after = [&*plan.approved.png, &*plan.draft.after];
            let [picture_bytes, tile_set_bytes] =
                self.keep_files::<GodotTilesetRecord>(&plan.found, after)?;
            let [picture, tile_set] = plan.files.map(GodotPlannedFile::waiting);
            let now = OffsetDateTime::now_utc();
            let target = &plan.place.target;
            Ok(self.save_started(GodotTilesetRecord {
                schema_version: GODOT_RECORD_VERSION,
                project_id: self.project.project.id,
                sequence: 0,
                asset_id: input.asset_id,
                root: target.root.clone(),
                picture: picture_bytes,
                tile_set: tile_set_bytes,
                delivery: GodotTilesetDelivery {
                    delivery_id: Uuid::new_v4(),
                    status: GodotDeliveryStatus::Open,
                    started_at: now,
                    updated_at: now,
                    tileset: plan.approved.content,
                    replaces: input.replaces,
                    res_folder: target.res_path(None),
                    picture,
                    tile_set,
                    failure: None,
                    check: None,
                },
            })?)
        })
    }

    /// Writes the next waiting file and reads it back.
    pub fn advance_tileset(
        &self,
        delivery_id: Uuid,
    ) -> Result<GodotTilesetDelivery, GodotTilesetError> {
        self.advance::<GodotTilesetRecord>(delivery_id)
    }

    /// Ends an open delivery and puts its files back.
    pub fn return_tileset(
        &self,
        delivery_id: Uuid,
    ) -> Result<GodotTilesetDelivery, GodotTilesetError> {
        self.put_back::<GodotTilesetRecord>(delivery_id)
    }

    /// Stores what the user saw in Godot on its delivery.
    pub fn record_tileset_check(
        &self,
        delivery_id: Uuid,
        results: GodotTilesetCheckResults,
    ) -> Result<GodotTilesetDelivery, GodotTilesetError> {
        self.record_check::<GodotTilesetRecord>(delivery_id, results)
    }

    /// The last delivery of each tileset to the saved Godot project, newest
    /// first. The Godot project itself is not read.
    pub fn sent_tilesets(&self) -> Result<Vec<SentTileset>, GodotTilesetError> {
        self.step::<GodotTilesetRecord, _>("sent", self.project.project.id, || {
            let Some(root) = self.saved_root()? else {
                return Ok(Vec::new());
            };
            let mut seen = HashSet::new();
            Ok(read_godot_records::<GodotTilesetRecord>(&self.project)?
                .into_iter()
                .filter(|record| {
                    record.root == root && record.delivery.status == GodotDeliveryStatus::Delivered
                })
                .filter(|record| seen.insert(record.asset_id))
                .map(|record| SentTileset {
                    asset_id: record.asset_id,
                    delivery_id: record.delivery.delivery_id,
                    revision: record.delivery.tileset.revision,
                    res_path: record.delivery.tile_set.res_path,
                    delivered_at: record.delivery.updated_at,
                })
                .collect())
        })
    }
}

struct Plan {
    approved: Approved,
    place: Place,
    found: OnDiskPair,
    draft: Draft,
    disk: GodotTilesetDisk,
    files: [GodotPlannedFile; 2],
    problems: Vec<GodotTilesetProblem>,
}
