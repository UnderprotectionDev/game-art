//! Immutable generation intent. Target Size and grid are local preparation
//! choices; only art direction and background intent belong in the AI prompt.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ArtType {
    PixelArt,
    Hd,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Grid {
    Auto,
    None,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TargetSize {
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GenerationSettings {
    pub art_type: ArtType,
    // None means keep Source size (HD only).
    pub target_size: Option<TargetSize>,
    pub grid: Grid,
    pub transparent_background: bool,
}

impl Default for GenerationSettings {
    fn default() -> Self {
        Self {
            art_type: ArtType::PixelArt,
            target_size: Some(TargetSize {
                width: 32,
                height: 32,
            }),
            grid: Grid::Auto,
            transparent_background: true,
        }
    }
}

impl GenerationSettings {
    pub(crate) fn valid(self) -> bool {
        self.target_size
            .is_none_or(|size| size.width > 0 && size.height > 0)
            && match self.art_type {
                ArtType::PixelArt => self.target_size.is_some(),
                ArtType::Hd => self.grid == Grid::None,
            }
    }

    pub(crate) fn prompt_direction(self) -> String {
        let art = match self.art_type {
            ArtType::PixelArt => "Create pixel art.",
            ArtType::Hd => "Create HD artwork, not pixel art.",
        };
        let background = if self.transparent_background {
            " Request a transparent background."
        } else {
            ""
        };
        format!("{art}{background}")
    }
}
