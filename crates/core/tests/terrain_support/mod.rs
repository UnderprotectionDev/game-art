//! Terrains made from sample art in a temporary Project.
#![allow(dead_code, reason = "Each test file uses its own part")]

use crate::tileset_support::{Studio, encode, result_id, texture};
use gameartcraft_core::{
    ActionId,
    assets::{Approval, ResultMetadata},
    generation::{ArtType, RevisionReference, TargetSize},
    tilesets::{
        ApproveTilesetInput, BuildTerrainInput, DrawTerrainInput, InspectedTileset, TerrainBreak,
        TerrainJoinCheck, TerrainSide, TerrainSourceRef, TerrainSources, TerrainTile,
        TextureRepeat, Tileset, TilesetDetail, TilesetWorkError,
    },
};
use image::{RgbaImage, imageops};
use std::{fs, path::Path};
use uuid::Uuid;

/// Drawn sample art, not an AI answer.
pub fn art(name: &str) -> RgbaImage {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/terrain-art");
    image::open(folder.join(format!("{name}.png")))
        .unwrap()
        .into_rgba8()
}

/// The art repeated and enlarged to the size of an AI answer.
pub fn answer(art: &RgbaImage) -> Vec<u8> {
    let (width, height) = art.dimensions();
    let repeated = RgbaImage::from_fn(width * 2, height * 2, |x, y| {
        *art.get_pixel(x % width, y % height)
    });
    let (width, height) = (width * 16, height * 16);
    encode(&imageops::resize(
        &repeated,
        width,
        height,
        imageops::FilterType::Nearest,
    ))
}

pub fn terrain_tile(number: u8) -> TerrainTile {
    TerrainTile::new(number).unwrap()
}

/// One tile of an atlas.
pub fn cut(atlas: &RgbaImage, number: u8) -> RgbaImage {
    let size = atlas.width() / 8;
    let index = u32::from(number - 1);
    let (x, y) = (index % 8 * size, index / 8 * size);
    imageops::crop_imm(atlas, x, y, size, size).to_image()
}

pub fn source(approval: &Approval) -> TerrainSourceRef {
    TerrainSourceRef {
        revision: RevisionReference {
            source_id: approval.revision.source_id,
            asset_id: approval.asset_id,
            revision_id: approval.revision_id,
            sha256: approval.revision.sha256.clone(),
        },
        sha256: approval.revision.sha256.clone(),
    }
}

pub fn sources(upper: &Approval, lower: &Approval) -> TerrainSources {
    TerrainSources {
        upper: source(upper),
        lower: source(lower),
    }
}

pub fn joins(inspected: &InspectedTileset) -> &TerrainJoinCheck {
    match &inspected.inspection.detail {
        TilesetDetail::Terrain { joins, .. } => joins,
        other => panic!("Expected a terrain: {other:?}"),
    }
}

/// The sides the check blames for the breaks.
pub fn faults(inspected: &InspectedTileset) -> Vec<(u8, TerrainSide)> {
    match &inspected.inspection.detail {
        TilesetDetail::Terrain { faults, .. } => faults
            .iter()
            .map(|fault| (fault.tile.get(), fault.side))
            .collect(),
        other => panic!("Expected a terrain: {other:?}"),
    }
}

pub fn numbers(breaks: &[TerrainBreak]) -> Vec<(u8, u8)> {
    breaks
        .iter()
        .map(|found| (found.first.get(), found.second.get()))
        .collect()
}

impl Studio {
    pub fn texture_result(
        &self,
        art: &RgbaImage,
        size: u32,
        art_type: ArtType,
        repeats: TextureRepeat,
    ) -> Uuid {
        let mut request = self.request(texture(repeats));
        let settings = request.settings.as_mut().unwrap();
        settings.art_type = art_type;
        settings.target_size = Some(TargetSize {
            width: size,
            height: size,
        });
        result_id(&self.generate(request, vec![answer(art)]), 0)
    }

    pub fn approve_as(&self, result_id: Uuid, name: &str) -> Approval {
        let input = ApproveTilesetInput {
            name: Some(name.into()),
            ..self.approve_input(result_id)
        };
        self.approve(input).unwrap()
    }

    pub fn approved_texture(&self, name: &str, size: u32, art_type: ArtType) -> Approval {
        let repeats = TextureRepeat::EverySide;
        let result_id = self.texture_result(&art(name), size, art_type, repeats);
        self.approve_as(result_id, name)
    }

    pub fn build(
        &self,
        name: &str,
        sources: TerrainSources,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let input = BuildTerrainInput {
            project_id: self.project_id,
            name: name.into(),
            sources,
        };
        self.tilesets().build_terrain(input, ActionId::new())
    }

    pub fn draw(&self, sources: TerrainSources, tiles: &[u8]) -> Result<Vec<u8>, TilesetWorkError> {
        self.draw_for(None, sources, tiles)
    }

    /// Tiles for the rebuild of an atlas.
    pub fn draw_for(
        &self,
        result_id: Option<Uuid>,
        sources: TerrainSources,
        tiles: &[u8],
    ) -> Result<Vec<u8>, TilesetWorkError> {
        let input = DrawTerrainInput {
            project_id: self.project_id,
            result_id,
            sources,
            tiles: tiles.iter().copied().map(terrain_tile).collect(),
        };
        self.tilesets()
            .draw_terrain(&input, ActionId::new())
            .map(|(_, png)| png)
    }

    pub fn listed(&self, name: &str) -> Tileset {
        let mut found: Vec<_> = self
            .list()
            .into_iter()
            .filter(|tileset| tileset.name == name)
            .collect();
        assert_eq!(found.len(), 1, "{name}");
        found.remove(0)
    }

    /// Put another picture on the path of a saved PNG, as another program does.
    pub fn replace(&self, saved: &ResultMetadata, art: &RgbaImage) {
        fs::write(self.folder().join(&saved.image_path), encode(art)).unwrap();
    }
}
