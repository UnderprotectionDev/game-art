//! Delivers pictures and the file that names them to a Godot project. The
//! record in the Project folder names what each file held before and after, so
//! every step can be repeated, finished or put back after a crash.
mod model;
mod scenes;
pub(super) mod tres;

pub use model::*;

use super::{
    GodotClipError, GodotExports, GodotTargetError,
    godot::{CheckedTarget, TouchedFolders, hide_working_files},
    godot_clip::GodotClipRecord,
    godot_clip_set::GodotClipSetRecord,
    godot_tileset::GodotTilesetRecord,
    godot_ui_kit::GodotUiKitRecord,
    staging::{StagedFile, open_locked_temp, read_prefix, remove_opened, temp_metadata, temp_path},
    write_png::{advance_modified, check_destination, publish_new, read_unchanged},
};
use crate::{
    animations::clip_editor::WriteFailure,
    projects::ProjectError,
    storage::project_files::{
        self, GodotCheckedRecord, GodotFileBytes, GodotFileNames, GodotRecord, GodotRecordFile,
        GodotRecordView, RecordOf, keep_godot_file, kept_godot_file, png_hash, read_godot_records,
        save_godot_record,
    },
};
use GodotFileFailure::{
    DeliveryChanged, DeliveryUnavailable, FileOccupied, FilesChanged, ReadBackFailed,
};
use GodotFileState::{Left, Restored, Untouched, Waiting, Written};
use std::{
    collections::HashSet,
    fs,
    io::{self, Seek, Write},
    path::{Path, PathBuf},
    sync::PoisonError,
    time::SystemTime,
};
use time::OffsetDateTime;
use uuid::Uuid;

fn extension(name: &str) -> &str {
    name.rsplit_once('.').map_or("", |(_, extension)| extension)
}

/// The file at `index` is as it should be, or as it was.
fn settle(record: &mut impl GodotRecord, index: usize, state: GodotFileState) {
    if let Some((now, bytes)) = record.change().files.into_iter().nth(index) {
        *now = state;
        bytes.unconfirmed = false;
    }
}

/// The file at `index` is on the disk, but not as we meant it.
fn doubt(record: &mut impl GodotRecord, index: usize) {
    if let Some((_, bytes)) = record.change().files.into_iter().nth(index) {
        bytes.unconfirmed = true;
    }
}

pub(super) enum OnDisk {
    Missing,
    File(DiskFile),
    /// A folder, a link or a file that cannot be read.
    Unusable,
}

pub(super) struct DiskFile {
    pub(super) bytes: Vec<u8>,
    pub(super) sha256: String,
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

    pub(super) fn holds(&self, sha256: Option<&String>) -> bool {
        match (self, sha256) {
            (Self::Missing, None) => true,
            (Self::File(file), Some(sha256)) => file.sha256 == *sha256,
            _ => false,
        }
    }

    /// Compared with a delivered file.
    pub(super) fn compared(&self, delivered: Option<&String>) -> GodotFileOnDisk {
        match self {
            Self::Missing => GodotFileOnDisk::Missing,
            disk if delivered.is_some() && disk.holds(delivered) => GodotFileOnDisk::Same,
            _ => GodotFileOnDisk::Edited,
        }
    }

    /// What a delivery that writes `after` finds here.
    pub(super) fn before(&self, after: &String, is_ours: bool) -> GodotFileBefore {
        if matches!(self, Self::Missing) {
            GodotFileBefore::Nothing
        } else if self.holds(Some(after)) {
            GodotFileBefore::Same
        } else if is_ours {
            GodotFileBefore::Delivered
        } else {
            GodotFileBefore::Edited
        }
    }

    /// What someone else, or a step that was cut short, made of our file.
    fn since(&self, bytes: &GodotFileBytes) -> GodotOpenFile {
        if self.holds(Some(&bytes.after)) {
            GodotOpenFile::After
        } else if self.holds(bytes.before.as_ref()) {
            GodotOpenFile::Before
        } else {
            match self {
                Self::Missing => GodotOpenFile::Missing,
                Self::File(_) if bytes.unconfirmed => GodotOpenFile::Misread,
                Self::File(_) | Self::Unusable => GodotOpenFile::Other,
            }
        }
    }
}

