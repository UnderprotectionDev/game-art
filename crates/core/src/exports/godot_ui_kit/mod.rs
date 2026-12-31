//! Delivers the chosen pictures of a UI kit and updates its Theme and manifest.
mod model;
mod record;
mod theme;

pub use model::*;
pub(super) use record::GodotUiKitRecord;

use super::{
    GodotDeliveryStatus, GodotExports, GodotFileBefore, GodotFileFailure, GodotFileOnDisk,
    GodotFileState,
    file_name::{ascii_stem, reserved_stem},
    godot::CheckedTarget,
    godot_files::{OnDisk, distinct, tres},
};
use crate::{
    assets::usable_approvals,
    storage::project_files::{
        GODOT_RECORD_VERSION, GodotFileNames, png_hash, read_godot_records, staged_export_source,
    },
    ui_kits::{
        NineSliceCentre, NineSliceFill, NineSliceSettings, UiKitPiece, read_saved_nine_slice,
    },
};
use GodotFileFailure::{DeliveryChanged, FileOccupied};
use GodotUiKitFailure::KitUnavailable;
use serde::Serialize;
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    fs, io,
    path::PathBuf,
};
use time::OffsetDateTime;
use uuid::Uuid;

type Place = super::godot_files::Place<GodotUiKitRecord>;

const BUTTON_MARGINS: NineSliceSettings = NineSliceSettings {
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    across: NineSliceFill::Stretch,
    down: NineSliceFill::Stretch,
    centre: NineSliceCentre::Draw,
};

const MANIFEST: &str = "ui_manifest.json";
/// Every piece with its file, at its own number in the kit's order.
const PIECES: [(UiKitPiece, &str); 6] = [
    (UiKitPiece::Panel, "ui_panel.png"),
    (UiKitPiece::Frame, "ui_frame.png"),
    (UiKitPiece::Ready, "ui_ready.png"),
    (UiKitPiece::Waiting, "ui_waiting.png"),
    (UiKitPiece::Unavailable, "ui_unavailable.png"),
    (UiKitPiece::Other, "ui_other.png"),
];

fn names_in(folder: String) -> GodotFileNames {
    GodotFileNames {
        theme: Some(format!("{folder}.tres")),
        folder,
        pictures: PIECES.map(|(_, name)| name.to_owned()).into(),
        resource: MANIFEST.to_owned(),
    }
}

/// The manifest as the game reads it, `uiManifestSchema` in the contracts.
#[derive(Serialize)]
struct UiManifest<'a> {
    format: &'static str,
    version: u32,
    name: &'a str,
    pictures: BTreeMap<UiKitPiece, ManifestPicture<'a>>,
}

#[derive(Serialize)]
struct ManifestPicture<'a> {
    path: &'a str,
    width: u32,
    height: u32,
    sha256: &'a str,
}

fn manifest_text(
    name: &str,
    pictures: &[GodotUiKitListedPicture],
) -> Result<String, GodotUiKitError> {
    let manifest = UiManifest {
        format: "gameartcraft-ui-manifest",
        version: 1,
        name,
        pictures: pictures
            .iter()
            .map(|picture| {
                let listed = ManifestPicture {
                    path: &picture.res_path,
                    width: picture.width,
                    height: picture.height,
                    sha256: &picture.sha256,
                };
                (picture.piece, listed)
            })
            .collect(),
    };
    let text = serde_json::to_string_pretty(&manifest).map_err(|_| KitUnavailable)?;
    Ok(text + "\n")
}

struct ApprovedPicture {
    facts: GodotUiKitPicture,
    image_path: PathBuf,
    saved_margins: Option<NineSliceSettings>,
}

/// The kit as its approved Assets describe it.
struct Kit {
    name: String,
    planned: Vec<UiKitPiece>,
    approved: BTreeMap<UiKitPiece, ApprovedPicture>,
}

struct Plan {
    kit: Kit,
    place: Place,
    /// Of every piece, in the kit's order.
    pictures: Vec<OnDisk>,
    manifest: OnDisk,
    theme_file: OnDisk,
    theme: Option<theme::Theme>,
    disk: GodotUiKitDisk,
    seen: String,
}

