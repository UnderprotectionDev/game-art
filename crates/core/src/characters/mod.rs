use crate::{
    assets::ProjectAssetsInput,
    library::{GalleryError, OpenGallery},
    projects::{GenerationRecordEntry, Projects},
    storage::project_files::characters as files,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub(crate) const MAX_LINKS: usize = 64;
const MAX_NOTE_LENGTH: usize = 48;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CharacterLinkKind {
    View,
    Pose,
    Portrait,
    Equipment,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterLink {
    pub asset_id: Uuid,
    pub kind: CharacterLinkKind,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_note"
    )]
    pub note: Option<String>,
}

fn deserialize_note<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    String::deserialize(deserializer).map(Some)
}

pub(crate) fn normalize_note(note: &str) -> Result<&str, CharacterError> {
    let note = note.trim();
    if note.is_empty()
        || note.encode_utf16().count() > MAX_NOTE_LENGTH
        || note.chars().any(char::is_control)
    {
        return Err(CharacterError::LinkInvalid);
    }
    Ok(note)
}

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterCard {
    pub asset_id: Uuid,
    pub links: Vec<CharacterLink>,
    pub animation_source_asset_ids: Vec<Uuid>,
}

impl CharacterCard {
    pub(crate) fn from_links(asset_id: Uuid, links: Vec<CharacterLink>) -> Self {
        let animation_source_asset_ids = std::iter::once(asset_id)
            .chain(links.iter().filter_map(|link| {
                matches!(link.kind, CharacterLinkKind::View | CharacterLinkKind::Pose)
                    .then_some(link.asset_id)
            }))
            .collect();
        Self {
            asset_id,
            links,
            animation_source_asset_ids,
        }
    }
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CharacterCards {
    pub cards: Vec<CharacterCard>,
    pub damaged: Vec<Uuid>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LinkCharacterAssetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub link: CharacterLink,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UnlinkCharacterAssetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub linked_asset_id: Uuid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CharacterError {
    #[error("Open the project")]
    ProjectRequired,
    #[error("Could not validate saved records")]
    RecordInvalid,
    #[error("Choose an approved Asset")]
    AssetRequired,
    #[error("This link is invalid")]
    LinkInvalid,
    #[error("The Character Card is full")]
    CardFull,
    #[error("The Character Card could not be read")]
    CardUnreadable,
    #[error("The Character Card could not be written")]
    WriteFailed,
}

impl From<GalleryError> for CharacterError {
    fn from(error: GalleryError) -> Self {
        match error {
            GalleryError::ProjectRequired => Self::ProjectRequired,
            _ => Self::RecordInvalid,
        }
    }
}

pub fn list(
    projects: &Projects,
    input: ProjectAssetsInput,
) -> Result<CharacterCards, CharacterError> {
    prepare(projects, input.project_id)?.list()
}

pub fn link(
    projects: &Projects,
    input: LinkCharacterAssetInput,
) -> Result<CharacterCard, CharacterError> {
    prepare(projects, input.project_id)?.link(input.asset_id, input.link)
}

pub fn unlink(
    projects: &Projects,
    input: UnlinkCharacterAssetInput,
) -> Result<CharacterCard, CharacterError> {
    prepare(projects, input.project_id)?.unlink(input.asset_id, input.linked_asset_id)
}

pub struct OpenCharacters {
    gallery: OpenGallery,
}

pub fn prepare(projects: &Projects, project_id: Uuid) -> Result<OpenCharacters, CharacterError> {
    Ok(OpenCharacters {
        gallery: OpenGallery::prepare(projects, project_id)?,
    })
}

impl OpenCharacters {
    pub fn list(self) -> Result<CharacterCards, CharacterError> {
        self.gallery.ensure_open()?;
        let result = files::list(self.gallery.project());
        self.gallery.ensure_open()?;
        result
    }

    pub fn link(
        self,
        asset_id: Uuid,
        mut link: CharacterLink,
    ) -> Result<CharacterCard, CharacterError> {
        self.edit(asset_id, |revisions, card| {
            let target = approved_asset(revisions, link.asset_id)?;
            if target.tileset || asset_id == link.asset_id {
                return Err(CharacterError::LinkInvalid);
            }
            link.note = link
                .note
                .as_deref()
                .map(normalize_note)
                .transpose()?
                .map(str::to_owned);
            if let Some(current) = card
                .links
                .iter_mut()
                .find(|current| current.asset_id == link.asset_id)
            {
                let changed = *current != link;
                *current = link;
                return Ok(changed);
            }
            if card.links.len() >= MAX_LINKS {
                return Err(CharacterError::CardFull);
            }
            card.links.push(link);
            Ok(true)
        })
    }

    pub fn unlink(
        self,
        asset_id: Uuid,
        linked_asset_id: Uuid,
    ) -> Result<CharacterCard, CharacterError> {
        self.edit(asset_id, |_, card| {
            let length = card.links.len();
            card.links.retain(|link| link.asset_id != linked_asset_id);
            Ok(length != card.links.len())
        })
    }

    fn edit(
        self,
        asset_id: Uuid,
        change: impl FnOnce(
            &[GenerationRecordEntry],
            &mut CharacterCard,
        ) -> Result<bool, CharacterError>,
    ) -> Result<CharacterCard, CharacterError> {
        let result = self.gallery.with_approved_revisions(|owned, revisions| {
            if approved_asset(revisions, asset_id)?.tileset {
                return Err(CharacterError::LinkInvalid);
            }
            let mut card = files::read(&owned.project, asset_id)?;
            if change(revisions, &mut card)? {
                files::save(owned, &card).map_err(|error| {
                    if owned.refused_by_close(error) {
                        CharacterError::ProjectRequired
                    } else {
                        CharacterError::WriteFailed
                    }
                })?;
            } else {
                self.gallery.ensure_open()?;
            }
            Ok(CharacterCard::from_links(asset_id, card.links))
        });
        result.inspect_err(|error| {
            tracing::warn!(project_id = %self.gallery.project().id, %asset_id, ?error, "Character Card edit failed");
        })
    }
}

fn approved_asset(
    revisions: &[GenerationRecordEntry],
    asset_id: Uuid,
) -> Result<&GenerationRecordEntry, CharacterError> {
    revisions
        .iter()
        .find(|entry| {
            entry.active_revision == Some(true)
                && entry
                    .approved_revision
                    .as_ref()
                    .is_some_and(|revision| revision.asset_id == asset_id)
        })
        .ok_or(CharacterError::AssetRequired)
}