/// Where an Asset goes in the Godot project, and what we know is there.
pub(super) struct Place<R> {
    pub(super) target: CheckedTarget,
    pub(super) names: GodotFileNames,
    pub(super) folder: PathBuf,
    pub(super) open: Option<R>,
    /// The last delivery to this path that was not put back.
    pub(super) last: Option<R>,
    /// Without a `last`, the delivery elsewhere whose names are used again.
    /// Scenes in a copy of that Godot project may still know its file.
    copied: Option<R>,
    pub(super) deliveries: Vec<R>,
}

impl<R: GodotRecord> Place<R> {
    /// The delivery that scenes at this path were set up with.
    pub(super) fn known(&self) -> Option<&R> {
        self.last.as_ref().or(self.copied.as_ref())
    }

    pub(super) fn res_path(&self, name: &str) -> String {
        self.target.res_path(Some(&self.folder.join(name)))
    }

    /// Of a delivery with one picture.
    pub(super) fn picture_res_path(&self) -> String {
        self.res_path(&self.names.pictures[0])
    }

    pub(super) fn planned(&self, name: &str, before: GodotFileBefore) -> GodotPlannedFile {
        GodotPlannedFile {
            name: name.to_owned(),
            res_path: self.res_path(name),
            before,
        }
    }

    pub(super) fn read(&self, name: &str) -> OnDisk {
        OnDisk::read(&self.folder.join(name))
    }

    pub(super) fn read_pair(&self) -> OnDiskPair {
        OnDiskPair {
            picture: self.read(&self.names.pictures[0]),
            resource: self.read(&self.names.resource),
        }
    }

    /// Both files of a pair, compared with the hashes they would get.
    pub(super) fn pair(
        &self,
        disk: &OnDiskPair,
        [picture, resource]: &[String; 2],
        resource_is_ours: impl Fn(&R) -> bool,
    ) -> [GodotPlannedFile; 2] {
        let last = self.last.as_ref();
        let picture_is_ours =
            last.is_some_and(|last| disk.picture_since(last) == GodotFileOnDisk::Same);
        [
            self.planned(
                &self.names.pictures[0],
                disk.picture.before(picture, picture_is_ours),
            ),
            self.planned(
                &self.names.resource,
                disk.resource
                    .before(resource, last.is_some_and(resource_is_ours)),
            ),
        ]
    }

    /// Stands for these files as they were read.
    pub(super) fn seen<'a>(
        &self,
        files: impl IntoIterator<Item = (&'a String, &'a OnDisk)>,
    ) -> String {
        let text: String = files
            .into_iter()
            .map(|(name, disk)| {
                let content = match disk {
                    OnDisk::Missing => "missing",
                    OnDisk::Unusable => "unusable",
                    OnDisk::File(file) => &file.sha256,
                };
                format!("{}\n{content}\n", self.folder.join(name).display())
            })
            .collect();
        png_hash(text.as_bytes())
    }

    pub(super) fn pair_seen(&self, disk: &OnDiskPair) -> String {
        self.seen(self.names.iter().zip([&disk.picture, &disk.resource]))
    }

    pub(super) fn describe_target(&self) -> GodotFilesTarget {
        GodotFilesTarget {
            res_folder: self.target.res_path(None),
            nearest_filter: self.target.nearest_filter,
        }
    }

    pub(super) fn into_deliveries(self) -> Vec<R::Delivery> {
        self.deliveries
            .into_iter()
            .map(GodotRecord::into_delivery)
            .collect()
    }
}

/// The files of a pair, read once for one decision.
pub(super) struct OnDiskPair {
    pub(super) picture: OnDisk,
    pub(super) resource: OnDisk,
}

impl OnDiskPair {
    pub(super) fn both_missing(&self) -> bool {
        matches!(
            (&self.picture, &self.resource),
            (OnDisk::Missing, OnDisk::Missing)
        )
    }

    pub(super) fn picture_since(&self, last: &impl GodotRecord) -> GodotFileOnDisk {
        self.picture
            .compared(last.view().files.first().map(|file| &file.bytes.after))
    }
}

fn write_failure(error: &io::Error) -> GodotFileFailure {
    match WriteFailure::from(error) {
        WriteFailure::DiskFull => GodotFileFailure::DiskFull,
        WriteFailure::WriteFailed => GodotFileFailure::WriteFailed,
    }
}

/// Names for a pair of files, and others for when those are not free.
pub(super) fn pair_names(plain: &str, asset_id: Uuid) -> Vec<GodotFileNames> {
    [plain.to_owned(), distinct(plain, asset_id)]
        .map(|stem| GodotFileNames::pair(&format!("{stem}.png"), &format!("{stem}.tres")))
        .into()
}