impl Plan {
    fn listed(&self, piece: UiKitPiece) -> Option<&GodotUiKitListedPicture> {
        let last = self.place.last.as_ref()?;
        last.delivery
            .pictures
            .iter()
            .find(|picture| picture.piece == piece)
    }

    /// What a delivery of the piece finds.
    fn before(&self, piece: UiKitPiece) -> GodotFileBefore {
        let disk = &self.pictures[piece as usize];
        let is_ours = (self.listed(piece)).is_some_and(|listed| disk.holds(Some(&listed.sha256)));
        match self.kit.approved.get(&piece) {
            Some(approved) => disk.before(&approved.facts.sha256, is_ours),
            None if matches!(disk, OnDisk::Missing) => GodotFileBefore::Nothing,
            None if is_ours => GodotFileBefore::Delivered,
            None => GodotFileBefore::Edited,
        }
    }

    /// The files an open delivery writes count as last delivered. `disk` tells
    /// where they stand.
    fn is_open(&self, name: &str) -> bool {
        self.place
            .open
            .as_ref()
            .is_some_and(|open| open.delivery.files.iter().any(|file| file.name == name))
    }

    fn margins(&self, piece: UiKitPiece) -> Option<GodotUiKitMargins> {
        if theme::slots(piece).is_empty() {
            return None;
        }
        let approved = self.kit.approved.get(&piece)?;
        if let Some(settings) = approved.saved_margins {
            return Some(GodotUiKitMargins {
                settings,
                saved: true,
            });
        }
        let delivered = self
            .listed(piece)
            .and_then(|listed| listed.margins)
            .filter(|settings| settings.fits_source(approved.facts.width, approved.facts.height));
        delivered
            .or_else(|| {
                matches!(piece, UiKitPiece::Ready | UiKitPiece::Unavailable)
                    .then_some(BUTTON_MARGINS)
            })
            .map(|settings| GodotUiKitMargins {
                settings,
                saved: false,
            })
    }

    fn restores_uid(&self, settings: Option<NineSliceSettings>) -> bool {
        settings.is_some() && self.theme.as_ref().is_some_and(|theme| !theme.has_uid())
    }

    fn changes_style(
        &self,
        piece: UiKitPiece,
        path: &str,
        margins: Option<NineSliceSettings>,
    ) -> bool {
        if !self.kit.approved.contains_key(&piece)
            || theme::slots(piece).is_empty()
            || (margins.is_none()
                && self
                    .listed(piece)
                    .is_none_or(|listed| listed.margins.is_none()))
        {
            return false;
        }
        self.theme
            .as_ref()
            .is_none_or(|theme| !theme.draws(piece, path, margins))
    }

    fn theme_name(&self) -> &str {
        self.place
            .names
            .theme
            .as_deref()
            .expect("UI kit Theme name")
    }

    fn theme_compared(&self) -> Option<GodotFileOnDisk> {
        let pictures = &self.place.last.as_ref()?.delivery.pictures;
        pictures
            .iter()
            .any(|picture| picture.margins.is_some())
            .then(|| match &self.theme_file {
                OnDisk::Missing => GodotFileOnDisk::Missing,
                _ if self.theme.as_ref().is_some_and(|theme| {
                    theme.has_uid()
                        && pictures
                            .iter()
                            .filter(|picture| picture.margins.is_some())
                            .all(|picture| {
                                theme.draws(picture.piece, &picture.res_path, picture.margins)
                            })
                }) =>
                {
                    GodotFileOnDisk::Same
                }
                _ => GodotFileOnDisk::Edited,
            })
    }

    fn theme_view(&self) -> GodotUiKitTheme {
        let name = self.theme_name();
        let compared = self.theme_compared();
        let before = match (&self.theme_file, compared) {
            (OnDisk::Missing, _) => GodotFileBefore::Nothing,
            (_, Some(GodotFileOnDisk::Same))
                if self.theme.as_ref().is_some_and(|theme| {
                    self.place
                        .last
                        .as_ref()
                        .is_some_and(|last| !theme.extends_ours(&last.delivery.pictures))
                }) =>
            {
                GodotFileBefore::Delivered
            }
            _ => GodotFileBefore::Edited,
        };
        GodotUiKitTheme {
            name: name.to_owned(),
            res_path: self.place.res_path(name),
            on_disk: if self.is_open(name) {
                self.place.last.as_ref().map(|_| GodotFileOnDisk::Same)
            } else {
                compared
            },
            before,
        }
    }

