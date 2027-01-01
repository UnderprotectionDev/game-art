//! Saved tilesets: look at one, work on it and approve it. An AI answer stays
//! as it came; its cut and joined form exists in memory until a step or an
//! approval saves it.

use super::{
    Extras, FilledTile, PlatformCheck, PlatformSet, TerrainFault, TerrainJoinCheck, TerrainSide,
    TerrainSources, TerrainTile, TextureRepeat, TilesetContent, TilesetError, TilesetStep,
    atlas::{PlatformTiles, seams},
    check_tile_size,
    layout::{RecordedStep, TilesetLayout, TilesetRecipe},
    listing::{self, FactState, Tileset},
    prepare_texture,
    request::set_size,
    terrain::{SharedEdges, TERRAIN_COLUMNS, TerrainArt, arrange, check_texture, take_apart},
    terrain_project::RebuiltAtlas,
    texture::art_needed,
};
use crate::{
    ActionId,
    assets::{Approval, ApprovalCommitError, ApprovalError, ResultMetadata, commit_approval},
    editing::{PaletteLockError, constrain_colors},
    projects::{OwnedProject, ProjectError, Projects},
    storage::{
        project_files::{self, PublishError, StoredTileset},
        thumbnails::ThumbnailCache,
    },
    styles::Palette,
};
use image::{DynamicImage, ImageDecoder, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

/// Width and height of the cover of one texture or terrain.
const TEXTURE_COVER: u32 = 48;

/// The provider draws about 1254 pixels square. Cutting more than this would
/// hold hundreds of megabytes.
const MAX_SOURCE_PIXELS: u64 = 4096 * 4096;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TilesetWorkError {
    #[error(
        "This action was already saved with different settings. Try again to save a new result."
    )]
    ActionConflict,
    #[error("Open the project first")]
    ProjectRequired,
    #[error("The saved tileset is unavailable or invalid")]
    ArtifactUnavailable,
    #[error("The generated image does not follow the tile layout")]
    SheetUnreadable,
    #[error("The step does not fit this tileset")]
    StepNotAllowed,
    #[error("The tileset has missing tiles")]
    TilesMissing,
    #[error("Failed checks need an explicit confirmation")]
    FaultsNotAccepted,
    #[error("The tileset exceeds the local processing budget")]
    ProcessingLimit,
    #[error("The preview changed; review it again")]
    StalePreview,
    #[error("The tileset has already been approved")]
    AlreadyApproved,
    #[error("Another version of this candidate is approved")]
    SetDecided,
    #[error("The correction must belong to the active parent Revision")]
    CorrectionParentInvalid,
    #[error("Enter an Asset name of 1 to 80 characters")]
    NameRequired,
    #[error("The two textures do not fit together")]
    SourcesDontFit,
    #[error("A source texture changed; look at it again")]
    SourceChanged,
    #[error("A source texture cannot be read")]
    SourceUnavailable,
    #[error("Could not save the tileset")]
    WriteFailed,
    /// Leaves the core as [`TilesetStepResult::StorageFull`].
    #[error("The disk has no room for the tileset")]
    #[serde(skip)]
    StorageFull { needed_bytes: u64 },
}

impl From<PublishError> for TilesetWorkError {
    fn from(error: PublishError) -> Self {
        match error {
            PublishError::ActionConflict => Self::ActionConflict,
            PublishError::StorageFull { needed_bytes } => Self::StorageFull { needed_bytes },
            PublishError::Project(_) => Self::WriteFailed,
        }
    }
}

/// How saving a result ended, as it crosses the process boundary.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all_fields = "camelCase")]
pub enum TilesetStepResult {
    Ok(ResultMetadata),
    StorageFull { needed_bytes: u64 },
    Err(TilesetWorkError),
}

impl From<Result<ResultMetadata, TilesetWorkError>> for TilesetStepResult {
    fn from(result: Result<ResultMetadata, TilesetWorkError>) -> Self {
        match result {
            Ok(saved) => Self::Ok(saved),
            Err(TilesetWorkError::StorageFull { needed_bytes }) => {
                Self::StorageFull { needed_bytes }
            }
            Err(error) => Self::Err(error),
        }
    }
}

