//! Where each picture of a saved tileset stands, and the record of the local
//! step that wrote it.

use super::{
    ATLAS_COLUMNS, EXTRA_TILES_EACH, PlatformSet, TextureRepeat, TileNumber, TilesetContent,
    request::set_size,
};
use crate::{storage::project_files::LocalGeneration, styles::Palette};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Local work the user can ask for. None of it sends an AI request.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum TilesetStep {
    /// Only the cut and the join work, for opening the set in the Editor.
    Prepare {},
    Fill {
        tiles: Vec<TileNumber>,
    },
    ExtraTiles {},
    ThinPieces {},
}

/// What a saved tileset record did to its input.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub(crate) enum RecordedStep {
    Prepare {},
    Fill {
        tiles: Vec<TileNumber>,
    },
    ExtraTiles {},
    ThinPieces {},
    /// Only on an approved Revision. `accepted_faults` is true when a check had
    /// failed and the user approved the tileset anyway.
    Approve {
        accepted_faults: bool,
    },
}

impl From<TilesetStep> for RecordedStep {
    fn from(step: TilesetStep) -> Self {
        match step {
            TilesetStep::Prepare {} => Self::Prepare {},
            TilesetStep::Fill { tiles } => Self::Fill { tiles },
            TilesetStep::ExtraTiles {} => Self::ExtraTiles {},
            TilesetStep::ThinPieces {} => Self::ThinPieces {},
        }
    }
}

/// Extra pictures for the flat top and the solid tile.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Extras {
    pub flat_top: u8,
    pub solid: u8,
}

impl Extras {
    pub(super) const FULL: Self = Self {
        flat_top: EXTRA_TILES_EACH,
        solid: EXTRA_TILES_EACH,
    };
}

/// A tile put together on this computer, and the tiles its top left, top right,
/// bottom left and bottom right quarters came from.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FilledTile {
    pub tile: TileNumber,
    pub sources: [TileNumber; 4],
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub(crate) enum TilesetLayout {
    /// Square cells without gaps. Tile n is cell n - 1; the extra flat tops and
    /// then the extra solid tiles follow the set. An empty cell is a tile that
    /// is missing.
    Platform {
        tile_size: u32,
        #[serde(with = "set_size")]
        set: PlatformSet,
        extras: Extras,
        filled: Vec<FilledTile>,
    },
    Texture {
        tile_size: u32,
        repeats: TextureRepeat,
    },
}

impl TilesetLayout {
    /// Columns and rows of cells.
    pub(crate) fn grid(&self) -> (u32, u32) {
        match self {
            Self::Platform { set, extras, .. } => {
                let pictures =
                    set.tiles().count() as u32 + u32::from(extras.flat_top + extras.solid);
                (ATLAS_COLUMNS, pictures.div_ceil(ATLAS_COLUMNS))
            }
            Self::Texture { .. } => (1, 1),
        }
    }

    pub(crate) fn tile_size(&self) -> u32 {
        match self {
            Self::Platform { tile_size, .. } | Self::Texture { tile_size, .. } => *tile_size,
        }
    }

    pub(crate) fn dimensions(&self) -> (u32, u32) {
        let (columns, rows) = self.grid();
        (columns * self.tile_size(), rows * self.tile_size())
    }

    /// Whether a request for `content` can lead to this layout.
    pub(crate) fn follows(&self, content: &TilesetContent, wanted_size: u32) -> bool {
        if self.tile_size() != wanted_size {
            return false;
        }
        match (self, content) {
            (
                Self::Platform {
                    set,
                    extras,
                    filled,
                    ..
                },
                TilesetContent::Platform { set: asked, .. },
            ) => {
                (set == asked || *set == PlatformSet::AnyShape)
                    && [Extras::default(), Extras::FULL].contains(extras)
                    && filled.iter().all(|filled| set.contains(filled.tile))
            }
            (Self::Texture { repeats, .. }, TilesetContent::Texture { repeats: asked, .. }) => {
                repeats == asked
            }
            _ => false,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct TilesetRecipe {
    pub(crate) input_result_id: Uuid,
    pub(crate) input_sha256: String,
    pub(crate) layout: TilesetLayout,
    pub(crate) step: RecordedStep,
    /// The Palette Lock applied after the cut and the joins.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) palette: Option<Palette>,
}

impl TilesetRecipe {
    pub(crate) fn is_operation(local: &LocalGeneration) -> bool {
        local.operation == "tileset"
    }

    pub(crate) fn from_record(local: &LocalGeneration) -> Option<Self> {
        if !Self::is_operation(local)
            || local.algorithm_version != "1"
            || local.selection_id.is_some()
            || local.selection_sha256.is_some()
            || local.local_seed.is_some()
        {
            return None;
        }
        let recipe: Self = serde_json::from_value(serde_json::json!(local.parameters)).ok()?;
        let tiles_named = match &recipe.step {
            RecordedStep::Fill { tiles } => !tiles.is_empty(),
            _ => true,
        };
        (!recipe.input_result_id.is_nil() && tiles_named).then_some(recipe)
    }

    pub(crate) fn to_record(&self) -> LocalGeneration {
        let parameters = serde_json::to_value(self)
            .and_then(serde_json::from_value)
            .expect("A tileset recipe is a JSON object");
        LocalGeneration {
            selection_id: None,
            selection_sha256: None,
            operation: "tileset".into(),
            parameters,
            local_seed: None,
            algorithm_version: "1".into(),
        }
    }
}
