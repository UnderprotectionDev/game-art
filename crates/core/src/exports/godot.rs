use super::{
    history::ExportHistory,
    write_png::{
        GodotFile, PngExport, PngExportError, WrittenPng, advance_modified, external_destination,
        read_unchanged,
    },
};
use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files::{self, ExportReceiptScan},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs::{self, File},
    io,
    path::{Path, PathBuf},
    sync::Arc,
    time::SystemTime,
};
use uuid::Uuid;

pub(super) const DELIVERY_FOLDER: &str = "gameartcraft";
const PROJECT_FILE: &str = "project.godot";
pub(super) const IGNORE_FILE: &str = ".gdignore";
const MAX_PROJECT_FILE_BYTES: u64 = 8 * 1024 * 1024;
/// Every Godot 4 release so far writes this `project.godot` format.
const GODOT_4_CONFIG_VERSION: &str = "5";
/// Versions with a recorded import by the real editor.
const TESTED_GODOT_VERSIONS: &[GodotVersion] = &[GodotVersion { major: 4, minor: 8 }];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) struct GodotVersion {
    major: u32,
    minor: u32,
}

impl GodotVersion {
    pub(super) fn tested(self) -> bool {
        TESTED_GODOT_VERSIONS.contains(&self)
    }
}

impl std::fmt::Display for GodotVersion {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{}.{}", self.major, self.minor)
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotTargetError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Choose the Godot project first")]
    GodotRootRequired,
    #[error("The Godot project folder is not available")]
    GodotRootMissing,
    #[error("No write access to the Godot project")]
    GodotRootNotWritable,
    #[error("The folder has no readable project.godot file")]
    NotGodotProject,
    #[error("The project was not made with Godot 4")]
    UnsupportedGodotVersion,
    #[error("The Godot project is the project folder or lies inside it")]
    GodotRootInsideProject,
    #[error("The delivery folder is not an ordinary folder outside the project")]
    DeliveryFolderConflict,
    #[error("A .gdignore file stops Godot from importing the delivery folder")]
    DeliveryFolderIgnored,
    #[error("Could not keep Godot from importing this project's working files")]
    WorkingFilesExposed,
    #[error("Could not read the saved Godot target")]
    TargetUnreadable,
    #[error("Could not save the Godot target")]
    TargetNotSaved,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotDeliveryRefusal {
    #[error("The Asset already has a delivery at its Godot path")]
    AlreadyDelivered,
    #[error("The file at the Asset's Godot path is not one of its deliveries")]
    FileChanged,
    #[error("Other files occupy the Asset's names in the delivery folder")]
    FileOccupied,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(untagged)]
pub enum GodotDeliveryError {
    #[error(transparent)]
    Target(#[from] GodotTargetError),
    #[error(transparent)]
    Refused(#[from] GodotDeliveryRefusal),
    #[error(transparent)]
    Png(#[from] PngExportError),
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "status",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotTarget {
    Unset,
    Ready {
        root: PathBuf,
        delivery_folder: PathBuf,
        res_folder: String,
        /// Absent when `project.godot` names no version.
        godot_version: Option<String>,
        tested: bool,
    },
    Unavailable {
        root: PathBuf,
        reason: GodotTargetError,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDeliveryPlan {
    pub path: PathBuf,
    pub res_path: String,
    pub state: GodotDeliveryState,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotDeliveryState {
    New,
    /// The file at this path holds the bytes of this delivery of the Asset.
    Delivered {
        export_id: Uuid,
        revision_id: Uuid,
    },
    /// The Asset was last delivered here, but the file holds other bytes.
    Changed {
        export_id: Uuid,
        revision_id: Uuid,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DeliverToGodotInput {
    pub project_id: Uuid,
    pub revision_id: Uuid,
    /// The delivery the user chose to replace. Absent for a first delivery.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replaces_export_id: Option<Uuid>,
}

struct ChosenPath {
    path: PathBuf,
    state: GodotDeliveryState,
    existing: Option<DeliveredFile>,
}

struct DeliveredFile {
    version: String,
    modified: SystemTime,
}

/// The settings in a Godot project's `project.godot`.
pub(super) struct ProjectFile(String);

impl ProjectFile {
    pub(super) fn read(root: &Path) -> Result<Self, GodotTargetError> {
        project_files::read_bounded(&root.join(PROJECT_FILE), MAX_PROJECT_FILE_BYTES)
            .map(|bytes| Self(String::from_utf8_lossy(&bytes).into_owned()))
            .map_err(|_| GodotTargetError::NotGodotProject)
    }

    fn setting(&self, name: &str) -> Option<&str> {
        self.0
            .lines()
            .filter_map(|line| line.split_once('='))
            .find(|(key, _)| key.trim() == name)
            .map(|(_, value)| value.trim())
    }

    pub(super) fn named_version(&self) -> Option<GodotVersion> {
        self.setting("config/features")
            .into_iter()
            .flat_map(|features| features.split('"'))
            .find_map(|feature| {
                let (major, minor) = feature.split_once('.')?;
                Some(GodotVersion {
                    major: major.parse().ok()?,
                    minor: minor.parse().ok()?,
                })
            })
    }

    /// The version it names, or none when it is a Godot 4 project without one.
    pub(super) fn godot_4_version(&self) -> Result<Option<GodotVersion>, GodotTargetError> {
        let version = self.named_version();
        if self.setting("config_version") != Some(GODOT_4_CONFIG_VERSION)
            || version.is_some_and(|version| version.major != 4)
        {
            return Err(GodotTargetError::UnsupportedGodotVersion);
        }
        Ok(version)
    }

    pub(super) fn game_name(&self) -> Option<String> {
        serde_json::from_str(self.setting("config/name")?)
            .ok()
            .filter(|name: &String| !name.trim().is_empty())
    }

    /// Godot leaves its own default, the linear filter, out of the file.
    fn nearest_filter(&self) -> bool {
        const NEAREST: &str = "0";
        const NEAREST_MIPMAP: &str = "3";
        matches!(
            self.setting("textures/canvas_textures/default_texture_filter"),
            Some(NEAREST | NEAREST_MIPMAP)
        )
    }
}

pub(super) struct CheckedTarget {
    pub(super) root: PathBuf,
    pub(super) delivery_folder: PathBuf,
    pub(super) version: Option<GodotVersion>,
    pub(super) nearest_filter: bool,
}

impl CheckedTarget {
    pub(super) fn check(root: &Path, project: &Path) -> Result<Self, GodotTargetError> {
        let root = root.canonicalize().map_err(root_error)?;
        if root.starts_with(project) {
            return Err(GodotTargetError::GodotRootInsideProject);
        }
        let file = ProjectFile::read(&root)?;
        let version = file.godot_4_version()?;
        let delivery_folder = Self::find_delivery_folder(&root, project)?;
        Ok(Self {
            root,
            delivery_folder,
            version,
            nearest_filter: file.nearest_filter(),
        })
    }

    /// The fixed folder in a canonical root. It may not exist yet.
    pub(super) fn find_delivery_folder(
        root: &Path,
        project: &Path,
    ) -> Result<PathBuf, GodotTargetError> {
        let folder = root.join(DELIVERY_FOLDER);
        let delivery_folder = match fs::symlink_metadata(&folder) {
            Ok(metadata) if metadata.is_dir() => folder.canonicalize().map_err(root_error)?,
            Ok(_) => return Err(GodotTargetError::DeliveryFolderConflict),
            Err(error) if error.kind() == io::ErrorKind::NotFound => folder,
            Err(error) => return Err(root_error(error)),
        };
        if delivery_folder.parent() != Some(root) || delivery_folder.starts_with(project) {
            return Err(GodotTargetError::DeliveryFolderConflict);
        }
        if fs::symlink_metadata(delivery_folder.join(IGNORE_FILE)).is_ok() {
            return Err(GodotTargetError::DeliveryFolderIgnored);
        }
        Ok(delivery_folder)
    }

    pub(super) fn probe_write(root: &Path, delivery_folder: &Path) -> Result<(), GodotTargetError> {
        let folder = if delivery_folder.is_dir() {
            delivery_folder
        } else {
            root
        };
        let probe = folder.join(format!(".gac-probe-{}.tmp", Uuid::new_v4()));
        File::create_new(&probe)
            .and_then(|_| fs::remove_file(probe))
            .map_err(|_| GodotTargetError::GodotRootNotWritable)
    }

    fn describe(self) -> GodotTarget {
        GodotTarget::Ready {
            res_folder: self.res_path(None),
            tested: self.version.is_some_and(GodotVersion::tested),
            godot_version: self.version.map(|version| version.to_string()),
            root: self.root,
            delivery_folder: self.delivery_folder,
        }
    }

    /// A folder directly inside the delivery folder that files can go in. It may
    /// not exist yet. Empty for the delivery folder itself.
    pub(super) fn folder(&self, name: &str) -> Result<PathBuf, GodotTargetError> {
        if name.is_empty() {
            return Ok(self.delivery_folder.clone());
        }
        let folder = self.delivery_folder.join(name);
        match fs::symlink_metadata(&folder) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(folder),
            Err(error) => return Err(root_error(error)),
            // Another letter case of the name counts as another folder, since
            // Godot and exported games tell the two apart.
            Ok(metadata)
                if metadata.is_dir()
                    && folder.canonicalize().is_ok_and(|found| found == folder) => {}
            Ok(_) => return Err(GodotTargetError::DeliveryFolderConflict),
        }
        if fs::symlink_metadata(folder.join(IGNORE_FILE)).is_ok() {
            return Err(GodotTargetError::DeliveryFolderIgnored);
        }
        Ok(folder)
    }

    pub(super) fn res_path(&self, file: Option<&Path>) -> String {
        res_path_in(&self.root, file.unwrap_or(&self.delivery_folder))
    }
}

pub(super) fn res_path_in(root: &Path, path: &Path) -> String {
    let parts = path
        .strip_prefix(root)
        .unwrap_or(path)
        .components()
        .map(|part| part.as_os_str().to_string_lossy())
        .collect::<Vec<_>>();
    format!("res://{}", parts.join("/"))
}

/// The root above the fixed delivery folder, before checking the chosen roots.
fn delivery_root(file: &Path) -> Option<&Path> {
    file.parent()
        .filter(|folder| {
            folder
                .file_name()
                .is_some_and(|name| name.eq_ignore_ascii_case(DELIVERY_FOLDER))
        })
        .and_then(Path::parent)
}

/// Before receipts stored `resPath`, ordinary exports and Godot deliveries at
/// the same configured path were indistinguishable. Infer only at chosen roots.
pub(super) fn earlier_res_path(
    project: &OwnedProject,
    receipt: &WrittenPng,
    chosen_roots: &mut Option<Vec<PathBuf>>,
) -> Option<String> {
    if receipt.res_path.is_some() {
        return None;
    }
    let root = delivery_root(&receipt.path)?;
    let roots = chosen_roots.get_or_insert_with(|| {
        project_files::get_chosen_godot_roots(&project.project.folder).unwrap_or_else(|error| {
            tracing::warn!(project_id = %project.project.id, kind = ?error.kind(), "Godot target unreadable");
            Vec::new()
        })
    });
    roots
        .iter()
        .any(|chosen| chosen == root)
        .then(|| res_path_in(root, &receipt.path))
}

/// Name the first Godot deliveries in the history view.
pub(super) fn name_earlier_deliveries(project: &OwnedProject, view: &mut ExportReceiptScan) {
    let mut chosen_roots = None;
    for receipt in view.receipts.iter_mut().map(|record| &mut record.receipt) {
        if let Some(res_path) = earlier_res_path(project, receipt, &mut chosen_roots) {
            receipt.res_path = Some(res_path);
            view.inferred_deliveries.insert(receipt.export_id);
        }
    }
}

fn modified(folder: &Path) -> Option<SystemTime> {
    fs::metadata(folder)
        .and_then(|metadata| metadata.modified())
        .ok()
}

pub(super) fn root_error(error: io::Error) -> GodotTargetError {
    if error.kind() == io::ErrorKind::PermissionDenied {
        GodotTargetError::GodotRootNotWritable
    } else {
        GodotTargetError::GodotRootMissing
    }
}

/// Keep Candidates and staging files of a project inside the Godot root out
/// of the import. Returns the marker when this call created it.
pub(super) fn hide_working_files(
    project: &Path,
    target: &CheckedTarget,
) -> Result<Option<PathBuf>, GodotTargetError> {
    if !project.starts_with(&target.root) {
        return Ok(None);
    }
    let marker = project.join(IGNORE_FILE);
    match File::create_new(&marker) {
        Ok(_) => Ok(Some(marker)),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists && marker.is_file() => Ok(None),
        Err(_) => Err(GodotTargetError::WorkingFilesExposed),
    }
}

fn file_stem(name: &str) -> Option<String> {
    let stem = super::file_name::ascii_stem(name, '-', 80);
    (!stem.is_empty() && !super::file_name::reserved_stem(&stem)).then_some(stem)
}

/// The folders that get or lose an entry, with their times before it.
pub(super) struct TouchedFolders(Vec<(PathBuf, Option<SystemTime>)>);

impl TouchedFolders {
    pub(super) fn seen(folder: &Path) -> Self {
        Self(vec![(folder.to_path_buf(), modified(folder))])
    }

    /// `folder` is the delivery folder or lies directly inside it. Both are
    /// created when they are missing.
    pub(super) fn open(target: &CheckedTarget, folder: &Path) -> io::Result<Self> {
        let mut created = Vec::new();
        let mut parent = target.root.as_path();
        for folder in [target.delivery_folder.as_path(), folder] {
            let seen = modified(parent);
            match fs::create_dir(folder) {
                Ok(()) => created.push((parent.to_path_buf(), seen)),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(error),
            }
            parent = folder;
        }
        let mut touched = Self::seen(folder);
        touched.0.extend(created);
        Ok(touched)
    }

    /// Godot 4.8 lists a folder again only when its whole-second time differs
    /// from the one it last saw. The delivery stands even if this fails.
    pub(super) fn show_change(self, project_id: Uuid) {
        let show = |folder: &Path, seen: Option<SystemTime>| {
            let result = project_files::open_directory(folder).and_then(|directory| {
                let current = directory.metadata()?.modified()?;
                advance_modified(&directory, seen.map_or(current, |seen| seen.max(current)))
            });
            if let Err(error) = result {
                tracing::warn!(%project_id, kind = ?error.kind(), "Godot folder time not advanced");
            }
        };
        for (folder, seen) in self.0 {
            show(&folder, seen);
        }
    }
}

pub struct GodotExports {
    pub(super) project: Arc<OwnedProject>,
}

pub fn prepare_godot(
    projects: &Projects,
    project_id: Uuid,
) -> Result<GodotExports, GodotTargetError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(|project| GodotExports { project })
        .ok_or(GodotTargetError::ProjectRequired)
}

impl GodotExports {
    pub(super) fn folder(&self) -> &Path {
        &self.project.project.folder
    }

    pub(super) fn ensure_open(&self) -> Result<(), GodotTargetError> {
        if self.project.cancellation.is_cancelled() {
            Err(GodotTargetError::ProjectRequired)
        } else {
            Ok(())
        }
    }

    pub(super) fn saved_root(&self) -> Result<Option<PathBuf>, GodotTargetError> {
        self.ensure_open()?;
        project_files::get_godot_root(self.folder()).map_err(|error| {
            tracing::warn!(project_id = %self.project.project.id, kind = ?error.kind(), "Godot target unreadable");
            GodotTargetError::TargetUnreadable
        })
    }

    pub(super) fn checked(&self) -> Result<CheckedTarget, GodotTargetError> {
        let root = self
            .saved_root()?
            .ok_or(GodotTargetError::GodotRootRequired)?;
        CheckedTarget::check(&root, self.folder())
    }

    pub fn target(&self) -> Result<GodotTarget, GodotTargetError> {
        let Some(root) = self.saved_root()? else {
            return Ok(GodotTarget::Unset);
        };
        Ok(match CheckedTarget::check(&root, self.folder()) {
            Ok(target) => target.describe(),
            Err(reason) => GodotTarget::Unavailable { root, reason },
        })
    }

    pub fn save_target(&self, root: &Path) -> Result<GodotTarget, GodotTargetError> {
        let project_id = self.project.project.id;
        let result = (|| {
            self.ensure_open()?;
            let target = CheckedTarget::check(root, self.folder())?;
            CheckedTarget::probe_write(&target.root, &target.delivery_folder)?;
            let marker = hide_working_files(self.folder(), &target)?;
            if let Err(error) = project_files::save_godot_root(&self.project, &target.root) {
                tracing::warn!(%project_id, kind = ?error.kind(), "Godot target save failed");
                if let Some(marker) = marker
                    && let Err(error) = fs::remove_file(marker)
                {
                    tracing::warn!(%project_id, kind = ?error.kind(), "Godot ignore marker cleanup failed");
                }
                self.ensure_open()?;
                return Err(GodotTargetError::TargetNotSaved);
            }
            Ok(target.describe())
        })();
        match &result {
            Ok(_) => tracing::info!(%project_id, "Godot target saved"),
            Err(error) => tracing::warn!(%project_id, ?error, "Godot target rejected"),
        }
        result
    }

    pub fn plan(&self, revision_id: Uuid) -> Result<GodotDeliveryPlan, GodotDeliveryError> {
        let target = self.checked()?;
        let content = self.export(revision_id).revision()?;
        let ChosenPath { path, state, .. } = self.choose(&target, &content)?;
        Ok(GodotDeliveryPlan {
            res_path: target.res_path(Some(&path)),
            path,
            state,
        })
    }

    /// Write the approved PNG to the Asset's path in the fixed folder.
    /// `replaces` names the delivery the user saw there and chose to replace.
    /// Any other existing file stays as it is.
    pub fn deliver(
        &self,
        revision_id: Uuid,
        replaces: Option<Uuid>,
    ) -> Result<WrittenPng, GodotDeliveryError> {
        let result = self.write(revision_id, replaces);
        let project_id = self.project.project.id;
        match &result {
            Ok(receipt) => {
                tracing::info!(%project_id, %revision_id, export_id = %receipt.export_id, "Godot delivery published")
            }
            Err(error) => {
                tracing::warn!(%project_id, %revision_id, ?error, "Godot delivery failed")
            }
        }
        result
    }

    fn write(
        &self,
        revision_id: Uuid,
        replaces: Option<Uuid>,
    ) -> Result<WrittenPng, GodotDeliveryError> {
        let target = self.checked()?;
        let export = self.export(revision_id);
        let content = export.revision()?;
        let ChosenPath {
            path,
            state,
            existing,
        } = self.choose(&target, &content)?;
        match state {
            GodotDeliveryState::New => {}
            GodotDeliveryState::Delivered {
                export_id,
                revision_id: delivered,
            } if replaces == Some(export_id) && delivered != revision_id => {}
            GodotDeliveryState::Delivered { .. } => {
                return Err(GodotDeliveryRefusal::AlreadyDelivered.into());
            }
            GodotDeliveryState::Changed { .. } => {
                return Err(GodotDeliveryRefusal::FileChanged.into());
            }
        }
        hide_working_files(self.folder(), &target)?;
        let folders = TouchedFolders::open(&target, &target.delivery_folder)
            .map_err(|_| GodotTargetError::GodotRootNotWritable)?;
        let result = self.publish(
            &export,
            content,
            &path,
            target.res_path(Some(&path)),
            existing.zip(replaces),
        );
        // The PNG may be in place even when its receipt is uncertain, and by
        // now its staging file is gone.
        folders.show_change(self.project.project.id);
        result
    }

    fn publish(
        &self,
        export: &PngExport,
        content: project_files::ExportRevision,
        path: &Path,
        res_path: String,
        replaced: Option<(DeliveredFile, Uuid)>,
    ) -> Result<WrittenPng, GodotDeliveryError> {
        if external_destination(path, self.folder())? != path {
            return Err(GodotTargetError::DeliveryFolderConflict.into());
        }
        Ok(export.finish_write(
            content,
            path,
            replaced.as_ref().map(|(file, _)| file.version.as_str()),
            Some(GodotFile {
                res_path,
                replaces: replaced
                    .as_ref()
                    .map(|(file, export_id)| (*export_id, file.modified)),
            }),
        )?)
    }

    fn export(&self, revision_id: Uuid) -> PngExport {
        PngExport {
            project: Arc::clone(&self.project),
            revision_id,
        }
    }

    fn choose(
        &self,
        target: &CheckedTarget,
        content: &project_files::ExportRevision,
    ) -> Result<ChosenPath, GodotDeliveryError> {
        let history = ExportHistory {
            project: Arc::clone(&self.project),
        };
        history
            .access(|view| choose_path(&target.delivery_folder, &view, content))
            .map_err(|_| PngExportError::ReceiptUnavailable)?
    }
}

/// An Asset keeps the path of its earlier delivery, so scenes that use the
/// file survive a rename or a corrected Revision.
fn choose_path(
    folder: &Path,
    view: &ExportReceiptScan,
    content: &project_files::ExportRevision,
) -> Result<ChosenPath, GodotDeliveryError> {
    let unused = |path: PathBuf| ChosenPath {
        path,
        state: GodotDeliveryState::New,
        existing: None,
    };
    let asset_id = content.revision.asset_id;
    if view.intents.iter().any(|intent| {
        let receipt = &intent.record.receipt;
        receipt.revision.asset_id == asset_id && receipt.path.parent() == Some(folder)
    }) {
        return Err(PngExportError::ReceiptUncertain.into());
    }
    let latest_at = |path: &Path| {
        view.receipts
            .iter()
            .map(|record| &record.receipt)
            .find(|receipt| receipt.path == path)
    };
    // An ordinary export into the folder must not take over the Asset's path.
    let mut known_deliveries_first = view
        .receipts
        .iter()
        .map(|record| &record.receipt)
        .collect::<Vec<_>>();
    known_deliveries_first.sort_by_key(|receipt| {
        receipt.res_path.is_none() || view.inferred_deliveries.contains(&receipt.export_id)
    });
    let previous = known_deliveries_first.iter().find(|receipt| {
        receipt.path.parent() == Some(folder)
            && latest_at(&receipt.path).is_some_and(|latest| latest.revision.asset_id == asset_id)
    });
    if let Some(receipt) = previous {
        return match fs::symlink_metadata(&receipt.path) {
            Ok(metadata) if metadata.is_file() => {
                Ok(inspect_delivered(view, receipt, &receipt.path, |other| {
                    (other.path == receipt.path
                        || other.res_path.is_some() && other.res_path == receipt.res_path)
                        && other.revision.asset_id == asset_id
                }))
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                Ok(unused(receipt.path.clone()))
            }
            _ => Err(GodotDeliveryRefusal::FileOccupied.into()),
        };
    }
    if let Some(moved) = find_moved(folder, view, asset_id)? {
        return Ok(moved);
    }
    let short_id = &asset_id.simple().to_string()[..8];
    let stem = content.asset_name.as_deref().and_then(file_stem);
    let distinct = format!("{}-{short_id}", stem.as_deref().unwrap_or("asset"));
    // Scenes in a moved project still name the file, even when it is missing.
    let earlier = known_deliveries_first
        .iter()
        .find(|receipt| receipt.res_path.is_some() && receipt.revision.asset_id == asset_id)
        .and_then(|receipt| receipt.path.file_name())
        .map(|name| folder.join(name));
    let named = stem
        .into_iter()
        .chain([distinct])
        .map(|stem| folder.join(format!("{stem}.png")));
    earlier
        .into_iter()
        .chain(named)
        .find(|path| {
            latest_at(path).is_none()
                && fs::symlink_metadata(path)
                    .is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        })
        .map(unused)
        .ok_or_else(|| GodotDeliveryRefusal::FileOccupied.into())
}

/// A Godot project that moved with its deliveries keeps their paths. Only the
/// bytes tell a moved delivery from another file of the same name.
fn find_moved(
    folder: &Path,
    view: &ExportReceiptScan,
    asset_id: Uuid,
) -> Result<Option<ChosenPath>, GodotDeliveryError> {
    let deliveries = || {
        view.receipts
            .iter()
            .map(|record| &record.receipt)
            .filter(|receipt| receipt.res_path.is_some())
    };
    let mut seen = HashSet::new();
    let mut moved = None;
    let mut changed = None;
    for latest in deliveries().filter(|receipt| receipt.revision.asset_id == asset_id) {
        let Some(name) = latest.path.file_name().filter(|name| seen.insert(*name)) else {
            continue;
        };
        let path = folder.join(name);
        let delivered_here = view
            .receipts
            .iter()
            .any(|record| record.receipt.path == path);
        if delivered_here || !fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file()) {
            continue;
        }
        let own = inspect_delivered(view, latest, &path, |receipt| {
            receipt.revision.asset_id == asset_id && receipt.res_path == latest.res_path
        });
        let foreign = inspect_delivered(view, latest, &path, |receipt| {
            receipt.revision.asset_id != asset_id && receipt.res_path == latest.res_path
        })
        .existing
        .is_some();
        if own.existing.is_some() {
            if foreign || moved.is_some() {
                return Err(GodotDeliveryRefusal::FileOccupied.into());
            }
            moved = Some(own);
        } else if !foreign && !latest.path.exists() {
            changed.get_or_insert(own);
        }
    }
    Ok(moved.or(changed))
}

/// Version control can bring back an earlier delivery than `latest`. Every
/// platform can compare these bytes, a file identity is available only on Unix.
fn inspect_delivered(
    view: &ExportReceiptScan,
    latest: &WrittenPng,
    path: &Path,
    belongs: impl Fn(&WrittenPng) -> bool,
) -> ChosenPath {
    let found = read_delivered(path).and_then(|(hash, file)| {
        let receipt = view
            .receipts
            .iter()
            .map(|record| &record.receipt)
            .find(|receipt| receipt.revision.sha256 == hash && belongs(receipt))?;
        Some((receipt, file))
    });
    let path = path.to_path_buf();
    match found {
        Some((receipt, file)) => ChosenPath {
            path,
            state: GodotDeliveryState::Delivered {
                export_id: receipt.export_id,
                revision_id: receipt.revision.revision_id,
            },
            existing: Some(file),
        },
        None => ChosenPath {
            path,
            state: GodotDeliveryState::Changed {
                export_id: latest.export_id,
                revision_id: latest.revision.revision_id,
            },
            existing: None,
        },
    }
}

fn read_delivered(path: &Path) -> Option<(String, DeliveredFile)> {
    let metadata = fs::symlink_metadata(path).ok()?;
    let (version, bytes) = read_unchanged(path, &metadata)?;
    let modified = metadata.modified().ok()?;
    Some((
        project_files::png_hash(&bytes),
        DeliveredFile { version, modified },
    ))
}
