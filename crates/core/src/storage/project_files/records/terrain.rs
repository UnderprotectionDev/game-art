//! Portable records of terrains, and the texture files behind them.

use super::{
    GenerationRecord, MAX_PNG_BYTES, Publication, PublishError, RecordKind, RecordLookup,
    RecordMedia, ResultSource, all_record_entries, approved_revision, checked_project_file,
    is_unsafe_path, named_entry, png_hash, project_file, publish, read_bounded,
    read_entry_metadata, record_entry, record_error, recovery::LostRevision, tilesets,
    valid_png_hash,
};
use crate::{
    ActionId,
    assets::{ResultMetadata, untrusted_assets, valid_asset_name},
    generation::{ArtType, RevisionReference},
    projects::{OwnedProject, ProjectError},
    tilesets::{
        RecordedSources, RecordedStep, SourceProblem, TerrainRecipe, TextureRepeat, TilesetContent,
        TilesetRecipe,
    },
};
use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    rc::Rc,
};
use time::OffsetDateTime;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

/// Copies of the upper and the lower texture next to the atlas they made.
pub(super) const SNAPSHOTS: [&str; 2] = ["upper.png", "lower.png"];

pub(super) fn is_terrain(record: &GenerationRecord) -> bool {
    matches!(record.kind, RecordKind::Terrain)
}

pub(super) fn recipe(record: &GenerationRecord) -> Option<TerrainRecipe> {
    TerrainRecipe::from_record(record.local.as_ref().filter(|_| is_terrain(record))?)
}

/// A terrain is a root: it names its textures but links to no record of theirs.
/// Damage spreads along links, and a texture replaced on disk is damaged.
pub(super) fn terrain_metadata_valid(record: &GenerationRecord) -> bool {
    recipe(record).is_some_and(|recipe| {
        record.generation.is_none()
            && record.source_path == record.image_path
            && record.lineage.is_empty()
            && record.linked_sources.is_empty()
            && record.asset_id.is_none()
            && record.correction_parent.is_none()
            && record.target_size.is_none()
            && record.art_type.is_some()
            && valid_asset_name(Some(&recipe.name)).is_ok_and(|name| name == recipe.name)
            && recipe.layout().follows(None, recipe.tile_size)
            && (record.width, record.height) == recipe.layout().dimensions()
            && sources_valid(&recipe.sources)
    })
}

pub(super) fn sources_valid(sources: &RecordedSources) -> bool {
    let [upper, lower] = sources.both();
    upper.revision.asset_id != lower.revision.asset_id
        && [upper, lower].into_iter().all(|source| {
            valid_png_hash(&source.sha256)
                && valid_png_hash(&source.revision.sha256)
                && !source.name.is_empty()
        })
}

/// The textures of a result that carries its own copies of them.
pub(super) fn recorded_sources(record: &GenerationRecord) -> Option<RecordedSources> {
    recipe(record).map(|recipe| recipe.sources).or_else(|| {
        match TilesetRecipe::from_record(record.local.as_ref()?)?.step {
            RecordedStep::Rebuild { sources } => Some(*sources),
            _ => None,
        }
    })
}

/// Path and SHA-256 of the copies next to this result, if it has any.
pub(super) fn snapshots(record: &GenerationRecord) -> Option<[(PathBuf, String); 2]> {
    let RecordedSources { upper, lower } = recorded_sources(record)?;
    let [upper_name, lower_name] = SNAPSHOTS.map(|name| record.image_path.with_file_name(name));
    Some([(upper_name, upper.sha256), (lower_name, lower.sha256)])
}

pub(super) fn validate_snapshots(
    folder: &Path,
    record: &GenerationRecord,
    cancellation: &CancellationToken,
    media: RecordMedia,
) -> Result<(), ProjectError> {
    for (path, sha256) in snapshots(record).into_iter().flatten() {
        media.verify_png(folder, &path, &sha256, None, cancellation)?;
    }
    Ok(())
}

/// The textures inside an atlas, as they were when it was made.
pub(crate) struct StoredTerrain {
    pub(crate) sources: RecordedSources,
    pub(crate) upper_png: Vec<u8>,
    pub(crate) lower_png: Vec<u8>,
}

