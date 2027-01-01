//! What a view request saves and what it tells the provider.

use crate::{
    assets::ASSET_NAME_MAX_CHARS,
    generation::{ArtType, GenerationSettings, Grid, TargetSize},
};
use serde::{Deserialize, Serialize};
use std::ops::RangeInclusive;
use uuid::Uuid;

const VIEW_SIZES: RangeInclusive<u32> = 16..=128;
const ITEM_MAX_LENGTH: usize = 24;
const NAME_MAX_LENGTH: usize = 80;
const MAX_EQUIPMENT: usize = 4;
/// Leaves room for the character and the facing in an Asset name.
const ACTION_IN_NAME: usize = 40;

/// Where the character looks on the screen, clockwise. South faces the player.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum Facing {
    N,
    Ne,
    E,
    Se,
    S,
    Sw,
    W,
    Nw,
}

/// Where the camera stands. It stays the same while the facing changes.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CameraAngle {
    Side,
    LowTopDown,
    HighTopDown,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Held {
    Hand,
    Arm,
}

/// The character's own left or right.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Side {
    Left,
    Right,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CarriedItem {
    pub item: String,
    pub held: Held,
    pub side: Side,
}

/// What every view of one character shares.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewPlan {
    pub camera: CameraAngle,
    pub equipment: Vec<CarriedItem>,
}

/// The character and the side an approved view shows.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SavedView {
    pub character_asset_id: Uuid,
    pub character_name: String,
    pub facing: Facing,
}

/// One request draws one facing of one approved character.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ViewIntent {
    pub character_asset_id: Uuid,
    pub character_name: String,
    pub facing: Facing,
    pub plan: ViewPlan,
}

pub(crate) fn valid_view_size(size: TargetSize) -> bool {
    size.width == size.height && VIEW_SIZES.contains(&size.width)
}

fn valid_words(text: &str, max: usize) -> bool {
    !text.is_empty()
        && text.trim() == text
        && text.encode_utf16().count() <= max
        && !text.chars().any(char::is_control)
}

fn shortened(text: &str, room: usize) -> &str {
    let mut units = 0;
    let end = text
        .char_indices()
        .find(|(_, character)| {
            units += character.len_utf16();
            units > room
        })
        .map_or(text.len(), |(index, _)| index);
    text[..end].trim_end()
}

impl Facing {
    pub(super) const RING: [Self; 8] = [
        Self::N,
        Self::Ne,
        Self::E,
        Self::Se,
        Self::S,
        Self::Sw,
        Self::W,
        Self::Nw,
    ];

    fn name(self) -> &'static str {
        match self {
            Self::N => "north",
            Self::Ne => "north-east",
            Self::E => "east",
            Self::Se => "south-east",
            Self::S => "south",
            Self::Sw => "south-west",
            Self::W => "west",
            Self::Nw => "north-west",
        }
    }

    fn direction(self) -> &'static str {
        match self {
            Self::N => "straight away from the viewer. Show the back; the face is hidden",
            Self::Ne => {
                "away from the viewer and to the right of the image. Show the back, turned right"
            }
            Self::E => "to the right of the image. Show the side",
            Self::Se => {
                "toward the viewer and to the right of the image. Show the front, turned right"
            }
            Self::S => "straight at the viewer. Show the front",
            Self::Sw => {
                "toward the viewer and to the left of the image. Show the front, turned left"
            }
            Self::W => "to the left of the image. Show the side",
            Self::Nw => {
                "away from the viewer and to the left of the image. Show the back, turned left"
            }
        }
    }

    /// Where the character's own left or right side is seen in this facing.
    fn seen_side(self, side: Side) -> &'static str {
        let quarter = match side {
            Side::Right => 2,
            Side::Left => 6,
        };
        match Self::RING[(self as usize + quarter) % 8] {
            Self::N => "on the far side of the body, away from the viewer",
            Self::Ne => "on the right of the image, on the far side of the body",
            Self::E => "on the right of the image",
            Self::Se => "on the right of the image, on the near side of the body",
            Self::S => "on the near side of the body, closest to the viewer",
            Self::Sw => "on the left of the image, on the near side of the body",
            Self::W => "on the left of the image",
            Self::Nw => "on the left of the image, on the far side of the body",
        }
    }
}

impl CameraAngle {
    fn direction(self) -> &'static str {
        match self {
            Self::Side => "at eye level, looking straight ahead. No top surfaces are visible",
            Self::LowTopDown => {
                "slightly above the character, looking down at a low angle. The top of the head and shoulders is just visible"
            }
            Self::HighTopDown => {
                "high above the character, looking down at a steep angle. The top of the head and shoulders is clearly visible and the body looks shorter"
            }
        }
    }
}

impl CarriedItem {
    fn direction(&self, facing: Facing) -> String {
        let side = match self.side {
            Side::Left => "left",
            Side::Right => "right",
        };
        let held = match self.held {
            Held::Hand => "in its own",
            Held::Arm => "on its own",
        };
        let limb = match self.held {
            Held::Hand => "hand",
            Held::Arm => "arm",
        };
        format!(
            "\n- {}: {held} {side} {limb}. In this view the {side} {limb} is {}.",
            self.item,
            facing.seen_side(self.side)
        )
    }
}

impl ViewIntent {
    pub(crate) fn valid(&self) -> bool {
        !self.character_asset_id.is_nil()
            && valid_words(&self.character_name, NAME_MAX_LENGTH)
            && self.plan.equipment.len() <= MAX_EQUIPMENT
            && self
                .plan
                .equipment
                .iter()
                .all(|carried| valid_words(&carried.item, ITEM_MAX_LENGTH))
    }