    fn piece_view(&self, piece: UiKitPiece) -> GodotUiKitPieceView {
        let name = &self.place.names.pictures[piece as usize];
        let disk = &self.pictures[piece as usize];
        let approved = self.kit.approved.get(&piece).map(|found| &found.facts);
        let delivered = self.listed(piece);
        let margins = self.margins(piece);
        let settings = margins.map(|margins| margins.settings);
        let res_path = self.place.res_path(name);
        GodotUiKitPieceView {
            restyles: self.changes_style(piece, &res_path, settings) || self.restores_uid(settings),
            margins,
            piece,
            name: name.clone(),
            res_path,
            approved: approved.cloned(),
            delivered: delivered.cloned(),
            on_disk: delivered.map(|delivered| {
                if self.is_open(name) {
                    GodotFileOnDisk::Same
                } else {
                    disk.compared(Some(&delivered.sha256))
                }
            }),
            before: self.before(piece),
            due: approved.is_some_and(|approved| {
                let previous = delivered.and_then(|listed| listed.margins);
                delivered.is_none_or(|delivered| delivered.sha256 != approved.sha256)
                    || previous != settings
                    || !disk.holds(Some(&approved.sha256))
            }),
        }
    }

    fn manifest_view(&self) -> GodotUiKitManifest {
        let name = &self.place.names.resource;
        let last = self.place.last.as_ref();
        let compared = last.map(|last| self.manifest.compared(last.manifest_hash()));
        GodotUiKitManifest {
            name: name.clone(),
            res_path: self.place.res_path(name),
            on_disk: if self.is_open(name) {
                last.map(|_| GodotFileOnDisk::Same)
            } else {
                compared
            },
            before: match (&self.manifest, compared) {
                (OnDisk::Missing, _) => GodotFileBefore::Nothing,
                (_, Some(GodotFileOnDisk::Same)) => GodotFileBefore::Delivered,
                _ => GodotFileBefore::Edited,
            },
            text: match &self.manifest {
                OnDisk::File(file) => String::from_utf8(file.bytes.clone()).ok(),
                OnDisk::Missing | OnDisk::Unusable => None,
            },
        }
    }
}

impl GodotExports {
    fn ui_kit_parts(&self, kit_id: Uuid) -> Result<Kit, GodotUiKitError> {
        let entries = usable_approvals(&self.project)
            .map_err(|_| KitUnavailable)?
            .entries;
        // Revisions of an Asset form one chain, so the active one is the last.
        let mut numbers = HashMap::<Uuid, u32>::new();
        for revision in entries
            .iter()
            .filter_map(|entry| entry.approved_revision.as_ref())
        {
            *numbers.entry(revision.asset_id).or_default() += 1;
        }
        let mut intents = BTreeMap::new();
        let mut approved = BTreeMap::new();
        for entry in entries {
            let (Some(intent), Some(revision), Some(result), Some(true)) = (
                entry.ui_kit,
                entry.approved_revision,
                entry.revision_result,
                entry.active_revision,
            ) else {
                continue;
            };
            if intent.kit_id != kit_id {
                continue;
            }
            let saved_margins = if theme::slots(intent.piece).is_empty() {
                None
            } else {
                read_saved_nine_slice(self.folder(), revision.revision_id)
                    .unwrap_or_default()
                    .filter(|settings| settings.fits_source(result.width, result.height))
            };
            let picture = ApprovedPicture {
                saved_margins,
                facts: GodotUiKitPicture {
                    asset_id: revision.asset_id,
                    revision: GodotUiKitRevision {
                        revision_id: revision.revision_id,
                        number: numbers[&revision.asset_id],
                    },
                    width: result.width,
                    height: result.height,
                    sha256: revision.sha256,
                },
                image_path: result.image_path,
            };
            approved.insert(intent.piece, picture);
            intents.insert(intent.piece, intent);
        }
        let name = intents.values().next().ok_or(KitUnavailable)?.name.clone();
        let planned = intents
            .remove(&UiKitPiece::Ready)
            .into_iter()
            .chain(intents.into_values())
            .find_map(|intent| intent.planned_pieces)
            .unwrap_or_default();
        Ok(Kit {
            name,
            planned,
            approved,
        })
    }