pub(super) fn distinct(plain: &str, id: Uuid) -> String {
    format!("{plain}_{}", &id.simple().to_string()[..8])
}

struct OpenPlace {
    target: CheckedTarget,
    folder: PathBuf,
    moved: bool,
    /// Another Asset's delivery holds the names.
    taken: bool,
}

impl OpenPlace {
    /// Files we doubt are only known as ours where we wrote them.
    fn since(&self, disk: &OnDisk, bytes: &GodotFileBytes) -> GodotOpenFile {
        match disk.since(bytes) {
            _ if self.taken => GodotOpenFile::Other,
            GodotOpenFile::Misread if self.moved => GodotOpenFile::Other,
            now => now,
        }
    }
}

impl GodotExports {
    /// Runs one step at a time. A closed Project ends every one of them.
    pub(super) fn step<R: GodotRecord, T>(
        &self,
        operation: &'static str,
        id: Uuid,
        work: impl FnOnce() -> Result<T, R::Error>,
    ) -> Result<T, R::Error> {
        let _gate = self
            .project
            .godot_deliveries
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let project_id = self.project.project.id;
        let records = R::DIRECTORY;
        let result = self
            .ensure_open()
            .map_err(R::Error::from)
            .and_then(|()| work())
            // Every write after closing is refused, whatever its step reports.
            .map_err(|error| self.ensure_open().err().map_or(error, Into::into));
        match &result {
            Ok(_) => {
                tracing::info!(%project_id, %id, records, operation, "Godot delivery step done")
            }
            Err(error) => {
                tracing::warn!(%project_id, %id, records, operation, ?error, "Godot delivery step failed");
            }
        }
        result
    }

    /// The identity Godot gave the resource. A deleted or damaged file gets it
    /// back, unless Godot moved the file and its identity went along.
    pub(super) fn uid<R: GodotRecord>(&self, place: &Place<R>, disk: &OnDisk) -> Option<String> {
        let kept = match disk {
            OnDisk::File(file) => tres::header_uid(&file.bytes),
            OnDisk::Unusable => return None,
            OnDisk::Missing => None,
        };
        kept.or_else(|| {
            self.delivered_uid(place)
                .filter(|uid| scenes::uid_is_free(&place.target.root, self.folder(), uid))
        })
    }

    pub(super) fn delivered_uid<R: GodotRecord>(&self, place: &Place<R>) -> Option<String> {
        let name = place.names.theme.as_ref().unwrap_or(&place.names.resource);
        let delivered = place
            .deliveries
            .iter()
            .filter(|record| record.view().status == GodotDeliveryStatus::Delivered);
        let hash = std::iter::once(place.known()?)
            .chain(delivered)
            .find_map(|record| {
                record
                    .view()
                    .files
                    .into_iter()
                    .rev()
                    .find(|file| file.name == name)
                    .map(|file| &file.bytes.after)
            })?;
        let bytes = kept_godot_file::<R>(&self.project, hash, "tres").ok()?;
        tres::header_uid(&bytes)
    }

    /// Text scenes that name the resource by its path or its identity.
    pub(super) fn naming_scenes<R: GodotRecord>(
        &self,
        place: &Place<R>,
        uid: Option<String>,
    ) -> GodotScenes {
        let names: Vec<_> = std::iter::once(place.res_path(&place.names.resource))
            .chain(uid)
            .collect();
        scenes::naming(&place.target.root, self.folder(), &names)
    }

    pub(super) fn has_no_references<R: GodotRecord>(&self, place: &Place<R>) -> bool {
        let names: Vec<_> = std::iter::once(place.res_path(&place.names.resource))
            .chain(self.delivered_uid(place))
            .collect();
        scenes::has_no_references(&place.target.root, self.folder(), &names)
    }

    /// Paths in the delivery folder that a delivery of another Asset holds.
    pub(super) fn paths_in_use(
        &self,
        root: &Path,
        asset_id: Uuid,
    ) -> Result<HashSet<String>, GodotFileFailure> {
        fn of<R: GodotRecord>(
            exports: &GodotExports,
            root: &Path,
            asset_id: Uuid,
        ) -> Result<Vec<String>, GodotFileFailure> {
            let records = read_godot_records::<R>(&exports.project)?;
            Ok(records
                .iter()
                .filter(|record| {
                    let record = record.view();
                    record.asset_id != asset_id
                        && record.root == root
                        && record.status != GodotDeliveryStatus::Returned
                })
                .flat_map(|record| record.names().paths().collect::<Vec<_>>())
                .collect())
        }
        Ok(of::<GodotClipRecord>(self, root, asset_id)?
            .into_iter()
            .chain(of::<GodotClipSetRecord>(self, root, asset_id)?)
            .chain(of::<GodotTilesetRecord>(self, root, asset_id)?)
            .chain(of::<GodotUiKitRecord>(self, root, asset_id)?)
            .collect())
    }