    /// Whether a request with these settings can ask for this view.
    pub(crate) fn admits(&self, settings: Option<GenerationSettings>) -> bool {
        self.valid()
            && settings.is_some_and(|settings| {
                settings.art_type == ArtType::PixelArt
                    && settings.grid == Grid::None
                    && settings.transparent_background
                    && settings.target_size.is_some_and(valid_view_size)
            })
    }

    /// The view's own Asset.
    pub(super) fn asset_name(&self) -> String {
        self.named("view")
    }

    /// The Asset of this direction's clip: "Knight, north-west walk".
    pub(super) fn clip_name(&self, action: &str) -> String {
        let words = action.to_lowercase().replace(char::is_control, " ");
        self.named(shortened(&words, ACTION_IN_NAME))
    }

    /// A long character name gives way to the direction.
    fn named(&self, what: &str) -> String {
        let ending = format!(", {} {what}", self.facing.name());
        let room = ASSET_NAME_MAX_CHARS - ending.encode_utf16().count();
        format!("{}{ending}", shortened(&self.character_name, room))
    }

    /// Camera, facing and equipment are told apart, so a turned character does
    /// not move the camera.
    fn placement(&self) -> String {
        let equipment = if self.plan.equipment.is_empty() {
            " Keep everything the character wears and carries on the same side of its own body as in the attached Reference.".to_owned()
        } else {
            self.plan
                .equipment
                .iter()
                .map(|carried| carried.direction(self.facing))
                .collect()
        };
        format!(
            "Camera: {}. The camera is the same in every view of this character.\n\n\
             Facing: {}. Only the character turns; it looks {}.\n\n\
             Equipment:{equipment}",
            self.plan.camera.direction(),
            self.facing.name(),
            self.facing.direction(),
        )
    }

    /// What a clip of this direction adds to its sprite sheet request. The
    /// attached Reference is the approved view of the same direction.
    pub(crate) fn clip_direction(&self, with_step: bool) -> String {
        let step = if with_step {
            "Image 1 is the attached Reference: the approved view of this direction. It gives the \
             character's look and the angle. Image 2 is one frame of the same action seen from \
             another direction. It gives the step only: how far the legs and arms swing. Do not \
             copy its facing, camera, face, clothes, colors or drawing.\n\n"
        } else {
            ""
        };
        format!(
            "{step}{}\n\n\
             The attached Reference already shows this camera and facing. Keep both in all four \
             poses: only the body moves, and it never turns toward another direction. The left \
             and right limbs are the character's own. Do not mirror or flip the attached \
             Reference or any pose, and keep every item in the hand or on the arm it belongs to. \
             Use the approved view as the scale guide for every cell: keep head size and limb \
             lengths fixed as the pose changes. Preserve equipment outlines, markings and colors \
             from frame to frame. Let the body hide an item on the far side instead of moving it \
             to the visible side.",
            self.placement()
        )
    }

    pub(crate) fn direction(&self, size: u32, reference: Option<&[u8]>) -> String {
        // The grid size alone leaves the generator free to change the subject's
        // scale with each turn. Use the same foreground threshold as review.
        let framing = reference
            .and_then(|png| crate::animations::decode(png).ok())
            .filter(|image| image.dimensions() == (size, size))
            .and_then(|image| super::picture::vertical_extent(&image))
            .map(|(top, bottom)| {
                format!(
                    " The reference silhouette is {} of {size} pixels tall, including equipment. \
                     Match that height as closely as the camera allows. Approximate transparent \
                     margins in grid pixels: top {top}, bottom {}. Keep the same zoom even in a narrow side view.",
                    bottom - top + 1,
                    size - bottom - 1
                )
            })
            .unwrap_or_default();
        format!(
            "Draw the attached character again, standing still, seen from one direction.\n\n\
             {}\n\n\
             Do not mirror or flip the attached Reference. Draw the side of the character that \
             this direction really shows, with every item in the hand or on the arm it belongs \
             to.\n\n\
             Draw exactly one whole character on a square canvas with a real transparent \
             background and clear transparent margins on all four sides. Keep the identity, \
             proportions, scale and colors of the attached Reference. Use pixel art that reads \
             at a logical size of {size} by {size} pixels, with hard-edged square pixels on one \
             grid, no antialiasing and no gradients. Draw emblems, such as one on a shield, in the \
             same shape as in the Reference, with no line thinner than one logical pixel. Stand the feet on one flat horizontal \
             baseline near the bottom.{framing} No ground, shadow, second pose, text or labels.",
            self.placement()
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_same_hand_changes_its_place_on_the_image_with_the_facing() {
        let seen = [Facing::S, Facing::N, Facing::E, Facing::W].map(|f| f.seen_side(Side::Right));
        assert!(seen[0].contains("left of the image"));
        assert!(seen[1].contains("right of the image"));
        assert!(seen[2].contains("near side"));
        assert!(seen[3].contains("far side"));
        assert!(
            Facing::S
                .seen_side(Side::Left)
                .contains("right of the image")
        );
    }

    #[test]
    fn a_long_character_name_leaves_room_for_the_direction() {
        let mut view = ViewIntent {
            character_asset_id: Uuid::new_v4(),
            character_name: "Knight".into(),
            facing: Facing::Nw,
            plan: ViewPlan {
                camera: CameraAngle::Side,
                equipment: vec![],
            },
        };
        assert_eq!(view.asset_name(), "Knight, north-west view");
        view.character_name = "K".repeat(80);
        assert_eq!(view.asset_name().len(), ASSET_NAME_MAX_CHARS);
        assert!(view.asset_name().ends_with(", north-west view"));
    }
}
