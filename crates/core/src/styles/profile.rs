use crate::{
    generation::{ArtType, RevisionReference},
    projects::{Project, Projects},
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StyleProfile {
    pub id: Uuid,
    pub name: String,
    pub rules: String,
    pub art_type: ArtType,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette_id: Option<Uuid>,
    pub palette_lock: bool,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub reference: Option<RevisionReference>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveStyleProfileInput {
    pub project_id: Uuid,
    pub name: String,
    pub rules: String,
    pub art_type: ArtType,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette_id: Option<Uuid>,
    pub palette_lock: bool,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub reference_revision_id: Option<Uuid>,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GetStyleProfileInput {
    pub project_id: Uuid,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum StyleProfileError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("Enter a style profile name")]
    InvalidName,
    #[error("Choose a saved palette before enabling Palette Lock")]
    InvalidPalette,
    #[error("The selected approved Revision is unavailable")]
    InvalidReference,
    #[error("The Style Profile exceeds the generation record budget")]
    InputTooLarge,
    #[error("This project already has a Style Profile")]
    AlreadyExists,
    #[error("Could not save the Style Profile")]
    WriteFailed,
    #[error("Could not read the Style Profile")]
    ReadFailed,
}

fn active(projects: &Projects, project_id: Uuid) -> Result<&Project, StyleProfileError> {
    projects
        .current()
        .filter(|project| project.id == project_id)
        .ok_or(StyleProfileError::ProjectRequired)
}

impl StyleProfile {
    pub(crate) fn valid(&self) -> bool {
        !self.id.is_nil()
            && !self.name.trim().is_empty()
            && (!self.palette_lock || self.palette_id.is_some())
            && self.palette_id.is_none_or(|id| !id.is_nil())
            && self.reference.as_ref().is_none_or(|reference| {
                !reference.asset_id.is_nil()
                    && !reference.revision_id.is_nil()
                    && !reference.source_id.is_nil()
                    && reference.sha256.len() == 64
                    && reference
                        .sha256
                        .bytes()
                        .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
            })
    }
}

pub fn save_style_profile(
    projects: &Projects,
    input: SaveStyleProfileInput,
) -> Result<StyleProfile, StyleProfileError> {
    let result = (|| {
        let project = active(projects, input.project_id)?;
        if super::style_profile_for_project(project)?.is_some() {
            return Err(StyleProfileError::AlreadyExists);
        }
        if input.name.trim().is_empty() {
            return Err(StyleProfileError::InvalidName);
        }
        if input.palette_lock && input.palette_id.is_none() {
            return Err(StyleProfileError::InvalidPalette);
        }
        let palette = input
            .palette_id
            .map(|id| {
                super::palette_for_project(project, id)
                    .map_err(|_| StyleProfileError::ReadFailed)?
                    .ok_or(StyleProfileError::InvalidPalette)
            })
            .transpose()?;
        let reference = input
            .reference_revision_id
            .map(|id| {
                project_files::resolve_reference(project, id)
                    .map(|reference| reference.identity)
                    .map_err(|_| StyleProfileError::InvalidReference)
            })
            .transpose()?;
        let profile = StyleProfile {
            id: Uuid::new_v4(),
            name: input.name.trim().to_owned(),
            rules: input.rules,
            art_type: input.art_type,
            palette_id: input.palette_id,
            palette_lock: input.palette_lock,
            reference,
        };
        project_files::save_style_profile(&project.folder, &profile, palette.as_ref())?;
        tracing::info!(project_id = %project.id, style_profile_id = %profile.id, "Style Profile saved");
        Ok(profile)
    })();
    result.inspect_err(
        |error| tracing::warn!(project_id = %input.project_id, ?error, "Style Profile save failed"),
    )
}

pub fn get_style_profile(
    projects: &Projects,
    input: GetStyleProfileInput,
) -> Result<Option<StyleProfile>, StyleProfileError> {
    active(projects, input.project_id)
        .and_then(super::style_profile_for_project)
        .inspect_err(|error| tracing::warn!(project_id = %input.project_id, ?error, "Style Profile read failed"))
}