    /// The path of the earlier deliveries, or the first of `candidates` that is
    /// free. `resource_is_ours` tells whether the file still is what a delivery
    /// made.
    pub(super) fn place<R: GodotRecord>(
        &self,
        target: CheckedTarget,
        asset_id: Uuid,
        candidates: Vec<GodotFileNames>,
        resource_is_ours: impl Fn(&R, &OnDisk) -> bool,
    ) -> Result<Place<R>, R::Error> {
        let records = read_godot_records::<R>(&self.project)?;
        let own = || {
            records
                .iter()
                .filter(|record| record.view().asset_id == asset_id)
        };
        let open = own().find(|record| record.view().status == GodotDeliveryStatus::Open);
        let delivered =
            || own().filter(|record| record.view().status == GodotDeliveryStatus::Delivered);
        let in_use = self.paths_in_use(&target.root, asset_id)?;
        let taken = |names: &GodotFileNames| names.paths().any(|path| in_use.contains(&path));
        // For each file it wrote, whether that file is here as well.
        let holds_delivery = |record: &R| {
            let Ok(folder) = target.folder(&record.names().folder) else {
                return vec![false];
            };
            let files = record.view().files;
            let resource = files.len() - 1;
            files
                .iter()
                .enumerate()
                .map(|(index, file)| {
                    let disk = OnDisk::read(&folder.join(file.name));
                    if index == resource {
                        resource_is_ours(record, &disk)
                    } else {
                        disk.holds(Some(&file.bytes.after))
                    }
                })
                .collect::<Vec<_>>()
        };
        // A Godot project that moved with its deliveries keeps their paths.
        let last = delivered()
            .find(|record| record.view().root == target.root)
            .or_else(|| {
                delivered()
                    .filter(|record| !taken(&record.names()))
                    .find(|record| !holds_delivery(record).contains(&false))
            })
            .or_else(|| {
                delivered()
                    .filter(|record| !taken(&record.names()))
                    .find(|record| holds_delivery(record).contains(&true))
            });
        if let Some(known) = open.or(last) {
            let kept = known.names();
            // Those a renamed Godot project got under its earlier names. A
            // root that still exists is another copy with its own deliveries.
            let mut earlier = HashSet::new();
            let mut replaced = known.view().replaces;
            for record in own().map(GodotRecord::view) {
                if replaced == Some(record.delivery_id) {
                    replaced = record.replaces;
                    if !record.root.is_dir() {
                        earlier.insert(record.delivery_id);
                    }
                }
            }
            let deliveries = own()
                .filter(|record| {
                    let GodotRecordView {
                        root, delivery_id, ..
                    } = record.view();
                    record.names() == kept
                        && (root == target.root
                            || root == known.view().root
                            || last.is_some_and(|last| root == last.view().root)
                            || earlier.contains(&delivery_id))
                })
                .cloned()
                .collect();
            return Ok(Place {
                folder: target.folder(&kept.folder)?,
                names: kept,
                open: open.cloned(),
                last: last.cloned(),
                copied: None,
                deliveries,
                target,
            });
        }
        let free = |names: &GodotFileNames| {
            !taken(names)
                && target.folder(&names.folder).is_ok_and(|folder| {
                    names
                        .iter()
                        .all(|name| matches!(OnDisk::read(&folder.join(name)), OnDisk::Missing))
                })
        };
        // Scenes in a moved project may still name the earlier files.
        let copied = delivered().next().filter(|record| free(&record.names()));
        let names = copied
            .map(GodotRecord::names)
            .into_iter()
            .chain(candidates)
            .find(free)
            .ok_or(FileOccupied)?;
        Ok(Place {
            folder: target.folder(&names.folder)?,
            // Going back may have left a foreign file, so the next delivery
            // gets other names. Its record still tells what happened.
            deliveries: own()
                .filter(|record| record.view().root == target.root)
                .cloned()
                .collect(),
            target,
            names,
            open: None,
            last: None,
            copied: copied.cloned(),
        })
    }

