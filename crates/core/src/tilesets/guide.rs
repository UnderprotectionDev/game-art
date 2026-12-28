//! The picture a platform request attaches, so that every tile of the answer
//! has a known cell.

use super::model::{Ground, Quadrant, QuadrantKind};
use image::{Rgba, RgbaImage};

pub const GUIDE_BACKGROUND: [u8; 3] = [255, 0, 255];
const BODY: [u8; 3] = [112, 112, 112];
const SURFACE: [u8; 3] = [214, 214, 214];

/// Open sides stay clear by a tenth of a cell. Grass, rock and snow need that
/// room to reach over the edge without leaving the tile.
pub const GUIDE_MARGIN: u32 = 10;

/// Draw `ground` with square cells: grey ground, a light band where a player
/// walks, and a flat background everywhere else.
pub fn render_guide(ground: Ground, cell: u32) -> RgbaImage {
    let [r, g, b] = GUIDE_BACKGROUND;
    let mut image = RgbaImage::from_pixel(
        ground.columns() * cell,
        ground.rows() * cell,
        Rgba([r, g, b, 255]),
    );
    let margin = cell / GUIDE_MARGIN;
    let band = cell / 5;
    for (column, row, tile) in ground.cells() {
        for y in 0..cell {
            for x in 0..cell {
                let (right, bottom) = (x >= cell / 2, y >= cell / 2);
                let quadrant = Quadrant::ALL[usize::from(right) + 2 * usize::from(bottom)];
                let across = if right { cell - 1 - x } else { x };
                let along = if bottom { cell - 1 - y } else { y };
                let depth = match quadrant.kind(tile) {
                    QuadrantKind::OuterCorner if across < margin => None,
                    QuadrantKind::OuterCorner | QuadrantKind::Level => along.checked_sub(margin),
                    QuadrantKind::Wall if across < margin => None,
                    QuadrantKind::InnerCorner if across < margin => along.checked_sub(margin),
                    QuadrantKind::Wall | QuadrantKind::InnerCorner | QuadrantKind::Fill => {
                        Some(u32::MAX)
                    }
                };
                let Some(depth) = depth else { continue };
                let [r, g, b] = if !bottom && depth < band {
                    SURFACE
                } else {
                    BODY
                };
                image.put_pixel(column * cell + x, row * cell + y, Rgba([r, g, b, 255]));
            }
        }
    }
    image
}
