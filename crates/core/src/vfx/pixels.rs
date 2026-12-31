//! One edit of one frame, without files or a Project.
pub use super::edge::{Edge, OwnColour};
use super::{VfxBox, VfxMeasure, VfxRecipe, measure::measure, variant};
use image::{Rgba, RgbaImage};
use std::collections::BTreeMap;

#[derive(Clone, Debug)]
pub struct EditedFrame {
    pub picture: RgbaImage,
    /// The pixels whose colour the edit replaced, as they were.
    pub taken: Option<RgbaImage>,
    pub measure: VfxMeasure,
    /// Around the longest line a smaller scale breaks.
    pub broken_line: Option<VfxBox>,
    /// Rim pixels by the index of the own colour they took.
    pub recoloured: BTreeMap<usize, u32>,
}

/// Cleans the edge, then fades, then shrinks.
pub fn edit_frame(frame: &RgbaImage, edge: Option<&Edge>, recipe: VfxRecipe) -> EditedFrame {
    let mut picture = frame.clone();
    let (mut taken, mut recoloured) = (None, BTreeMap::new());
    let (mut own_colour_lost, mut transparency_changed) = (0, 0);
    if let Some((edge, limit)) = edge.zip(recipe.edge_colour) {
        let cleaned = edge.clean(frame, limit);
        let mut replaced = RgbaImage::new(frame.width(), frame.height());
        for ((before, after), replaced) in frame
            .pixels()
            .zip(cleaned.picture.pixels())
            .zip(replaced.pixels_mut())
        {
            transparency_changed += u32::from(before[3] != after[3]);
            if before != after {
                *replaced = *before;
            }
        }
        taken = Some(replaced).filter(|replaced| replaced.pixels().any(|p| *p != Rgba([0; 4])));
        picture = cleaned.picture;
        recoloured = cleaned.recoloured;
        own_colour_lost = cleaned.own_colour_lost;
    }
    let mut broken = variant::BrokenLines::default();
    if recipe.opacity != 100 {
        variant::faded(&mut picture, recipe.opacity);
    }
    if recipe.scale != 100 {
        broken = variant::broken_lines(frame, recipe.scale);
        picture = variant::smaller(&picture, recipe.scale);
    }
    EditedFrame {
        measure: VfxMeasure {
            own_colour_lost,
            transparency_changed,
            broken_lines: broken.count,
            ..measure(&picture, edge)
        },
        picture,
        taken,
        broken_line: broken.longest,
        recoloured,
    }
}
