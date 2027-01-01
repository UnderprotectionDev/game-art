//! The colour a removed background left in an effect's faint edge.
use super::VfxPart;
use crate::animations::FOREGROUND_ALPHA;
use image::{Rgba, RgbaImage};
use std::collections::BTreeMap;

pub(super) type Rgb = [u8; 3];

/// RGB distance covered by one step of the limit. A limit of 100 reaches a
/// little over half of the longest distance there is.
const DISTANCE_STEP: f64 = 2.34;
const FURTHEST: f64 = 100.0;
/// A colour this much nearer than the first own colour is clearly rim.
const CLEARLY_NEARER: f64 = 0.92;
/// Where own colours start in an effect that was sent no parts.
const AWAY_FROM_KEY: f64 = 50.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct OwnColour {
    pub colour: Rgb,
    /// None when it was read from the effect.
    pub part: Option<VfxPart>,
}

/// The removed background colour and the colours that belong to the effect.
#[derive(Clone, Debug)]
pub struct Edge {
    key: Rgb,
    own: Vec<OwnColour>,
    /// Index of the own colour nearest to the key.
    nearest: usize,
    /// Its distance.
    first: f64,
    embedded: bool,
}

pub(super) struct Cleaned {
    pub picture: RgbaImage,
    /// Pixels that took an own colour, by its index.
    pub recoloured: BTreeMap<usize, u32>,
    pub own_colour_lost: u32,
}

fn rgb(pixel: &image::Rgba<u8>) -> Rgb {
    [pixel[0], pixel[1], pixel[2]]
}

fn away(colour: Rgb, key: Rgb) -> [f64; 3] {
    [0, 1, 2].map(|channel| f64::from(colour[channel]) - f64::from(key[channel]))
}

fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a.iter().zip(b).map(|(a, b)| a * b).sum()
}

fn distance(colour: Rgb, key: Rgb) -> f64 {
    let away = away(colour, key);
    (dot(away, away).sqrt() / DISTANCE_STEP).min(FURTHEST)
}

/// One colour for each group of nearly equal ones, so soft art with thousands
/// of colours stays quick. It is the one nearest to the key, so no colour of
/// the group is ever taken for rim.
fn shades(colours: impl Iterator<Item = Rgb>, key: Rgb) -> Vec<Rgb> {
    let mut groups: BTreeMap<Rgb, (f64, Rgb)> = BTreeMap::new();
    for colour in colours {
        let near = away(colour, key);
        let near = dot(near, near);
        groups
            .entry(colour.map(|value| value / 16))
            .and_modify(|group| {
                if near < group.0 {
                    *group = (near, colour);
                }
            })
            .or_insert((near, colour));
    }
    groups.into_values().map(|(_, colour)| colour).collect()
}

fn visible(picture: &RgbaImage) -> impl Iterator<Item = &image::Rgba<u8>> {
    picture.pixels().filter(|pixel| pixel[3] != 0)
}

impl Edge {
    /// `frames` give the own colours when no part was sent. None for an effect
    /// with nothing to see.
    pub fn new(key: Rgb, parts: &[(VfxPart, RgbaImage)], frames: &[RgbaImage]) -> Option<Self> {
        Self::from_colours(key, parts, frames, false)
    }

    /// Looks for the requested matte in RGB channels that already have alpha.
    /// Require a known part colour or a solid colour from the sheet itself.
    pub(super) fn embedded(
        key: Rgb,
        parts: &[(VfxPart, RgbaImage)],
        frames: &[RgbaImage],
    ) -> Option<Self> {
        let edge = Self::from_colours(key, parts, frames, true)?;
        frames
            .iter()
            .flat_map(visible)
            .any(|pixel| edge.is_rim(pixel))
            .then_some(edge)
    }

    fn from_colours(
        key: Rgb,
        parts: &[(VfxPart, RgbaImage)],
        frames: &[RgbaImage],
        embedded: bool,
    ) -> Option<Self> {
        let mut own: Vec<OwnColour> = Vec::new();
        for (part, picture) in parts {
            for colour in shades(visible(picture).map(rgb), key) {
                if own.iter().all(|other| other.colour != colour) {
                    own.push(OwnColour {
                        colour,
                        part: Some(*part),
                    });
                }
            }
        }
        if own.is_empty() {
            let minimum_alpha = if embedded { 255 } else { FOREGROUND_ALPHA };
            let solid = frames
                .iter()
                .flat_map(visible)
                .filter(|pixel| pixel[3] >= minimum_alpha)
                .map(rgb)
                .filter(|colour| distance(*colour, key) >= AWAY_FROM_KEY);
            let mut colours = shades(solid, key);
            if colours.is_empty() && !embedded {
                colours.extend(
                    frames
                        .iter()
                        .flat_map(visible)
                        .map(rgb)
                        .max_by(|a, b| distance(*a, key).total_cmp(&distance(*b, key))),
                );
            }
            own.extend(
                colours
                    .into_iter()
                    .map(|colour| OwnColour { colour, part: None }),
            );
        }
        let reach = |own: &OwnColour| {
            let away = away(own.colour, key);
            dot(away, away)
        };
        let (nearest, own_colour) = own
            .iter()
            .enumerate()
            .min_by(|(_, a), (_, b)| reach(a).total_cmp(&reach(b)))?;
        let first = distance(own_colour.colour, key);
        Some(Self {
            key,
            own,
            nearest,
            first,
            embedded,
        })
    }

    pub fn own_colours(&self) -> &[OwnColour] {
        &self.own
    }

