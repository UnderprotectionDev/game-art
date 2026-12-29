use super::{library_notes, sync_directory};
use crate::{
    characters::{
        CharacterCard, CharacterCards, CharacterError, CharacterLink, MAX_LINKS, normalize_note,
    },
    projects::{OwnedProject, Project, ProjectError},
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, io, path::Path};
use uuid::Uuid;

pub(super) const DIRECTORY: &str = "characters";
const SCHEMA_VERSION: u32 = 1;
const MAX_BYTES: u64 = 24 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct CardRecord {
    schema_version: u32,
    asset_id: Uuid,
    links: Vec<CharacterLink>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CardWrite<'a> {
    schema_version: u32,
    asset_id: Uuid,
    links: &'a [CharacterLink],
}

fn valid_id(id: Uuid) -> bool {
    id.is_nil()
        || id.is_max()
        || (id.get_variant() == uuid::Variant::RFC4122 && (1..=8).contains(&id.get_version_num()))
}

fn read_record(directory: &Path, asset_id: Uuid) -> io::Result<CharacterCard> {
    let path = directory.join(format!("{asset_id}.json"));
    let Some(record) = library_notes::read_note::<CardRecord>(&path, MAX_BYTES)? else {
        return Ok(CharacterCard {
            asset_id,
            links: vec![],
        });
    };
    let mut seen = HashSet::new();
    if record.schema_version != SCHEMA_VERSION
        || record.asset_id != asset_id
        || record.links.len() > MAX_LINKS
        || record.links.iter().any(|link| {
            !valid_id(link.asset_id)
                || link.asset_id == asset_id
                || !seen.insert(link.asset_id)
                || link
                    .note
                    .as_deref()
                    .is_some_and(|note| normalize_note(note) != Ok(note))
        })
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(CharacterCard {
        asset_id,
        links: record.links,
    })
}

fn directory_unavailable(project: &Project, error: &io::Error) {
    tracing::warn!(project_id = %project.id, kind = ?error.kind(), "Character Card directory unavailable");
}

fn card_unavailable(project: &Project, asset_id: Uuid, error: &io::Error) {
    tracing::warn!(project_id = %project.id, %asset_id, kind = ?error.kind(), "Character Card unavailable");
}

pub(crate) fn list(project: &Project) -> Result<CharacterCards, CharacterError> {
    let mut result = CharacterCards::default();
    let unreadable = |error| {
        directory_unavailable(project, &error);
        CharacterError::RecordInvalid
    };
    let directory =
        library_notes::directory(&project.folder, DIRECTORY, false).map_err(unreadable)?;
    let Some(directory) = directory else {
        return Ok(result);
    };
    for entry in fs::read_dir(&directory).map_err(unreadable)? {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                tracing::warn!(project_id = %project.id, kind = ?error.kind(), "Character Card directory entry unavailable");
                continue;
            }
        };
        let Some(asset_id) = entry.file_name().to_str().and_then(|name| {
            let stem = name.strip_suffix(".json")?;
            let id = Uuid::parse_str(stem).ok()?;
            (valid_id(id) && id.to_string() == stem).then_some(id)
        }) else {
            continue;
        };
        match read_record(&directory, asset_id) {
            Ok(card) if !card.links.is_empty() => result.cards.push(card),
            Ok(_) => {}
            Err(error) => {
                card_unavailable(project, asset_id, &error);
                result.damaged.push(asset_id);
            }
        }
    }
    result.cards.sort_unstable_by_key(|card| card.asset_id);
    result.damaged.sort_unstable();
    Ok(result)
}

pub(crate) fn read(project: &Project, asset_id: Uuid) -> Result<CharacterCard, CharacterError> {
    let directory =
        library_notes::directory(&project.folder, DIRECTORY, false).map_err(|error| {
            directory_unavailable(project, &error);
            CharacterError::WriteFailed
        })?;
    match directory {
        Some(directory) => read_record(&directory, asset_id).map_err(|error| {
            card_unavailable(project, asset_id, &error);
            CharacterError::CardUnreadable
        }),
        None => Ok(CharacterCard {
            asset_id,
            links: vec![],
        }),
    }
}

pub(crate) fn save(project: &OwnedProject, card: &CharacterCard) -> Result<(), ProjectError> {
    let directory = library_notes::directory(&project.project.folder, DIRECTORY, true)
        .map_err(|error| {
            directory_unavailable(&project.project, &error);
            ProjectError::WriteFailed
        })?
        .ok_or(ProjectError::WriteFailed)?;
    library_notes::write_note(
        project,
        &directory,
        card.asset_id,
        &CardWrite {
            schema_version: SCHEMA_VERSION,
            asset_id: card.asset_id,
            links: &card.links,
        },
    )?;
    if let Err(error) = sync_directory(&directory) {
        tracing::warn!(project_id = %project.project.id, asset_id = %card.asset_id, kind = ?error.kind(), "Character Card directory sync failed");
    }
    Ok(())
}
