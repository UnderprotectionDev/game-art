//! Finds the text files of a Godot project that name a delivered
//! `SpriteFrames`. Nothing there is written, and links are never followed.
use super::{GodotClipScenes, sprite_frames::header_uid};
use crate::storage::project_files::read_bounded;
use std::{
    fs,
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 20_000;
const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES: usize = 128 * 1024 * 1024;

/// The names of the scenes, in order.
pub(super) fn naming(root: &Path, project: &Path, needles: &[String]) -> GodotClipScenes {
    let needles: Vec<_> = needles.iter().map(|name| format!("\"{name}\"")).collect();
    let mut names = Vec::new();
    let complete = visit(root, project, "tscn", |name, content| {
        let text = String::from_utf8_lossy(content);
        if needles.iter().any(|needle| text.contains(needle.as_str())) {
            names.push(name.to_owned());
        }
    });
    names.sort();
    GodotClipScenes { names, complete }
}

/// Whether no resource of the project has this identity. One that cannot be
/// read might.
pub(super) fn uid_is_free(root: &Path, project: &Path, uid: &str) -> bool {
    let mut free = true;
    let complete = visit(root, project, "tres", |_, content| {
        free &= header_uid(content).as_deref() != Some(uid);
    });
    free && complete
}

/// Reads every file with this extension. A project over the limits is searched
/// only that far, and what cannot be read leaves the search incomplete, which
/// is what this returns.
fn visit(root: &Path, project: &Path, extension: &str, mut found: impl FnMut(&str, &[u8])) -> bool {
    let mut complete = true;
    let (mut entries, mut bytes) = (0, 0);
    let mut folders: Vec<PathBuf> = vec![root.to_path_buf()];
    'search: while let Some(folder) = folders.pop() {
        let Ok(listing) = fs::read_dir(&folder) else {
            complete = false;
            continue;
        };
        for entry in listing {
            entries += 1;
            if entries > MAX_ENTRIES || bytes > MAX_TOTAL_BYTES {
                tracing::warn!("Godot project search stopped at its limit");
                complete = false;
                break 'search;
            }
            let Ok((entry, kind)) = entry.and_then(|entry| {
                let kind = entry.file_type()?;
                Ok((entry, kind))
            }) else {
                complete = false;
                continue;
            };
            let (path, name) = (entry.path(), entry.file_name());
            let name = name.to_string_lossy();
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
                    .is_some_and(|own| own.eq_ignore_ascii_case(extension))
            {
                let Ok(content) = read_bounded(&path, MAX_FILE_BYTES) else {
                    complete = false;
                    continue;
                };
                bytes += content.len();
                found(&name, &content);
            }
        }
    }
    complete
}
