//! Tilesets: local, deterministic work on the one PNG a tileset request returns.
//! Nothing here reads files, sends requests or saves results.

mod guide;
mod model;
mod pixels;
mod set;
mod sheet;
mod texture;

pub use guide::*;
pub use model::*;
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
