use super::{ClipDirection, ClipError, ClipRevisionId, picture::Picture};
use crate::{
    animations::decode,
    editing::{MaterialPalette, encode_verified_png},
};
use image::DynamicImage;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPaletteTarget {
    pub asset_id: Uuid,
    pub revision_id: Uuid,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPaletteInput {
    pub project_id: Uuid,
    pub clips: Vec<ClipPaletteTarget>,
    pub palette: MaterialPalette,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyClipPaletteInput {
    pub operation_id: Uuid,
    pub input: ClipPaletteInput,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPaletteRecipe {
    pub source_revision_id: Uuid,
    pub algorithm_version: u32,
    pub palette: MaterialPalette,
    pub clips: Vec<ClipPaletteTarget>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPalettePicture {
    pub pose: usize,
    pub changed_pixels: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClipPaletteDirection {
    pub asset_id: Uuid,
    pub revision: ClipRevisionId,
    pub direction: ClipDirection,
    pub changed_pixels: u32,
    pub pictures: Vec<ClipPalettePicture>,
}

#[derive(Debug)]
pub struct ClipPalettePreview {
    pub directions: Vec<ClipPaletteDirection>,
    /// One PNG per picture, ordered by direction and then pose.
    pub pngs: Vec<Vec<u8>>,
}

pub(super) fn recolor_pictures(
    palette: &MaterialPalette,
    pictures: &[(usize, &Picture)],
) -> Result<Vec<(ClipPalettePicture, Vec<u8>)>, ClipError> {
    let images = pictures
        .iter()
        .map(|(_, picture)| decode(&picture.png))
        .collect::<Result<Vec<_>, _>>()?;
    let recolored = palette
        .recolor(images)
        .map_err(|_| ClipError::EditInvalid)?;
    pictures
        .iter()
        .zip(recolored)
        .map(|(&(pose, picture), (image, changed_pixels))| {
            let png = if changed_pixels == 0 {
                picture.png.clone()
            } else {
                encode_verified_png(&DynamicImage::ImageRgba8(image))
                    .map_err(|_| ClipError::WriteFailed)?
            };
            Ok((
                ClipPalettePicture {
                    pose,
                    changed_pixels,
                },
                png,
            ))
        })
        .collect()
}
