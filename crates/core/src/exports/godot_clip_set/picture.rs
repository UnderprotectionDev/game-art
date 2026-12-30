//! The picture of one direction.
//!
//! The first delivery fixes one cell and one foot point that hold every
//! direction. A direction that outgrows the cell later grows only its own
//! cells, evenly around the same foot point, so it still lines up with the
//! others in the centred `AnimatedSprite2D`. The picture holds each drawing
//! once. A frame that repeats one points at the same region.
use super::model::{GodotClipSetFrame, GodotClipSetPicture};
use crate::{
    animations::clip_editor::{
        ApprovedSheet, Canvas, ClipError, Point,
        sprite_sheet::{MAX_RASTER_BYTES, encode, verify},
    },
    exports::godot_clip::{
        drawn_areas,
        sprite_frames::{Cell, Rect},
    },
    storage::project_files::MAX_PNG_DIMENSION,
};
use image::{RgbaImage, imageops};
use std::{collections::BTreeMap, sync::Arc};

/// A cell size and the foot point inside it.
#[derive(Clone, Copy)]
pub(super) struct CellBox {
    pub(super) cell: Canvas,
    pub(super) pivot: Point,
}

impl CellBox {
    /// The smallest one that holds every sheet around one foot point.
    pub(super) fn around<'a>(sheets: impl Iterator<Item = &'a ApprovedSheet>) -> Self {
        let (mut left, mut top, mut right, mut bottom) = (0, 0, 0, 0);
        for sheet in sheets {
            let Canvas { width, height } = sheet.track.canvas;
            let root = sheet.track.root;
            (left, top) = (left.max(root.x), top.max(root.y));
            right = right.max(width.cast_signed() - root.x);
            bottom = bottom.max(height.cast_signed() - root.y);
        }
        Self {
            cell: Canvas {
                width: (left + right).cast_unsigned(),
                height: (top + bottom).cast_unsigned(),
            },
            pivot: Point { x: left, y: top },
        }
    }

    /// This frame, grown evenly until the sheet fits, and where the sheet's own
    /// cells start in it.
    fn holding(self, sheet: &ApprovedSheet) -> (Self, Point) {
        let Canvas { width, height } = sheet.track.canvas;
        let root = sheet.track.root;
        let grow = |pivot: i32, size: u32, root: i32, own: u32| {
            let start = pivot - root;
            let end = start + own.cast_signed();
            let more = (-start).max(end - size.cast_signed()).max(0);
            (more, start + more)
        };
        let (wider, x) = grow(self.pivot.x, self.cell.width, root.x, width);
        let (higher, y) = grow(self.pivot.y, self.cell.height, root.y, height);
        let grown = Self {
            cell: Canvas {
                width: self.cell.width + 2 * wider.cast_unsigned(),
                height: self.cell.height + 2 * higher.cast_unsigned(),
            },
            pivot: Point {
                x: self.pivot.x + wider,
                y: self.pivot.y + higher,
            },
        };
        (grown, Point { x, y })
    }
}

/// What a delivery writes for one direction.
pub(super) struct DirectionPicture {
    pub(super) cell_box: CellBox,
    /// One for each visible frame.
    pub(super) cells: Vec<Cell>,
    pub(super) facts: GodotClipSetPicture,
    pub(super) png: Vec<u8>,
}

impl DirectionPicture {
    pub(super) fn draw(
        first: CellBox,
        sheet: &ApprovedSheet,
        frames: &[GodotClipSetFrame],
        res_path: &str,
    ) -> Result<Self, ClipError> {
        let (cell_box, offset) = first.holding(sheet);
        let Canvas { width, height } = cell_box.cell;
        let picture = Arc::<str>::from(res_path);
        // Each drawing's region by the frame that shows it first, and the
        // sheet's columns they come from.
        let mut regions = BTreeMap::new();
        let mut columns = Vec::new();
        let mut cells = Vec::with_capacity(frames.len());
        for (column, (shown, drawn)) in (0..).zip(frames.iter().zip(drawn_areas(sheet))) {
            let margin = Rect {
                x: drawn.x + f64::from(offset.x),
                y: drawn.y + f64::from(offset.y),
                width: f64::from(width) - drawn.width,
                height: f64::from(height) - drawn.height,
            };
            let region = *regions
                .entry(shown.repeats.unwrap_or(shown.id))
                .or_insert_with(|| {
                    let left = u32::try_from(columns.len()).unwrap_or(u32::MAX);
                    columns.push(column);
                    Rect {
                        x: f64::from(left.saturating_mul(width)) + margin.x,
                        y: margin.y,
                        ..drawn
                    }
                });
            cells.push(Cell {
                picture: Arc::clone(&picture),
                region,
                margin,
            });
        }
        let poses = u32::try_from(columns.len()).map_err(|_| ClipError::SheetTooLarge)?;
        let facts = GodotClipSetPicture {
            width: width.saturating_mul(poses),
            height,
            cells: u32::try_from(cells.len()).map_err(|_| ClipError::SheetTooLarge)?,
            poses,
        };
        if facts.width.max(height) > MAX_PNG_DIMENSION
            || u64::from(facts.width) * u64::from(height) * 4 > MAX_RASTER_BYTES
        {
            return Err(ClipError::SheetTooLarge);
        }
        let mut pixels = RgbaImage::new(facts.width, height);
        let own = sheet.track.canvas;
        for (left, column) in (0..).zip(columns) {
            let cell = imageops::crop_imm(
                &sheet.raster.pixels,
                column * own.width,
                0,
                own.width,
                own.height,
            );
            imageops::replace(
                &mut pixels,
                &*cell,
                i64::from(left * width) + i64::from(offset.x),
                i64::from(offset.y),
            );
        }
        let png = encode(&pixels)?;
        verify(&pixels, &png)?;
        Ok(Self {
            cell_box,
            cells,
            facts,
            png,
        })
    }
}
