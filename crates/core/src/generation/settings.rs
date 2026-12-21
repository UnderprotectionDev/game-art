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
                ArtType::PixelArt => self
                    .target_size
                    .is_some_and(crate::editing::valid_pixel_grid_target),
                ArtType::Hd => {
                    self.grid == Grid::None
                        && self
                            .target_size
                            .is_none_or(crate::editing::hd_resize::valid_target)
                }
            }
    }

    pub(crate) fn prompt_direction(self, edit: bool) -> String {
        let art = match (self.art_type, edit, self.target_size) {
            (ArtType::PixelArt, false, Some(TargetSize { width, height })) => format!(
                "Create pixel art. Design a sprite that reads clearly at a logical size of \
                 {width} x {height} pixels. Use a clear silhouette, a limited color palette, \
                 and large, uniformly sized square pixels on a single grid. Keep the full sprite \
                 large in the frame with a small margin. Separate the defining features with \
                 high-contrast, solid color clusters and hard edges. Avoid antialiasing, \
                 gradients, and fine texture."
            ),
            (ArtType::PixelArt, false, None) => "Create pixel art.".into(),
            (ArtType::Hd, false, _) => "Create HD artwork, not pixel art.".into(),
            (ArtType::PixelArt, true, _) => "Render the edited image as pixel art.".into(),
            (ArtType::Hd, true, _) => "Render the edited image as HD artwork.".into(),
        };
        let background = if self.transparent_background {
            " Request a transparent background."
        } else {
            ""
        };
        format!("{art}{background}")
    }
}