    /// The files of an open delivery, read just now. Finishing and going back
    /// work in the Godot project it was started for.
    pub(super) fn open_files<R: GodotRecord>(
        &self,
        open: &R,
    ) -> Result<Vec<GodotOpenFile>, R::Error> {
        let place = self.open_place(open)?;
        let files = open.view().files.into_iter().map(|file| {
            let disk = OnDisk::read(&place.folder.join(file.name));
            place.since(&disk, file.bytes)
        });
        Ok(files.collect())
    }

    pub(super) fn open_pair<R: GodotRecord>(
        &self,
        open: &R,
    ) -> Result<[GodotOpenFile; 2], R::Error> {
        self.open_files(open)?
            .try_into()
            .map_err(|_| GodotFileFailure::HistoryUnreadable.into())
    }

    /// Keeps what a delivery replaces and what it writes.
    pub(super) fn keep_file<R: GodotRecord>(
        &self,
        before: &OnDisk,
        after: &[u8],
        extension: &str,
    ) -> Result<GodotFileBytes, GodotFileFailure> {
        let keep = |bytes: &[u8]| keep_godot_file::<R>(&self.project, bytes, extension);
        Ok(GodotFileBytes {
            before: match before {
                OnDisk::Missing => None,
                OnDisk::File(file) => Some(keep(&file.bytes)?),
                OnDisk::Unusable => return Err(FileOccupied),
            },
            after: keep(after)?,
            unconfirmed: false,
        })
    }

    pub(super) fn keep_pair<R: GodotRecord>(
        &self,
        found: &OnDiskPair,
        [picture, resource]: [&[u8]; 2],
    ) -> Result<[GodotFileBytes; 2], GodotFileFailure> {
        Ok([
            self.keep_file::<R>(&found.picture, picture, "png")?,
            self.keep_file::<R>(&found.resource, resource, "tres")?,
        ])
    }

    /// Records a new delivery. Nothing in the Godot project changes yet.
    pub(super) fn save_started<R: GodotRecord>(
        &self,
        mut record: R,
    ) -> Result<R::Delivery, GodotFileFailure> {
        *record.change().sequence = read_godot_records::<R>(&self.project)?
            .first()
            .map_or(1, |newest| newest.view().sequence.saturating_add(1));
        save_godot_record(&self.project, &record, RecordOf::Plan)?;
        Ok(record.into_delivery())
    }

    fn find_record<R: GodotRecord>(
        &self,
        delivery_id: Uuid,
    ) -> Result<Option<R>, GodotFileFailure> {
        Ok(read_godot_records::<R>(&self.project)?
            .into_iter()
            .find(|record| record.view().delivery_id == delivery_id))
    }

    fn record<R: GodotRecord>(&self, delivery_id: Uuid) -> Result<R, GodotFileFailure> {
        self.find_record(delivery_id)?.ok_or(DeliveryUnavailable)
    }

    /// The Godot project of an open delivery. When that folder is gone, the
    /// target chosen since then takes its place, so no delivery stays stuck.
    fn target_of(&self, record: &impl GodotRecord) -> Result<CheckedTarget, GodotTargetError> {
        CheckedTarget::check(record.view().root, self.folder()).or_else(|error| match error {
            GodotTargetError::GodotRootMissing | GodotTargetError::NotGodotProject => {
                self.checked().map_err(|_| error)
            }
            _ => Err(error),
        })
    }

    fn open_place<R: GodotRecord>(&self, record: &R) -> Result<OpenPlace, R::Error> {
        let target = self.target_of(record)?;
        let view = record.view();
        let moved = target.root != view.root;
        let names = record.names();
        let in_use = self.paths_in_use(&target.root, view.asset_id)?;
        let taken = names.paths().any(|path| in_use.contains(&path));
        Ok(OpenPlace {
            folder: target.folder(&names.folder)?,
            target,
            moved,
            taken,
        })
    }

    /// Writes the next waiting file and reads it back.
    pub(super) fn advance<R: GodotRecord>(
        &self,
        delivery_id: Uuid,
    ) -> Result<R::Delivery, R::Error> {
        self.step::<R, _>("advance", delivery_id, || {
            let mut record: R = self.record(delivery_id)?;
            match record.view().status {
                GodotDeliveryStatus::Open => {}
                GodotDeliveryStatus::Delivered => return Ok(record.into_delivery()),
                GodotDeliveryStatus::Returned => return Err(DeliveryChanged.into()),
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
                tracing::warn!(%delivery_id, ?error, "Godot file not written");
            }
            let change = record.change();
            *change.failure = failure;
            *change.updated_at = OffsetDateTime::now_utc();
            save_godot_record(&self.project, &record, of)?;
            Ok(record.into_delivery())
        })
    }

