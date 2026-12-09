//! Resolve art direction at admission, never during retry. The journal keeps
//! immutable effective input, while StartJob retains the idempotency key and
//! the caller's explicit selection.
use super::{JobError, StartJob};
use crate::{
    generation::RevisionReference,
    projects::Project,
    storage::project_files,
    styles::{self, Palette, StyleProfile},
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ArtDirection {
    pub profile: Option<StyleProfile>,
    pub palette: Option<Palette>,
    pub palette_lock: bool,
}

impl ArtDirection {
    pub(super) fn resolve(
        project: &Project,
        input: &StartJob,
    ) -> Result<(Option<Self>, Option<RevisionReference>), JobError> {
        let profile = input
            .style_profile_id
            .map(|id| {
                styles::style_profile_for_project(project)
                    .map_err(|_| JobError::InvalidRequest)?
                    .filter(|profile| profile.id == id)
                    .ok_or(JobError::InvalidRequest)
            })
            .transpose()?;
        if profile.as_ref().is_some_and(|profile| {
            input
                .settings
                .is_none_or(|settings| settings.art_type != profile.art_type)
                || (profile.reference.is_some() && input.reference_revision_id.is_some())
                || (profile.palette_id.is_some()
                    && (input.palette_id.is_some() || input.palette_lock))
        }) || (input.palette_lock && input.palette_id.is_none())
        {
            return Err(JobError::InvalidRequest);
        }
        let profile_reference = profile
            .as_ref()
            .and_then(|profile| profile.reference.as_ref());
        let reference = profile_reference
            .map(|reference| reference.revision_id)
            .or(input.reference_revision_id)
            .map(|id| {
                project_files::resolve_reference(project, id)
                    .map(|reference| reference.identity)
                    .map_err(|_| JobError::InvalidRequest)
            })
            .transpose()?;
        if profile_reference.is_some() && profile_reference != reference.as_ref() {
            return Err(JobError::InvalidRequest);
        }
        let palette_id = profile
            .as_ref()
            .and_then(|profile| profile.palette_id)
            .or(input.palette_id);
        let palette = palette_id
            .map(|id| {
                styles::palette_for_project(project, id)
                    .map_err(|_| JobError::InvalidRequest)?
                    .ok_or(JobError::InvalidRequest)
            })
            .transpose()?;
        let palette_lock = profile
            .as_ref()
            .filter(|profile| profile.palette_id.is_some())
            .map_or(input.palette_lock, |profile| profile.palette_lock);
        // Legacy and ordinary Off jobs remain identical to existing snapshots.
        let direction = (profile.is_some() || palette.is_some()).then_some(Self {
            profile,
            palette,
            palette_lock,
        });
        Ok((direction, reference))
    }

    pub(crate) fn locked_palette(&self) -> Option<&Palette> {
        self.palette.as_ref().filter(|_| self.palette_lock)
    }
}
