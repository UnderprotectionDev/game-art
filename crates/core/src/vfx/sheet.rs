//! Stand-in: the request slice brings the real sheet preparation.
use crate::animations::decode;
use image::{RgbaImage, imageops};

pub(crate) struct PreparedSheet {
    /// Side of one frame.
    pub size: u32,
    /// Background removed, alpha kept.
    pub frames: Vec<RgbaImage>,
    /// The same cells of the untouched image.
    pub source_cells: Vec<RgbaImage>,
    pub source_size: (u32, u32),
    /// The removed key colour.
    pub background: Option<[u8; 3]>,
}

pub(crate) struct SheetError;

pub(crate) fn prepare_sheet(
    png: &[u8],
    frames: u8,
    size: u32,
) -> Result<PreparedSheet, SheetError> {
    let sheet = decode(png).map_err(|_| SheetError)?;
    let cell = sheet.width() / u32::from(frames);
    if cell == 0 || sheet.height() < cell {
        return Err(SheetError);
    }
    let top = (sheet.height() - cell) / 2;
    let corner = sheet.get_pixel(0, 0);
    let background = sheet
        .pixels()
        .all(|pixel| pixel[3] == u8::MAX)
        .then_some([corner[0], corner[1], corner[2]]);
    let source_cells: Vec<_> = (0..u32::from(frames))
        .map(|at| imageops::crop_imm(&sheet, at * cell, top, cell, cell).to_image())
        .collect();
    let frames = source_cells
        .iter()
        .map(|cell| {
            let mut frame = imageops::resize(cell, size, size, imageops::FilterType::Nearest);
            if let Some(key) = background {
                for pixel in frame.pixels_mut() {
                    let away = (0..3).map(|c| u16::from(pixel[c].abs_diff(key[c]))).sum();
                    pixel[3] = u8::try_from(u16::min(away, 255)).unwrap_or(u8::MAX);
                }
            }
            frame
        })
        .collect();
    Ok(PreparedSheet {
        size,
        frames,
        source_cells,
        source_size: sheet.dimensions(),
        background,
    })
}
