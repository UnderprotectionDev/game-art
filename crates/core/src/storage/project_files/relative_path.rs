use serde::{Deserialize, Deserializer, Serializer, de, ser};
use std::path::{Component, Path, PathBuf};

const INVALID_PATH: &str = "invalid project-relative path";

fn portable_component(component: Component<'_>) -> Option<&str> {
    let Component::Normal(name) = component else {
        return None;
    };
    let name = name.to_str()?;
    let has_drive_prefix =
        matches!(name.as_bytes(), [drive, b':', ..] if drive.is_ascii_alphabetic());
    (!name.contains('\\') && !has_drive_prefix).then_some(name)
}

pub(super) fn is_valid(path: &Path) -> bool {
    !path.as_os_str().is_empty()
        && path
            .components()
            .all(|component| portable_component(component).is_some())
}

pub(crate) fn serialize<S: Serializer>(path: &Path, serializer: S) -> Result<S::Ok, S::Error> {
    let parts = path
        .components()
        .map(portable_component)
        .collect::<Option<Vec<_>>>()
        .filter(|parts| !parts.is_empty())
        .ok_or_else(|| ser::Error::custom(INVALID_PATH))?;
    serializer.serialize_str(&parts.join("/"))
}

pub(crate) fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<PathBuf, D::Error> {
    let stored = String::deserialize(deserializer)?;
    if stored.contains('\\') || !is_valid(Path::new(&stored)) {
        return Err(de::Error::custom(INVALID_PATH));
    }
    Ok(stored
        .split('/')
        .filter(|part| !matches!(*part, "" | "."))
        .collect())
}
