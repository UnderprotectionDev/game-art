//! Tilesets: what a tileset request asks for, the local, deterministic work on
//! the one PNG it returns, and the project operations on the saved results.

mod atlas;
mod guide;
mod layout;
mod listing;
mod model;
mod pixels;
mod request;
mod results;
mod set;
mod sheet;
mod texture;

pub use atlas::{ATLAS_COLUMNS, MissingTile, PlatformCheck};
pub use guide::*;
pub use layout::{Extras, FilledTile, TilesetStep};
pub(crate) use layout::{RecordedStep, TilesetLayout, TilesetRecipe};
pub(crate) use listing::{FactState, TilesetFact};
pub use listing::{MadeBy, Tileset, TilesetCandidate, TilesetRevision};
pub use model::*;
pub(crate) use request::TilesetOrigin;
pub use request::{TilesetContent, TilesetIntent, TilesetSlot};
pub use results::*;
pub use set::*;
pub use sheet::TileSheet;
pub use texture::*;

use thiserror::Error;

pub const MIN_TILE_SIZE: u32 = 16;
pub const MAX_TILE_SIZE: u32 = 512;

#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
pub enum TilesetError {
    #[error("A tile is {MIN_TILE_SIZE} to {MAX_TILE_SIZE} pixels wide")]
    TileSize,
    #[error("The generated image is too small for this ground")]
    SheetTooSmall,
    #[error("The generated image does not have the guide's proportions")]
    SheetShape,
    #[error("No other tile shows a quarter that tile {} needs", .0.get())]
    NoDonor(TileNumber),
    #[error("Tileset work was cancelled")]
    Cancelled,
}

fn check_tile_size(tile_size: u32) -> Result<(), TilesetError> {
    if (MIN_TILE_SIZE..=MAX_TILE_SIZE).contains(&tile_size) {
        Ok(())
    } else {
        Err(TilesetError::TileSize)
    }
}
