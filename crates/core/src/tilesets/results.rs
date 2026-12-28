//! Saved tilesets: look at one, work on it and approve it. An AI answer stays
//! as it came; its cut and joined form exists in memory until a step or an
//! approval saves it.

use super::{
    Extras, FilledTile, PlatformCheck, PlatformSet, TextureRepeat, TilesetContent, TilesetError,
    TilesetOrigin, TilesetStep,
    atlas::{PlatformTiles, seams},
    layout::{RecordedStep, TilesetLayout, TilesetRecipe},
    listing::{self, Tileset},
    prepare_texture,
    request::set_size,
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
    #[error("Another candidate of this tileset is approved")]
    SetDecided,
    #[error("The correction must belong to the active parent Revision")]
    CorrectionParentInvalid,
    #[error("Enter an Asset name of 1 to 80 characters")]
    NameRequired,
    #[error("Could not save the tileset")]
    WriteFailed,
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
        seams: TextureSeams,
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
    project: Arc<OwnedProject>,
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
            project_files::tileset_facts(&self.project.project.folder, &self.project.cancellation)
                .map(listing::group)
                .map_err(|_| TilesetWorkError::ArtifactUnavailable)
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
            let TilesetOrigin {
                intent,
                art_type,
                tile_size,
                ..
            } = &stored.origin;
            let (art_type, tile_size) = (*art_type, *tile_size);
            let tiles = match &stored.layout {
                Some(TilesetLayout::Platform { set, extras, .. }) => {
                    Some(set.tiles().count() as u8 + extras.flat_top + extras.solid)
                }
                _ => match &intent.content {
                    TilesetContent::Platform { set, .. } => Some(set.tiles().count() as u8),
                    TilesetContent::Texture { .. } => None,
                },
            };
            let cache = ThumbnailCache::new(app_data);
            let edge = if tiles.is_some() { 16 } else { 48 };
            let key = project_files::png_hash(
                format!("tileset-cover-v1:{}:{}", result_id, stored.result.sha256).as_bytes(),
            );
            if !stored.accepted_faults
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
            let (image, fault_tiles) = match (&intent.content, &stored.layout) {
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
                    let faults = if stored.accepted_faults {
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
            if !stored.accepted_faults {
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
                Tiles::Platform(_) => None,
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
                tracing::warn!(%project_id, %input_result_id, ?error, "Tileset step failed");
            }
        }
        result
    }

    fn derive_open(
        &self,
        input: DeriveTilesetInput,
        action_id: ActionId,
    ) -> Result<ResultMetadata, TilesetWorkError> {
        let mut opened = self.open_seen(input.result_id, &input.expected_sha256)?;
        let starts_raw = opened.stored.layout.is_none();
        let fits = match (&input.step, &mut opened.tiles) {
            (TilesetStep::Prepare {}, _) => starts_raw,
            (step, Tiles::Platform(tiles)) => tiles.apply(step, &self.project.cancellation)?,
            (_, Tiles::Texture { .. }) => false,
        };
        if !fits {
            return Err(TilesetWorkError::StepNotAllowed);
        }
        if let (true, Tiles::Platform(tiles)) =
            (input.step != TilesetStep::Prepare {}, &opened.tiles)
        {
            // Joining two tiles can mix their colours, so the lock runs again.
            opened.layout = tiles.layout();
            opened.png = self
                .finish(tiles.atlas(), opened.stored.palette.as_ref())?
                .1;
        }
        let recipe = opened.recipe(input.step.into());
        project_files::publish_tileset_result(
            &self.project,
            &opened.stored.result,
            &opened.png,
            &recipe,
            action_id,
        )
        .map_err(|error| match error {
            PublishError::ActionConflict => TilesetWorkError::ActionConflict,
            PublishError::Project(_) => TilesetWorkError::WriteFailed,
        })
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
        let detail = self.measure(&opened)?.detail;
        if detail.has_missing_tiles() {
            return Err(TilesetWorkError::TilesMissing);
        }
        let accepted_faults = detail.has_faults();
        if accepted_faults && !input.accept_faults {
            return Err(TilesetWorkError::FaultsNotAccepted);
        }
        let recipe = opened.recipe(RecordedStep::Approve { accepted_faults });
        let tileset_id = opened.stored.origin.place().tileset_id;
        let mut decided = false;
        let approval = commit_approval(
            &self.project,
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
                    decided = listing::group(facts).iter().any(|tileset| {
                        let revisions = &tileset.revisions;
                        tileset.id == tileset_id
                            && tileset.active_revision_id.is_some()
                            // The same approval again returns what it saved.
                            && !revisions
                                .iter()
                                .any(|revision| revision.candidate_result_id == input.result_id)
                    });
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
                ApprovalError::AlreadyApproved => TilesetWorkError::AlreadyApproved,
                ApprovalError::CorrectionParentInvalid => TilesetWorkError::CorrectionParentInvalid,
                ApprovalError::NameRequired => TilesetWorkError::NameRequired,
                ApprovalError::WriteFailed => TilesetWorkError::WriteFailed,
                ApprovalError::ArtifactUnavailable
                | ApprovalError::StalePreview
                | ApprovalError::PreparationRequired
                | ApprovalError::TilesetCheckRequired
                | ApprovalError::TagsInvalid => TilesetWorkError::ArtifactUnavailable,
            },
        })
    }

    /// A Project that closes during the work makes every other outcome moot.
    fn while_open<T>(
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
        let TilesetOrigin {
            intent,
            art_type,
            tile_size,
            ..
        } = &stored.origin;
        let (art_type, tile_size) = (*art_type, *tile_size);
        let (tiles, layout, saved) = match (&intent.content, &stored.layout) {
            (TilesetContent::Platform { set, .. }, None) => {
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
            (TilesetContent::Platform { .. }, Some(layout)) => {
                let tiles = read_atlas(&decode(&stored.png)?, layout, art_type)?;
                let layout = tiles.layout();
                (Tiles::Platform(tiles), layout, None)
            }
            (TilesetContent::Texture { repeats, .. }, layout) => {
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
            (Tiles::Platform(_), TilesetLayout::Texture { .. }) => {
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

fn decode_source(png: &[u8]) -> Result<RgbaImage, TilesetWorkError> {
    let decoder = project_files::bounded_png_decoder(png)
        .map_err(|_| TilesetWorkError::ArtifactUnavailable)?;
    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > MAX_SOURCE_PIXELS {
        return Err(TilesetWorkError::ProcessingLimit);
    }
    decode(png)
}

fn decode(png: &[u8]) -> Result<RgbaImage, TilesetWorkError> {
    project_files::bounded_png_decoder(png)
        .and_then(|decoder| {
            DynamicImage::from_decoder(decoder).map_err(|_| ProjectError::RecordInvalid)
        })
        .map(DynamicImage::into_rgba8)
        .map_err(|_| TilesetWorkError::ArtifactUnavailable)
}

fn encode(image: RgbaImage) -> Result<Vec<u8>, TilesetWorkError> {
    project_files::encode_editor_image(DynamicImage::ImageRgba8(image))
        .map_err(|_| TilesetWorkError::WriteFailed)
}
