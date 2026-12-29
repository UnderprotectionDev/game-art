//! The Godot tileset delivery's transport types, shared with
//! `packages/contracts`.
use crate::{
    exports::{
        GodotCheck, GodotCheckResult, GodotDeliveryFile, GodotDeliveryStatus, GodotFileFailure,
        GodotFileOnDisk, GodotFilesTarget, GodotOpenFile, GodotPlannedFile, GodotScenes,
        GodotTargetError,
    },
    tilesets::{AtlasGrid, Extras, PlatformSet, TerrainOrigin, TilesetWorkError, set_size},
};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

/// Column and row of a tile in the atlas, from 0. The `TileSet` knows a tile by
/// this place, and so does every painted cell.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotAtlasPlace {
    pub x: u32,
    pub y: u32,
}

/// A terrain as Godot's terrain brush lists it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotTerrain {
    pub name: String,
    /// `#rrggbb`.
    pub color: String,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetRevision {
    pub revision_id: Uuid,
    pub number: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum GodotTilesetRules {
    /// Terrain 0 is `lower`, 1 is `upper`.
    Corners {
        upper: GodotTerrain,
        lower: GodotTerrain,
    },
    /// Terrain 0 only. A side without ground is empty.
    Sides {
        ground: GodotTerrain,
        #[serde(with = "set_size")]
        set: PlatformSet,
        extras: Extras,
    },
}

/// What one delivery puts into its picture and its `TileSet`.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetContent {
    pub revision: GodotTilesetRevision,
    pub tile_size: u32,
    /// Cells of the delivered picture.
    pub atlas: AtlasGrid,
    /// How many cells hold a tile.
    pub tiles: u32,
    pub rules: GodotTilesetRules,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetCheckResults {
    pub import: GodotCheckResult,
    pub brush: GodotCheckResult,
    pub joins: GodotCheckResult,
    pub map: GodotCheckResult,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetDelivery {
    pub delivery_id: Uuid,
    pub status: GodotDeliveryStatus,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    pub tileset: GodotTilesetContent,
    pub replaces: Option<Uuid>,
    pub res_folder: String,
    pub picture: GodotDeliveryFile,
    pub tile_set: GodotDeliveryFile,
    pub failure: Option<GodotTilesetError>,
    pub check: Option<GodotCheck<GodotTilesetCheckResults>>,
}

/// Why a Revision can't be delivered: it could empty or change painted cells.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum GodotTilesetProblem {
    /// Tiles of the set without a picture.
    Empty { places: Vec<GodotAtlasPlace> },
    /// Tiles the last delivery had and this Revision doesn't.
    Gone { places: Vec<GodotAtlasPlace> },
    /// Another tile size than the last delivery.
    TileSize { delivered: u32 },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum GodotTilesetDisk {
    New,
    Delivered {
        delivery_id: Uuid,
        /// The `TileSet` also holds something the user added in Godot.
        extended: bool,
    },
    Edited {
        delivery_id: Uuid,
        picture: GodotFileOnDisk,
        tile_set: GodotFileOnDisk,
    },
    Open {
        delivery_id: Uuid,
        picture: GodotOpenFile,
        tile_set: GodotOpenFile,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetView {
    pub asset_id: Uuid,
    pub name: String,
    pub target: GodotFilesTarget,
    pub picture: GodotPlannedFile,
    pub tile_set: GodotPlannedFile,
    /// Stands for what was at both paths. A start sends it back.
    pub seen: String,
    pub tileset: GodotTilesetContent,
    /// Only on a terrain.
    pub origin: Option<TerrainOrigin>,
    /// Any of them stops the delivery.
    pub problems: Vec<GodotTilesetProblem>,
    pub disk: GodotTilesetDisk,
    /// Newest first.
    pub deliveries: Vec<GodotTilesetDelivery>,
    pub scenes: GodotScenes,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GodotTilesetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartGodotTilesetInput {
    pub project_id: Uuid,
    pub asset_id: Uuid,
    pub revision_id: Uuid,
    /// The last delivery the user saw at this path.
    pub replaces: Option<Uuid>,
    /// `seen` of the view the user decided on.
    pub seen: String,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordGodotTilesetCheckInput {
    pub project_id: Uuid,
    pub delivery_id: Uuid,
    pub results: GodotTilesetCheckResults,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct GodotTilesetPicture {
    pub sha256: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SentTilesetsInput {
    pub project_id: Uuid,
}

/// The last delivery of a tileset to the saved Godot project, from our records
/// alone.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SentTileset {
    pub asset_id: Uuid,
    pub delivery_id: Uuid,
    pub revision: GodotTilesetRevision,
    /// Of the `TileSet`.
    pub res_path: String,
    #[serde(with = "time::serde::rfc3339")]
    pub delivered_at: OffsetDateTime,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GodotTilesetFailure {
    #[error("This tileset can't be read")]
    TilesetUnavailable,
    #[error("A source of this atlas changed")]
    TilesetOutOfDate,
    #[error("This atlas could change cells that are already painted")]
    TilesetBreaksMaps,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, thiserror::Error)]
#[serde(untagged)]
pub enum GodotTilesetError {
    #[error(transparent)]
    Target(#[from] GodotTargetError),
    #[error(transparent)]
    File(#[from] GodotFileFailure),
    #[error(transparent)]
    Tileset(#[from] GodotTilesetFailure),
}

impl From<TilesetWorkError> for GodotTilesetError {
    fn from(error: TilesetWorkError) -> Self {
        match error {
            TilesetWorkError::ProjectRequired => GodotTargetError::ProjectRequired.into(),
            _ => GodotTilesetFailure::TilesetUnavailable.into(),
        }
    }
}
