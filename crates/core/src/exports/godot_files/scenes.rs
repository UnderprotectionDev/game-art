//! Finds the text files of a Godot project that name a delivered
//! resource. Nothing there is written, and links are never followed.
use super::{GodotScenes, tres::header_uid};
use crate::storage::project_files::read_bounded;
use std::{
    fs,
    path::{Path, PathBuf},
};

const MAX_ENTRIES: usize = 20_000;
const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES: usize = 128 * 1024 * 1024;

/// The names of the scenes, in order.
pub(super) fn naming(root: &Path, project: &Path, needles: &[String]) -> GodotScenes {
    let needles: Vec<_> = needles.iter().map(|name| format!("\"{name}\"")).collect();
    let mut names = Vec::new();
    let complete = visit(root, project, &["tscn"], &[], |name, content| {
        let text = String::from_utf8_lossy(content);
        if needles.iter().any(|needle| text.contains(needle.as_str())) {
            names.push(name.to_owned());
        }
    });
    names.sort();
    GodotScenes { names, complete }
}

/// Whether a missing resource can be replaced without breaking a scene.
pub(super) fn has_no_references(root: &Path, project: &Path, paths: &[String]) -> bool {
    let needles: Vec<_> = paths.iter().map(|path| format!("\"{path}\"")).collect();
    let mut referenced = false;
    let complete = visit(
        root,
        project,
        &["tscn", "tres"],
        &["scn", "res"],
        |_, content| {
            let text = String::from_utf8_lossy(content);
            referenced |= needles.iter().any(|needle| text.contains(needle.as_str()));
        },
    );
    complete && !referenced
}

/// Whether no resource of the project has this identity. One that cannot be
/// read might.
pub(super) fn uid_is_free(root: &Path, project: &Path, uid: &str) -> bool {
    let mut free = true;
    let complete = visit(root, project, &["tres"], &[], |_, content| {
        free &= header_uid(content).as_deref() != Some(uid);
    });
    free && complete
}

/// Reads every file with this extension. A project over the limits is searched
/// only that far, and what cannot be read leaves the search incomplete, which
/// is what this returns.
fn visit(
    root: &Path,
    project: &Path,
    readable: &[&str],
    opaque: &[&str],
    mut found: impl FnMut(&str, &[u8]),
) -> bool {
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
                continue;
            }
            let has_extension = |extensions: &[&str]| {
                path.extension()
                    .is_some_and(|own| extensions.iter().any(|ext| own.eq_ignore_ascii_case(ext)))
            };
            if has_extension(opaque) || kind.is_symlink() && has_extension(readable) {
                complete = false;
            } else if kind.is_file() && has_extension(readable) {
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
