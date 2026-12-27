use super::{
    model::{ClipError, ClipTrack},
    picture::Pictures,
    state::ClipState,
};
use crate::{
    animations::{clip_display_name, decode},
    exports::file_name::{ascii_stem, reserved_stem},
};
use image::{
    GenericImage, ImageEncoder, ImageFormat, RgbaImage, codecs::png::PngEncoder, imageops,
};
use std::collections::HashSet;

// Packing and verification each hold a full RGBA raster.
const MAX_RASTER_BYTES: u64 = 64 * 1024 * 1024;

pub(super) fn file_name(character: &str, clip: &str) -> String {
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

pub(super) struct Raster {
    pub(super) pixels: RgbaImage,
    pub(super) colours: u32,
    pub(super) hard_edges: bool,
}

impl Raster {
    pub(super) fn pack(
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

    pub(super) fn encode(&self) -> Result<Vec<u8>, ClipError> {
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

    pub(super) fn verify(&self, png: &[u8]) -> Result<(), ClipError> {
        let matches = image::load_from_memory_with_format(png, ImageFormat::Png)
            .is_ok_and(|decoded| decoded.into_rgba8() == self.pixels);
        if matches {
            Ok(())
        } else {
            Err(ClipError::ClipUnavailable)
        }
    }
}
