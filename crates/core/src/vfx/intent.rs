use super::*;
use crate::generation::{ArtType, GenerationSettings, Grid};

/// Parts are joined into one picture before they are sent.
pub const VFX_PART_LIMIT: usize = 3;

/// What a saved picture gives a new effect.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum VfxPartRole {
    Glow,
    Ring,
    Sparks,
    Smoke,
}

impl VfxPartRole {
    /// The role a Generation Record saves.
    pub(crate) fn role(self) -> &'static str {
        match self {
            Self::Glow => "glow",
            Self::Ring => "ring",
            Self::Sparks => "sparks",
            Self::Smoke => "smoke",
        }
    }

    pub(super) fn direction(self) -> &'static str {
        match self {
            Self::Glow => "the glow. Keep its shape and colour.",
            Self::Ring => "the ring. Keep its shape and colour.",
            Self::Sparks => "sparks. Use their colour only.",
            Self::Smoke => "smoke. Keep its shape and colour.",
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxPart {
    pub result_id: Uuid,
    pub role: VfxPartRole,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum VfxKind {
    Aura,
    Cast,
    Impact,
    Projectile,
}

impl VfxKind {
    pub(super) fn subject(self) -> &'static str {
        match self {
            Self::Aura => "aura",
            Self::Cast => "spell cast",
            Self::Impact => "impact",
            Self::Projectile => "projectile",
        }
    }
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxIntent {
    pub effect: VfxKind,
    pub plays: ClipPlays,
    pub frames: u8,
    /// From left to right in the joined picture. Empty for a text-only effect.
    pub parts: Vec<VfxPart>,
}

impl VfxIntent {
    pub(crate) fn admits(&self, settings: Option<GenerationSettings>) -> bool {
        matches!(self.frames, 4 | 6 | 8)
            && self.parts.len() <= VFX_PART_LIMIT
            && self.parts.iter().enumerate().all(|(index, part)| {
                self.parts[..index]
                    .iter()
                    .all(|other| other.result_id != part.result_id)
            })
            && settings.is_some_and(|settings| {
                settings.art_type == ArtType::PixelArt
                    && settings.grid == Grid::None
                    && settings.transparent_background
                    && settings.target_size.is_some_and(|size| {
                        size.width == size.height && matches!(size.width, 64 | 96 | 128)
                    })
            })
    }
}