    /// Folders for the kit's first delivery. One that exists belongs to someone
    /// else, unless a delivery of this kit made it and was put back.
    fn ui_kit_names(
        &self,
        target: &CheckedTarget,
        kit_id: Uuid,
        name: &str,
    ) -> Result<Vec<GodotFileNames>, GodotUiKitError> {
        let in_use = self.paths_in_use(&target.root, kit_id)?;
        let records = read_godot_records::<GodotUiKitRecord>(&self.project)?;
        let is_free = |folder: &String| {
            let taken = in_use.iter().any(|path| {
                path.split_once('/')
                    .is_some_and(|(taken, _)| taken == folder)
            });
            let made = records.iter().any(|record| {
                record.delivery.kit_id == kit_id
                    && record.root == target.root
                    && record.made_folder
                    && record.folder == *folder
            });
            let missing = fs::symlink_metadata(target.delivery_folder.join(folder))
                .is_err_and(|error| error.kind() == io::ErrorKind::NotFound);
            !taken && (made || missing)
        };
        let plain = Some(ascii_stem(name, '_', 40))
            .filter(|stem| !stem.is_empty() && !reserved_stem(stem))
            .unwrap_or_else(|| "ui_kit".into());
        let other = distinct(&plain, kit_id);
        Ok([plain, other]
            .into_iter()
            .filter(is_free)
            .map(names_in)
            .collect())
    }

    fn plan_ui_kit(&self, kit_id: Uuid) -> Result<Plan, GodotUiKitError> {
        let target = self.checked()?;
        let kit = self.ui_kit_parts(kit_id)?;
        let names = self.ui_kit_names(&target, kit_id, &kit.name)?;
        let place = self.place(target, kit_id, names, GodotUiKitRecord::manifest_is_ours)?;
        let pictures: Vec<_> = place
            .names
            .pictures
            .iter()
            .map(|name| place.read(name))
            .collect();
        let manifest = place.read(&place.names.resource);
        let theme_file = place.read(place.names.theme.as_deref().expect("UI kit Theme name"));
        let theme = match &theme_file {
            OnDisk::File(file) => theme::Theme::read(&file.bytes),
            _ => None,
        };
        let files = place.seen(
            place
                .names
                .iter()
                .zip(pictures.iter().chain([&theme_file, &manifest])),
        );
        let revisions: String = kit
            .approved
            .iter()
            .map(|(piece, approved)| {
                format!(
                    "{piece:?} {} {:?}\n",
                    approved.facts.revision.revision_id, approved.saved_margins
                )
            })
            .collect();
        let seen = png_hash(format!("{files}\n{}\n{revisions}", kit.name).as_bytes());
        let mut plan = Plan {
            kit,
            place,
            pictures,
            manifest,
            theme_file,
            theme,
            disk: GodotUiKitDisk::New,
            seen,
        };
        plan.disk = self.look_at_ui_kit(&plan)?;
        Ok(plan)
    }

    fn look_at_ui_kit(&self, plan: &Plan) -> Result<GodotUiKitDisk, GodotUiKitError> {
        if let Some(open) = &plan.place.open {
            let names = open.delivery.files.iter().map(|file| file.name.clone());
            return Ok(GodotUiKitDisk::Open {
                delivery_id: open.delivery.delivery_id,
                files: names
                    .zip(self.open_files(open)?)
                    .map(|(name, now)| GodotUiKitOpenFile { name, now })
                    .collect(),
            });
        }
        let Some(last) = &plan.place.last else {
            return Ok(GodotUiKitDisk::New);
        };
        let delivery_id = last.delivery.delivery_id;
        let unchanged = last.manifest_is_ours(&plan.manifest)
            && plan
                .theme_compared()
                .is_none_or(|status| status == GodotFileOnDisk::Same)
            && last
                .delivery
                .pictures
                .iter()
                .all(|listed| plan.pictures[listed.piece as usize].holds(Some(&listed.sha256)));
        Ok(if unchanged {
            GodotUiKitDisk::Delivered { delivery_id }
        } else {
            GodotUiKitDisk::Edited { delivery_id }
        })
    }