pub(super) fn load_terrain(
    folder: &Path,
    lineage: &[Rc<GenerationRecord>],
) -> Result<Option<StoredTerrain>, ProjectError> {
    let Some((record, sources)) = lineage
        .iter()
        .find_map(|record| Some((record, recorded_sources(record)?)))
    else {
        return Ok(None);
    };
    let [upper, lower] = snapshots(record).ok_or(ProjectError::RecordInvalid)?;
    let read = |(path, sha256): (PathBuf, String)| {
        let bytes =
            read_bounded(&project_file(folder, &path)?, MAX_PNG_BYTES).map_err(record_error)?;
        if png_hash(&bytes) == sha256 {
            Ok(bytes)
        } else {
            Err(ProjectError::RecordInvalid)
        }
    };
    Ok(Some(StoredTerrain {
        upper_png: read(upper)?,
        lower_png: read(lower)?,
        sources,
    }))
}

/// Save a new terrain and copies of both textures in one step.
pub(crate) fn publish_terrain(
    project: &OwnedProject,
    recipe: &TerrainRecipe,
    art_type: ArtType,
    bytes: &[u8],
    snapshots: [&[u8]; 2],
    action_id: ActionId,
) -> Result<ResultMetadata, PublishError> {
    let id = action_id.get();
    publish(
        &project.project.folder,
        id,
        id,
        bytes,
        Publication::Action(project),
        ResultSource::Terrain(None, snapshots),
        |result| {
            Ok(GenerationRecord {
                schema_version: 1,
                result_id: result.result_id,
                source_id: result.source_id,
                source_path: result.image_path.clone(),
                source_sha256: result.sha256.clone(),
                asset_id: None,
                revision_id: None,
                correction_parent: None,
                asset_name: None,
                linked_sources: vec![],
                lineage: vec![],
                image_path: result.image_path.clone(),
                width: result.width,
                height: result.height,
                has_alpha: result.has_alpha,
                sha256: result.sha256.clone(),
                target_size: None,
                kind: RecordKind::Terrain,
                generation: None,
                local: Some(recipe.to_record()),
                created_at: None,
                art_type: Some(art_type),
                file_name: None,
            })
        },
    )
}

/// The PNG at a recorded path, whatever it holds now.
pub(crate) struct SourceFile {
    pub(crate) bytes: Vec<u8>,
    pub(crate) sha256: String,
    pub(crate) saved_at: OffsetDateTime,
}

pub(crate) fn read_source_file(
    folder: &Path,
    relative: &Path,
) -> Result<SourceFile, SourceProblem> {
    let read = || -> io::Result<SourceFile> {
        let path = checked_project_file(folder, relative)?;
        let bytes = read_bounded(&path, MAX_PNG_BYTES)?;
        Ok(SourceFile {
            sha256: png_hash(&bytes),
            saved_at: fs::metadata(&path)?.modified()?.into(),
            bytes,
        })
    };
    read().map_err(|error| {
        if !is_unsafe_path(&error) && error.kind() == io::ErrorKind::NotFound {
            SourceProblem::Missing
        } else {
            SourceProblem::Unreadable
        }
    })
}

/// The active Revision of a texture Asset.
pub(crate) struct CurrentTexture {
    pub(crate) revision: RevisionReference,
    pub(crate) name: String,
    pub(crate) path: PathBuf,
    /// `None` unless it is a texture that repeats on every side.
    pub(crate) art_type: Option<ArtType>,
}

/// Every record of the project, those found damaged at open included. A texture
/// whose PNG was replaced is one of them, and an atlas can be made from the new
/// file. Only its identity and path are taken from here.
pub(crate) struct SourceTextures<'a> {
    folder: &'a Path,
    records: RecordLookup<'a>,
    lost: Vec<LostRevision>,
}

impl<'a> SourceTextures<'a> {
    pub(crate) fn read(
        folder: &'a Path,
        cancellation: &CancellationToken,
    ) -> Result<Self, ProjectError> {
        let mut records = Vec::new();
        let mut lost = Vec::new();
        for (path, kind) in all_record_entries(folder, Some(cancellation))? {
            match read_entry_metadata(folder, &path, kind) {
                Ok(record) => records.push((path, Rc::new(record))),
                Err(_) => lost.extend(LostRevision::read(&path)),
            }
        }
        Ok(Self {
            folder,
            records: RecordLookup::from_records(folder, records),
            lost,
        })
    }

