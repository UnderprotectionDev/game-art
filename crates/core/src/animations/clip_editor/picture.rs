//! A clip's pose pictures and what is measured from their pixels.
use super::state::FrameState;
use crate::{
    animations::{FOREGROUND_ALPHA, decode},
    jobs::JobError,
    storage::project_files::png_hash,
};
use std::sync::Arc;

#[derive(Debug)]
pub(crate) struct Picture {
    pub png: Vec<u8>,
    pub sha256: String,
    pub size: u32,
    pub left: i32,
    pub top: i32,
    /// The columns and rows after the last opaque ones.
    pub right: i32,
    pub bottom: i32,
    /// Centre of the opaque pixels in the upper 60 % of the silhouette, where
    /// striding legs do not pull it sideways.
    pub body: (f64, f64),
}

impl Picture {
    pub(crate) fn read(png: Vec<u8>) -> Result<Arc<Self>, JobError> {
        let image = decode(&png)?;
        let opaque: Vec<_> = image
            .enumerate_pixels()
            .filter(|(_, _, pixel)| pixel[3] >= FOREGROUND_ALPHA)
            .map(|(x, y, _)| (x.cast_signed(), y.cast_signed()))
            .collect();
        let columns = || opaque.iter().map(|(x, _)| *x);
        let rows = || opaque.iter().map(|(_, y)| *y);
        let (Some(left), Some(right), Some(top), Some(bottom)) =
            (columns().min(), columns().max(), rows().min(), rows().max())
        else {
            return Err(JobError::ArtifactUnavailable);
        };
        if image.width() != image.height() {
            return Err(JobError::ArtifactUnavailable);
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
        Ok(Arc::new(Self {
            sha256: png_hash(&png),
            png,
            size: image.width(),
            left,
            top,
            right: right + 1,
            bottom: bottom + 1,
            body: (x_sum / count, y_sum / count),
        }))
    }
}

/// The picture of each pose. A pose no Frame shows may be missing.
#[derive(Clone, Debug)]
pub(crate) struct Pictures {
    pub size: u32,
    pub poses: [Option<Arc<Picture>>; 4],
}

impl Pictures {
    pub(crate) fn new(poses: [Option<Arc<Picture>>; 4]) -> Result<Self, JobError> {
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
