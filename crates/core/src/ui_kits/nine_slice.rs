mod pixels;

use self::pixels::Pixels;
use crate::{
    generation::RevisionReference,
    projects::{OwnedProject, ProjectError, Projects},
    storage::project_files,
};
use serde::{Deserialize, Deserializer, Serialize, de};
use std::{collections::HashSet, path::Path, sync::Arc};
use uuid::Uuid;

const MAX_SIZE: u32 = 4096;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum NineSliceFill {
    Stretch,
    Tile,
    TileFit,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum NineSliceCentre {
    Draw,
    Empty,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSliceSettings {
    #[serde(deserialize_with = "margin")]
    pub left: u32,
    #[serde(deserialize_with = "margin")]
    pub top: u32,
    #[serde(deserialize_with = "margin")]
    pub right: u32,
    #[serde(deserialize_with = "margin")]
    pub bottom: u32,
    pub across: NineSliceFill,
    pub down: NineSliceFill,
    pub centre: NineSliceCentre,
}

fn margin<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u32, D::Error> {
    let value = u32::deserialize(deserializer)?;
    if value > MAX_SIZE {
        return Err(de::Error::custom("margin exceeds the size limit"));
    }
    Ok(value)
}

fn size<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u32, D::Error> {
    let value = margin(deserializer)?;
    if value == 0 {
        return Err(de::Error::custom("drawing dimension must be positive"));
    }
    Ok(value)
}

impl NineSliceSettings {
    fn margins_within_limit(self) -> bool {
        [self.left, self.top, self.right, self.bottom]
            .into_iter()
            .all(|value| value <= MAX_SIZE)
    }

    pub(crate) fn fits_source(self, width: u32, height: u32) -> bool {
        self.margins_within_limit()
            && self.left + self.right < width
            && self.top + self.bottom < height
    }

    fn fits_pictures(self, revisions: &[Revision]) -> bool {
        revisions
            .iter()
            .all(|revision| self.fits_source(revision.picture.width, revision.picture.height))
    }
}

fn valid_revisions(revisions: &[Uuid]) -> bool {
    (1..=3).contains(&revisions.len())
        && revisions
            .iter()
            .enumerate()
            .all(|(index, id)| !revisions[..index].contains(id))
}

fn revision_ids<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<Uuid>, D::Error> {
    let ids = Vec::<Uuid>::deserialize(deserializer)?;
    if !valid_revisions(&ids) {
        return Err(de::Error::custom("name one to three distinct Revisions"));
    }
    Ok(ids)
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSliceMarginsInput {
    pub project_id: Uuid,
    #[serde(deserialize_with = "revision_ids")]
    pub revision_ids: Vec<Uuid>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveNineSliceInput {
    pub project_id: Uuid,
    #[serde(deserialize_with = "revision_ids")]
    pub revision_ids: Vec<Uuid>,
    pub settings: NineSliceSettings,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DrawNineSliceInput {
    pub project_id: Uuid,
    pub revision_id: Uuid,
    pub settings: NineSliceSettings,
    #[serde(deserialize_with = "size")]
    pub width: u32,
    #[serde(deserialize_with = "size")]
    pub height: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSlicePicture {
    pub revision_id: Uuid,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSliceProposal {
    pub settings: NineSliceSettings,
    pub from_revision_id: Option<Uuid>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSliceMargins {
    pub pictures: Vec<NineSlicePicture>,
    pub saved: Option<NineSliceSettings>,
    pub proposal: NineSliceProposal,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NineSliceDrawing {
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NineSliceError {
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The approved PNG is unavailable")]
    RevisionUnavailable,
    #[error("The margins do not fit this size")]
    MarginsDoNotFit,
    #[error("Could not write the margins")]
    WriteFailed,
    #[error("Could not process the picture")]
    DrawFailed,
    #[error("Could not read the saved margins")]
    ReadFailed,
}

struct Revision {
    picture: NineSlicePicture,
    parent: Option<RevisionReference>,
    saved: Option<NineSliceSettings>,
}

pub struct ProjectNineSlice(Arc<OwnedProject>);

pub(crate) fn read_saved_nine_slice(
    folder: &Path,
    revision_id: Uuid,
) -> Result<Option<NineSliceSettings>, NineSliceError> {
    project_files::read_nine_slice(folder, revision_id).map_err(|error| {
        tracing::warn!(%revision_id, kind = ?error.kind(), "Nine-slice note unavailable");
        NineSliceError::ReadFailed
    })
}

pub fn prepare_nine_slice(
    projects: &Projects,
    project_id: Uuid,
) -> Result<ProjectNineSlice, NineSliceError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(ProjectNineSlice)
        .ok_or(NineSliceError::ProjectRequired)
}

impl ProjectNineSlice {
    fn run<T>(
        &self,
        project_id: Uuid,
        operation: &'static str,
        work: impl FnOnce() -> Result<T, NineSliceError>,
    ) -> Result<T, NineSliceError> {
        let open = || self.0.project.id == project_id && !self.0.cancellation.is_cancelled();
        let result = if open() {
            work()
        } else {
            Err(NineSliceError::ProjectRequired)
        };
        let result = if open() {
            result
        } else {
            Err(NineSliceError::ProjectRequired)
        };
        if let Err(error) = &result {
            tracing::warn!(%project_id, operation, ?error, "Nine-slice operation failed");
        }
        result
    }

    fn load(&self, id: Uuid) -> Result<(Revision, Vec<u8>), NineSliceError> {
        let verified =
            project_files::resolve_revision_png(&self.0.project, id, &self.0.cancellation)
                .map_err(|_| NineSliceError::RevisionUnavailable)?;
        Ok((
            Revision {
                picture: NineSlicePicture {
                    revision_id: id,
                    width: verified.width,
                    height: verified.height,
                },
                parent: verified.parent,
                saved: None,
            },
            verified.reference.bytes,
        ))
    }

    fn revisions(&self, ids: &[Uuid]) -> Result<(Vec<Revision>, Vec<u8>), NineSliceError> {
        if !valid_revisions(ids) {
            return Err(NineSliceError::RevisionUnavailable);
        }
        let mut revisions = Vec::with_capacity(ids.len());
        let mut first_png = Vec::new();
        for &id in ids {
            let (mut revision, png) = self.load(id)?;
            revision.saved = read_saved_nine_slice(&self.0.project.folder, id)?;
            if revisions.is_empty() {
                first_png = png;
            }
            revisions.push(revision);
        }
        Ok((revisions, first_png))
    }

    fn proposal(
        &self,
        revisions: &[Revision],
        first_png: &[u8],
    ) -> Result<NineSliceProposal, NineSliceError> {
        for revision in revisions {
            if let Some(settings) = revision
                .saved
                .filter(|settings| settings.fits_pictures(revisions))
            {
                return Ok(NineSliceProposal {
                    settings,
                    from_revision_id: Some(revision.picture.revision_id),
                });
            }
        }
        for revision in revisions {
            let mut seen = HashSet::new();
            let mut parent = revision.parent.clone();
            while let Some(previous) = parent {
                let id = previous.revision_id;
                if !seen.insert(id) {
                    return Err(NineSliceError::RevisionUnavailable);
                }
                parent = project_files::previous_revision(
                    &self.0.project,
                    &previous,
                    &self.0.cancellation,
                )
                .map_err(|_| NineSliceError::RevisionUnavailable)?;
                if let Some(settings) = read_saved_nine_slice(&self.0.project.folder, id)?
                    .filter(|settings| settings.fits_pictures(revisions))
                {
                    return Ok(NineSliceProposal {
                        settings,
                        from_revision_id: Some(id),
                    });
                }
            }
        }
        let pixels = Pixels::decode(first_png)?;
        let max_x = revisions
            .iter()
            .map(|revision| (revision.picture.width - 1) / 2)
            .min()
            .unwrap();
        let max_y = revisions
            .iter()
            .map(|revision| (revision.picture.height - 1) / 2)
            .min()
            .unwrap();
        let settings = pixels.guess(max_x.min(MAX_SIZE), max_y.min(MAX_SIZE));
        Ok(NineSliceProposal {
            settings,
            from_revision_id: None,
        })
    }

    pub fn margins(
        &self,
        input: NineSliceMarginsInput,
    ) -> Result<NineSliceMargins, NineSliceError> {
        self.run(input.project_id, "margins", || {
            let _guard = self
                .0
                .approval
                .lock()
                .map_err(|_| NineSliceError::ReadFailed)?;
            let (revisions, png) = self.revisions(&input.revision_ids)?;
            let saved = revisions[0].saved.filter(|first| {
                revisions
                    .iter()
                    .all(|revision| revision.saved.as_ref() == Some(first))
            });
            let proposal = self.proposal(&revisions, &png)?;
            Ok(NineSliceMargins {
                pictures: revisions
                    .into_iter()
                    .map(|revision| revision.picture)
                    .collect(),
                saved,
                proposal,
            })
        })
    }

    pub fn save(&self, input: SaveNineSliceInput) -> Result<NineSliceMargins, NineSliceError> {
        self.run(input.project_id, "saveMargins", || {
            let _guard = self.0.approval.lock().map_err(|_| NineSliceError::WriteFailed)?;
            let (revisions, _) = self.revisions(&input.revision_ids)?;
            let settings = input.settings;
            if !settings.fits_pictures(&revisions) {
                return Err(NineSliceError::MarginsDoNotFit);
            }
            let changed = revisions.iter().filter(|revision| revision.saved != Some(settings))
                .map(|revision| revision.picture.revision_id);
            if changed.clone().next().is_some() {
                project_files::save_nine_slice(&self.0, changed, settings).map_err(|error| match error {
                    ProjectError::RecordInvalid => NineSliceError::ProjectRequired,
                    _ => NineSliceError::WriteFailed,
                })?;
                tracing::info!(project_id = %input.project_id, revision_ids = ?input.revision_ids, "Nine-slice margins saved");
            }
            Ok(NineSliceMargins {
                pictures: revisions.into_iter().map(|revision| revision.picture).collect(),
                saved: Some(settings),
                proposal: NineSliceProposal { settings, from_revision_id: Some(input.revision_ids[0]) },
            })
        })
    }

    pub fn draw(
        &self,
        input: DrawNineSliceInput,
    ) -> Result<(NineSliceDrawing, Vec<u8>), NineSliceError> {
        self.run(input.project_id, "drawNineSlice", || {
            let (revision, png) = self.load(input.revision_id)?;
            let settings = input.settings;
            if !settings.fits_source(revision.picture.width, revision.picture.height)
                || !(1..=MAX_SIZE).contains(&input.width)
                || !(1..=MAX_SIZE).contains(&input.height)
                || input.width < settings.left + settings.right
                || input.height < settings.top + settings.bottom
            {
                return Err(NineSliceError::MarginsDoNotFit);
            }
            let pixels = Pixels::decode(&png)?;
            let drawn = pixels.draw(input.width, input.height, settings, &self.0.cancellation)?;
            Ok((
                NineSliceDrawing {
                    width: input.width,
                    height: input.height,
                },
                drawn,
            ))
        })
    }
}
