//! A clip's pose pictures and what is measured from their pixels.
use super::{
    model::{EdgeSide, Point},
    state::FrameState,
};
use crate::{
    animations::{FOREGROUND_ALPHA, decode},
    jobs::JobError,
    storage::project_files::png_hash,
};
use std::{ops::Range, sync::Arc};

/// A clip shows at most this many different pictures: the frames of an effect.
/// A motion has four.
pub(crate) const MAX_PICTURES: usize = 8;

#[derive(Clone, Copy, Debug)]
pub(super) struct Bounds {
    pub(super) left: i32,
    pub(super) top: i32,
    /// The columns and rows just past the measured pixels.
    pub(super) right: i32,
    pub(super) bottom: i32,
}

impl Bounds {
    pub(super) fn translated(self, offset: Point) -> Self {
        Self {
            left: self.left + offset.x,
            top: self.top + offset.y,
            right: self.right + offset.x,
            bottom: self.bottom + offset.y,
        }
    }
}

#[derive(Debug)]
pub(crate) struct Picture {
    pub png: Vec<u8>,
    pub sha256: String,
    pub size: u32,
    pub(super) solid_bounds: Bounds,
    /// Bounds of every pixel visible in playback, including faint edges.
    pub(super) visible_bounds: Bounds,
    /// Centre of the opaque pixels in the upper 60 % of the silhouette, where
    /// striding legs do not pull it sideways.
    pub body: (f64, f64),
    /// The opaque runs of the lowest row: one for each foot on the ground.
    feet: Vec<Range<i32>>,
    /// The opaque span of the outermost column or row, for right, left, top
    /// and bottom.
    outer: [Range<i32>; 4],
}

/// The runs of neighbouring values, which come in ascending order.
fn runs(values: impl Iterator<Item = i32>) -> Vec<Range<i32>> {
    let mut runs: Vec<Range<i32>> = Vec::new();
    for value in values {
        match runs.last_mut() {
            Some(run) if run.end == value => run.end += 1,
            _ => runs.push(value..value + 1),
        }
    }
    runs
}

fn span(values: impl Iterator<Item = i32>) -> Range<i32> {
    let runs = runs(values);
    match (runs.first(), runs.last()) {
        (Some(first), Some(last)) => first.start..last.end,
        _ => 0..0,
    }
}

impl Picture {
    pub(crate) fn read(png: Vec<u8>) -> Result<Arc<Self>, JobError> {
        Self::read_frame(png, false)
    }

    pub(super) fn read_effect(png: Vec<u8>) -> Result<Arc<Self>, JobError> {
        Self::read_frame(png, true)
    }

    fn read_frame(png: Vec<u8>, effect: bool) -> Result<Arc<Self>, JobError> {
        let image = decode(&png)?;
        if image.width() != image.height() {
            return Err(JobError::ArtifactUnavailable);
        }
        let drawn = |least: u8| -> Vec<_> {
            image
                .enumerate_pixels()
                .filter(|(_, _, pixel)| pixel[3] >= least)
                .map(|(x, y, _)| (x.cast_signed(), y.cast_signed()))
                .collect()
        };
        let mut opaque = drawn(FOREGROUND_ALPHA);
        if opaque.is_empty() {
            // A fading glow has only soft pixels, and they are its body.
            opaque = drawn(1);
        }
        let columns = || opaque.iter().map(|(x, _)| *x);
        let rows = || opaque.iter().map(|(_, y)| *y);
        let (Some(left), Some(right), Some(top), Some(bottom)) =
            (columns().min(), columns().max(), rows().min(), rows().max())
        else {
            if !effect {
                return Err(JobError::ArtifactUnavailable);
            }
            // An approved fade may keep its clear end frame through later
            // edits. It contributes time but no silhouette or feet.
            let middle = image.width().cast_signed() / 2;
            let empty = Bounds {
                left: middle,
                right: middle,
                top: middle,
                bottom: middle,
            };
            return Ok(Arc::new(Self {
                feet: Vec::new(),
                outer: std::array::from_fn(|_| 0..0),
                sha256: png_hash(&png),
                png,
                size: image.width(),
                solid_bounds: empty,
                visible_bounds: empty,
                body: (f64::from(middle), f64::from(middle)),
            }));
        };
        let size = image.width().cast_signed();
        let mut visible_bounds = Bounds {
            left: size,
            top: size,
            right: 0,
            bottom: 0,
        };
        for (x, y, _) in image
            .enumerate_pixels()
            .filter(|(_, _, pixel)| pixel[3] != 0)
        {
            let (x, y) = (x.cast_signed(), y.cast_signed());
            visible_bounds.left = visible_bounds.left.min(x);
            visible_bounds.top = visible_bounds.top.min(y);
            visible_bounds.right = visible_bounds.right.max(x + 1);
            visible_bounds.bottom = visible_bounds.bottom.max(y + 1);
        }
        let height = bottom - top + 1;
        let (mut x_sum, mut y_sum, mut count) = (0.0, 0.0, 0.0);
        for (x, y) in &opaque {
            if (y - top) * 5 < height * 3 {
                x_sum += f64::from(*x);
                y_sum += f64::from(*y);
                count += 1.0;
            }
        }
        let column = |at: i32| {
            opaque
                .iter()
                .filter(move |(x, _)| *x == at)
                .map(|(_, y)| *y)
        };
        let row = |at: i32| {
            opaque
                .iter()
                .filter(move |(_, y)| *y == at)
                .map(|(x, _)| *x)
        };
        Ok(Arc::new(Self {
            feet: runs(row(bottom)),
            outer: [
                span(column(right)),
                span(column(left)),
                span(row(top)),
                span(row(bottom)),
            ],
            sha256: png_hash(&png),
            png,
            size: image.width(),
            solid_bounds: Bounds {
                left,
                top,
                right: right + 1,
                bottom: bottom + 1,
            },
            visible_bounds,
            body: (x_sum / count, y_sum / count),
        }))
    }

