//! Where every direction stands in the one picture.
//!
//! The first delivery fixes one cell and one foot point that hold every
//! direction, and gives each direction a row, clockwise from north. Later the
//! rows, cells and pixels of the directions that stay never move. A renewed
//! direction takes its old row when it fits there, else the first free one
//! below, and the picture grows. When it outgrows the cell, only its own cells
//! grow, evenly around the same foot point, so it still lines up with the
//! others in the centred `AnimatedSprite2D`.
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

/// A cell size and the foot point inside it.
#[derive(Clone, Copy)]
pub(super) struct Frame {
    pub(super) cell: Canvas,
    pub(super) pivot: Point,
}

impl Frame {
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

/// A direction's rows of pixels, over the whole width of the picture.
#[derive(Clone, Copy)]
pub(super) struct Band {
    pub(super) top: u32,
    pub(super) height: u32,
}

impl Band {
    fn bottom(self) -> u32 {
        self.top + self.height
    }

    /// The pixels of these rows, all of them or none.
    pub(super) fn of(self, picture: &RgbaImage) -> Option<RgbaImage> {
        (self.bottom() <= picture.height()).then(|| {
            imageops::crop_imm(picture, 0, self.top, picture.width(), self.height).to_image()
        })
    }
}

/// The new cells of one direction.
pub(super) struct Row<'a> {
    pub(super) top: u32,
    pub(super) frame: Frame,
    pub(super) cells: Vec<Cell>,
    sheet: &'a ApprovedSheet,
    offset: Point,
}

pub(super) struct Atlas<'a> {
    first: Frame,
    /// The picture the staying rows come from.
    old: Option<&'a RgbaImage>,
    stays: Vec<Band>,
    taken: Vec<Band>,
    /// The end of the furthest cell.
    width: u32,
}

impl<'a> Atlas<'a> {
    pub(super) fn new(first: Frame, old: Option<&'a RgbaImage>, stays: Vec<Band>) -> Self {
        Self {
            first,
            width: old
                .filter(|_| !stays.is_empty())
                .map_or(0, RgbaImage::width),
            old,
            taken: stays.clone(),
            stays,
        }
    }

    pub(super) fn row(&mut self, sheet: &'a ApprovedSheet, former: Option<u32>) -> Row<'a> {
        let (frame, offset) = self.first.holding(sheet);
        let Canvas { width, height } = frame.cell;
        let mut tops: Vec<_> = self.taken.iter().map(|band| band.bottom()).collect();
        tops.push(0);
        tops.sort_unstable();
        let is_free = |top: &u32| {
            self.taken
                .iter()
                .all(|band| top + height <= band.top || band.bottom() <= *top)
        };
        // Nothing stands below the last bottom, so one is always free.
        let top = former
            .into_iter()
            .chain(tops)
            .find(is_free)
            .unwrap_or_default();
        self.taken.push(Band { top, height });
        let cells: Vec<_> = (0..)
            .zip(drawn_areas(sheet))
            .map(|(column, drawn)| {
                let margin = Rect {
                    x: drawn.x + offset.x,
                    y: drawn.y + offset.y,
                    width: width.cast_signed() - drawn.width,
                    height: height.cast_signed() - drawn.height,
                };
                let region = Rect {
                    x: (column * width).cast_signed() + margin.x,
                    y: top.cast_signed() + margin.y,
                    ..drawn
                };
                Cell { region, margin }
            })
            .collect();
        let count = u32::try_from(cells.len()).unwrap_or(u32::MAX);
        self.width = self.width.max(width.saturating_mul(count));
        Row {
            top,
            frame,
            cells,
            sheet,
            offset,
        }
    }

    pub(super) fn png(&self, rows: &[Row<'_>]) -> Result<Vec<u8>, ClipError> {
        let height = self.taken.iter().map(|band| band.bottom()).max();
        let (width, height) = (self.width, height.unwrap_or_default());
        if width.max(height) > MAX_PNG_DIMENSION
            || u64::from(width) * u64::from(height) * 4 > MAX_RASTER_BYTES
        {
            return Err(ClipError::SheetTooLarge);
        }
        let mut picture = RgbaImage::new(width, height);
        for band in &self.stays {
            let pixels = self
                .old
                .and_then(|old| band.of(old))
                .ok_or(ClipError::ClipUnavailable)?;
            imageops::replace(&mut picture, &pixels, 0, i64::from(band.top));
        }
        for row in rows {
            let own = &row.sheet.raster.pixels;
            let cell = row.sheet.track.canvas;
            for column in 0..own.width() / cell.width {
                let pixels =
                    imageops::crop_imm(own, column * cell.width, 0, cell.width, cell.height);
                imageops::replace(
                    &mut picture,
                    &*pixels,
                    i64::from(column * row.frame.cell.width) + i64::from(row.offset.x),
                    i64::from(row.top) + i64::from(row.offset.y),
                );
            }
        }
        let png = encode(&picture)?;
        verify(&picture, &png)?;
        Ok(png)
    }
}
