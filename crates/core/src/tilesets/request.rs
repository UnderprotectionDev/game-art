//! What a tileset request saves and what it tells the provider.

use super::{
    GUIDE_GROUND, MAX_TILE_SIZE, MIN_TILE_SIZE, model::PlatformSet, render_guide,
    texture::TextureRepeat,
};
use crate::{
    assets::ASSET_NAME_MAX_CHARS,
    generation::{ArtType, GenerationSettings, Grid, TargetSize},
    styles::Palette,
};
use image::{DynamicImage, ImageFormat};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use uuid::Uuid;

const TEXT_MAX_LENGTH: usize = 2000;
/// The cell width of the guide that the accepted 27.03 sheets followed.
const GUIDE_CELL: u32 = 180;
/// The most logical pixels a model has kept crisp in one guide cell.
const CELL_LOGICAL_PIXELS: u32 = 32;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TilesetIntent {
    /// Suggested when the set is approved.
    pub name: String,
    pub content: TilesetContent,
    /// A new request for one candidate of a tileset already in the project.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replaces: Option<TilesetSlot>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum TilesetContent {
    Platform {
        surface: String,
        inside: String,
        #[serde(with = "set_size")]
        set: PlatformSet,
    },
    Texture {
        description: String,
        repeats: TextureRepeat,
    },
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TilesetSlot {
    /// The job that first asked for the tileset, never a replacement of it.
    pub tileset_id: Uuid,
    pub slot_id: Uuid,
}

#[derive(Clone, Debug)]
pub(crate) enum MadeFrom {
    /// An AI answer to this request.
    Request(TilesetIntent),
    /// A terrain, joined on this computer.
    Textures { name: String },
}

/// What a tileset started from.
#[derive(Clone, Debug)]
pub(crate) struct TilesetOrigin {
    /// The job, or the first result of a terrain.
    pub(crate) id: Uuid,
    pub(crate) slot_id: Uuid,
    pub(crate) ordinal: u32,
    pub(crate) made_from: MadeFrom,
    pub(crate) art_type: ArtType,
    pub(crate) tile_size: u32,
    /// Set when the request asked for a Palette Lock.
    pub(crate) palette: Option<Palette>,
}

impl TilesetOrigin {
    fn replaces(&self) -> Option<TilesetSlot> {
        match &self.made_from {
            MadeFrom::Request(intent) => intent.replaces,
            MadeFrom::Textures { .. } => None,
        }
    }

    /// The tileset and slot the answer belongs to: its own, or the one it
    /// stands in for.
    pub(crate) fn place(&self) -> TilesetSlot {
        self.replaces().unwrap_or(TilesetSlot {
            tileset_id: self.id,
            slot_id: self.slot_id,
        })
    }

    pub(crate) fn is_replacement(&self) -> bool {
        self.replaces().is_some()
    }

    pub(crate) fn name(&self) -> &str {
        match &self.made_from {
            MadeFrom::Request(intent) => &intent.name,
            MadeFrom::Textures { name } => name,
        }
    }

    /// `None` for a terrain.
    pub(crate) fn content(&self) -> Option<&TilesetContent> {
        match &self.made_from {
            MadeFrom::Request(intent) => Some(&intent.content),
            MadeFrom::Textures { .. } => None,
        }
    }
}

/// The wire and the records name a set by its number of tiles.
pub(crate) mod set_size {
    use super::PlatformSet;
    use serde::{Deserialize, Deserializer, Serializer, de::Error};

    pub(crate) fn serialize<S: Serializer>(
        set: &PlatformSet,
        serializer: S,
    ) -> Result<S::Ok, S::Error> {
        serializer.serialize_u8(match set {
            PlatformSet::Hills => 23,
            PlatformSet::AnyShape => 47,
        })
    }

    pub(crate) fn deserialize<'de, D: Deserializer<'de>>(
        deserializer: D,
    ) -> Result<PlatformSet, D::Error> {
        match u8::deserialize(deserializer)? {
            23 => Ok(PlatformSet::Hills),
            47 => Ok(PlatformSet::AnyShape),
            _ => Err(D::Error::custom("A platform set has 23 or 47 tiles")),
        }
    }
}

fn valid_words(text: &str) -> bool {
    !text.is_empty()
        && text.trim() == text
        && text.encode_utf16().count() <= TEXT_MAX_LENGTH
        && !text.chars().any(char::is_control)
}

impl TilesetContent {
    /// The words a request saves as its prompt.
    pub fn prompt(&self) -> String {
        match self {
            Self::Platform {
                surface, inside, ..
            } => format!("Surface: {surface}\nInside: {inside}"),
            Self::Texture { description, .. } => description.clone(),
        }
    }

    pub fn is_platform(&self) -> bool {
        matches!(self, Self::Platform { .. })
    }

    fn valid(&self) -> bool {
        match self {
            Self::Platform {
                surface, inside, ..
            } => valid_words(surface) && valid_words(inside),
            Self::Texture { description, .. } => valid_words(description),
        }
    }
}

impl TilesetIntent {
    /// Whether a request with these settings can ask for this tileset.
    pub(crate) fn admits(&self, prompt: &str, settings: Option<GenerationSettings>) -> bool {
        valid_words(&self.name)
            && self.name.chars().count() <= ASSET_NAME_MAX_CHARS
            && self.content.valid()
            && prompt == self.content.prompt()
            && self
                .replaces
                .is_none_or(|slot| !slot.tileset_id.is_nil() && !slot.slot_id.is_nil())
            && settings.is_some_and(|settings| {
                settings.grid == Grid::None
                    && settings.transparent_background == self.content.is_platform()
                    && settings
                        .target_size
                        .is_some_and(|TargetSize { width, height }| {
                            width == height && (MIN_TILE_SIZE..=MAX_TILE_SIZE).contains(&width)
                        })
            })
    }

    /// Whether this request, with its settings, may stand in for a candidate
    /// that `asked` was drawing: the same tiles, size and art type.
    pub(crate) fn asks_like(
        &self,
        settings: GenerationSettings,
        asked: &Self,
        art_type: ArtType,
        tile_size: u32,
    ) -> bool {
        asked.replaces.is_none()
            && asked.content == self.content
            && art_type == settings.art_type
            && Some(tile_size) == settings.target_size.map(|size| size.width)
    }

    /// The picture that gives every tile of the answer a known cell.
    pub(crate) fn guide(&self) -> Option<Vec<u8>> {
        self.content.is_platform().then(|| {
            let guide = render_guide(GUIDE_GROUND, GUIDE_CELL);
            let mut png = Cursor::new(Vec::new());
            DynamicImage::ImageRgba8(guide)
                .write_to(&mut png, ImageFormat::Png)
                .expect("The guide has a fixed size and writes to memory");
            png.into_inner()
        })
    }

    /// The words that worked in 27.03, with this request's own theme.
    pub(crate) fn direction(&self, art_type: ArtType, tile_size: u32) -> String {
        let pixel_art = art_type == ArtType::PixelArt;
        let frame = "This is a full layout that fills the frame, not a single sprite. Ignore any \
                     request for one sprite or a margin around it.";
        match &self.content {
            TilesetContent::Platform {
                surface, inside, ..
            } => {
                let (wobble, finish) = if pixel_art {
                    let cell = logical_cell(tile_size);
                    let whole = cell * GUIDE_GROUND.columns();
                    (
                        "a few logical pixels",
                        format!(
                            "Pixel art with crisp square pixels on one grid, a limited palette, \
                             hard edges, no antialiasing, no blur. One guide cell is {cell} \
                             logical pixels wide, so the whole image is {whole} by {whole} \
                             logical pixels."
                        ),
                    )
                } else {
                    (
                        "a few pixels",
                        "Detailed hand-painted HD game art, not pixel art.".to_owned(),
                    )
                };
                format!(
                    "{frame} The attached Reference is a layout guide, not a subject. Paint \
                     finished platformer game ground exactly over it, keeping the same framing, \
                     the same cells and the same outline. Dark grey is solid ground. The light \
                     grey band is the top surface a player walks on. Magenta is empty air. Keep \
                     every edge, step, hole and inner corner in the same place as in the guide. \
                     Give the outline a natural, slightly uneven rock-like edge that wobbles by \
                     {wobble} around the guide line.\n\nTheme of the top surface: {surface}\n\
                     Theme of the inside: {inside}\n\nThe ground texture is even and continuous \
                     everywhere, with no large single features, no layers, no stripes and no \
                     bands that run across several cells. Every walkable surface has the same cap \
                     at the same height and thickness. Cliff sides and undersides have a thin \
                     darker rim and no cap. Light comes from above and is equal across the whole \
                     image. Leave the air one flat pure magenta #FF00FF with a sharp edge against \
                     the ground: no shadows, glow, props, characters, text or grid lines. {finish}"
                )
            }
            TilesetContent::Texture {
                description,
                repeats,
            } => {
                let sides = match repeats {
                    TextureRepeat::EverySide => "on all four sides",
                    TextureRepeat::Sideways => "from left to right",
                };
                let finish = if pixel_art {
                    // The tile and the art beyond it that closes its edges.
                    let whole = tile_size + tile_size / 4;
                    format!(
                        "Pixel art with crisp square pixels on one grid, exactly {whole} by \
                         {whole} logical pixels, so every logical pixel is a clearly visible \
                         large square, a limited palette, no antialiasing, no blur."
                    )
                } else {
                    "Detailed hand-painted HD game art, not pixel art.".to_owned()
                };
                format!(
                    "{frame} Make one square, full-frame, top-down game ground texture that fills \
                     the whole image edge to edge.\n\nTheme: {description}\n\nEven density and \
                     even light over the whole image, no vignette, no focal point, no large \
                     single features, no border, no text, no perspective. It must be able to \
                     repeat seamlessly {sides}. {finish}"
                )
            }
        }
    }

    /// How the request's palette is described.
    pub(crate) fn palette_direction(&self) -> &'static str {
        if self.content.is_platform() {
            "Use these colors for the ground only. The air stays flat magenta #FF00FF."
        } else {
            "Use these colors."
        }
    }
}

/// A larger tile is drawn at a whole fraction of its size, so that every drawn
/// pixel still covers the same number of tile pixels.
fn logical_cell(tile_size: u32) -> u32 {
    (1..)
        .map(|parts| (parts, tile_size / parts))
        .take_while(|&(_, cell)| cell >= MIN_TILE_SIZE)
        .find(|&(parts, cell)| tile_size.is_multiple_of(parts) && cell <= CELL_LOGICAL_PIXELS)
        .map_or(tile_size, |(_, cell)| cell)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn large_pixel_art_tiles_are_drawn_at_a_whole_fraction() {
        let cells = [16, 24, 32, 48, 64, 96, 128, 33].map(logical_cell);
        assert_eq!(cells, [16, 24, 32, 24, 32, 32, 32, 33]);
    }
}