    fn write_next<R: GodotRecord>(&self, record: &mut R) -> Result<Step, R::Error> {
        let place = self.open_place(record)?;
        let target = &place.target;
        self.clean_staging(&place.folder, record);
        let mut next = None;
        for (index, file) in record.view().files.into_iter().enumerate() {
            let path = place.folder.join(file.name);
            let disk = OnDisk::read(&path);
            let now = place.since(&disk, file.bytes);
            // Either one makes files that do not belong together.
            if matches!(now, GodotOpenFile::Other | GodotOpenFile::Missing) {
                return Err(FilesChanged.into());
            }
            if next.is_none() && (file.state != Written || now != GodotOpenFile::After) {
                next = Some((index, path, disk, now, file.bytes.after.clone()));
            }
        }
        record.change().root.clone_from(&target.root);
        let mut step = Step::Known;
        if let Some((index, path, disk, now, after)) = next {
            // A crash after the write leaves only the record to catch up.
            if now != GodotOpenFile::After {
                let extension = extension(record.view().files[index].name).to_owned();
                if now == GodotOpenFile::Misread {
                    self.keep_misread::<R>(&extension, &disk)?;
                }
                let after = kept_godot_file::<R>(&self.project, &after, &extension)?;
                let id = record.view().delivery_id;
                self.claim_folder(&place.folder, record)?;
                if !self.replace::<R>(target, &path, &disk, Some(&after), id)? {
                    doubt(record, index);
                    return Ok(Step::Misread);
                }
                step = Step::Published;
            }
            settle(record, index, Written);
        }
        if record.view().files.iter().all(|file| file.state == Written) {
            *record.change().status = GodotDeliveryStatus::Delivered;
        }
        Ok(step)
    }

    /// Records that this delivery is about to make its own folder, before it
    /// does, so going back after a crash knows whose folder it is.
    fn claim_folder<R: GodotRecord>(
        &self,
        folder: &Path,
        record: &mut R,
    ) -> Result<(), GodotFileFailure> {
        if let Some(made) = record.change().made_folder
            && !*made
            && !folder.is_dir()
        {
            *made = true;
            save_godot_record(&self.project, record, RecordOf::Plan)?;
        }
        Ok(())
    }

    /// Removes the folder a delivery made, unless something is in it.
    fn remove_made_folder(&self, target: &CheckedTarget, folder: &Path) {
        let parent = TouchedFolders::seen(&target.delivery_folder);
        let removed = self
            .project
            .commit_publication(|| Ok(fs::remove_dir(folder)));
        match removed {
            Ok(Ok(())) => parent.show_change(self.project.project.id),
            Ok(Err(error))
                if matches!(
                    error.kind(),
                    io::ErrorKind::NotFound | io::ErrorKind::DirectoryNotEmpty
                ) => {}
            Ok(Err(error)) => {
                tracing::warn!(kind = ?error.kind(), "Godot delivery folder not removed");
            }
            Err(error) => tracing::warn!(?error, "Godot delivery folder not removed"),
        }
    }

    /// Whatever is where our file should be may be worth something to the user.
    fn keep_misread<R: GodotRecord>(
        &self,
        extension: &str,
        disk: &OnDisk,
    ) -> Result<(), GodotFileFailure> {
        if let OnDisk::File(file) = disk {
            keep_godot_file::<R>(&self.project, &file.bytes, extension)?;
        }
        Ok(())
    }