    /// What is at the kit's Godot paths, and what a delivery would find there.
    pub fn ui_kit(&self, kit_id: Uuid) -> Result<GodotUiKitView, GodotUiKitError> {
        self.step::<GodotUiKitRecord, _>("view", kit_id, || {
            let plan = self.plan_ui_kit(kit_id)?;
            let pieces = PIECES
                .iter()
                .map(|(piece, _)| *piece)
                .filter(|piece| {
                    plan.kit.planned.contains(piece)
                        || plan.kit.approved.contains_key(piece)
                        || plan.listed(*piece).is_some()
                        || plan.is_open(PIECES[*piece as usize].1)
                })
                .map(|piece| plan.piece_view(piece))
                .collect();
            let place = &plan.place;
            Ok(GodotUiKitView {
                kit_id,
                target: place.describe_target(),
                folder: GodotUiKitFolder {
                    name: place.names.folder.clone(),
                    res_path: place.target.res_path(Some(&place.folder)),
                    exists: place.folder.is_dir(),
                },
                manifest: plan.manifest_view(),
                theme: plan.theme_view(),
                pieces,
                name: plan.kit.name,
                seen: plan.seen,
                disk: plan.disk,
                deliveries: plan.place.into_deliveries(),
            })
        })
    }

    /// Records the delivery and keeps the files it replaces. Nothing in the
    /// Godot project changes yet.
    pub fn start_ui_kit(
        &self,
        input: &StartGodotUiKitInput,
    ) -> Result<GodotUiKitDelivery, GodotUiKitError> {
        self.step::<GodotUiKitRecord, _>("start", input.kit_id, || {
            let plan = self.plan_ui_kit(input.kit_id)?;
            let last = match plan.disk {
                GodotUiKitDisk::Open { .. } => return Err(DeliveryChanged.into()),
                GodotUiKitDisk::New => None,
                GodotUiKitDisk::Delivered { delivery_id }
                | GodotUiKitDisk::Edited { delivery_id } => Some(delivery_id),
            };
            let pieces: BTreeSet<_> = input.pieces.iter().copied().collect();
            if last != input.replaces || plan.seen != input.seen || pieces.is_empty() {
                return Err(DeliveryChanged.into());
            }
            let place = &plan.place;
            let delivery_id = Uuid::new_v4();
            let mut listed: BTreeMap<_, _> = place
                .last
                .iter()
                .flat_map(|last| &last.delivery.pictures)
                .map(|picture| (picture.piece, picture.clone()))
                .collect();
            let mut files = Vec::new();
            let mut bytes = Vec::new();
            let mut restyled = BTreeSet::new();
            let mut restore_uid = false;
            for piece in &pieces {
                let ApprovedPicture {
                    facts, image_path, ..
                } = plan.kit.approved.get(piece).ok_or(KitUnavailable)?;
                let png = staged_export_source(self.folder(), image_path)
                    .ok()
                    .filter(|png| png_hash(png) == facts.sha256)
                    .ok_or(KitUnavailable)?;
                let index = *piece as usize;
                bytes.push(self.keep_file::<GodotUiKitRecord>(
                    &plan.pictures[index],
                    &png,
                    "png",
                )?);
                let name = &place.names.pictures[index];
                let facts = facts.clone();
                // A file that already holds the picture keeps its writer.
                let writer = plan
                    .listed(*piece)
                    .filter(|listed| {
                        listed.revision == facts.revision
                            && plan.pictures[index].holds(Some(&listed.sha256))
                    })
                    .map_or(delivery_id, |listed| listed.delivery_id);
                let res_path = place.res_path(name);
                let margins = plan.margins(*piece).map(|margins| margins.settings);
                restore_uid |= plan.restores_uid(margins);
                if plan.changes_style(*piece, &res_path, margins) {
                    restyled.insert(*piece);
                }
                let picture = GodotUiKitListedPicture {
                    margins,
                    piece: *piece,
                    asset_id: facts.asset_id,
                    revision: facts.revision,
                    width: facts.width,
                    height: facts.height,
                    sha256: facts.sha256,
                    res_path,
                    delivery_id: writer,
                };
                listed.insert(*piece, picture);
                files.push(GodotUiKitDeliveryFile {
                    piece: Some(*piece),
                    name: name.clone(),
                    res_path: place.res_path(name),
                    before: plan.before(*piece),
                    state: GodotFileState::Waiting,
                });
            }
            let pictures: Vec<_> = listed.into_values().collect();
            if restore_uid || !restyled.is_empty() {
                let changed: Vec<_> = pictures
                    .iter()
                    .filter(|picture| plan.theme.is_none() || restyled.contains(&picture.piece))
                    .collect();
                let uid = self
                    .uid(place, &plan.theme_file)
                    .unwrap_or_else(tres::new_uid);
                let empty = theme::Theme::empty();
                let text = plan
                    .theme
                    .as_ref()
                    .unwrap_or(&empty)
                    .drawing(&changed, &uid);
                bytes.push(self.keep_file::<GodotUiKitRecord>(
                    &plan.theme_file,
                    text.as_bytes(),
                    "tres",
                )?);
                let theme = plan.theme_view();
                files.push(GodotUiKitDeliveryFile {
                    piece: None,
                    name: theme.name,
                    res_path: theme.res_path,
                    before: theme.before,
                    state: GodotFileState::Waiting,
                });
            }
            let text = manifest_text(&plan.kit.name, &pictures)?;
            let kept =
                self.keep_file::<GodotUiKitRecord>(&plan.manifest, text.as_bytes(), "json")?;
            let is_ours =
                (place.last.as_ref()).is_some_and(|last| last.manifest_is_ours(&plan.manifest));
            let name = &place.names.resource;
            files.push(GodotUiKitDeliveryFile {
                piece: None,
                name: name.clone(),
                res_path: place.res_path(name),
                before: plan.manifest.before(&kept.after, is_ours),
                state: GodotFileState::Waiting,
            });
            bytes.push(kept);
            let now = OffsetDateTime::now_utc();
            Ok(self.save_started(GodotUiKitRecord {
                schema_version: GODOT_RECORD_VERSION,
                project_id: self.project.project.id,
                sequence: 0,
                root: place.target.root.clone(),
                folder: place.names.folder.clone(),
                made_folder: false,
                files: bytes,
                delivery: GodotUiKitDelivery {
                    delivery_id,
                    status: GodotDeliveryStatus::Open,
                    started_at: now,
                    updated_at: now,
                    kit_id: input.kit_id,
                    name: plan.kit.name,
                    pieces: pieces.into_iter().collect(),
                    pictures,
                    replaces: input.replaces,
                    res_folder: place.target.res_path(Some(&place.folder)),
                    files,
                    failure: None,
                },
            })?)
        })
    }

