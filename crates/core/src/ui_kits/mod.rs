use crate::assets::{ASSET_NAME_MAX_CHARS, valid_asset_name};
use crate::generation::{ArtType, GenerationSettings, TargetSize};
use crate::storage::project_files::bounded_png_decoder;
use image::ImageDecoder;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

mod nine_slice;
pub use nine_slice::*;

pub(crate) const INTENT: &str = "uiKit";

/// In the order that kits list their pieces.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum UiKitPiece {
    Panel,
    Frame,
    Ready,
    Waiting,
    Unavailable,
    Other,
}

impl UiKitPiece {
    pub fn uses_ready(self) -> bool {
        matches!(self, Self::Waiting | Self::Unavailable)
    }

    fn direction(self) -> &'static str {
        match self {
            Self::Panel => {
                "Draw one front-on rectangular game UI panel with a continuous decorative border \
                 and a calm, blank central field. Fill the whole field evenly in the requested \
                 material, with no central cutout, blotches or symbols. Keep the straight runs even, with consistent \
                 weight and construction at all four corners. Keep the requested finish or \
                 ornaments legible at the target size. Leave room for the game to overlay its \
                 own title and content."
            }
            Self::Frame => {
                "Draw one front-on decorative game UI frame with a transparent opening and an \
                 even, continuous border."
            }
            Self::Ready => {
                "Draw one front-on game button in its active Ready state. It is a solid slab. \
                 Paint a fully opaque layer of the requested material from edge to edge. \
                 Continue its base color and subtle surface shading across the very center \
                 at full opacity (alpha 255), all the way to the opposite rim. Keep the label \
                 area blank by leaving this painted surface undecorated. Use transparency \
                 only outside the button silhouette."
            }
            Self::Waiting => {
                "Recolor the face of the attached approved Ready button in place to draw the \
                 Waiting state. Dim the face to signal waiting and leave the label area blank."
            }
            Self::Unavailable => {
                "Recolor the face of the attached approved Ready button in place to draw the \
                 Unavailable state. Mute the face colors to signal that it is disabled and \
                 leave the label area blank."
            }
            Self::Other => {
                "Draw one game UI graphic described above, isolated on a transparent canvas."
            }
        }
    }
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UiKitIntent {
    pub kit_id: Uuid,
    pub name: String,
    pub piece: UiKitPiece,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub planned_pieces: Option<Vec<UiKitPiece>>,
}

impl UiKitIntent {
    pub(crate) fn pixel_direction(&self, settings: GenerationSettings) -> Option<String> {
        let (ArtType::PixelArt, Some(TargetSize { width, height })) =
            (settings.art_type, settings.target_size)
        else {
            return None;
        };
        let placement = if self.piece.uses_ready() {
            "Match the approved Ready image's transparent inset and alignment exactly."
        } else {
            "Fill the canvas with the full piece and leave a small, even transparent inset."
        };
        Some(format!(
            "Create production-ready game UI pixel art designed on a single {width} x {height} \
             logical pixel grid. Use crisp, hard pixel edges and stepped shades to describe the \
             requested materials. Keep subtle accents and highlights legible at this size, with \
             a clear silhouette and restrained detail. Use clean alpha transparency. {placement}"
        ))
    }

    pub(crate) fn admits(&self, reference_revision_id: Option<Uuid>) -> bool {
        let valid_reference = match reference_revision_id {
            Some(id) => self.piece.uses_ready() && !id.is_nil(),
            None => !self.piece.uses_ready(),
        };
        !self.kit_id.is_nil()
            && self.name.encode_utf16().count() <= ASSET_NAME_MAX_CHARS
            && valid_asset_name(Some(&self.name)).is_ok_and(|name| name == self.name)
            && valid_reference
            && self.planned_pieces.as_ref().is_none_or(|pieces| {
                pieces.len() <= 6
                    && pieces.contains(&self.piece)
                    && pieces.iter().enumerate().all(|(index, piece)| {
                        !pieces[..index].contains(piece)
                            && (!piece.uses_ready() || pieces.contains(&UiKitPiece::Ready))
                    })
            })
    }