    /// `None` when the Asset has no single newest Revision, or when a lost one
    /// could be it.
    pub(crate) fn current(
        &self,
        asset_id: Uuid,
        cancellation: &CancellationToken,
    ) -> Result<Option<CurrentTexture>, ProjectError> {
        if self
            .lost
            .iter()
            .any(|lost| [LostRevision::Of(asset_id), LostRevision::Unknown].contains(lost))
        {
            return Ok(None);
        }
        let index = self.records.index(Some(cancellation))?;
        let revisions: Vec<_> = index
            .by_id
            .values()
            .flatten()
            .filter(|record| record.asset_id == Some(asset_id))
            .collect();
        let entries: Vec<_> = revisions
            .iter()
            .map(|record| record_entry(record))
            .collect();
        if !untrusted_assets(&entries).is_empty() {
            return Ok(None);
        }
        let superseded: HashSet<_> = revisions
            .iter()
            .filter_map(|record| Some(record.correction_parent.as_ref()?.revision_id))
            .collect();
        let Some((record, revision)) = revisions.iter().find_map(|record| {
            let revision = approved_revision(record)?;
            (!superseded.contains(&revision.revision_id)).then_some((record, revision))
        }) else {
            return Ok(None);
        };
        let art_type = self
            .records
            .walk(record.result_id, cancellation)
            .ok()
            .and_then(|lineage| tilesets::resolve(&lineage))
            .filter(|resolved| {
                resolved.layout.is_some()
                    && matches!(
                        resolved.origin.content(),
                        Some(TilesetContent::Texture {
                            repeats: TextureRepeat::EverySide,
                            ..
                        })
                    )
            })
            .map(|resolved| resolved.origin.art_type);
        let Some(name) = named_entry(self.folder, record).asset_name else {
            return Ok(None);
        };
        Ok(Some(CurrentTexture {
            revision,
            name,
            path: record.image_path.clone(),
            art_type,
        }))
    }
}

/// Whether the AI answer behind a result was deleted from the project.
pub(crate) fn tileset_answer_is_gone(folder: &Path, result_id: Uuid) -> bool {
    RecordLookup::disk(folder)
        .get(result_id)
        .is_ok_and(|record| {
            matches!(
                read_source_file(folder, &record.source_path),
                Err(SourceProblem::Missing)
            )
        })
}

#[cfg(test)]
mod tests {
    use super::super::disk_full_tests::set_free_bytes;
    use super::*;
    use crate::{projects::Projects, tilesets::RecordedSource};
    use image::{ImageFormat, Rgba, RgbaImage};

    fn png(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = io::Cursor::new(Vec::new());
        RgbaImage::from_pixel(width, height, Rgba([90, 60, 40, 255]))
            .write_to(&mut bytes, ImageFormat::Png)
            .unwrap();
        bytes.into_inner()
    }

    #[test]
    fn a_full_disk_leaves_nothing_behind_and_says_how_much_was_needed() {
        let folder = tempfile::tempdir().unwrap();
        let mut projects = Projects::default();
        projects.create(folder.path(), "Project").unwrap();
        let project = projects.lease().unwrap();
        let (atlas, texture) = (png(128, 64), png(16, 16));
        let source = |name: &str| RecordedSource {
            revision: RevisionReference {
                source_id: Uuid::new_v4(),
                asset_id: Uuid::new_v4(),
                revision_id: Uuid::new_v4(),
                sha256: png_hash(&texture),
            },
            sha256: png_hash(&texture),
            name: name.into(),
            path: format!("assets/{name}/revision.png").into(),
        };
        let recipe = TerrainRecipe {
            name: "Meadow".into(),
            tile_size: 16,
            sources: RecordedSources {
                upper: source("grass"),
                lower: source("dirt"),
            },
        };
        let action = ActionId::new();
        let save = || {
            let copies = [texture.as_slice(); 2];
            publish_terrain(&project, &recipe, ArtType::PixelArt, &atlas, copies, action)
        };
        let saved = || fs::read_dir(folder.path().join("assets")).unwrap().count();
        let pictures = atlas.len() + 2 * texture.len();
        for free in [0, atlas.len() / 2, atlas.len() + 1, pictures + 1] {
            set_free_bytes(Some(free));
            let Err(PublishError::StorageFull { needed_bytes }) = save() else {
                panic!("Expected a full disk with {free} bytes free");
            };
            assert!(needed_bytes > pictures as u64);
            assert_eq!(saved(), 0);
        }
        set_free_bytes(None);
        save().unwrap();
        assert_eq!(saved(), 1);
    }
}
