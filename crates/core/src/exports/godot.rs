use super::{
    history::ExportHistory,
    write_png::{PngExport, PngExportError, WrittenPng, external_destination, read_unchanged},
};
use crate::{
    projects::{OwnedProject, Projects},
    storage::project_files::{self, ExportReceiptScan},
};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
    sync::Arc,
    time::SystemTime,
};
use uuid::Uuid;

const DELIVERY_FOLDER: &str = "gameartcraft";
const PROJECT_FILE: &str = "project.godot";
const IGNORE_FILE: &str = ".gdignore";
const MAX_PROJECT_FILE_BYTES: u64 = 8 * 1024 * 1024;
/// Every Godot 4 release so far writes this `project.godot` format.
const GODOT_4_CONFIG_VERSION: &str = "5";
/// Versions with a recorded import by the real editor.
const TESTED_GODOT_VERSIONS: &[GodotVersion] = &[GodotVersion { major: 4, minor: 8 }];

#[derive(Clone, Copy, PartialEq, Eq)]
struct GodotVersion {
    major: u32,
    minor: u32,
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

/// Where an approved Revision goes, before anything is written.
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

/// A path for the Asset and, when a known delivery is there, its version.
struct ChosenPath {
    path: PathBuf,
    state: GodotDeliveryState,
    existing: Option<DeliveredFile>,
}

struct DeliveredFile {
    version: String,
    modified: SystemTime,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotDelivery {
    pub receipt: WrittenPng,
    pub res_path: String,
}

/// A chosen root that passed every check against the disk.
struct CheckedTarget {
    root: PathBuf,
    delivery_folder: PathBuf,
    version: Option<GodotVersion>,
}

impl CheckedTarget {
    fn check(root: &Path, project: &Path) -> Result<Self, GodotTargetError> {
        let root = root.canonicalize().map_err(root_error)?;
        if root.starts_with(project) {
            return Err(GodotTargetError::GodotRootInsideProject);
        }
        let version = read_version(&root)?;
        let folder = root.join(DELIVERY_FOLDER);
        let delivery_folder = match fs::symlink_metadata(&folder) {
            Ok(metadata) if metadata.is_dir() => folder.canonicalize().map_err(root_error)?,
            Ok(_) => return Err(GodotTargetError::DeliveryFolderConflict),
            Err(error) if error.kind() == io::ErrorKind::NotFound => folder,
            Err(error) => return Err(root_error(error)),
        };
        if delivery_folder.parent() != Some(root.as_path()) || delivery_folder.starts_with(project)
        {
            return Err(GodotTargetError::DeliveryFolderConflict);
        }
        if fs::symlink_metadata(delivery_folder.join(IGNORE_FILE)).is_ok() {
            return Err(GodotTargetError::DeliveryFolderIgnored);
        }
        Ok(Self {
            root,
            delivery_folder,
            version,
        })
    }

    fn probe_write(&self) -> Result<(), GodotTargetError> {
        let folder = if self.delivery_folder.is_dir() {
            &self.delivery_folder
        } else {
            &self.root
        };
        let probe = folder.join(format!(".gac-probe-{}.tmp", Uuid::new_v4()));
        File::create_new(&probe)
            .and_then(|_| fs::remove_file(probe))
            .map_err(|_| GodotTargetError::GodotRootNotWritable)
    }

    fn describe(self) -> GodotTarget {
        GodotTarget::Ready {
            res_folder: self.res_path(None),
            tested: self
                .version
                .is_some_and(|version| TESTED_GODOT_VERSIONS.contains(&version)),
            godot_version: self
                .version
                .map(|GodotVersion { major, minor }| format!("{major}.{minor}")),
            root: self.root,
            delivery_folder: self.delivery_folder,
        }
    }

