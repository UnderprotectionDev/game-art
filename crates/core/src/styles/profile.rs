use super::{ProjectStyles, prepare_styles};
use crate::{
    generation::{ArtType, RevisionReference},
    projects::Projects,
    storage::project_files,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use uuid::Uuid;

const STYLE_PROFILE_RULES_LIMIT: usize = 2000;
const REFERENCE_NAME_LIMIT: usize = 80;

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
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub reference_names: BTreeMap<Uuid, String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveStyleProfileInput {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub editing_id: Option<Uuid>,
    pub project_id: Uuid,
    pub name: String,
    pub rules: String,
    pub art_type: ArtType,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub palette_id: Option<Uuid>,
    pub palette_lock: bool,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub reference_revision_id: Option<Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference_names: Option<BTreeMap<Uuid, String>>,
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
    #[error("Reference names must name approved Revisions and stay within the name limit")]
    InvalidReferenceName,
    #[error("The Style Profile rules exceed the character limit")]
    RulesTooLong,
    #[error("The Style Profile exceeds the generation record budget")]
    InputTooLarge,
    #[error("This project already has a Style Profile")]
    AlreadyExists,
    #[error("The selected Style Profile no longer exists")]
    RecordNotFound,
    #[error("Could not save the Style Profile")]
    WriteFailed,
    #[error("Could not read the Style Profile")]
    ReadFailed,
}

impl StyleProfile {
    pub(crate) fn valid(&self) -> bool {
        !self.id.is_nil()
            && !self.name.trim().is_empty()
            && (!self.palette_lock || self.palette_id.is_some())
            && self.palette_id.is_none_or(|id| !id.is_nil())
            && self.reference_names.iter().all(|(id, name)| {
                !id.is_nil()
                    && !name.trim().is_empty()
                    && name.encode_utf16().count() <= REFERENCE_NAME_LIMIT
            })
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
    prepare_styles(projects).save_style_profile(input)
}

pub fn get_style_profile(
    projects: &Projects,
    input: GetStyleProfileInput,
) -> Result<Option<StyleProfile>, StyleProfileError> {
    prepare_styles(projects).get_style_profile(input)
}

impl ProjectStyles {
    pub fn save_style_profile(
        &self,
        input: SaveStyleProfileInput,
    ) -> Result<StyleProfile, StyleProfileError> {
        let result = (|| {
            let owned = self
                .active(input.project_id)
                .ok_or(StyleProfileError::ProjectRequired)?;
            let _write = owned
                .style_writes
                .lock()
                .map_err(|_| StyleProfileError::WriteFailed)?;
            if owned.cancellation.is_cancelled() {
                return Err(StyleProfileError::ProjectRequired);
            }
            let project = &owned.project;
            let current = super::style_profile_for_project(project)?;
            let id = match (input.editing_id, current.as_ref()) {
                (Some(id), Some(profile)) if profile.id == id => id,
                (Some(_), _) => return Err(StyleProfileError::RecordNotFound),
                (None, Some(_)) => return Err(StyleProfileError::AlreadyExists),
                (None, None) => Uuid::new_v4(),
            };
            if input.name.trim().is_empty() {
                return Err(StyleProfileError::InvalidName);
            }
            // Existing profiles can retain rules saved before the limit was introduced.
            if current
                .as_ref()
                .is_none_or(|profile| profile.rules != input.rules)
                && input
                    .rules
                    .encode_utf16()
                    .take(STYLE_PROFILE_RULES_LIMIT + 1)
                    .count()
                    > STYLE_PROFILE_RULES_LIMIT
            {
                return Err(StyleProfileError::RulesTooLong);
            }
            if input.palette_lock && input.palette_id.is_none() {
                return Err(StyleProfileError::InvalidPalette);
            }
            let palette = input
                .palette_id
                .map(|id| {
                    super::palette_for_project(project, id)
                        .map_err(|_| StyleProfileError::InvalidPalette)?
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
            let reference_names = match input.reference_names {
                Some(names) => names
                    .into_iter()
                    .map(|(id, name)| {
                        let name = name.trim();
                        let already_named = current
                            .as_ref()
                            .and_then(|profile| profile.reference_names.get(&id))
                            .is_some_and(|existing| existing == name);
                        if name.is_empty() || name.encode_utf16().count() > REFERENCE_NAME_LIMIT {
                            return Err(StyleProfileError::InvalidReferenceName);
                        }
                        if !already_named
                            && !reference
                                .as_ref()
                                .is_some_and(|reference| reference.revision_id == id)
                            && project_files::resolve_reference(project, id).is_err()
                        {
                            return Err(StyleProfileError::InvalidReferenceName);
                        }
                        Ok((id, name.to_owned()))
                    })
                    .collect::<Result<_, _>>()?,
                None => current
                    .map(|profile| profile.reference_names)
                    .unwrap_or_default(),
            };
            let profile = StyleProfile {
                id,
                name: input.name.trim().to_owned(),
                rules: input.rules,
                art_type: input.art_type,
                palette_id: input.palette_id,
                palette_lock: input.palette_lock,
                reference,
                reference_names,
            };
            project_files::save_style_profile(
                owned,
                &profile,
                palette.as_ref(),
                input.editing_id.is_some(),
            )?;
            tracing::info!(project_id = %project.id, style_profile_id = %profile.id, "Style Profile saved");
            Ok(profile)
        })();
        result.inspect_err(|error| {
            tracing::warn!(project_id = %input.project_id, ?error, "Style Profile save failed");
        })
    }

    pub fn get_style_profile(
        &self,
        input: GetStyleProfileInput,
    ) -> Result<Option<StyleProfile>, StyleProfileError> {
        let result = (|| {
            let project = self
                .active(input.project_id)
                .ok_or(StyleProfileError::ProjectRequired)?;
            let result = super::style_profile_for_project(&project.project);
            if project.cancellation.is_cancelled() {
                return Err(StyleProfileError::ProjectRequired);
            }
            result
        })();
        result.inspect_err(|error| tracing::warn!(project_id = %input.project_id, ?error, "Style Profile read failed"))
    }
}
