use super::{
    catalog::Catalog,
    model::{ClipError, ClipRevisionId, ClipTarget, ClipTrack},
    picture::Pictures,
    session::{read_poses, revision_id},
    state::ClipState,
    track::track,
};
use crate::{
    animations::{clip_display_name, decode},
    exports::file_name::{ascii_stem, reserved_stem},
    projects::OwnedProject,
    storage::project_files,
};
use image::{
    GenericImage, ImageEncoder, ImageFormat, RgbaImage, codecs::png::PngEncoder, imageops,
};
use std::collections::HashSet;
use uuid::Uuid;

// Packing and verification each hold a full RGBA raster.
const MAX_RASTER_BYTES: u64 = 64 * 1024 * 1024;

fn file_name(character: &str, clip: &str) -> String {
    let stem = [
        ascii_stem(character, '_', 40),
        ascii_stem(clip_display_name(clip), '_', 40),
    ]
    .into_iter()
    .filter(|part| !part.is_empty())
    .collect::<Vec<_>>()
    .join("_");
    let stem = if stem.is_empty() || reserved_stem(&stem) {
        "sprite_sheet"
    } else {
        &stem
    };
    format!("{stem}.png")
}

/// One approved Revision as its sprite sheet, checked by decoding it again.
pub(crate) struct ApprovedSheet {
    /// The clip's name as the user reads it.
    pub(crate) name: String,
    pub(crate) file_name: String,
    pub(crate) revision: ClipRevisionId,
    /// Oldest first.
    pub(super) revisions: Vec<ClipRevisionId>,
    pub(super) reference_revision_id: Uuid,
    pub(crate) track: ClipTrack,
    pub(crate) raster: Raster,
    pub(crate) png: Vec<u8>,
}

impl ApprovedSheet {
    /// Packs `wanted`, or the active Revision.
    pub(crate) fn pack(
        project: &OwnedProject,
        asset_id: Uuid,
        wanted: Option<Uuid>,
    ) -> Result<Self, ClipError> {
        let folder = &project.project.folder;
        let check_open = || {
            if project.cancellation.is_cancelled() {
                Err(ClipError::ProjectRequired)
            } else {
                Ok(())
            }
        };
        let catalog = Catalog::read(folder)?;
        let clip = catalog
            .find(ClipTarget::Asset { asset_id })?
            .ok_or(ClipError::ClipUnavailable)?;
        let revision = match wanted {
            None => &clip.active,
            Some(id) => clip
                .revisions()
                .find(|revision| revision.revision_id == id)
                .ok_or(ClipError::ClipUnavailable)?,
        };
        let poses = project_files::read_revision_pictures(folder, revision)
            .map_err(|_| ClipError::ClipUnavailable)?;
        let pictures = read_poses(poses)?;
        let track = track(&revision.state, &pictures, Some(revision_id(revision)));
        let raster = Raster::pack(&revision.state, &pictures, &track, check_open)?;
        check_open()?;
        let png = raster.encode()?;
        check_open()?;
        raster.verify(&png)?;
        check_open()?;
        let reference_revision_id = revision.origin.reference_revision_id;
        let character = character_name(project, reference_revision_id);
        Ok(Self {
            name: clip_display_name(&revision.name).to_owned(),
            file_name: file_name(character.as_deref().unwrap_or_default(), &revision.name),
            revision: revision_id(revision),
            revisions: clip.revisions().map(revision_id).collect(),
            reference_revision_id,
            track,
            raster,
            png,
        })
    }
}

fn character_name(project: &OwnedProject, reference_revision_id: Uuid) -> Option<String> {
    project
        .known_approvals
        .read(&project.project.folder, &project.cancellation)
        .inspect_err(|error| {
            tracing::warn!(project_id = %project.project.id, %reference_revision_id, ?error, "Character name read failed; the sprite sheet is named after the clip");
        })
        .ok()?
        .into_iter()
        .find(|entry| {
            entry
                .approved_revision
                .as_ref()
                .is_some_and(|revision| revision.revision_id == reference_revision_id)
        })?
        .asset_name
}

pub(crate) struct Raster {
    pub(crate) pixels: RgbaImage,
    pub(super) colours: u32,
    pub(crate) hard_edges: bool,
}

impl Raster {
    fn pack(
        state: &ClipState,
        pictures: &Pictures,
        track: &ClipTrack,
        check_open: impl Fn() -> Result<(), ClipError>,
    ) -> Result<Self, ClipError> {
        let canvas = track.canvas;
        let count = u32::try_from(state.visible().count()).map_err(|_| ClipError::SheetTooLarge)?;
        let width = canvas
            .width
            .checked_mul(count)
            .ok_or(ClipError::SheetTooLarge)?;
        let pixel_count = u64::from(width) * u64::from(canvas.height);
        if pixel_count > MAX_RASTER_BYTES / 4 {
            return Err(ClipError::SheetTooLarge);
        }
        let len = usize::try_from(pixel_count * 4).map_err(|_| ClipError::SheetTooLarge)?;
        check_open()?;
        let mut bytes = Vec::new();
        bytes
            .try_reserve_exact(len)
            .map_err(|_| ClipError::SheetTooLarge)?;
        bytes.resize(len, 0);
        let mut pixels =
            RgbaImage::from_raw(width, canvas.height, bytes).ok_or(ClipError::ClipUnavailable)?;
        let mut poses = [const { None }; 4];
        let mut colours = HashSet::new();
        let mut hard_edges = true;
        let visible = track.frames.iter().filter(|frame| !frame.hidden);
        for (column, (frame, placement)) in (0..).zip(state.visible().zip(visible)) {
            check_open()?;
            let pose = &mut poses[frame.pose];
            if pose.is_none() {
                let image = decode(&pictures.of(frame).png)?;
                for pixel in image.pixels().filter(|pixel| pixel[3] != 0) {
                    colours.insert(pixel.0);
                    hard_edges &= pixel[3] == 255;
                }
                *pose = Some(image);
            }
            let mut cell = pixels.sub_image(column * canvas.width, 0, canvas.width, canvas.height);
            imageops::replace(
                &mut *cell,
                pose.as_ref().ok_or(ClipError::ClipUnavailable)?,
                i64::from(placement.position.x),
                i64::from(placement.position.y),
            );
        }
        Ok(Self {
            pixels,
            colours: u32::try_from(colours.len()).map_err(|_| ClipError::ClipUnavailable)?,
            hard_edges,
        })
    }

    fn encode(&self) -> Result<Vec<u8>, ClipError> {
        let mut png = Vec::new();
        PngEncoder::new(&mut png)
            .write_image(
                &self.pixels,
                self.pixels.width(),
                self.pixels.height(),
                image::ExtendedColorType::Rgba8,
            )
            .map_err(|_| ClipError::ClipUnavailable)?;
        Ok(png)
    }

    fn verify(&self, png: &[u8]) -> Result<(), ClipError> {
        let matches = image::load_from_memory_with_format(png, ImageFormat::Png)
            .is_ok_and(|decoded| decoded.into_rgba8() == self.pixels);
        if matches {
            Ok(())
        } else {
            Err(ClipError::ClipUnavailable)
        }
    }
}
