//! A seamless texture: the repeat is cut from art that already lies beyond the
//! tile's own edge in the larger source.

use super::{
    TilesetError,
    pixels::{Ends, Side, cover_left, drawn_pixel, face_back, face_left, resample},
    set::{Touch, matched},
};
use crate::generation::ArtType;
use image::{RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use tokio_util::sync::CancellationToken;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TextureRepeat {
    EverySide,
    /// Copies stand side by side only. Top and bottom stay as drawn.
    Sideways,
}

#[derive(Clone, Debug, PartialEq)]
pub struct PreparedTexture {
    /// The same part of the source at the same scale, without any join work.
    pub source: RgbaImage,
    pub prepared: RgbaImage,
}

/// Edge pixels that are not drawn or differ from the pixel they touch in the
/// next copy.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeJumps {
    /// Out of the tile's height.
    pub left_to_right: u32,
    /// Out of the tile's width.
    pub top_to_bottom: u32,
}

/// How much art beyond the tile the cut may use.
fn overlap(tile_size: u32) -> u32 {
    (tile_size / 4).max(4)
}

/// The smallest answer, in pixels, that still draws every pixel of the tile and
/// of the art beyond it.
pub(super) fn art_needed(tile_size: u32, repeat: TextureRepeat) -> (u32, u32) {
    // The last line of the tile is also its first, so the overlap starts there.
    let reach = tile_size - 1 + overlap(tile_size);
    match repeat {
        TextureRepeat::EverySide => (reach, reach),
        TextureRepeat::Sideways => (reach, tile_size),
    }
}

pub fn prepare_texture(
    source: &RgbaImage,
    tile_size: u32,
    repeat: TextureRepeat,
    art_type: ArtType,
    cancellation: &CancellationToken,
) -> Result<PreparedTexture, TilesetError> {
    super::check_tile_size(tile_size)?;
    let band = overlap(tile_size);
    let (reach, height) = art_needed(tile_size, repeat);
    let (source_width, source_height) = (f64::from(source.width()), f64::from(source.height()));
    let mut scale = (source_width / f64::from(reach)).min(source_height / f64::from(height));
    // Squeezing the whole source into a small tile would turn pixel art into
    // noise. One drawn pixel becomes one tile pixel, or two or more when the
    // source is too small for that.
    if let (ArtType::PixelArt, Some(drawn)) = (art_type, drawn_pixel(source))
        && drawn > 1.0
    {
        scale = drawn / (drawn / scale).ceil().max(1.0);
    }
    if source.width() < 16 || source.height() < 16 {
        return Err(TilesetError::SheetTooSmall);
    }
    let (area_width, area_height) = (scale * f64::from(reach), scale * f64::from(height));
    let art = resample(
        source,
        [
            (source_width - area_width) / 2.0,
            (source_height - area_height) / 2.0,
            area_width,
            area_height,
        ],
        (reach, height),
        art_type,
        cancellation,
    )?;
    let plain = imageops::crop_imm(&art, 0, 0, tile_size, tile_size).to_image();
    let mut prepared = close(&art, Side::Left, tile_size, Ends::default(), art_type);
    if repeat == TextureRepeat::EverySide {
        // The same depth at both ends keeps left and right equal.
        let ends = Ends {
            first: Some(band / 2),
            last: Some(band / 2),
        };
        prepared = close(&prepared, Side::Top, tile_size, ends, art_type);
    }
    Ok(PreparedTexture {
        source: plain,
        prepared,
    })
}

/// Start the tile on `side` with the art that follows its opposite edge.
fn close(art: &RgbaImage, side: Side, tile_size: u32, ends: Ends, art_type: ArtType) -> RgbaImage {
    let turned = face_left(art, side);
    let height = turned.height();
    let band = turned.width() + 1 - tile_size;
    let beyond = imageops::crop_imm(&turned, tile_size - 1, 0, band, height).to_image();
    let mut tile = imageops::crop_imm(&turned, 0, 0, tile_size, height).to_image();
    cover_left(&mut tile, &beyond, ends, art_type);
    face_back(&tile, side)
}

pub fn measure_edges(tile: &RgbaImage) -> EdgeJumps {
    let (width, height) = tile.dimensions();
    if width == 0 || height == 0 {
        return EdgeJumps {
            left_to_right: 0,
            top_to_bottom: 0,
        };
    }
    let differs = |a: (u32, u32), b: (u32, u32)| {
        matched(*tile.get_pixel(a.0, a.1), *tile.get_pixel(b.0, b.1)) != Touch::Drawn
    };
    EdgeJumps {
        left_to_right: (0..height)
            .filter(|&y| differs((width - 1, y), (0, y)))
            .count() as u32,
        top_to_bottom: (0..width)
            .filter(|&x| differs((x, height - 1), (x, 0)))
            .count() as u32,
    }
}
