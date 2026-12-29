//! An approved tileset as a delivery to a game engine needs it.

use super::{
    Extras, PlatformSet, ProjectTilesets, TerrainOrigin, TilesetWorkError,
    layout::TilesetLayout,
    listing::FactState,
    results::{decode, encode},
};
use crate::storage::project_files::{self, SourceTextures};
use image::RgbaImage;
use uuid::Uuid;

pub(crate) struct ApprovedTileset {
    pub(crate) name: String,
    /// 1 for R1.
    pub(crate) number: u32,
    pub(crate) tile_size: u32,
    /// The approved picture, and its pixels.
    pub(crate) png: Vec<u8>,
    pub(crate) image: RgbaImage,
    pub(crate) kind: ApprovedKind,
}

pub(crate) enum ApprovedKind {
    Platform {
        set: PlatformSet,
        extras: Extras,
    },
    Terrain {
        /// The two textures as the atlas remembers them.
        upper: RgbaImage,
        lower: RgbaImage,
        origin: Box<TerrainOrigin>,
    },
}

impl ApprovedTileset {
    pub(crate) fn encode(image: RgbaImage) -> Result<Vec<u8>, TilesetWorkError> {
        encode(image)
    }
}

impl ProjectTilesets {
    /// One approved Revision of a platform set or a terrain. Anything else,
    /// a single texture included, is unavailable.
    pub(crate) fn approved(
        &self,
        asset_id: Uuid,
        revision_id: Uuid,
    ) -> Result<ApprovedTileset, TilesetWorkError> {
        const UNAVAILABLE: TilesetWorkError = TilesetWorkError::ArtifactUnavailable;
        self.while_open(|| {
            let folder = &self.project.project.folder;
            let token = &self.project.cancellation;
            let revision = project_files::tileset_facts(folder, token)
                .map_err(|_| UNAVAILABLE)?
                .into_iter()
                .find_map(|fact| match fact.state {
                    FactState::Revision { revision, .. }
                        if revision.revision.asset_id == asset_id
                            && revision.revision.revision_id == revision_id =>
                    {
                        Some(revision)
                    }
                    _ => None,
                })
                .ok_or(UNAVAILABLE)?;
            let result_id = revision.result.result_id;
            let stored = project_files::load_tileset(folder, result_id, token, true)
                .map_err(|_| UNAVAILABLE)?;
            let layout = stored.layout.ok_or(UNAVAILABLE)?;
            let image = decode(&stored.png)?;
            if image.dimensions() != layout.dimensions() {
                return Err(UNAVAILABLE);
            }
            let tile_size = layout.tile_size();
            let kind = match layout {
                TilesetLayout::Texture { .. } => return Err(UNAVAILABLE),
                TilesetLayout::Platform { set, extras, .. } => {
                    ApprovedKind::Platform { set, extras }
                }
                TilesetLayout::Terrain { .. } => {
                    let terrain = stored.terrain.ok_or(UNAVAILABLE)?;
                    let mut origin = revision.terrain.ok_or(UNAVAILABLE)?;
                    let textures = SourceTextures::read(folder, token).map_err(|_| UNAVAILABLE)?;
                    self.compare_origin(&textures, &mut origin);
                    ApprovedKind::Terrain {
                        upper: decode(&terrain.upper_png)?,
                        lower: decode(&terrain.lower_png)?,
                        origin: Box::new(origin),
                    }
                }
            };
            Ok(ApprovedTileset {
                name: revision.name,
                number: revision.number,
                tile_size,
                png: stored.png,
                image,
                kind,
            })
        })
    }
}
