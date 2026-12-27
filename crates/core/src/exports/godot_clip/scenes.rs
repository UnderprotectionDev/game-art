//! Finds the text scenes that name a delivered `SpriteFrames`. Nothing in the
//! Godot project is written, and links are never followed.
use super::GodotClipScenes;
use crate::storage::project_files::read_bounded;
use std::{
    fs,
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 20_000;
const MAX_SCENE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES: usize = 128 * 1024 * 1024;

/// The names of the scenes, in order. A project over the limits is searched
/// only that far, and what cannot be read leaves the search incomplete.
pub(super) fn naming(root: &Path, project: &Path, needles: &[String]) -> GodotClipScenes {
    let needles: Vec<_> = needles.iter().map(|name| format!("\"{name}\"")).collect();
    let mut scenes = GodotClipScenes {
        names: Vec::new(),
        complete: true,
    };
    let (mut entries, mut bytes) = (0, 0);
    let mut folders: Vec<PathBuf> = vec![root.to_path_buf()];
    'search: while let Some(folder) = folders.pop() {
        let Ok(listing) = fs::read_dir(&folder) else {
            scenes.complete = false;
            continue;
        };
        for entry in listing.flatten() {
            entries += 1;
            if entries > MAX_ENTRIES || bytes > MAX_TOTAL_BYTES {
                tracing::warn!("Godot scene search stopped at its limit");
                scenes.complete = false;
                break 'search;
            }
            let (path, name) = (entry.path(), entry.file_name());
            let (Some(name), Ok(kind)) = (name.to_str(), entry.file_type()) else {
                continue;
            };
            if name.starts_with('.') {
                continue;
            }
            if kind.is_dir() {
                if path != project {
                    folders.push(path);
                }
            } else if kind.is_file()
                && path
                    .extension()
                    .is_some_and(|extension| extension.eq_ignore_ascii_case("tscn"))
            {
                let Ok(content) = read_bounded(&path, MAX_SCENE_BYTES) else {
                    scenes.complete = false;
                    continue;
                };
                bytes += content.len();
                let text = String::from_utf8_lossy(&content);
                if needles.iter().any(|needle| text.contains(needle.as_str())) {
                    scenes.names.push(name.to_owned());
                }
            }
        }
    }
    scenes.names.sort();
    scenes
}
