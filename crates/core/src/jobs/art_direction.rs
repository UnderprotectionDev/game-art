//! Resolve art direction at admission, never during retry. The journal keeps
//! immutable effective input, while StartJob retains the idempotency key and
//! the caller's explicit selection.
use super::{JobError, StartJob};
use crate::{
    animations,
    generation::RevisionReference,
    projects::Project,
    storage::project_files,
    styles::{self, Palette, StyleProfile},
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ArtDirection {
    pub profile: Option<StyleProfile>,
    pub palette: Option<Palette>,
    pub palette_lock: bool,
}

/// Pure interpretation of the request. Admission resolves these identities
/// against the open Project; recovery checks the saved snapshot without loading
/// today's Style Profile or Palette.
struct Selection<'a> {
    profile_reference: Option<&'a RevisionReference>,
    reference_id: Option<Uuid>,
    palette_id: Option<Uuid>,
    palette_lock: bool,
}

impl<'a> Selection<'a> {
    fn from_request(input: &StartJob, profile: Option<&'a StyleProfile>) -> Option<Self> {
        let explicit_reference = input.edit_revision_id.or(input.reference_revision_id);
        let reskin = input.is_reskin();
        // The edited Revision is the one picture of an edit, so a Style
        // Profile gives it only its rules and Palette.
        let edit = input.edit_revision_id.is_some();
        if input.edit_revision_id.is_some()
            && (input.reference_revision_id.is_some()
                || input.candidate_count != 1
                || input.settings.is_none())
        {
            return None;
        }
        if input.style_profile_id != profile.map(|profile| profile.id)
            || profile.is_some_and(|profile| {
                !profile.valid()
                    || input
                        .settings
                        .is_none_or(|settings| settings.art_type != profile.art_type)
                    || (!reskin
                        && !edit
                        && profile.reference.is_some()
                        && explicit_reference.is_some())
                    || (profile.palette_id.is_some()
                        && (input.palette_id.is_some() || input.palette_lock))
            })
            || (input.palette_lock && input.palette_id.is_none())
        {
            return None;
        }
        let profile_reference = profile
            .and_then(|profile| profile.reference.as_ref())
            .filter(|_| !reskin && !edit && !input.sends_guide() && input.references.is_none());
        Some(Self {
            profile_reference,
            reference_id: profile_reference
                .map(|reference| reference.revision_id)
                .or(explicit_reference),
            palette_id: profile
                .and_then(|profile| profile.palette_id)
                .or(input.palette_id),
            // Motion applies the palette when it prepares individual poses.
            palette_lock: !reskin
                && profile
                    .filter(|profile| profile.palette_id.is_some())
                    .map_or(input.palette_lock, |profile| profile.palette_lock),
        })
    }

    fn matches(
        &self,
        reference: Option<&RevisionReference>,
        palette: Option<&Palette>,
        palette_lock: bool,
    ) -> bool {
        self.reference_id == reference.map(|reference| reference.revision_id)
            && self
                .profile_reference
                .is_none_or(|expected| Some(expected) == reference)
            && self.palette_id == palette.map(|palette| palette.id)
            && self.palette_lock == palette_lock
            && (!palette_lock || palette.is_some())
            && palette.is_none_or(|palette| {
                !palette.id.is_nil()
                    && styles::validate_palette(&palette.name, &palette.colors).is_ok()
            })
    }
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
        let selection =
            Selection::from_request(input, profile.as_ref()).ok_or(JobError::InvalidRequest)?;
        let reference = selection
            .reference_id
            .map(|id| {
                project_files::resolve_reference(project, id)
                    .map_err(|_| JobError::InvalidRequest)
                    .and_then(|reference| {
                        if input.motion.is_some() {
                            let (width, height) = image::ImageReader::with_format(
                                std::io::Cursor::new(&reference.bytes),
                                image::ImageFormat::Png,
                            )
                            .into_dimensions()
                            .map_err(|_| JobError::ArtifactUnavailable)?;
                            let edge = width.max(height);
                            let expected = if (16..=128).contains(&edge) { edge } else { 64 };
                            if animations::Motion::cell(input.settings) != Some(expected) {
                                return Err(JobError::InvalidRequest);
                            }
                            if selection.palette_id.is_none() {
                                animations::colors_from_reference(&reference)?;
                            }
                        }
                        Ok(reference.identity)
                    })
            })
            .transpose()?;
        let palette = selection
            .palette_id
            .map(|id| {
                styles::palette_for_project(project, id)
                    .map_err(|_| JobError::InvalidRequest)?
                    .ok_or(JobError::InvalidRequest)
            })
            .transpose()?;
        let palette_lock = selection.palette_lock;
        if !selection.matches(reference.as_ref(), palette.as_ref(), palette_lock) {
            return Err(JobError::InvalidRequest);
        }
        // Legacy and ordinary Off jobs remain identical to existing snapshots.
        let direction = (profile.is_some() || palette.is_some()).then_some(Self {
            // Reference names belong to the picker, not the job inputs.
            profile: profile.map(|mut profile| {
                profile.reference_names.clear();
                profile
            }),
            palette,
            palette_lock,
        });
        Ok((direction, reference))
    }

    pub(super) fn matches_request(
        input: &StartJob,
        direction: Option<&Self>,
        reference: Option<&RevisionReference>,
    ) -> bool {
        let profile = direction.and_then(|direction| direction.profile.as_ref());
        let palette = direction.and_then(|direction| direction.palette.as_ref());
        let palette_lock = direction.is_some_and(|direction| direction.palette_lock);
        Selection::from_request(input, profile)
            .is_some_and(|selection| selection.matches(reference, palette, palette_lock))
    }

    pub(crate) fn locked_palette(&self) -> Option<&Palette> {
        self.palette.as_ref().filter(|_| self.palette_lock)
    }
}
