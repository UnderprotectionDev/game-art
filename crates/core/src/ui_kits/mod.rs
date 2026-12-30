use crate::assets::{ASSET_NAME_MAX_CHARS, valid_asset_name};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub(crate) const INTENT: &str = "uiKit";

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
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
                 and a calm, blank central field. Leave room for the game to overlay its own \
                 title and content."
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
                "Draw the Waiting state of the attached game button. Keep its exact shape, \
                 proportions, corners, border and alignment. Dim the face to signal waiting and \
                 leave the label area blank."
            }
            Self::Unavailable => {
                "Draw the Unavailable state of the attached game button. Keep its exact shape, \
                 proportions, corners, border and alignment. Mute the colors to signal that it \
                 is disabled and leave the label area blank."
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
        prompt.push_str(
            " Return only that piece, with transparent pixels around it. No text, letters, numbers, \
             labels, logos, watermarks, glyphs, pseudo-writing or marks that resemble lettering \
             anywhere, even if the description or a Reference includes them. The game supplies \
             all text independently.",
        );
    }
}
