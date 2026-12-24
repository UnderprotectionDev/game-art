use crate::{
    ActionId,
    projects::{OwnedProject, Project, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, path::PathBuf, sync::Arc};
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
pub struct PaletteList {
    pub palettes: Vec<Palette>,
    pub damaged: Vec<DamagedPalette>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DamagedPalette {
    pub palette_id: Uuid,
    pub record_path: PathBuf,
    pub reason: PaletteDamageReason,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PaletteDamageReason {
    InvalidRecord,
    UnsupportedVersion,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavePaletteInput {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub editing_id: Option<Uuid>,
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
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Enter a palette name")]
    InvalidName,
    #[error("Enter distinct RGB hex colors")]
    InvalidColors,
    #[error("The selected palette no longer exists")]
    RecordNotFound,
    #[error("The Style Profile using this palette would exceed the generation record budget")]
    InputTooLarge,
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

pub struct ProjectStyles {
    project: Option<Arc<OwnedProject>>,
}

pub fn prepare_styles(projects: &Projects) -> ProjectStyles {
    ProjectStyles {
        project: projects.lease(),
    }
}

impl ProjectStyles {
    fn active(&self, project_id: Uuid) -> Option<&OwnedProject> {
        self.project.as_deref().filter(|project| {
            project.project.id == project_id && !project.cancellation.is_cancelled()
        })
    }

    pub fn save_palette(
        &self,
        input: SavePaletteInput,
        action_id: ActionId,
    ) -> Result<Palette, PaletteError> {
        let result = (|| {
            let owned = self
                .active(input.project_id)
                .ok_or(PaletteError::ProjectRequired)?;
            let _write = owned
                .style_writes
                .lock()
                .map_err(|_| PaletteError::WriteFailed)?;
            if owned.cancellation.is_cancelled() {
                return Err(PaletteError::ProjectRequired);
            }
            let project = &owned.project;
            validate_palette(&input.name, &input.colors)?;
            let id = match input.editing_id {
                Some(id) if palette_for_project(project, id)?.is_some() => id,
                Some(_) => return Err(PaletteError::RecordNotFound),
                None => action_id.get(),
            };
            let palette = Palette {
                id,
                name: input.name.trim().to_owned(),
                colors: input.colors,
            };
            if input.editing_id.is_some()
                && let Some(profile) =
                    style_profile_for_project(project).map_err(|_| PaletteError::ReadFailed)?
                && profile.palette_id == Some(id)
            {
                project_files::validate_profile_budget(&profile, Some(&palette)).map_err(
                    |error| match error {
                        StyleProfileError::InputTooLarge => PaletteError::InputTooLarge,
                        _ => PaletteError::WriteFailed,
                    },
                )?;
            }
            let palette = project_files::save_palette(owned, &palette, input.editing_id.is_some())?;
            tracing::info!(project_id = %project.id, palette_id = %palette.id, "Palette saved");
            Ok(palette)
        })();
        result.inspect_err(
            |error| tracing::warn!(project_id = %input.project_id, ?error, "Palette save failed"),
        )
    }

    pub fn list_palettes(&self, input: ListPalettesInput) -> Result<PaletteList, PaletteError> {
        let result = (|| {
            let project = self
                .active(input.project_id)
                .ok_or(PaletteError::ProjectRequired)?;
            let result = project_files::list_palettes(&project.project.folder);
            if project.cancellation.is_cancelled() {
                return Err(PaletteError::ProjectRequired);
            }
            result
        })();
        result.inspect_err(
            |error| tracing::warn!(project_id = %input.project_id, ?error, "Palette list failed"),
        )
    }
}

pub fn save_palette(projects: &Projects, input: SavePaletteInput) -> Result<Palette, PaletteError> {
    save_palette_with_action(projects, input, ActionId::new())
}

pub fn save_palette_with_action(
    projects: &Projects,
    input: SavePaletteInput,
    action_id: ActionId,
) -> Result<Palette, PaletteError> {
    prepare_styles(projects).save_palette(input, action_id)
}

pub fn list_palettes(
    projects: &Projects,
    input: ListPalettesInput,
) -> Result<PaletteList, PaletteError> {
    prepare_styles(projects).list_palettes(input)
}

/// Read the saved Palette selected by the editing operation.
pub(crate) fn palette_for_project(
    project: &Project,
    id: Uuid,
) -> Result<Option<Palette>, PaletteError> {
    project_files::get_palette(&project.folder, id)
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