    /// Ends an open delivery. Its files are put back as they were before it,
    /// except the ones someone else changed.
    pub(super) fn put_back<R: GodotRecord>(
        &self,
        delivery_id: Uuid,
    ) -> Result<R::Delivery, R::Error> {
        self.step::<R, _>("return", delivery_id, || {
            let mut record: R = self.record(delivery_id)?;
            match record.view().status {
                GodotDeliveryStatus::Open => {}
                GodotDeliveryStatus::Returned => return Ok(record.into_delivery()),
                GodotDeliveryStatus::Delivered => return Err(DeliveryChanged.into()),
            }
            let place = self.open_place(&record)?;
            let target = &place.target;
            self.clean_staging(&place.folder, &record);
            record.change().root.clone_from(&target.root);
            let mut of = RecordOf::Plan;
            // The other way round than they were written, so the resource never
            // names an older picture, or one that is gone, on its own.
            for index in (0..record.view().files.len()).rev() {
                let GodotRecordFile { name, state, bytes } = record.view().files.swap_remove(index);
                let path = place.folder.join(name);
                let extension = extension(name).to_owned();
                let disk = OnDisk::read(&path);
                let GodotFileBytes { before, after, .. } = bytes.clone();
                let now = place.since(&disk, bytes);
                let state = match now {
                    GodotOpenFile::Other | GodotOpenFile::Missing => Left,
                    GodotOpenFile::Before
                        if bytes.unconfirmed || matches!(state, Written | Restored) =>
                    {
                        Restored
                    }
                    GodotOpenFile::Before => Untouched,
                    GodotOpenFile::After if before.as_ref() == Some(&after) => Untouched,
                    GodotOpenFile::After | GodotOpenFile::Misread => {
                        if now == GodotOpenFile::Misread {
                            self.keep_misread::<R>(&extension, &disk)?;
                        }
                        let before = before
                            .map(|sha256| kept_godot_file::<R>(&self.project, &sha256, &extension))
                            .transpose()?;
                        let before = before.as_deref();
                        if !self.replace::<R>(target, &path, &disk, before, delivery_id)? {
                            if before.is_some() {
                                doubt(&mut record, index);
                                save_godot_record(&self.project, &record, RecordOf::Publication)?;
                            }
                            return Err(ReadBackFailed.into());
                        }
                        of = RecordOf::Publication;
                        Restored
                    }
                };
                settle(&mut record, index, state);
                if of == RecordOf::Publication {
                    *record.change().updated_at = OffsetDateTime::now_utc();
                    save_godot_record(&self.project, &record, of)?;
                }
            }
            if record.view().made_folder {
                self.remove_made_folder(target, &place.folder);
            }
            let change = record.change();
            *change.status = GodotDeliveryStatus::Returned;
            *change.failure = None;
            *change.updated_at = OffsetDateTime::now_utc();
            save_godot_record(&self.project, &record, of)?;
            Ok(record.into_delivery())
        })
    }

    /// A crash leaves at most this one file beside the destination. Its name
    /// holds the id of an open delivery, but a copy of the Project may be
    /// writing that delivery too.
    fn clean_staging<R: GodotRecord>(&self, folder: &Path, record: &R) {
        let delivery_id = record.view().delivery_id;
        let path = temp_path(folder, delivery_id);
        let clean = || -> io::Result<()> {
            let Some(metadata) = temp_metadata(&path)?.filter(fs::Metadata::is_file) else {
                return Ok(());
            };
            let Some(file) = open_locked_temp(&path, &metadata)? else {
                return Ok(());
            };
            for GodotRecordFile { name, bytes, .. } in record.view().files {
                for sha256 in std::iter::once(&bytes.after).chain(&bytes.before) {
                    let pending = kept_godot_file::<R>(&self.project, sha256, extension(name));
                    let Ok(pending) = pending else { continue };
                    (&file).rewind()?;
                    if read_prefix(&file, &pending)? {
                        return remove_opened(&path, &file);
                    }
                }
            }
            Ok(())
        };
        if let Err(error) = clean() {
            tracing::warn!(%delivery_id, kind = ?error.kind(), "Godot staging cleanup failed");
        }
    }

