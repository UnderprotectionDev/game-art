use crate::assets::{ASSET_NAME_MAX_CHARS, valid_asset_name};
use crate::generation::{ArtType, GenerationSettings, TargetSize};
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
                 and a calm, blank central field. Keep the straight runs even, with consistent \
                 weight and construction at all four corners. Keep the requested finish or \
                 ornaments legible at the target size. Leave room for the game to overlay its \
                 own title and content."
            }
            Self::Frame => {
                "Draw one front-on decorative game UI frame with a transparent opening and an \
                 even, continuous border."
            }
            Self::Ready => {
                "Draw one front-on game button face in its Ready state. Make it look active and \
                 leave the label area blank."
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

    pub(crate) fn append_direction(&self, prompt: &mut String) {
        prompt.push_str("\n\n");
        prompt.push_str(self.piece.direction());
        if self.piece.uses_ready() {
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