    fn res_path(&self, file: Option<&Path>) -> String {
        let path = file.unwrap_or(&self.delivery_folder);
        let parts = path
            .strip_prefix(&self.root)
            .unwrap_or(path)
            .components()
            .map(|part| part.as_os_str().to_string_lossy())
            .collect::<Vec<_>>();
        format!("res://{}", parts.join("/"))
    }
}

fn root_error(error: io::Error) -> GodotTargetError {
    if error.kind() == io::ErrorKind::PermissionDenied {
        GodotTargetError::GodotRootNotWritable
    } else {
        GodotTargetError::GodotRootMissing
    }
}

fn read_version(root: &Path) -> Result<Option<GodotVersion>, GodotTargetError> {
    let bytes = project_files::read_bounded(&root.join(PROJECT_FILE), MAX_PROJECT_FILE_BYTES)
        .map_err(|_| GodotTargetError::NotGodotProject)?;
    let text = String::from_utf8_lossy(&bytes);
    let setting = |name: &str| {
        text.lines()
            .filter_map(|line| line.split_once('='))
            .find(|(key, _)| key.trim() == name)
            .map(|(_, value)| value.trim())
    };
    if setting("config_version") != Some(GODOT_4_CONFIG_VERSION) {
        return Err(GodotTargetError::UnsupportedGodotVersion);
    }
    let version = setting("config/features")
        .into_iter()
        .flat_map(|features| features.split('"'))
        .find_map(|feature| {
            let (major, minor) = feature.split_once('.')?;
            Some(GodotVersion {
                major: major.parse().ok()?,
                minor: minor.parse().ok()?,
            })
        });
    if version.is_some_and(|version| version.major != 4) {
        return Err(GodotTargetError::UnsupportedGodotVersion);
    }
    Ok(version)
}

/// Keep Candidates and staging files of a project inside the Godot root out
/// of the import. Returns the marker when this call created it.
fn hide_working_files(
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

/// Whether a written file sits in the delivery folder of some Godot project.
pub(super) fn is_delivery(file: &Path) -> bool {
    file.parent()
        .filter(|folder| {
            folder
                .file_name()
                .is_some_and(|name| name.eq_ignore_ascii_case(DELIVERY_FOLDER))
        })
        .and_then(Path::parent)
        .is_some_and(|root| root.join(PROJECT_FILE).is_file())
}

/// ASCII file stem that reads the same on every platform Godot exports to.
fn file_stem(name: &str) -> Option<String> {
    let mut stem = String::new();
    for character in name.chars().flat_map(fold_latin) {
        if character.is_ascii_alphanumeric() {
            stem.push(character.to_ascii_lowercase());
        } else if !('\u{300}'..='\u{36f}').contains(&character)
            && !stem.is_empty()
            && !stem.ends_with('-')
        {
            stem.push('-');
        }
    }
    stem.truncate(80);
    let stem = stem.trim_end_matches('-');
    let reserved = matches!(stem, "con" | "prn" | "aux" | "nul")
        || (stem.len() == 4
            && (stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.ends_with(|digit: char| digit.is_ascii_digit()));
    (!stem.is_empty() && !reserved).then(|| stem.to_owned())
}

fn fold_latin(character: char) -> impl Iterator<Item = char> {
    let plain = match character {
        'à'..='å' | 'À'..='Å' => "a",
        'æ' | 'Æ' => "ae",
        'ç' | 'Ç' => "c",
        'è'..='ë' | 'È'..='Ë' => "e",
        'ğ' | 'Ğ' => "g",
        'ì'..='ï' | 'Ì'..='Ï' | 'ı' | 'İ' => "i",
        'ñ' | 'Ñ' => "n",
        'ò'..='ö' | 'Ò'..='Ö' | 'ø' | 'Ø' => "o",
        'ş' | 'Ş' => "s",
        'ß' => "ss",
        'ù'..='ü' | 'Ù'..='Ü' => "u",
        'ý' | 'ÿ' | 'Ý' => "y",
        _ => "",
    };
    plain.chars().chain(plain.is_empty().then_some(character))
}

pub struct GodotExports {
    project: Arc<OwnedProject>,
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
    fn folder(&self) -> &Path {
        &self.project.project.folder
    }

    fn ensure_open(&self) -> Result<(), GodotTargetError> {
        if self.project.cancellation.is_cancelled() {
            Err(GodotTargetError::ProjectRequired)
        } else {
            Ok(())
        }
    }

    fn saved_root(&self) -> Result<Option<PathBuf>, GodotTargetError> {
        self.ensure_open()?;
        project_files::get_godot_root(self.folder()).map_err(|error| {
            tracing::warn!(project_id = %self.project.project.id, kind = ?error.kind(), "Godot target unreadable");
            GodotTargetError::TargetUnreadable
        })
    }

    fn checked(&self) -> Result<CheckedTarget, GodotTargetError> {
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
        let result = (|| {
            self.ensure_open()?;
            let target = CheckedTarget::check(root, self.folder())?;
            target.probe_write()?;
            let marker = hide_working_files(self.folder(), &target)?;
            if let Err(error) = project_files::save_godot_root(&self.project, &target.root) {
                tracing::warn!(kind = ?error.kind(), "Godot target save failed");
                if let Some(marker) = marker
                    && let Err(error) = fs::remove_file(marker)
                {
                    tracing::warn!(kind = ?error.kind(), "Godot ignore marker cleanup failed");
                }
                self.ensure_open()?;
                return Err(GodotTargetError::TargetNotSaved);
            }
            Ok(target.describe())
        })();
        let project_id = self.project.project.id;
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
    ) -> Result<GodotDelivery, GodotDeliveryError> {
        let result = self.write(revision_id, replaces);
        let project_id = self.project.project.id;
        match &result {
            Ok(delivery) => {
                tracing::info!(%project_id, %revision_id, export_id = %delivery.receipt.export_id, "Godot delivery published")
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
    ) -> Result<GodotDelivery, GodotDeliveryError> {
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
        match fs::create_dir(&target.delivery_folder) {
            Err(error) if error.kind() != io::ErrorKind::AlreadyExists => {
                return Err(GodotTargetError::GodotRootNotWritable.into());
            }
            _ => {}
        }
        if external_destination(&path, self.folder())? != path {
            return Err(GodotTargetError::DeliveryFolderConflict.into());
        }
        // Godot 4.8 skips a changed file whose whole-second time is the same.
        let receipt = export.finish_write(
            content,
            &path,
            existing.as_ref().map(|file| file.version.as_str()),
            existing.as_ref().map(|file| file.modified),
        )?;
        Ok(GodotDelivery {
            receipt,
            res_path: target.res_path(Some(&path)),
        })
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
    let previous = view
        .receipts
        .iter()
        .map(|record| &record.receipt)
        .find(|receipt| {
            receipt.path.parent() == Some(folder)
                && latest_at(&receipt.path)
                    .is_some_and(|latest| latest.revision.asset_id == asset_id)
        });
    if let Some(receipt) = previous {
        return match fs::symlink_metadata(&receipt.path) {
            Ok(metadata) if metadata.is_file() => {
                Ok(inspect_delivered(view, receipt, asset_id, &metadata))
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                Ok(unused(receipt.path.clone()))
            }
            _ => Err(GodotDeliveryRefusal::FileOccupied.into()),
        };
    }
    let short_id = &asset_id.simple().to_string()[..8];
    let stem = content.asset_name.as_deref().and_then(file_stem);
    let distinct = format!("{}-{short_id}", stem.as_deref().unwrap_or("asset"));
    stem.into_iter()
        .chain([distinct])
        .map(|stem| folder.join(format!("{stem}.png")))
        .find(|path| {
            latest_at(path).is_none()
                && fs::symlink_metadata(path)
                    .is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        })
        .map(unused)
        .ok_or_else(|| GodotDeliveryRefusal::FileOccupied.into())
}

/// Name the delivery whose bytes are on disk. Version control can bring back
/// an earlier one than `latest`. Every platform can compare these bytes, while
/// a file identity is available only on Unix.
fn inspect_delivered(
    view: &ExportReceiptScan,
    latest: &WrittenPng,
    asset_id: Uuid,
    metadata: &fs::Metadata,
) -> ChosenPath {
    let path = latest.path.clone();
    let found = read_unchanged(&path, metadata)
        .zip(metadata.modified().ok())
        .and_then(|((version, bytes), modified)| {
            let hash = project_files::png_hash(&bytes);
            let receipt = view
                .receipts
                .iter()
                .map(|record| &record.receipt)
                .find(|receipt| {
                    receipt.path == path
                        && receipt.revision.asset_id == asset_id
                        && receipt.revision.sha256 == hash
                })?;
            Some((receipt, DeliveredFile { version, modified }))
        });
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
