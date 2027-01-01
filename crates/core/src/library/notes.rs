//! User notes on saved results: the current Asset name and the Candidates
//! set aside after review. Neither changes a saved PNG or its record.
use super::{GalleryError, Library, OpenGallery};
use crate::{animations::clip_editor::Catalog, projects::OwnedProject};
use crate::{assets::valid_asset_name, projects::Projects, storage::project_files};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

/// The results that are set aside, in a stable order.
pub type SetAside = Vec<Uuid>;

const MAX_RESULTS: usize = 500;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RenameAssetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveSetAsideInput {
    pub project_id: Uuid,
    pub result_ids: Vec<Uuid>,
    pub set_aside: bool,
}

impl Library {
    pub fn rename_asset(
        &self,
        projects: &Projects,
        input: RenameAssetInput,
    ) -> Result<String, GalleryError> {
        self.prepare(projects, input.project_id)?
            .rename_asset(self, input.asset_id, &input.name)
    }

    pub fn set_aside(
        &self,
        projects: &Projects,
        project_id: Uuid,
    ) -> Result<SetAside, GalleryError> {
        self.prepare(projects, project_id)?.set_aside()
    }

    pub fn save_set_aside(
        &self,
        projects: &Projects,
        input: SaveSetAsideInput,
    ) -> Result<SetAside, GalleryError> {
        self.prepare(projects, input.project_id)?
            .save_set_aside(&input.result_ids, input.set_aside)
    }
}

impl OpenGallery {
    pub fn rename_asset(
        self,
        library: &Library,
        asset_id: Uuid,
        name: &str,
    ) -> Result<String, GalleryError> {
        let project_id = self.0.project.id;
        let result = valid_asset_name(Some(name))
            .map_err(|_| GalleryError::NameInvalid)
            .and_then(|name| {
                let clip = |owned: &OwnedProject| {
                    let _clips = owned
                        .clip_edits
                        .lock()
                        .map_err(|_| GalleryError::RecordInvalid)?;
                    let catalog = Catalog::read(&owned.project.folder)
                        .map_err(|_| GalleryError::RecordInvalid)?;
                    Ok(catalog.clips.iter().any(|clip| clip.asset_id == asset_id))
                };
                let failed = GalleryError::NoteWriteFailed;
                self.with_asset(library, asset_id, clip, failed, |owned| {
                    project_files::save_asset_name(owned, asset_id, &name)
                })?;
                Ok(name)
            });
        result.inspect_err(|error| {
            tracing::warn!(%project_id, %asset_id, ?error, "Asset rename failed");
        })
    }

    /// The Candidates the user set aside. They stay in the project folder and
    /// can still be opened, edited and approved.
    pub fn set_aside(self) -> Result<SetAside, GalleryError> {
        self.ensure_open()?;
        project_files::set_aside_results(&self.0.project.folder)
            .map_err(|_| GalleryError::RecordInvalid)
    }

    pub fn save_set_aside(
        self,
        results: &[Uuid],
        set_aside: bool,
    ) -> Result<SetAside, GalleryError> {
        let project_id = self.0.project.id;
        let saved = self.save_set_aside_inner(results, set_aside);
        saved.inspect_err(|error| {
            tracing::warn!(%project_id, set_aside, ?error, "Set aside save failed");
        })
    }

    fn save_set_aside_inner(
        &self,
        results: &[Uuid],
        set_aside: bool,
    ) -> Result<SetAside, GalleryError> {
        if results.is_empty() || results.len() > MAX_RESULTS {
            return Err(GalleryError::CandidateRequired);
        }
        let owned = &self.0;
        let _approval = owned
            .approval
            .lock()
            .map_err(|_| GalleryError::RecordInvalid)?;
        let _clips = owned
            .clip_edits
            .lock()
            .map_err(|_| GalleryError::RecordInvalid)?;
        if set_aside {
            let (records, _) = self.records_and_revisions(self.record_files()?)?;
            let mut candidates: HashSet<_> = records
                .records
                .iter()
                .filter(|record| record.approval.is_none())
                .map(|record| record.candidate.result.result_id)
                .collect();
            if !results.iter().all(|result| candidates.contains(result)) {
                let effects = project_files::all_vfx_result_ids(owned)
                    .map_err(|_| GalleryError::RecordInvalid)?;
                let folder = &owned.project.folder;
                let saved = project_files::read_vfx_candidates(folder)
                    .map_err(|_| GalleryError::RecordInvalid)?;
                let catalog = Catalog::read(folder).map_err(|_| GalleryError::RecordInvalid)?;
                let approved = catalog.approved_origins();
                let sources_of_approvals: HashSet<_> = saved
                    .iter()
                    .filter(|effect| approved.contains(&effect.result_id))
                    .map(|effect| effect.source_result_id)
                    .collect();
                candidates.extend(
                    effects
                        .into_iter()
                        .chain(saved.into_iter().map(|effect| effect.result_id))
                        .filter(|id| !approved.contains(id) && !sources_of_approvals.contains(id)),
                );
            }
            if !results.iter().all(|result| candidates.contains(result)) {
                return Err(GalleryError::CandidateRequired);
            }
        }
        self.ensure_open()?;
        project_files::save_set_aside(owned, results, set_aside).map_err(|error| {
            if owned.refused_by_close(error) {
                GalleryError::ProjectRequired
            } else {
                GalleryError::NoteWriteFailed
            }
        })?;
        project_files::set_aside_results(&owned.project.folder)
            .map_err(|_| GalleryError::NoteWriteFailed)
    }
}