    /// Colours read from the effect itself may be a thick rim. A limit past them
    /// is the user saying so, and the next own colours take over.
    fn guessed(&self) -> bool {
        !self.embedded && self.own.iter().all(|own| own.part.is_none())
    }

    /// The own colour the background is easiest to mix up with, by its index.
    pub fn nearest_own_colour(&self) -> usize {
        self.nearest
    }

    /// The lowest limit that reaches the first own colour.
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "A distance is between 0 and 100"
    )]
    pub fn suggested(&self) -> u8 {
        self.first.ceil() as u8
    }

    pub(super) fn embedded_matte(&self) -> Option<Rgb> {
        self.embedded.then_some(self.key)
    }

    pub(super) fn is_rim(&self, pixel: &Rgba<u8>) -> bool {
        if self.embedded {
            self.embedded_colour(pixel).is_some()
        } else {
            pixel[3] != 0 && distance(rgb(pixel), self.key) < CLEARLY_NEARER * self.first
        }
    }

    fn embedded_colour(&self, pixel: &Rgba<u8>) -> Option<usize> {
        let alpha = pixel[3];
        let seen = rgb(pixel);
        if alpha <= super::sheet::HAZE_ALPHA
            || alpha == 255
            || distance(seen, self.key) >= CLEARLY_NEARER * self.first
            || self.own.iter().any(|own| own.colour == seen)
        {
            return None;
        }
        // A matte left in straight RGB looks like a composite at this alpha.
        // Require a close fit so existing translucent colours stay untouched.
        let alpha = u16::from(alpha);
        self.own.iter().position(|own| {
            (0..3).all(|at| {
                let composite = (u16::from(own.colour[at]) * alpha
                    + u16::from(self.key[at]) * (255 - alpha)
                    + 127)
                    / 255;
                composite.abs_diff(u16::from(seen[at])) <= 4
            })
        })
    }

    /// A rim colour is an own colour mixed with the key, so it takes the own
    /// colour that lies in its direction from the key.
    fn mixed_from(&self, colour: Rgb, furthest_rim: Option<f64>) -> usize {
        let mixed = away(colour, self.key);
        let mut best = (f64::NEG_INFINITY, f64::INFINITY, 0);
        for (index, own) in self.own.iter().enumerate() {
            if furthest_rim.is_some_and(|limit| distance(own.colour, self.key) < limit) {
                continue;
            }
            let own = away(own.colour, self.key);
            let length = dot(own, own).sqrt().max(1.0);
            let along = (dot(mixed, own) / length).max(0.0);
            if along > best.0 || (along == best.0 && length < best.1) {
                best = (along, length, index);
            }
        }
        best.2
    }

    /// Takes most of the key's hue out of a colour and dulls the rest.
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "Every value stays between two channels of the colour"
    )]
    fn greyed(&self, colour: Rgb) -> Rgb {
        let [low, high] = [self.key.iter().min(), self.key.iter().max()]
            .map(|value| value.copied().unwrap_or_default());
        let of_key = self
            .key
            .map(|value| high > low && u16::from(value) * 2 > u16::from(low) + u16::from(high));
        let channels = |key: bool| (0..3).filter(move |channel| of_key[*channel] == key);
        let least = channels(true).map(|channel| colour[channel]).min();
        let most = channels(false).map(|channel| colour[channel]).max();
        let excess = match (least, most) {
            (Some(least), Some(most)) => f64::from(least.saturating_sub(most)),
            _ => 0.0,
        };
        let mut dulled = colour.map(f64::from);
        for channel in channels(true) {
            dulled[channel] -= excess * 0.88;
        }
        let grey = dulled.iter().sum::<f64>() / 3.0;
        dulled.map(|value| (value + (grey - value) / 3.0).round() as u8)
    }

    /// Recolours up to `limit`. Alpha stays as it is.
    pub(super) fn clean(&self, picture: &RgbaImage, limit: u8) -> Cleaned {
        let mut cleaned = Cleaned {
            picture: picture.clone(),
            recoloured: BTreeMap::new(),
            own_colour_lost: 0,
        };
        let past_own = limit > self.suggested();
        let limit = f64::from(limit);
        let widened = (past_own && self.guessed())
            .then_some(limit)
            .filter(|limit| {
                self.own
                    .iter()
                    .any(|own| distance(own.colour, self.key) >= *limit)
            });
        let first = widened.unwrap_or(self.first);
        // Flat pixel art repeats its colours.
        let mut known: std::collections::HashMap<Rgb, usize> = std::collections::HashMap::new();
        for pixel in cleaned.picture.pixels_mut().filter(|pixel| pixel[3] != 0) {
            let before = rgb(pixel);
            if self.embedded {
                if distance(before, self.key) < limit
                    && let Some(own) = self.embedded_colour(pixel)
                {
                    pixel.0[..3].copy_from_slice(&self.own[own].colour);
                    *cleaned.recoloured.entry(own).or_default() += 1;
                }
                continue;
            }
            let mut after = before;
            let is_own = distance(before, self.key) >= first;
            if !is_own && distance(before, self.key) < limit {
                let own = *known
                    .entry(before)
                    .or_insert_with(|| self.mixed_from(before, widened));
                after = self.own[own].colour;
                *cleaned.recoloured.entry(own).or_default() += 1;
            }
            if past_own && widened.is_none() && distance(after, self.key) < limit {
                after = self.greyed(after);
                cleaned.own_colour_lost += u32::from(is_own && after != before);
            }
            pixel.0[..3].copy_from_slice(&after);
        }
        cleaned
    }
}