    /// Writes the next waiting file and reads it back.
    pub fn advance_ui_kit(&self, delivery_id: Uuid) -> Result<GodotUiKitDelivery, GodotUiKitError> {
        self.advance::<GodotUiKitRecord>(delivery_id)
    }

    /// Ends an open delivery and puts its files back.
    pub fn return_ui_kit(&self, delivery_id: Uuid) -> Result<GodotUiKitDelivery, GodotUiKitError> {
        self.put_back::<GodotUiKitRecord>(delivery_id)
    }

    /// The delivered PNG of a piece. None unless the file at its path still
    /// holds the bytes that the manifest lists.
    pub fn ui_kit_picture_path(
        &self,
        kit_id: Uuid,
        piece: UiKitPiece,
    ) -> Result<Option<PathBuf>, GodotUiKitError> {
        self.step::<GodotUiKitRecord, _>("path", kit_id, || {
            // Without a name to try, only a kit that was delivered has a place.
            let place = match self.place(
                self.checked()?,
                kit_id,
                Vec::new(),
                GodotUiKitRecord::manifest_is_ours,
            ) {
                Err(GodotUiKitError::File(FileOccupied)) => return Ok(None),
                place => place?,
            };
            let name = &place.names.pictures[piece as usize];
            let listed = (place.last.iter())
                .flat_map(|last: &GodotUiKitRecord| &last.delivery.pictures)
                .find(|picture| picture.piece == piece);
            Ok(listed
                .filter(|listed| place.read(name).holds(Some(&listed.sha256)))
                .map(|_| place.folder.join(name)))
        })
    }
}