    /// Middle column of the lowest foot. Of two feet on the same row it is the
    /// one nearest the pivot.
    pub(crate) fn feet_x(&self, pivot_x: i32) -> i32 {
        self.feet
            .iter()
            .map(|foot| i32::midpoint(foot.start, foot.end))
            .min_by_key(|middle| (middle - pivot_x).abs())
            .unwrap_or(pivot_x)
    }

    pub(crate) fn outer(&self, side: EdgeSide) -> &Range<i32> {
        &self.outer[side as usize]
    }
}

/// The picture of each pose. A pose no Frame shows may be missing.
#[derive(Clone, Debug)]
pub(crate) struct Pictures {
    pub size: u32,
    pub poses: [Option<Arc<Picture>>; MAX_PICTURES],
}

impl Pictures {
    pub(crate) fn new(poses: [Option<Arc<Picture>>; MAX_PICTURES]) -> Result<Self, JobError> {
        let mut sizes = poses.iter().flatten().map(|picture| picture.size);
        let size = sizes.next().ok_or(JobError::ArtifactUnavailable)?;
        if sizes.any(|other| other != size) {
            return Err(JobError::ArtifactUnavailable);
        }
        Ok(Self { size, poses })
    }

    pub(crate) fn has(&self, pose: usize) -> bool {
        self.poses.get(pose).is_some_and(Option::is_some)
    }

    /// States are checked against these pictures before they are used.
    pub(crate) fn of(&self, frame: &FrameState) -> &Picture {
        self.poses[frame.pose]
            .as_ref()
            .expect("a checked clip shows only poses it has")
    }

    pub(crate) fn same(&self, other: &Self) -> bool {
        let hashes = |pictures: &Self| {
            pictures
                .poses
                .each_ref()
                .map(|picture| picture.as_ref().map(|picture| picture.sha256.clone()))
        };
        hashes(self) == hashes(other)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgba, RgbaImage};

    #[test]
    fn a_picture_measures_both_feet_and_its_own_edges() {
        let mut image = RgbaImage::new(16, 16);
        let mut fill = |columns: Range<u32>, rows: Range<u32>| {
            for (x, y) in columns.flat_map(|x| rows.clone().map(move |y| (x, y))) {
                image.put_pixel(x, y, Rgba([200, 80, 40, 255]));
            }
        };
        fill(4..12, 2..10);
        fill(4..7, 10..14);
        fill(10..13, 10..14);
        fill(12..16, 5..8);
        let mut png = std::io::Cursor::new(Vec::new());
        image.write_to(&mut png, ImageFormat::Png).unwrap();
        let picture = Picture::read(png.into_inner()).unwrap();
        assert_eq!((picture.feet_x(6), picture.feet_x(9)), (5, 11));
        assert_eq!(picture.outer(EdgeSide::Right), &(5..8));
        assert_eq!(picture.outer(EdgeSide::Left), &(2..14));
        assert_eq!(picture.outer(EdgeSide::Top), &(4..12));
        assert_eq!(picture.outer(EdgeSide::Bottom), &(4..13));
    }
}
