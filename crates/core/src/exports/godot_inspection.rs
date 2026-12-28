//! Looks at a folder before it becomes the Project's Godot target.
use super::{
    GodotExports, GodotTarget, GodotTargetError,
    godot::{CheckedTarget, GodotVersion, ProjectFile, res_path_in, root_error},
    history::ExportHistory,
};
use crate::storage::project_files;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    sync::Arc,
};
use uuid::Uuid;

/// What fits beside the checks.
const LISTED_ENTRIES: usize = 8;

/// Which folder to look at.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotFolder {
    /// The one just picked in the native dialog.
    Picked,
    /// The Godot project directly inside the picked one.
    Inside,
    /// The saved target.
    Saved,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InspectGodotTargetInput {
    pub project_id: Uuid,
    pub folder: GodotFolder,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveGodotTargetInput {
    pub project_id: Uuid,
    /// Absent for the picked folder itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub folder: Option<GodotFolder>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotTargetCheck {
    Pass,
    Fail,
    Unchecked,
}

impl From<bool> for GodotTargetCheck {
    fn from(passed: bool) -> Self {
        if passed { Self::Pass } else { Self::Fail }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTargetChecks {
    pub project: GodotTargetCheck,
    pub access: GodotTargetCheck,
    pub folder: GodotTargetCheck,
    pub version: GodotTargetCheck,
}

/// Where the files of this Project are, seen from the Godot project.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotWorkingFiles {
    Outside,
    /// Inside it, where a `.gdignore` keeps Godot from importing them.
    Excluded,
    /// Inside it. Saving the target adds the `.gdignore`.
    Exposed,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GodotEntryKind {
    Folder,
    File,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotEntry {
    pub name: String,
    pub kind: GodotEntryKind,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTargetInspection {
    pub root: PathBuf,
    pub game_name: Option<String>,
    pub godot_version: Option<String>,
    pub tested: bool,
    pub checks: GodotTargetChecks,
    /// The first failed check.
    pub problem: Option<GodotTargetError>,
    pub delivery_folder: PathBuf,
    pub res_folder: String,
    pub delivered_files: usize,
    pub working_files: GodotWorkingFiles,
    pub inside: Option<String>,
    pub entries: Vec<GodotEntry>,
}

/// Folders before files, by name, without links and hidden entries.
fn list(root: &Path) -> Vec<GodotEntry> {
    let mut entries: Vec<_> = fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let kind = entry.file_type().ok()?;
            let kind = if kind.is_dir() {
                GodotEntryKind::Folder
            } else if kind.is_file() {
                GodotEntryKind::File
            } else {
                return None;
            };
            (!name.starts_with('.')).then_some(GodotEntry { name, kind })
        })
        .collect();
    entries.sort_by_cached_key(|entry| {
        (
            entry.kind == GodotEntryKind::File,
            entry.name.to_lowercase(),
        )
    });
    entries
}

fn project_inside(root: &Path, entries: &[GodotEntry]) -> Option<String> {
    entries
        .iter()
        .filter(|entry| entry.kind == GodotEntryKind::Folder)
        .find(|entry| root.join(&entry.name).join("project.godot").is_file())
        .map(|entry| entry.name.clone())
}

impl GodotExports {
    fn picked(&self, picked: &Path, folder: GodotFolder) -> Result<PathBuf, GodotTargetError> {
        self.ensure_open()?;
        match folder {
            GodotFolder::Inside => project_inside(picked, &list(picked))
                .map(|name| picked.join(name))
                .ok_or(GodotTargetError::NotGodotProject),
            GodotFolder::Picked | GodotFolder::Saved => Ok(picked.to_path_buf()),
        }
    }

    /// Checks a folder without saving anything. `picked` is the folder from
    /// the native dialog, which the saved target does without.
    pub fn inspect(
        &self,
        folder: GodotFolder,
        picked: Option<&Path>,
    ) -> Result<GodotTargetInspection, GodotTargetError> {
        self.ensure_open()?;
        let root = match (folder, picked) {
            (GodotFolder::Saved, _) => self.saved_root()?,
            (_, Some(picked)) => Some(self.picked(picked, folder)?),
            (_, None) => None,
        }
        .ok_or(GodotTargetError::GodotRootRequired)?;
        let inspection = self.inspect_root(&root);
        self.ensure_open()?;
        Ok(inspection)
    }

    fn inspect_root(&self, chosen: &Path) -> GodotTargetInspection {
        use GodotTargetCheck::{Fail, Unchecked};

        let found = chosen.canonicalize();
        let root = found.as_deref().unwrap_or(chosen).to_path_buf();
        let entries = list(&root);
        let file = found
            .map_err(root_error)
            .and_then(|root| ProjectFile::read(&root));
        let delivery_folder = CheckedTarget::find_delivery_folder(&root, self.folder());
        let fixed_folder = root.join(super::godot::DELIVERY_FOLDER);
        let named = file.as_ref().ok().and_then(ProjectFile::named_version);
        let mut inspection = GodotTargetInspection {
            game_name: file.as_ref().ok().and_then(ProjectFile::game_name),
            godot_version: named.map(|version| version.to_string()),
            tested: named.is_some_and(GodotVersion::tested),
            checks: GodotTargetChecks {
                project: Fail,
                access: Unchecked,
                folder: Unchecked,
                version: Unchecked,
            },
            problem: None,
            res_folder: res_path_in(&root, &fixed_folder),
            delivery_folder: fixed_folder,
            delivered_files: 0,
            working_files: if !self.folder().starts_with(&root) {
                GodotWorkingFiles::Outside
            } else if self.folder().join(super::godot::IGNORE_FILE).is_file() {
                GodotWorkingFiles::Excluded
            } else {
                GodotWorkingFiles::Exposed
            },
            inside: None,
            entries: Vec::new(),
            root,
        };
        match file {
            Err(problem) => {
                inspection.inside = project_inside(&inspection.root, &entries);
                inspection.problem = Some(problem);
            }
            Ok(file) => {
                let root = &inspection.root;
                let folder = if root.starts_with(self.folder()) {
                    Err(GodotTargetError::GodotRootInsideProject)
                } else {
                    delivery_folder
                };
                let version = file.godot_4_version();
                // Our own Project needs no probe to be refused.
                let access = match &folder {
                    Err(GodotTargetError::GodotRootInsideProject) => None,
                    folder => Some(CheckedTarget::probe_write(
                        root,
                        folder.as_deref().unwrap_or(root),
                    )),
                };
                let writable = !matches!(access, Some(Err(_)));
                inspection.checks = GodotTargetChecks {
                    project: true.into(),
                    access: access.map_or(Unchecked, |access| access.is_ok().into()),
                    folder: if writable {
                        folder.is_ok().into()
                    } else {
                        Unchecked
                    },
                    version: version.is_ok().into(),
                };
                inspection.problem = access
                    .and_then(Result::err)
                    .or(folder.as_ref().err().copied())
                    .or(version.err());
                if let Ok(folder) = folder {
                    inspection.delivered_files = self.delivered_files(root, &folder);
                }
            }
        }
        inspection.entries = entries;
        inspection.entries.truncate(LISTED_ENTRIES);
        inspection
    }

    /// How many files this Project delivered are at their path. Files that
    /// moved along with the Godot project count by their bytes.
    fn delivered_files(&self, root: &Path, folder: &Path) -> usize {
        let history = ExportHistory {
            project: Arc::clone(&self.project),
        };
        let pngs = history
            .access(|view| {
                view.receipts
                    .iter()
                    .map(|record| &record.receipt)
                    .filter(|receipt| receipt.res_path.is_some())
                    .filter_map(|receipt| {
                        let path = folder.join(receipt.path.file_name()?);
                        let here = path.is_file()
                            && (path == receipt.path
                                || fs::read(&path).is_ok_and(|bytes| {
                                    project_files::png_hash(&bytes) == receipt.revision.sha256
                                }));
                        here.then_some(path)
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        pngs.into_iter()
            .chain(self.delivered_pairs_in(root, folder))
            .collect::<HashSet<_>>()
            .len()
    }

    /// Saves the picked folder, or the Godot project found directly inside it.
    pub fn save_picked(
        &self,
        picked: &Path,
        folder: Option<GodotFolder>,
    ) -> Result<GodotTarget, GodotTargetError> {
        self.save_target(&self.picked(picked, folder.unwrap_or(GodotFolder::Picked))?)
    }
}