    pub(crate) fn append_direction(
        &self,
        prompt: &mut String,
        reference: Option<&[u8]>,
        target: Option<TargetSize>,
    ) {
        prompt.push_str("\n\n");
        prompt.push_str(self.piece.direction());
        if self.piece.uses_ready() {
            if let (Some(bytes), Some(size)) = (reference, target)
                && let Some([left, top, right, bottom]) = ready_margins(bytes, size)
            {
                prompt.push_str(&format!(
                    " On the {} x {} grid, keep the exact outer margins of the Ready silhouette: \
                     {left} px left, {top} px top, {right} px right, {bottom} px bottom. \
                     These margins are already part of the canvas. Do not scale or recenter it.",
                    size.width, size.height
                ));
            }
            prompt.push_str(
                " Preserve the Ready image's shape, scale, position, corners, border and alpha \
                 mask. Leave all pixels of the frame and corner details intact. Keep the face \
                 fully painted wherever it was opaque. Keep the same transparent margins. \
                 Do not add a shadow, outline or extra padding.",
            );
        }
        prompt.push_str(
            " Return only that piece, with transparent pixels around it. No text, letters, numbers, \
             labels, logos, watermarks, glyphs, pseudo-writing or marks that resemble lettering \
             anywhere, even if the description or a Reference includes them. The game supplies \
             all text independently.",
        );
    }
}

// Only measure the approved button at its actual logical resolution. An older
// high-resolution Source must never supply pixel counts for a smaller grid.
fn ready_margins(bytes: &[u8], target: TargetSize) -> Option<[u32; 4]> {
    let TargetSize { width, height } = target;
    if !matches!((width, height), (72, 24) | (120, 40)) {
        return None;
    }
    let decoder = bounded_png_decoder(bytes).ok()?;
    if decoder.dimensions() != (width, height) {
        return None;
    }
    let pixels = image::DynamicImage::from_decoder(decoder)
        .ok()?
        .into_rgba8();
    let mut margins = [width, height, width, height];
    for (x, y, pixel) in pixels.enumerate_pixels() {
        if pixel[3] >= 128 {
            margins[0] = margins[0].min(x);
            margins[1] = margins[1].min(y);
            margins[2] = margins[2].min(width - 1 - x);
            margins[3] = margins[3].min(height - 1 - y);
        }
    }
    (margins[0] < width).then_some(margins)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};
    use std::io::Cursor;

    #[test]
    fn state_prompts_measure_only_the_matching_ready_silhouette() {
        for (width, height) in [(72, 24), (120, 40)] {
            let size = TargetSize { width, height };
            let mut ready = RgbaImage::new(width, height);
            let encode = |image: &RgbaImage| {
                let mut buffer = Cursor::new(Vec::new());
                image
                    .write_to(&mut buffer, image::ImageFormat::Png)
                    .unwrap();
                buffer.into_inner()
            };
            assert_eq!(ready_margins(&encode(&ready), size), None);
            ready.put_pixel(0, 0, Rgba([0, 0, 0, 127]));
            ready.put_pixel(1, 2, Rgba([0, 0, 0, 128]));
            ready.put_pixel(width - 4, height - 5, Rgba([0, 0, 0, 255]));
            let bytes = encode(&ready);
            assert_eq!(ready_margins(&bytes, size), Some([1, 2, 3, 4]));
            assert_eq!(ready_margins(&bytes[..12], size), None);
            for piece in [
                UiKitPiece::Waiting,
                UiKitPiece::Unavailable,
                UiKitPiece::Frame,
            ] {
                let kit = UiKitIntent {
                    piece,
                    kit_id: Uuid::new_v4(),
                    name: "Brass".into(),
                    planned_pieces: None,
                };
                let mut prompt = String::new();
                kit.append_direction(&mut prompt, Some(&bytes), Some(size));
                assert_eq!(
                    prompt.contains("1 px left, 2 px top, 3 px right, 4 px bottom"),
                    piece.uses_ready()
                );
            }
        }
    }
}
