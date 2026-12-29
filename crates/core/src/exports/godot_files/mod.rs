//! Delivers a picture and the resource that reads it to a Godot project. The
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
    staging::{StagedFile, open_locked_temp, read_prefix, remove_opened, temp_metadata, temp_path},
    write_png::{advance_modified, check_destination, publish_new, read_unchanged},
};
use crate::{
    animations::clip_editor::WriteFailure,
    projects::ProjectError,
    storage::project_files::{
        self, GodotFileBytes, GodotRecord, GodotRecordView, RecordOf, keep_godot_file,
        kept_godot_file, png_hash, read_godot_records, save_godot_record,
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

#[derive(Clone, Copy, PartialEq, Eq)]
enum Part {
    Picture,
    Resource,
}

/// In the order they are written.
const PARTS: [Part; 2] = [Part::Picture, Part::Resource];

impl Part {
    fn extension(self) -> &'static str {
        match self {
            Self::Picture => "png",
            Self::Resource => "tres",
        }
    }

    fn of<R: GodotRecord>(self, record: &R) -> (&GodotDeliveryFile, &GodotFileBytes) {
        let [picture, resource] = record.view().files;
        match self {
            Self::Picture => picture,
            Self::Resource => resource,
        }
    }

    fn change<R: GodotRecord>(
        self,
        record: &mut R,
    ) -> (&mut GodotDeliveryFile, &mut GodotFileBytes) {
        let [picture, resource] = record.change().files;
        match self {
            Self::Picture => picture,
            Self::Resource => resource,
        }
    }

    fn settle(self, record: &mut impl GodotRecord, state: GodotFileState) {
        let (file, bytes) = self.change(record);
        file.state = state;
        bytes.unconfirmed = false;
    }

    /// The file is on the disk, but not as we meant it.
    fn doubt(self, record: &mut impl GodotRecord) {
        self.change(record).1.unconfirmed = true;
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
    /// The shared stem of both files.
    stem: String,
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

    fn path(&self, part: Part) -> PathBuf {
        let name = format!("{}.{}", self.stem, part.extension());
        self.target.delivery_folder.join(name)
    }

    pub(super) fn picture_res_path(&self) -> String {
        self.target.res_path(Some(&self.path(Part::Picture)))
    }

    fn file(&self, part: Part, before: GodotFileBefore) -> GodotPlannedFile {
        GodotPlannedFile {
            name: format!("{}.{}", self.stem, part.extension()),
            res_path: self.target.res_path(Some(&self.path(part))),
            before,
        }
    }

    pub(super) fn read(&self) -> OnDiskPair {
        OnDiskPair {
            picture: OnDisk::read(&self.path(Part::Picture)),
            resource: OnDisk::read(&self.path(Part::Resource)),
        }
    }

    /// Both files at their paths, compared with the hashes they would get.
    pub(super) fn files(
        &self,
        disk: &OnDiskPair,
        after: &[String; 2],
        resource_is_ours: impl Fn(&R) -> bool,
    ) -> [GodotPlannedFile; 2] {
        let compare = |disk: &OnDisk, after: &String, delivered: &dyn Fn(&R) -> bool| {
            if matches!(disk, OnDisk::Missing) {
                GodotFileBefore::Nothing
            } else if disk.holds(Some(after)) {
                GodotFileBefore::Same
            } else if self.last.as_ref().is_some_and(delivered) {
                GodotFileBefore::Delivered
            } else {
                GodotFileBefore::Edited
            }
        };
        let [picture, resource] = after;
        let picture = compare(&disk.picture, picture, &|last| {
            disk.picture_since(last) == GodotFileOnDisk::Same
        });
        let resource = compare(&disk.resource, resource, &resource_is_ours);
        [
            self.file(Part::Picture, picture),
            self.file(Part::Resource, resource),
        ]
    }

    /// Stands for both files as they were read.
    pub(super) fn seen(&self, disk: &OnDiskPair) -> String {
        let files = [
            (Part::Picture, &disk.picture),
            (Part::Resource, &disk.resource),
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

/// Both files, read once for one decision.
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
        let (_, bytes) = Part::Picture.of(last);
        match &self.picture {
            OnDisk::Missing => GodotFileOnDisk::Missing,
            disk if disk.holds(Some(&bytes.after)) => GodotFileOnDisk::Same,
            _ => GodotFileOnDisk::Edited,
        }
    }
}

fn write_failure(error: &io::Error) -> GodotFileFailure {
    match WriteFailure::from(error) {
        WriteFailure::DiskFull => GodotFileFailure::DiskFull,
        WriteFailure::WriteFailed => GodotFileFailure::WriteFailed,
    }
}

/// The shared stem of a delivery's files.
fn stem(record: &GodotRecordView<'_>) -> String {
    let name = &record.files[0].0.name;
    name.strip_suffix(".png").unwrap_or(name).to_owned()
}

struct OpenPlace {
    target: CheckedTarget,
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

    /// The identity Godot gave the resource. A deleted file gets it back,
    /// unless Godot moved the file and its identity went along.
    pub(super) fn uid<R: GodotRecord>(&self, place: &Place<R>, disk: &OnDisk) -> Option<String> {
        match disk {
            OnDisk::File(file) => tres::header_uid(&file.bytes),
            OnDisk::Unusable => None,
            OnDisk::Missing => self
                .delivered_uid(place)
                .filter(|uid| scenes::uid_is_free(&place.target.root, self.folder(), uid)),
        }
    }

    pub(super) fn delivered_uid<R: GodotRecord>(&self, place: &Place<R>) -> Option<String> {
        let (_, known) = Part::Resource.of(place.known()?);
        let bytes = kept_godot_file::<R>(&self.project, &known.after, "tres").ok()?;
        tres::header_uid(&bytes)
    }

    /// Text scenes that name the resource by its path or its identity.
    pub(super) fn naming_scenes<R>(
        &self,
        place: &Place<R>,
        resource: &GodotPlannedFile,
        uid: Option<String>,
    ) -> GodotScenes {
        let names: Vec<_> = std::iter::once(resource.res_path.clone())
            .chain(uid)
            .collect();
        scenes::naming(&place.target.root, self.folder(), &names)
    }

    pub(super) fn has_no_references<R: GodotRecord>(
        &self,
        place: &Place<R>,
        resource: &GodotPlannedFile,
    ) -> bool {
        let names: Vec<_> = std::iter::once(resource.res_path.clone())
            .chain(self.delivered_uid(place))
            .collect();
        scenes::has_no_references(&place.target.root, self.folder(), &names)
    }

    /// Stems that a delivery of another Asset holds in this Godot project.
    fn stems_in_use(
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
                .map(GodotRecord::view)
                .filter(|record| {
                    record.asset_id != asset_id
                        && record.root == root
                        && record.status != GodotDeliveryStatus::Returned
                })
                .map(|record| stem(&record))
                .collect())
        }
        Ok(of::<GodotClipRecord>(self, root, asset_id)?
            .into_iter()
            .chain(of::<GodotClipSetRecord>(self, root, asset_id)?)
            .chain(of::<GodotTilesetRecord>(self, root, asset_id)?)
            .collect())
    }

    /// `resource_is_ours` tells whether the file still is what a delivery made.
    pub(super) fn place<R: GodotRecord>(
        &self,
        target: CheckedTarget,
        asset_id: Uuid,
        plain: &str,
        resource_is_ours: impl Fn(&R, &OnDisk) -> bool,
    ) -> Result<Place<R>, R::Error> {
        let records = read_godot_records::<R>(&self.project)?;
        let own = || {
            records
                .iter()
                .filter(|record| record.view().asset_id == asset_id)
        };
        let stem = |record: &R| stem(&record.view());
        let open = own().find(|record| record.view().status == GodotDeliveryStatus::Open);
        let delivered =
            || own().filter(|record| record.view().status == GodotDeliveryStatus::Delivered);
        let taken = self.stems_in_use(&target.root, asset_id)?;
        let holds_delivery = |record: &R| {
            let on_disk = |name: &str| OnDisk::read(&target.delivery_folder.join(name));
            let [(picture, bytes), (resource, _)] = record.view().files;
            [
                on_disk(&picture.name).holds(Some(&bytes.after)),
                resource_is_ours(record, &on_disk(&resource.name)),
            ]
        };
        // A Godot project that moved with its deliveries keeps their paths.
        let last = delivered()
            .find(|record| record.view().root == target.root)
            .or_else(|| {
                delivered()
                    .filter(|record| !taken.contains(&stem(record)))
                    .find(|record| holds_delivery(record) == [true; 2])
            })
            .or_else(|| {
                delivered()
                    .filter(|record| !taken.contains(&stem(record)))
                    .find(|record| holds_delivery(record) != [false; 2])
            });
        if let Some(known) = open.or(last) {
            let kept = stem(known);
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
                    stem(record) == kept
                        && (root == target.root
                            || root == known.view().root
                            || last.is_some_and(|last| root == last.view().root)
                            || earlier.contains(&delivery_id))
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
            !taken.contains(candidate)
                && PARTS.iter().all(|part| {
                    let name = format!("{candidate}.{}", part.extension());
                    let path = target.delivery_folder.join(name);
                    matches!(OnDisk::read(&path), OnDisk::Missing)
                })
        };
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
                .filter(|record| record.view().root == target.root)
                .cloned()
                .collect(),
            target,
            stem,
            open: None,
            last: None,
            copied: copied.cloned(),
        })
    }

    /// Both files of an open delivery, read just now. Finishing and going back
    /// work in the Godot project it was started for.
    pub(super) fn open_files<R: GodotRecord>(
        &self,
        open: &R,
    ) -> Result<[GodotOpenFile; 2], R::Error> {
        let place = self.open_place(open)?;
        Ok(PARTS.map(|part| {
            let (file, bytes) = part.of(open);
            let disk = OnDisk::read(&place.target.delivery_folder.join(&file.name));
            place.since(&disk, bytes)
        }))
    }

    /// Keeps what a delivery replaces and what it writes.
    pub(super) fn keep_files<R: GodotRecord>(
        &self,
        found: &OnDiskPair,
        [picture, resource]: [&[u8]; 2],
    ) -> Result<[GodotFileBytes; 2], GodotFileFailure> {
        let keep = |part: Part, before: &OnDisk, after: &[u8]| {
            let keep = |bytes: &[u8]| keep_godot_file::<R>(&self.project, bytes, part.extension());
            Ok(GodotFileBytes {
                before: match before {
                    OnDisk::Missing => None,
                    OnDisk::File(file) => Some(keep(&file.bytes)?),
                    OnDisk::Unusable => return Err(FileOccupied),
                },
                after: keep(after)?,
                unconfirmed: false,
            })
        };
        Ok([
            keep(Part::Picture, &found.picture, picture)?,
            keep(Part::Resource, &found.resource, resource)?,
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
        let taken = self
            .stems_in_use(&target.root, view.asset_id)?
            .contains(&stem(&view));
        Ok(OpenPlace {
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
        self.clean_staging(target, record);
        let mut next = None;
        for part in PARTS {
            let (file, bytes) = part.of(record);
            let path = target.delivery_folder.join(&file.name);
            let disk = OnDisk::read(&path);
            let now = place.since(&disk, bytes);
            // Either one makes a pair that does not belong together.
            if matches!(now, GodotOpenFile::Other | GodotOpenFile::Missing) {
                return Err(FilesChanged.into());
            }
            if file.state != Written || now != GodotOpenFile::After {
                next.get_or_insert((part, path, disk, now));
            }
        }
        record.change().root.clone_from(&target.root);
        let mut step = Step::Known;
        if let Some((part, path, disk, now)) = next {
            // A crash after the write leaves only the record to catch up.
            if now != GodotOpenFile::After {
                if now == GodotOpenFile::Misread {
                    self.keep_misread::<R>(part, &disk)?;
                }
                let after = &part.of(record).1.after;
                let after = kept_godot_file::<R>(&self.project, after, part.extension())?;
                let id = record.view().delivery_id;
                if !self.replace::<R>(target, &path, &disk, Some(&after), id)? {
                    part.doubt(record);
                    return Ok(Step::Misread);
                }
                step = Step::Published;
            }
            part.settle(record, Written);
        }
        if PARTS.iter().all(|part| part.of(record).0.state == Written) {
            *record.change().status = GodotDeliveryStatus::Delivered;
        }
        Ok(step)
    }

    /// Whatever is where our file should be may be worth something to the user.
    fn keep_misread<R: GodotRecord>(
        &self,
        part: Part,
        disk: &OnDisk,
    ) -> Result<(), GodotFileFailure> {
        if let OnDisk::File(file) = disk {
            keep_godot_file::<R>(&self.project, &file.bytes, part.extension())?;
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
            self.clean_staging(target, &record);
            record.change().root.clone_from(&target.root);
            let mut of = RecordOf::Plan;
            // The other way round than they were written, so the resource never
            // names cells of an older picture on its own.
            for part in PARTS.into_iter().rev() {
                let (file, bytes) = part.of(&record);
                let path = target.delivery_folder.join(&file.name);
                let disk = OnDisk::read(&path);
                let GodotFileBytes { before, after, .. } = bytes.clone();
                let now = place.since(&disk, bytes);
                let state = match now {
                    GodotOpenFile::Other | GodotOpenFile::Missing => Left,
                    GodotOpenFile::Before
                        if bytes.unconfirmed || matches!(file.state, Written | Restored) =>
                    {
                        Restored
                    }
                    GodotOpenFile::Before => Untouched,
                    GodotOpenFile::After if before.as_ref() == Some(&after) => Untouched,
                    GodotOpenFile::After | GodotOpenFile::Misread => {
                        if now == GodotOpenFile::Misread {
                            self.keep_misread::<R>(part, &disk)?;
                        }
                        let before = before
                            .map(|sha256| {
                                kept_godot_file::<R>(&self.project, &sha256, part.extension())
                            })
                            .transpose()?;
                        let before = before.as_deref();
                        if !self.replace::<R>(target, &path, &disk, before, delivery_id)? {
                            if before.is_some() {
                                part.doubt(&mut record);
                                save_godot_record(&self.project, &record, RecordOf::Publication)?;
                            }
                            return Err(ReadBackFailed.into());
                        }
                        of = RecordOf::Publication;
                        Restored
                    }
                };
                part.settle(&mut record, state);
                if of == RecordOf::Publication {
                    *record.change().updated_at = OffsetDateTime::now_utc();
                    save_godot_record(&self.project, &record, of)?;
                }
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
    fn clean_staging<R: GodotRecord>(&self, target: &CheckedTarget, record: &R) {
        let delivery_id = record.view().delivery_id;
        let path = temp_path(&target.delivery_folder, delivery_id);
        let clean = || -> io::Result<()> {
            let Some(metadata) = temp_metadata(&path)?.filter(fs::Metadata::is_file) else {
                return Ok(());
            };
            let Some(file) = open_locked_temp(&path, &metadata)? else {
                return Ok(());
            };
            for part in PARTS {
                let (_, bytes) = part.of(record);
                for sha256 in std::iter::once(&bytes.after).chain(&bytes.before) {
                    let Ok(pending) = kept_godot_file::<R>(&self.project, sha256, part.extension())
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
        let folders = TouchedFolders::open(target).map_err(|error| write_failure(&error))?;
        let folder = &target.delivery_folder;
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
    pub(super) fn record_check<R: GodotRecord>(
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
            *record.change().check = Some(GodotCheck {
                recorded_at: OffsetDateTime::now_utc(),
                godot_version,
                results,
            });
            save_godot_record(&self.project, &record, RecordOf::Plan)?;
            Ok(record.into_delivery())
        })
    }

    /// The delivered file to show in its folder: the resource, or the picture
    /// when only that one exists.
    fn path_to_show(&self, record: &impl GodotRecord) -> Result<Option<PathBuf>, GodotTargetError> {
        let target = self.target_of(record)?;
        let [(picture, _), (resource, _)] = record.view().files;
        Ok([resource, picture]
            .into_iter()
            .map(|file| target.delivery_folder.join(&file.name))
            .find(|path| fs::symlink_metadata(path).is_ok_and(|found| found.is_file())))
    }

    /// Of a clip, a clip set or a tileset delivery.
    pub fn delivery_path(&self, delivery_id: Uuid) -> Result<Option<PathBuf>, GodotClipError> {
        self.step::<GodotClipRecord, _>("path", delivery_id, || {
            if let Some(clip) = self.find_record::<GodotClipRecord>(delivery_id)? {
                return Ok(self.path_to_show(&clip)?);
            }
            if let Some(set) = self.find_record::<GodotClipSetRecord>(delivery_id)? {
                return Ok(self.path_to_show(&set)?);
            }
            let tileset: GodotTilesetRecord = self.record(delivery_id)?;
            Ok(self.path_to_show(&tileset)?)
        })
    }

    /// The files of this Project's two-file deliveries that are at their path
    /// in `folder`.
    pub(super) fn delivered_pairs_in(&self, root: &Path, folder: &Path) -> Vec<PathBuf> {
        let mut found = self.pairs_in::<GodotClipRecord>(root, folder);
        found.extend(self.pairs_in::<GodotClipSetRecord>(root, folder));
        found.extend(self.pairs_in::<GodotTilesetRecord>(root, folder));
        found
    }

    fn pairs_in<R: GodotRecord>(&self, root: &Path, folder: &Path) -> Vec<PathBuf> {
        let records = read_godot_records::<R>(&self.project).unwrap_or_default();
        let mut found = Vec::new();
        for record in records.iter().map(GodotRecord::view) {
            for (file, bytes) in record.files {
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