    /// Makes `path` hold `bytes`, or nothing, if it still is what `seen` read.
    /// An error means nothing was published. Otherwise tells whether it read
    /// back right.
    fn replace<R: GodotRecord>(
        &self,
        target: &CheckedTarget,
        path: &Path,
        seen: &OnDisk,
        bytes: Option<&[u8]>,
        delivery_id: Uuid,
    ) -> Result<bool, R::Error> {
        hide_working_files(self.folder(), target)?;
        let folder = path.parent().unwrap_or(&target.delivery_folder);
        let folders =
            TouchedFolders::open(target, folder).map_err(|error| write_failure(&error))?;
        let seen = match seen {
            OnDisk::File(file) => Some(file),
            _ => None,
        };
        let result = (|| {
            let io = |error: io::Error| write_failure(&error);
            let staged = bytes
                .map(|bytes| -> Result<StagedFile, GodotFileFailure> {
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
                        return Err(ReadBackFailed);
                    }
                    Ok(staged)
                })
                .transpose()?;
            self.project
                .commit_publication(|| {
                    if check_destination(path, seen.map(|file| file.version.as_str())).is_err() {
                        return Ok(Err(FilesChanged));
                    }
                    let published = match (&staged, seen) {
                        (Some(staged), Some(_)) => fs::rename(&staged.path, path),
                        (Some(staged), None) => publish_new(&staged.path, path),
                        (None, _) => fs::remove_file(path),
                    };
                    Ok(published.map_err(|error| {
                        if error.kind() == io::ErrorKind::AlreadyExists {
                            FilesChanged
                        } else {
                            write_failure(&error)
                        }
                    }))
                })
                .map_err(|_: ProjectError| GodotTargetError::ProjectRequired)??;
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
    pub(super) fn record_check<R: GodotCheckedRecord>(
        &self,
        delivery_id: Uuid,
        results: R::CheckResults,
    ) -> Result<R::Delivery, R::Error> {
        self.step::<R, _>("check", delivery_id, || {
            let mut record: R = self.record(delivery_id)?;
            if record.view().status != GodotDeliveryStatus::Delivered {
                return Err(DeliveryChanged.into());
            }
            let godot_version = self
                .target_of(&record)
                .ok()
                .and_then(|target| target.version)
                .map(|version| version.to_string());
            *record.check() = Some(GodotCheck {
                recorded_at: OffsetDateTime::now_utc(),
                godot_version,
                results,
            });
            save_godot_record(&self.project, &record, RecordOf::Plan)?;
            Ok(record.into_delivery())
        })
    }

    /// The delivered file to show in its folder: the resource, or a picture
    /// when the resource is gone.
    fn path_to_show(&self, record: &impl GodotRecord) -> Result<Option<PathBuf>, GodotTargetError> {
        let folder = self.target_of(record)?.folder(&record.names().folder)?;
        let files = record.view().files;
        Ok(files
            .iter()
            .rev()
            .map(|file| folder.join(file.name))
            .find(|path| fs::symlink_metadata(path).is_ok_and(|found| found.is_file())))
    }

    /// Of a clip, a clip set, a tileset or a UI kit delivery.
    pub fn delivery_path(&self, delivery_id: Uuid) -> Result<Option<PathBuf>, GodotClipError> {
        self.step::<GodotClipRecord, _>("path", delivery_id, || {
            if let Some(clip) = self.find_record::<GodotClipRecord>(delivery_id)? {
                return Ok(self.path_to_show(&clip)?);
            }
            if let Some(set) = self.find_record::<GodotClipSetRecord>(delivery_id)? {
                return Ok(self.path_to_show(&set)?);
            }
            if let Some(tileset) = self.find_record::<GodotTilesetRecord>(delivery_id)? {
                return Ok(self.path_to_show(&tileset)?);
            }
            let kit: GodotUiKitRecord = self.record(delivery_id)?;
            Ok(self.path_to_show(&kit)?)
        })
    }

    /// The files of this Project's clip, clip set, tileset and UI kit
    /// deliveries that are at their path in the delivery folder `folder`.
    pub(super) fn delivered_files_in(&self, root: &Path, folder: &Path) -> Vec<PathBuf> {
        let mut found = self.files_in::<GodotClipRecord>(root, folder);
        found.extend(self.files_in::<GodotClipSetRecord>(root, folder));
        found.extend(self.files_in::<GodotTilesetRecord>(root, folder));
        found.extend(self.files_in::<GodotUiKitRecord>(root, folder));
        found
    }

    fn files_in<R: GodotRecord>(&self, root: &Path, folder: &Path) -> Vec<PathBuf> {
        let records = read_godot_records::<R>(&self.project).unwrap_or_default();
        let mut found = Vec::new();
        for record in &records {
            let folder = folder.join(record.names().folder);
            let record = record.view();
            for file in record.files {
                if file.state != Written {
                    continue;
                }
                let path = folder.join(file.name);
                let disk = OnDisk::read(&path);
                if disk.holds(Some(&file.bytes.after))
                    || (record.root == root && !matches!(disk, OnDisk::Missing))
                {
                    found.push(path);
                }
            }
        }
        found
    }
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

impl GodotPlannedFile {
    pub(super) fn waiting(self) -> GodotDeliveryFile {
        GodotDeliveryFile {
            name: self.name,
            res_path: self.res_path,
            before: self.before,
            state: Waiting,
        }
    }
}
