use crate::{
    projects::{Project, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Palette {
    pub id: Uuid,
    pub name: String,
    pub colors: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavePaletteInput {
    pub project_id: Uuid,
    pub name: String,
    pub colors: Vec<String>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListPalettesInput {
    pub project_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaletteError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Enter a palette name")]
    InvalidName,
    #[error("Enter distinct RGB hex colors")]
    InvalidColors,
    #[error("Could not save the palette")]
    WriteFailed,
    #[error("Could not read saved palettes")]
    ReadFailed,
}

pub(crate) fn validate_palette(name: &str, colors: &[String]) -> Result<(), PaletteError> {
    if name.trim().is_empty() {
        return Err(PaletteError::InvalidName);
    }
    let mut unique = HashSet::new();
    if colors.is_empty()
        || colors.iter().any(|color| {
            color.len() != 7
                || !color.starts_with('#')
                || !color.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
                || !unique.insert(color.to_ascii_lowercase())
        })
    {
        return Err(PaletteError::InvalidColors);
    }
    Ok(())
}

fn active(projects: &Projects, project_id: Uuid) -> Result<&Project, PaletteError> {
    projects
        .current()
        .filter(|project| project.id == project_id)
        .ok_or(PaletteError::ProjectRequired)
}

pub fn save_palette(projects: &Projects, input: SavePaletteInput) -> Result<Palette, PaletteError> {
    let result = (|| {
        let project = active(projects, input.project_id)?;
        validate_palette(&input.name, &input.colors)?;
        let palette = Palette {
            id: Uuid::new_v4(),
            name: input.name.trim().to_owned(),
            colors: input.colors,
        };
        project_files::save_palette(&project.folder, &palette)?;
        tracing::info!(project_id = %project.id, palette_id = %palette.id, "Palette saved");
        Ok(palette)
    })();
    result.inspect_err(
        |error| tracing::warn!(project_id = %input.project_id, ?error, "Palette save failed"),
    )
}

pub fn list_palettes(
    projects: &Projects,
    input: ListPalettesInput,
) -> Result<Vec<Palette>, PaletteError> {
    active(projects, input.project_id)
        .and_then(|project| project_files::list_palettes(&project.folder))
        .inspect_err(
            |error| tracing::warn!(project_id = %input.project_id, ?error, "Palette list failed"),
        )
}

/// Read the immutable saved Palette selected by the editing operation.
pub(crate) fn palette_for_project(
    project: &Project,
    id: Uuid,
) -> Result<Option<Palette>, PaletteError> {
    Ok(project_files::list_palettes(&project.folder)?
        .into_iter()
        .find(|palette| palette.id == id))
}

mod profile;
pub use profile::{
    GetStyleProfileInput, SaveStyleProfileInput, StyleProfile, StyleProfileError,
    get_style_profile, save_style_profile,
};

/// Read the singleton saved profile without modifying or applying its contents.
pub(crate) fn style_profile_for_project(
    project: &Project,
) -> Result<Option<StyleProfile>, StyleProfileError> {
    project_files::get_style_profile(&project.folder)
}