impl From<TilesetError> for TilesetWorkError {
    fn from(error: TilesetError) -> Self {
        match error {
            TilesetError::Cancelled => Self::ProjectRequired,
            TilesetError::SheetTooSmall | TilesetError::SheetShape => Self::SheetUnreadable,
            TilesetError::TileSize | TilesetError::NoDonor(_) => Self::ArtifactUnavailable,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AtlasGrid {
    pub columns: u32,
    pub rows: u32,
}

/// Pixels that jump where two copies meet, before and after the join work.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SeamCount {
    pub source: u32,
    pub prepared: u32,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TextureSeams {
    pub left_to_right: SeamCount,
    /// `None` for a texture that only repeats sideways.
    pub top_to_bottom: Option<SeamCount>,
}

/// The side of a terrain tile that a result matched to its neighbours.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MatchedEdge {
    pub tile: TerrainTile,
    pub side: TerrainSide,
    pub pixels: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum TilesetDetail {
    Platform {
        #[serde(with = "set_size")]
        set: PlatformSet,
        atlas: AtlasGrid,
        extras: Extras,
        filled: Vec<FilledTile>,
        check: PlatformCheck,
    },
    Texture {
        repeats: TextureRepeat,
        #[serde(rename = "terrainEligible")]
        terrain_eligible: bool,
        seams: TextureSeams,
    },
    Terrain {
        atlas: AtlasGrid,
        joins: TerrainJoinCheck,
        faults: Vec<TerrainFault>,
        matched: Option<MatchedEdge>,
    },
}

impl TilesetDetail {
    fn has_missing_tiles(&self) -> bool {
        matches!(self, Self::Platform { check, .. } if !check.missing.is_empty())
    }

    /// Something a person should look at before approving.
    fn has_faults(&self) -> bool {
        match self {
            Self::Platform { check, .. } => {
                !check.blocked_sides.is_empty()
                    || check
                        .joins
                        .as_ref()
                        .is_some_and(|joins| !joins.breaks.is_empty())
            }
            Self::Texture { seams, .. } => {
                seams.left_to_right.prepared > 0
                    || seams.top_to_bottom.is_some_and(|seam| seam.prepared > 0)
            }
            Self::Terrain { joins, .. } => joins.has_breaks(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TilesetInspection {
    pub result_id: Uuid,
    /// Of the picture, so that a step or an approval covers what was seen.
    pub sha256: String,
    pub width: u32,
    pub height: u32,
    pub tile_size: u32,
    pub detail: TilesetDetail,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TilesetCover {
    pub tiles: Option<u8>,
    pub fault_tiles: usize,
}

pub struct InspectedTileset {
    pub inspection: TilesetInspection,
    /// The whole tile set, or the prepared texture.
    pub image: Vec<u8>,
    /// A texture cut straight out of the AI answer, without the join work.
    pub source: Option<Vec<u8>>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DeriveTilesetInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub expected_sha256: String,
    pub step: TilesetStep,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApproveTilesetInput {
    pub project_id: Uuid,
    pub result_id: Uuid,
    pub expected_sha256: String,
    /// Required for a new Asset; a later Revision keeps the name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// True after the user accepts joins, sides or seams that failed.
    pub accept_faults: bool,
    /// Correlates one approval attempt with the diagnostics.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operation_id: Option<Uuid>,
}

enum Tiles {
    Platform(PlatformTiles),
    Texture {
        repeats: TextureRepeat,
        /// Cut out of the AI answer without the join work.
        source: RgbaImage,
        prepared: RgbaImage,
    },
    Terrain {
        tiles: Vec<RgbaImage>,
        /// The textures the atlas was made from.
        art: TerrainArt,
    },
}

/// One result, decoded, with the picture the user sees.
struct OpenedTileset {
    stored: StoredTileset,
    layout: TilesetLayout,
    tiles: Tiles,
    png: Vec<u8>,
    sha256: String,
}

/// An open Project leased for tileset work, so that image work never holds the
/// caller's Projects state.
pub struct ProjectTilesets {
    pub(crate) project: Arc<OwnedProject>,
}

pub fn prepare_tilesets(
    projects: &Projects,
    project_id: Uuid,
) -> Result<ProjectTilesets, TilesetWorkError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(|project| ProjectTilesets { project })
        .ok_or(TilesetWorkError::ProjectRequired)
}

impl ProjectTilesets {
    /// Read from the project's own records, so it needs neither the job journal
    /// nor a connection.
    pub fn list(self) -> Result<Vec<Tileset>, TilesetWorkError> {
        let project_id = self.project.project.id;
        self.while_open(|| {
            let folder = &self.project.project.folder;
            let mut tilesets = project_files::tileset_facts(folder, &self.project.cancellation)
                .map(listing::group)
                .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
            self.compare_sources(&mut tilesets)?;
            Ok(tilesets)
        })
        .inspect_err(|error| tracing::warn!(%project_id, ?error, "Tileset list failed"))
    }

    /// A bounded cover, with full seam checks only for Revisions approved with faults.
    pub fn cover(
        self,
        result_id: Uuid,
        app_data: &std::path::Path,
    ) -> Result<(TilesetCover, Vec<u8>), TilesetWorkError> {
        self.while_open(|| {
            let token = &self.project.cancellation;
            let stored =
                project_files::load_tileset(&self.project.project.folder, result_id, token, true)
                    .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
            let origin = &stored.origin;
            let (art_type, tile_size) = (origin.art_type, origin.tile_size);
            let Some(content) = origin.content() else {
                return terrain_cover(&stored);
            };
            let tiles = match &stored.layout {
                Some(TilesetLayout::Platform { set, extras, .. }) => {
                    Some(set.tiles().count() as u8 + extras.flat_top + extras.solid)
                }
                _ => match content {
                    TilesetContent::Platform { set, .. } => Some(set.tiles().count() as u8),
                    TilesetContent::Texture { .. } => None,
                },
            };
            let cache = ThumbnailCache::new(app_data);
            let edge = if tiles.is_some() { 16 } else { TEXTURE_COVER };
            let key = project_files::png_hash(
                format!("tileset-cover-v1:{}:{}", result_id, stored.result.sha256).as_bytes(),
            );
            if !stored.accepted_faults()
                && let Some(png) = cache.read(&key, edge)
            {
                return Ok((
                    TilesetCover {
                        tiles,
                        fault_tiles: 0,
                    },
                    png,
                ));
            }
            let (image, fault_tiles) = match (content, &stored.layout) {
                (TilesetContent::Platform { set, .. }, None) => {
                    let sheet = decode_source(&stored.source_png)?;
                    let platform =
                        PlatformTiles::from_sheet(&sheet, *set, tile_size, art_type, token)?;
                    if platform.is_empty() {
                        return Err(TilesetWorkError::SheetUnreadable);
                    }
                    let cover = platform.cover_atlas(edge);
                    (self.constrain(cover, stored.palette.as_ref())?, 0)
                }
                (TilesetContent::Platform { .. }, Some(layout)) => {
                    let atlas = decode(&stored.png)?;
                    if atlas.dimensions() != layout.dimensions() {
                        return Err(TilesetWorkError::ArtifactUnavailable);
                    }
                    let cover = super::atlas::cover_from_atlas(&atlas, tile_size, edge);
                    let faults = if stored.accepted_faults() {
                        read_atlas(&atlas, layout, art_type)?
                            .check(token)?
                            .fault_tiles()
                    } else {
                        0
                    };
                    (cover, faults)
                }
                (TilesetContent::Texture { repeats, .. }, layout) => {
                    let texture = if layout.is_some() {
                        decode(&stored.png)?
                    } else {
                        let source = decode_source(&stored.source_png)?;
                        let prepared =
                            prepare_texture(&source, tile_size, *repeats, art_type, token)?
                                .prepared;
                        self.constrain(prepared, stored.palette.as_ref())?
                    };
                    (
                        imageops::resize(&texture, edge, edge, imageops::FilterType::Nearest),
                        0,
                    )
                }
            };
            let png = encode(image)?;
            if !stored.accepted_faults() {
                cache.write(&key, edge, &png);
            }
            Ok((TilesetCover { tiles, fault_tiles }, png))
        })
    }

    pub fn inspect(self, result_id: Uuid) -> Result<InspectedTileset, TilesetWorkError> {
        let project_id = self.project.project.id;
        self.while_open(|| {
            let opened = self.open(result_id)?;
            let source = match &opened.tiles {
                Tiles::Platform(_) | Tiles::Terrain { .. } => None,
                Tiles::Texture { source, .. } => Some(encode(source.clone())?),
            };
            Ok(InspectedTileset {
                inspection: self.measure(&opened)?,
                image: opened.png,
                source,
            })
        })
        .inspect_err(
            |error| tracing::warn!(%project_id, %result_id, ?error, "Tileset inspection failed"),
        )
    }

    pub fn derive(
        self,
        input: DeriveTilesetInput,
        action_id: ActionId,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let (project_id, input_result_id) = (input.project_id, input.result_id);
        let result = self.while_open(|| self.derive_open(input, action_id));
        match &result {
            Ok(saved) => {
                tracing::info!(%project_id, %input_result_id, result_id = %saved.result_id, "Tileset result saved");
            }
            Err(error) => {
                tracing::warn!(%project_id, %input_result_id, action_id = %action_id.get(), ?error, "Tileset step failed");
            }
        }
        result
    }

    fn derive_open(
        &self,
        input: DeriveTilesetInput,
        action_id: ActionId,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let mut opened = match self.open_seen(input.result_id, &input.expected_sha256) {
            Err(TilesetWorkError::ArtifactUnavailable)
                if matches!(input.step, TilesetStep::Resize { .. })
                    && project_files::tileset_answer_is_gone(
                        &self.project.project.folder,
                        input.result_id,
                    ) =>
            {
                return Err(TilesetWorkError::StepNotAllowed);
            }
            opened => opened?,
        };
        let mut copies = None;
        let step = match &input.step {
            TilesetStep::Prepare {} if opened.stored.layout.is_none() => RecordedStep::Prepare {},
            TilesetStep::Prepare {} => return Err(TilesetWorkError::StepNotAllowed),
            TilesetStep::Fill { .. } | TilesetStep::ExtraTiles {} | TilesetStep::ThinPieces {} => {
                self.work_on_platform(&mut opened, &input.step)?
            }
            TilesetStep::Resize { tile_size } => self.resize(&mut opened, *tile_size)?,
            TilesetStep::MatchEdge { tile, side } => self.match_edge(&mut opened, *tile, *side)?,
            TilesetStep::Rebuild { sources } => {
                let (step, pngs) = self.rebuild(&mut opened, sources)?;
                copies = Some(pngs);
                step
            }
        };
        let recipe = opened.recipe(step);
        Ok(project_files::publish_tileset_result(
            &self.project,
            &opened.stored.result,
            &opened.png,
            &recipe,
            copies
                .as_ref()
                .map(|copies| copies.each_ref().map(Vec::as_slice)),
            action_id,
        )?)
    }

    fn work_on_platform(
        &self,
        opened: &mut OpenedTileset,
        step: &TilesetStep,
    ) -> Result<RecordedStep, TilesetWorkError> {
        let Tiles::Platform(tiles) = &mut opened.tiles else {
            return Err(TilesetWorkError::StepNotAllowed);
        };
        let recorded = tiles
            .apply(step, &self.project.cancellation)?
            .ok_or(TilesetWorkError::StepNotAllowed)?;
        opened.layout = tiles.layout();
        // Joining two tiles can mix their colours, so the lock runs again.
        opened.png = self
            .finish(tiles.atlas(), opened.stored.palette.as_ref())?
            .1;
        Ok(recorded)
    }

    /// Cut the texture again from its AI answer. A bigger tile than the answer
    /// can fill would only be the old picture enlarged.
    fn resize(
        &self,
        opened: &mut OpenedTileset,
        tile_size: u32,
    ) -> Result<RecordedStep, TilesetWorkError> {
        let Tiles::Texture { repeats, .. } = opened.tiles else {
            return Err(TilesetWorkError::StepNotAllowed);
        };
        let answer = decode_source(&opened.stored.source_png)?;
        let needed = art_needed(tile_size, repeats);
        if check_tile_size(tile_size).is_err()
            || tile_size == opened.layout.tile_size()
            || answer.width() < needed.0
            || answer.height() < needed.1
        {
            return Err(TilesetWorkError::StepNotAllowed);
        }
        let art_type = opened.stored.origin.art_type;
        let cancellation = &self.project.cancellation;
        let texture = prepare_texture(&answer, tile_size, repeats, art_type, cancellation)?;
        opened.layout = TilesetLayout::Texture { tile_size, repeats };
        opened.png = self
            .finish(texture.prepared, opened.stored.palette.as_ref())?
            .1;
        Ok(RecordedStep::Resize {})
    }

    fn match_edge(
        &self,
        opened: &mut OpenedTileset,
        tile: TerrainTile,
        side: TerrainSide,
    ) -> Result<RecordedStep, TilesetWorkError> {
        let Tiles::Terrain { tiles, art } = &mut opened.tiles else {
            return Err(TilesetWorkError::StepNotAllowed);
        };
        let before = arrange(tiles, art.size());
        let index = usize::from(tile.get() - 1);
        let edges = SharedEdges::find(tiles, art);
        tiles[index] = edges
            .match_side(tile, &tiles[index], side, art)
            .ok_or(TilesetWorkError::StepNotAllowed)?;
        let atlas = arrange(tiles, art.size());
        let (atlas, png) = self.finish(atlas, opened.stored.palette.as_ref())?;
        opened.png = png;
        let pixels = before
            .pixels()
            .zip(atlas.pixels())
            .filter(|(before, after)| before != after)
            .count() as u32;
        Ok(RecordedStep::MatchEdge { tile, side, pixels })
    }

    /// The same two Assets as they are now. Nothing of the old atlas stays, so
    /// its Palette Lock and its edits go with it.
    fn rebuild(
        &self,
        opened: &mut OpenedTileset,
        sources: &TerrainSources,
    ) -> Result<(RecordedStep, [Vec<u8>; 2]), TilesetWorkError> {
        let stored = &opened.stored;
        let atlas = RebuiltAtlas {
            sources: &stored
                .terrain
                .as_ref()
                .ok_or(TilesetWorkError::StepNotAllowed)?
                .sources,
            art_type: stored.origin.art_type,
        };
        let loaded = self.load_sources(sources, Some(&atlas))?;
        if loaded.art_type != opened.stored.origin.art_type {
            return Err(TilesetWorkError::SourcesDontFit);
        }
        let art = &loaded.art;
        let tiles = art.draw_tiles(TerrainTile::all(), &self.project.cancellation)?;
        opened.png = encode(arrange(&tiles, art.size()))?;
        opened.layout = TilesetLayout::Terrain {
            tile_size: art.size(),
        };
        opened.stored.palette = None;
        let step = RecordedStep::Rebuild {
            sources: Box::new(loaded.recorded),
        };
        Ok((step, loaded.pngs))
    }

    pub fn approve(
        self,
        input: ApproveTilesetInput,
        action_id: ActionId,
    ) -> Result<Approval, TilesetWorkError> {
        let (project_id, result_id) = (input.project_id, input.result_id);
        let operation_id = input.operation_id;
        let result = self.while_open(|| self.approve_open(input, action_id));
        match &result {
            Ok(approval) => {
                tracing::info!(%project_id, %result_id, ?operation_id, asset_id = %approval.asset_id, revision_id = %approval.revision_id, "Tileset approved");
            }
            Err(error) => {
                tracing::warn!(%project_id, %result_id, ?operation_id, ?error, "Tileset approval failed");
            }
        }
        result
    }

    fn approve_open(
        &self,
        input: ApproveTilesetInput,
        action_id: ActionId,
    ) -> Result<Approval, TilesetWorkError> {
        let opened = self.open_seen(input.result_id, &input.expected_sha256)?;
        if opened.stored.approved {
            return Err(TilesetWorkError::AlreadyApproved);
        }
        if let Some(terrain) = &opened.stored.terrain {
            self.require_current_sources(&terrain.sources)?;
        }
        let detail = self.measure(&opened)?.detail;
        if detail.has_missing_tiles() {
            return Err(TilesetWorkError::TilesMissing);
        }
        let accepted_faults = detail.has_faults();
        if accepted_faults && !input.accept_faults {
            return Err(TilesetWorkError::FaultsNotAccepted);
        }
        let recipe = opened.recipe(RecordedStep::Approve { accepted_faults });
        let place = opened.stored.origin.place();
        let mut decided = false;
        let approval = commit_approval(
            &self.project,
            input.result_id,
            action_id,
            input.name.as_deref(),
            |records, cancellation| {
                let content = project_files::tileset_approval_content(
                    records,
                    &opened.stored.result,
                    opened.png,
                    &recipe,
                    cancellation,
                )?;
                // Read while no other approval can be saved.
                if content.correction_parent().is_none() {
                    let folder = &self.project.project.folder;
                    let facts = project_files::tileset_facts(folder, cancellation)?;
                    let approved: Vec<_> = facts
                        .iter()
                        .filter(|fact| fact.origin.place() == place)
                        .filter_map(|fact| match &fact.state {
                            FactState::Revision { revision, .. } => {
                                Some(revision.candidate_result_id)
                            }
                            _ => None,
                        })
                        .collect();
                    // One slot becomes one Asset. The same approval again
                    // returns what it saved.
                    decided = !approved.is_empty() && !approved.contains(&input.result_id);
                    if decided {
                        return Err(ProjectError::RecordInvalid);
                    }
                }
                Ok(content)
            },
        );
        if decided {
            return Err(TilesetWorkError::SetDecided);
        }
        approval.map_err(|error| match error {
            ApprovalCommitError::ActionConflict => TilesetWorkError::ActionConflict,
            ApprovalCommitError::Approval(error) => match error {
                ApprovalError::ProjectRequired => TilesetWorkError::ProjectRequired,
                ApprovalError::AlreadyApproved | ApprovalError::UiKitPieceApproved => {
                    TilesetWorkError::AlreadyApproved
                }
                ApprovalError::CorrectionParentInvalid => TilesetWorkError::CorrectionParentInvalid,
                ApprovalError::NameRequired => TilesetWorkError::NameRequired,
                ApprovalError::WriteFailed => TilesetWorkError::WriteFailed,
                ApprovalError::ArtifactUnavailable
                | ApprovalError::StalePreview
                | ApprovalError::PreparationRequired
                | ApprovalError::TilesetCheckRequired
                | ApprovalError::ReferenceCheckRequired
                | ApprovalError::TagsInvalid => TilesetWorkError::ArtifactUnavailable,
            },
        })
    }

    /// A Project that closes during the work makes every other outcome moot.
    pub(super) fn while_open<T>(
        &self,
        work: impl FnOnce() -> Result<T, TilesetWorkError>,
    ) -> Result<T, TilesetWorkError> {
        if self.project.cancellation.is_cancelled() {
            return Err(TilesetWorkError::ProjectRequired);
        }
        work().map_err(|error| {
            if self.project.cancellation.is_cancelled() {
                TilesetWorkError::ProjectRequired
            } else {
                error
            }
        })
    }

    fn open_seen(
        &self,
        result_id: Uuid,
        expected_sha256: &str,
    ) -> Result<OpenedTileset, TilesetWorkError> {
        let opened = self.open(result_id)?;
        if opened.sha256 == expected_sha256 {
            Ok(opened)
        } else {
            Err(TilesetWorkError::StalePreview)
        }
    }

    fn open(&self, result_id: Uuid) -> Result<OpenedTileset, TilesetWorkError> {
        let cancellation = &self.project.cancellation;
        let folder = &self.project.project.folder;
        let stored = project_files::load_tileset(folder, result_id, cancellation, false)
            .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
        let origin = &stored.origin;
        let (art_type, tile_size) = (origin.art_type, origin.tile_size);
        let (tiles, layout, saved) = match (origin.content(), &stored.layout) {
            (Some(TilesetContent::Platform { set, .. }), None) => {
                let sheet = decode_source(&stored.source_png)?;
                let tiles =
                    PlatformTiles::from_sheet(&sheet, *set, tile_size, art_type, cancellation)?;
                if tiles.is_empty() {
                    return Err(TilesetWorkError::SheetUnreadable);
                }
                let layout = tiles.layout();
                let (atlas, png) = self.finish(tiles.atlas(), stored.palette.as_ref())?;
                (
                    Tiles::Platform(read_atlas(&atlas, &layout, art_type)?),
                    layout,
                    Some(png),
                )
            }
            (Some(TilesetContent::Platform { .. }), Some(layout)) => {
                let tiles = read_atlas(&decode(&stored.png)?, layout, art_type)?;
                let layout = tiles.layout();
                (Tiles::Platform(tiles), layout, None)
            }
            (Some(TilesetContent::Texture { repeats, .. }), layout) => {
                let drawn = decode_source(&stored.source_png)?;
                let texture = prepare_texture(&drawn, tile_size, *repeats, art_type, cancellation)?;
                let (prepared, png) = match layout {
                    Some(_) => (decode(&stored.png)?, None),
                    None => {
                        let (image, png) =
                            self.finish(texture.prepared, stored.palette.as_ref())?;
                        (image, Some(png))
                    }
                };
                let tiles = Tiles::Texture {
                    repeats: *repeats,
                    source: texture.source,
                    prepared,
                };
                let layout = TilesetLayout::Texture {
                    tile_size,
                    repeats: *repeats,
                };
                (tiles, layout, png)
            }
            (None, _) => {
                let (tiles, art) = open_terrain(&stored)?;
                let layout = TilesetLayout::Terrain { tile_size };
                (Tiles::Terrain { tiles, art }, layout, None)
            }
        };
        let png = saved.unwrap_or_else(|| stored.png.clone());
        Ok(OpenedTileset {
            sha256: project_files::png_hash(&png),
            stored,
            layout,
            tiles,
            png,
        })
    }

    /// Apply the Palette Lock to finished tiles. It maps each pixel on its own,
    /// so equal edges stay equal.
    fn finish(
        &self,
        image: RgbaImage,
        palette: Option<&Palette>,
    ) -> Result<(RgbaImage, Vec<u8>), TilesetWorkError> {
        let image = self.constrain(image, palette)?;
        let png = encode(image.clone())?;
        Ok((image, png))
    }

    fn constrain(
        &self,
        image: RgbaImage,
        palette: Option<&Palette>,
    ) -> Result<RgbaImage, TilesetWorkError> {
        let image = match palette {
            None => image,
            Some(palette) => constrain_colors(
                DynamicImage::ImageRgba8(image),
                palette,
                &self.project.cancellation,
            )
            .map_err(|error| match error {
                PaletteLockError::ProjectRequired => TilesetWorkError::ProjectRequired,
                _ => TilesetWorkError::ArtifactUnavailable,
            })?
            .into_rgba8(),
        };
        Ok(image)
    }

    fn measure(&self, opened: &OpenedTileset) -> Result<TilesetInspection, TilesetWorkError> {
        let detail = match (&opened.tiles, &opened.layout) {
            (Tiles::Platform(tiles), TilesetLayout::Platform { set, extras, .. }) => {
                let (columns, rows) = opened.layout.grid();
                TilesetDetail::Platform {
                    set: *set,
                    atlas: AtlasGrid { columns, rows },
                    extras: *extras,
                    filled: tiles.filled().to_vec(),
                    check: tiles.check(&self.project.cancellation)?,
                }
            }
            (
                Tiles::Texture {
                    repeats,
                    source,
                    prepared,
                },
                _,
            ) => {
                let before = seams(source, *repeats);
                let after = seams(prepared, *repeats);
                TilesetDetail::Texture {
                    repeats: *repeats,
                    terrain_eligible: *repeats == TextureRepeat::EverySide
                        && check_texture(prepared).is_ok(),
                    seams: TextureSeams {
                        left_to_right: SeamCount {
                            source: before.0,
                            prepared: after.0,
                        },
                        top_to_bottom: before
                            .1
                            .zip(after.1)
                            .map(|(source, prepared)| SeamCount { source, prepared }),
                    },
                }
            }
            (Tiles::Terrain { tiles, art }, _) => {
                let (columns, rows) = opened.layout.grid();
                let edges = SharedEdges::find(tiles, art);
                TilesetDetail::Terrain {
                    atlas: AtlasGrid { columns, rows },
                    joins: SharedEdges::check(tiles),
                    faults: edges.faults(tiles),
                    matched: match opened.stored.step {
                        Some(RecordedStep::MatchEdge { tile, side, pixels }) => {
                            Some(MatchedEdge { tile, side, pixels })
                        }
                        _ => None,
                    },
                }
            }
            (Tiles::Platform(_), _) => {
                return Err(TilesetWorkError::ArtifactUnavailable);
            }
        };
        let (width, height) = opened.layout.dimensions();
        Ok(TilesetInspection {
            result_id: opened.stored.result.result_id,
            sha256: opened.sha256.clone(),
            width,
            height,
            tile_size: opened.layout.tile_size(),
            detail,
        })
    }
}

impl OpenedTileset {
    fn recipe(&self, step: RecordedStep) -> TilesetRecipe {
        TilesetRecipe {
            input_result_id: self.stored.result.result_id,
            input_sha256: self.stored.result.sha256.clone(),
            layout: self.layout.clone(),
            step,
            palette: self.stored.palette.clone(),
        }
    }
}

/// One tile where both textures meet. Broken joins are counted for a candidate
/// too, so nothing is cached.
fn terrain_cover(stored: &StoredTileset) -> Result<(TilesetCover, Vec<u8>), TilesetWorkError> {
    /// The upper texture covers every corner but the top left one.
    const SHOWN: usize = 7;
    let (tiles, art) = open_terrain(stored)?;
    let edge = TEXTURE_COVER;
    let shown = imageops::resize(&tiles[SHOWN], edge, edge, imageops::FilterType::Nearest);
    let cover = TilesetCover {
        tiles: Some(tiles.len() as u8),
        fault_tiles: SharedEdges::find(&tiles, &art).fault_tiles(&tiles),
    };
    Ok((cover, encode(shown)?))
}

/// The tiles of a saved atlas and the textures it was made from.
fn open_terrain(stored: &StoredTileset) -> Result<(Vec<RgbaImage>, TerrainArt), TilesetWorkError> {
    let sources = stored
        .terrain
        .as_ref()
        .ok_or(TilesetWorkError::ArtifactUnavailable)?;
    let (upper, lower) = (decode(&sources.upper_png)?, decode(&sources.lower_png)?);
    let atlas = decode(&stored.png)?;
    let size = stored.origin.tile_size;
    if [&upper, &lower].map(|source| source.dimensions()) != [(size, size); 2]
        || atlas.width() != TERRAIN_COLUMNS * size
    {
        return Err(TilesetWorkError::ArtifactUnavailable);
    }
    let art = TerrainArt::new(upper, lower, stored.origin.art_type);
    Ok((take_apart(&atlas, size), art))
}

fn read_atlas(
    atlas: &RgbaImage,
    layout: &TilesetLayout,
    art_type: crate::generation::ArtType,
) -> Result<PlatformTiles, TilesetWorkError> {
    let TilesetLayout::Platform {
        tile_size,
        set,
        extras,
        filled,
    } = layout
    else {
        return Err(TilesetWorkError::ArtifactUnavailable);
    };
    Ok(PlatformTiles::from_atlas(
        atlas, *tile_size, *set, *extras, filled, art_type,
    )?)
}

pub(super) fn decode_source(png: &[u8]) -> Result<RgbaImage, TilesetWorkError> {
    let decoder = project_files::bounded_png_decoder(png)
        .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > MAX_SOURCE_PIXELS {
        return Err(TilesetWorkError::ProcessingLimit);
    }
    decode(png)
}

pub(super) fn decode(png: &[u8]) -> Result<RgbaImage, TilesetWorkError> {
    project_files::bounded_png_decoder(png)
        .and_then(|decoder| {
            DynamicImage::from_decoder(decoder).map_err(|_| ProjectError::RecordInvalid)
        })
        .map(DynamicImage::into_rgba8)
        .map_err(|_| TilesetWorkError::ArtifactUnavailable)
}

pub(super) fn encode(image: RgbaImage) -> Result<Vec<u8>, TilesetWorkError> {
    project_files::encode_editor_image(DynamicImage::ImageRgba8(image))
        .map_err(|_| TilesetWorkError::WriteFailed)
}
