//! Terrains of an open Project: draw one from two approved textures, save it,
//! and look at its sources.

use super::{
    ProjectTilesets, RecordedSource, RecordedSources, SourceNow, SourceProblem, TerrainOrigin,
    TerrainRecipe, TerrainSourceRef, TerrainSources, TerrainTile, Tileset, TilesetWorkError,
    results::{decode, decode_source, encode},
    terrain::{TerrainArt, TextureFault, arrange, check_texture},
};
use crate::{
    ActionId,
    assets::{ResultMetadata, valid_asset_name},
    generation::ArtType,
    storage::project_files::{self, CurrentTexture, SourceFile, SourceTextures},
};
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DrawTerrainInput {
    pub project_id: Uuid,
    /// The atlas these tiles are drawn for again. Missing for a new terrain.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result_id: Option<Uuid>,
    pub sources: TerrainSources,
    pub tiles: Vec<TerrainTile>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BuildTerrainInput {
    pub project_id: Uuid,
    /// Suggested at approval.
    pub name: String,
    pub sources: TerrainSources,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SourceSide {
    Upper,
    Lower,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SourceVersion {
    InAtlas,
    Now,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainSourceInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub source: SourceSide,
    pub version: SourceVersion,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainPicture {
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub tile_size: u32,
}

/// Both textures as they are in the project now, checked against each other.
pub(super) struct LoadedSources {
    pub(super) recorded: RecordedSources,
    pub(super) pngs: [Vec<u8>; 2],
    pub(super) art: TerrainArt,
    pub(super) art_type: ArtType,
}

struct LoadedSource {
    recorded: RecordedSource,
    png: Vec<u8>,
    image: RgbaImage,
    art_type: ArtType,
}

/// An atlas that is made again. It still knows its textures when their own
/// records are damaged.
pub(super) struct RebuiltAtlas<'a> {
    pub(super) sources: &'a RecordedSources,
    pub(super) art_type: ArtType,
}

/// A source that the list calls unusable.
pub(super) struct UnusableSource {
    reason: SourceProblem,
    /// Of the file, when there is one.
    sha256: Option<String>,
}

impl From<SourceProblem> for UnusableSource {
    fn from(reason: SourceProblem) -> Self {
        Self {
            reason,
            sha256: None,
        }
    }
}

fn load_source(
    project: &ProjectTilesets,
    textures: &SourceTextures,
    seen: &TerrainSourceRef,
    recorded: Option<(&RecordedSource, ArtType)>,
) -> Result<LoadedSource, TilesetWorkError> {
    let found = match recorded {
        Some((recorded, _)) => project.source_now(textures, recorded).ok(),
        None => project
            .current_texture(textures, seen.revision.asset_id)
            .and_then(|current| {
                let folder = &project.project.project.folder;
                let file = project_files::read_source_file(folder, &current.path).ok()?;
                Some((current, file))
            }),
    };
    let (current, SourceFile { bytes, sha256, .. }) =
        found.ok_or(TilesetWorkError::SourceUnavailable)?;
    if sha256 != seen.sha256 {
        return Err(TilesetWorkError::SourceChanged);
    }
    let art_type = current
        .art_type
        .or(recorded.map(|(_, art_type)| art_type))
        .ok_or(TilesetWorkError::SourcesDontFit)?;
    let image = decode_source(&bytes).map_err(|_| TilesetWorkError::SourceUnavailable)?;
    check_texture(&image).map_err(|_| TilesetWorkError::SourcesDontFit)?;
    Ok(LoadedSource {
        recorded: RecordedSource {
            revision: current.revision,
            sha256,
            name: current.name,
            path: current.path,
        },
        png: bytes,
        image,
        art_type,
    })
}

impl ProjectTilesets {
    /// The user saw `sources`. Anything else that is there now is refused, so
    /// no atlas is made from a picture nobody looked at. A new atlas needs the
    /// records of both textures, `rebuilt` only what the list calls usable.
    pub(super) fn load_sources(
        &self,
        sources: &TerrainSources,
        rebuilt: Option<&RebuiltAtlas>,
    ) -> Result<LoadedSources, TilesetWorkError> {
        if sources.upper.revision.asset_id == sources.lower.revision.asset_id {
            return Err(TilesetWorkError::SourcesDontFit);
        }
        let seen = [&sources.upper, &sources.lower].map(|source| source.revision.asset_id);
        if rebuilt.is_some_and(|atlas| {
            atlas.sources.both().map(|source| source.revision.asset_id) != seen
        }) {
            return Err(TilesetWorkError::StepNotAllowed);
        }
        let project = &self.project;
        let textures = SourceTextures::read(&project.project.folder, &project.cancellation)
            .map_err(|_| TilesetWorkError::SourceUnavailable)?;
        let recorded = rebuilt.map(|atlas| (&atlas.sources.upper, atlas.art_type));
        let upper = load_source(self, &textures, &sources.upper, recorded)?;
        let recorded = rebuilt.map(|atlas| (&atlas.sources.lower, atlas.art_type));
        let lower = load_source(self, &textures, &sources.lower, recorded)?;
        if upper.art_type != lower.art_type || upper.image.dimensions() != lower.image.dimensions()
        {
            return Err(TilesetWorkError::SourcesDontFit);
        }
        Ok(LoadedSources {
            recorded: RecordedSources {
                upper: upper.recorded,
                lower: lower.recorded,
            },
            pngs: [upper.png, lower.png],
            art: TerrainArt::new(upper.image, lower.image, upper.art_type),
            art_type: upper.art_type,
        })
    }

    /// Some or all tiles, in the order asked. Nothing is saved.
    pub fn draw_terrain(
        self,
        input: &DrawTerrainInput,
        action_id: ActionId,
    ) -> Result<(TerrainPicture, Vec<u8>), TilesetWorkError> {
        let project_id = input.project_id;
        self.while_open(|| {
            if input.tiles.is_empty() || input.tiles.len() > TerrainTile::all().count() {
                return Err(TilesetWorkError::StepNotAllowed);
            }
            let atlas = input
                .result_id
                .map(|id| self.stored_terrain(id))
                .transpose()?;
            let atlas = atlas.as_ref().map(|(sources, art_type)| RebuiltAtlas {
                sources,
                art_type: *art_type,
            });
            let art = self.load_sources(&input.sources, atlas.as_ref())?.art;
            let tiles = art.draw_tiles(input.tiles.iter().copied(), &self.project.cancellation)?;
            picture(arrange(&tiles, art.size()), art.size())
        })
        .inspect_err(|error| tracing::warn!(%project_id, action_id = %action_id.get(), ?error, "Terrain drawing failed"))
    }

    pub fn build_terrain(
        self,
        input: BuildTerrainInput,
        action_id: ActionId,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let project_id = input.project_id;
        let result = self.while_open(|| {
            let name =
                valid_asset_name(Some(&input.name)).map_err(|_| TilesetWorkError::NameRequired)?;
            let loaded = self.load_sources(&input.sources, None)?;
            // A replaced file is not what the user approved.
            if loaded
                .recorded
                .both()
                .iter()
                .any(|source| source.sha256 != source.revision.sha256)
            {
                return Err(TilesetWorkError::SourceChanged);
            }
            let (art, [upper, lower]) = (&loaded.art, &loaded.pngs);
            let tiles = art.draw_tiles(TerrainTile::all(), &self.project.cancellation)?;
            let recipe = TerrainRecipe {
                name,
                tile_size: art.size(),
                sources: loaded.recorded,
            };
            Ok(project_files::publish_terrain(
                &self.project,
                &recipe,
                loaded.art_type,
                &encode(arrange(&tiles, art.size()))?,
                [upper, lower],
                action_id,
            )?)
        });
        match &result {
            Ok(saved) => {
                tracing::info!(%project_id, result_id = %saved.result_id, "Terrain saved");
            }
            Err(error) => {
                tracing::warn!(%project_id, action_id = %action_id.get(), ?error, "Terrain build failed");
            }
        }
        result
    }

    /// The texture inside an atlas, or the same source as it is on disk now.
    pub fn terrain_source(
        self,
        input: TerrainSourceInput,
    ) -> Result<(TerrainPicture, Vec<u8>), TilesetWorkError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        self.while_open(|| {
            let folder = &self.project.project.folder;
            let token = &self.project.cancellation;
            let stored = project_files::load_tileset(folder, result_id, token, true)
                .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
            let terrain = stored
                .terrain
                .ok_or(TilesetWorkError::ArtifactUnavailable)?;
            let (recorded, copy) = match input.source {
                SourceSide::Upper => (terrain.sources.upper, terrain.upper_png),
                SourceSide::Lower => (terrain.sources.lower, terrain.lower_png),
            };
            let bytes = match input.version {
                SourceVersion::InAtlas => copy,
                SourceVersion::Now => SourceTextures::read(folder, token)
                    .ok()
                    .and_then(|textures| self.source_now(&textures, &recorded).ok())
                    .map(|(_, file)| file.bytes)
                    .ok_or(TilesetWorkError::SourceUnavailable)?,
            };
            let image = match input.version {
                SourceVersion::InAtlas => decode(&bytes)?,
                SourceVersion::Now => {
                    decode_source(&bytes).map_err(|_| TilesetWorkError::SourceUnavailable)?
                }
            };
            let picture = TerrainPicture {
                sha256: project_files::png_hash(&bytes),
                width: image.width(),
                height: image.height(),
                tile_size: stored.origin.tile_size,
            };
            Ok((picture, bytes))
        })
        .inspect_err(
            |error| tracing::warn!(%project_id, %result_id, ?error, "Terrain source failed"),
        )
    }

    /// Say for every listed terrain whether its sources are still what it was
    /// made from.
    pub(super) fn compare_sources(&self, tilesets: &mut [Tileset]) -> Result<(), TilesetWorkError> {
        let project = &self.project;
        let mut textures = None;
        for tileset in tilesets {
            let revisions = tileset.revisions.iter_mut();
            let candidates = tileset.candidates.iter_mut();
            let origins = revisions
                .filter_map(|revision| revision.terrain.as_mut())
                .chain(candidates.filter_map(|candidate| candidate.terrain.as_mut()));
            for origin in origins {
                let textures = match &textures {
                    Some(textures) => textures,
                    None => textures.insert(
                        SourceTextures::read(&project.project.folder, &project.cancellation)
                            .map_err(|_| TilesetWorkError::ArtifactUnavailable)?,
                    ),
                };
                self.compare_origin(textures, origin);
            }
        }
        Ok(())
    }

    pub(super) fn compare_origin(&self, textures: &SourceTextures, origin: &mut TerrainOrigin) {
        let mut sizes = [None; 2];
        for (source, size) in origin.both_mut().into_iter().zip(&mut sizes) {
            source.now = match self.source_now(textures, &source.recorded()) {
                Err(UnusableSource { reason, sha256 }) => SourceNow::Unusable { reason, sha256 },
                Ok((_, file)) if file.sha256 == source.sha256 => {
                    *size = decode(&file.bytes).ok().map(|image| image.width());
                    SourceNow::Same {}
                }
                Ok((current, file)) => match usable_size(&file.bytes) {
                    Err(reason) => SourceNow::Unusable {
                        reason,
                        sha256: Some(file.sha256),
                    },
                    Ok(tile_size) => {
                        *size = Some(tile_size);
                        SourceNow::Changed {
                            revision: current.revision,
                            sha256: file.sha256,
                            saved_at: file.saved_at,
                        }
                    }
                },
            };
        }
        // Both may have moved to one new size together.
        if let [Some(upper), Some(lower)] = sizes
            && upper != lower
        {
            for source in origin.both_mut() {
                if let SourceNow::Changed { sha256, .. } = &source.now {
                    source.now = SourceNow::Unusable {
                        reason: SourceProblem::Size,
                        sha256: Some(sha256.clone()),
                    };
                }
            }
        }
    }

    pub(super) fn require_current_sources(
        &self,
        sources: &RecordedSources,
    ) -> Result<(), TilesetWorkError> {
        let project = &self.project;
        let textures = SourceTextures::read(&project.project.folder, &project.cancellation)
            .map_err(|_| TilesetWorkError::SourceUnavailable)?;
        for source in sources.both() {
            let (_, file) = self
                .source_now(&textures, source)
                .map_err(|_| TilesetWorkError::SourceUnavailable)?;
            if file.sha256 != source.sha256 {
                return Err(TilesetWorkError::SourceChanged);
            }
        }
        Ok(())
    }

    fn current_texture(&self, textures: &SourceTextures, asset_id: Uuid) -> Option<CurrentTexture> {
        textures
            .current(asset_id, &self.project.cancellation)
            .ok()
            .flatten()
    }

    /// The textures and art type of a saved atlas.
    fn stored_terrain(
        &self,
        result_id: Uuid,
    ) -> Result<(RecordedSources, ArtType), TilesetWorkError> {
        let folder = &self.project.project.folder;
        let stored =
            project_files::load_tileset(folder, result_id, &self.project.cancellation, true)
                .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
        let art_type = stored.origin.art_type;
        stored
            .terrain
            .map(|terrain| (terrain.sources, art_type))
            .ok_or(TilesetWorkError::StepNotAllowed)
    }

    /// The active Revision of a recorded source and its file, whatever that
    /// holds now.
    fn source_now(
        &self,
        textures: &SourceTextures,
        recorded: &RecordedSource,
    ) -> Result<(CurrentTexture, SourceFile), UnusableSource> {
        let folder = &self.project.project.folder;
        if let Some(current) = self.current_texture(textures, recorded.revision.asset_id) {
            let file = project_files::read_source_file(folder, &current.path)?;
            return Ok((current, file));
        }
        // Its records can't say which Revision is active. The file the atlas
        // was made from still counts while nobody changed it.
        let file = project_files::read_source_file(folder, &recorded.path)?;
        if file.sha256 != recorded.sha256 {
            return Err(UnusableSource {
                reason: SourceProblem::Unreadable,
                sha256: Some(file.sha256),
            });
        }
        let current = CurrentTexture {
            revision: recorded.revision.clone(),
            name: recorded.name.clone(),
            path: recorded.path.clone(),
            art_type: None,
        };
        Ok((current, file))
    }
}

/// The tile size of a changed source that a rebuild can use.
fn usable_size(png: &[u8]) -> Result<u32, SourceProblem> {
    let image = decode_source(png).map_err(|_| SourceProblem::Unreadable)?;
    match check_texture(&image) {
        Ok(()) => Ok(image.width()),
        Err(TextureFault::Size) => Err(SourceProblem::Size),
        Err(TextureFault::Seams) => Err(SourceProblem::Seams),
    }
}

fn picture(
    image: RgbaImage,
    tile_size: u32,
) -> Result<(TerrainPicture, Vec<u8>), TilesetWorkError> {
    let (width, height) = image.dimensions();
    let png = encode(image)?;
    let picture = TerrainPicture {
        sha256: project_files::png_hash(&png),
        width,
        height,
        tile_size,
    };
    Ok((picture, png))
}
