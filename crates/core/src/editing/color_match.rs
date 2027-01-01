//! Finds the colors of a clip that its approved siblings don't use, or use far
//! less, and the approved colors that take their place.
use super::{
    ColorMapping,
    color_variant::seeded_offset,
    source_palette::{distance_squared, oklab},
};
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

/// A color in plain words. The colors of one family are matched together.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum ColorFamily {
    Black,
    #[serde(alias = "grey")]
    Gray,
    White,
    Red,
    Orange,
    Brown,
    Tan,
    Yellow,
    Green,
    Teal,
    Blue,
    Purple,
    Pink,
}

impl ColorFamily {
    fn of(color: [u8; 3]) -> Self {
        let [light, a, b] = lab(color);
        let chroma = a.hypot(b);
        if light < 0.22 || (light < 0.35 && chroma < 0.04) {
            return Self::Black;
        }
        if chroma < 0.04 {
            return if light > 0.9 { Self::White } else { Self::Gray };
        }
        match b.atan2(a).to_degrees().rem_euclid(360.0) {
            hue if (10.0..100.0).contains(&hue) && chroma < 0.12 => {
                if light < 0.62 {
                    Self::Brown
                } else {
                    Self::Tan
                }
            }
            hue if (10.0..42.0).contains(&hue) => Self::Red,
            hue if (42.0..75.0).contains(&hue) => Self::Orange,
            hue if (75.0..115.0).contains(&hue) => Self::Yellow,
            hue if (115.0..170.0).contains(&hue) => Self::Green,
            hue if (170.0..230.0).contains(&hue) => Self::Teal,
            hue if (230.0..290.0).contains(&hue) => Self::Blue,
            hue if (290.0..325.0).contains(&hue) => Self::Purple,
            _ => Self::Pink,
        }
    }
}

fn lab(color: [u8; 3]) -> [f32; 3] {
    oklab(color.map(|channel| u16::from(channel) * 257))
}

/// How many visible pixels have each color.
pub(crate) type ColorCounts = BTreeMap<[u8; 3], u32>;

pub(crate) fn count_colors<'a>(pictures: impl IntoIterator<Item = &'a RgbaImage>) -> ColorCounts {
    let mut counts = ColorCounts::new();
    for pixel in pictures.into_iter().flat_map(|picture| picture.pixels()) {
        if pixel[3] != 0 {
            *counts.entry([pixel[0], pixel[1], pixel[2]]).or_default() += 1;
        }
    }
    counts
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct ColorGroup {
    pub(crate) family: ColorFamily,
    pub(crate) to: ColorFamily,
    /// The most used color first.
    pub(crate) mappings: Vec<ColorMapping>,
    /// An approved clip has a little of these colors too, so a part of the clip
    /// may be right as it is.
    pub(crate) shared: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct ColorMatch {
    pub(crate) groups: Vec<ColorGroup>,
    /// Families whose every color an approved clip uses too.
    pub(crate) matching: Vec<ColorFamily>,
    /// Whether another Local Seed can give another result.
    pub(crate) seed_matters: bool,
}

#[derive(Clone, Copy)]
struct Shade {
    color: [u8; 3],
    lab: [f32; 3],
    /// Share of all visible pixels, on average.
    share: f32,
    /// The largest share in one clip.
    most: f32,
    /// How many approved clips use it.
    clips: usize,
}

type Families = BTreeMap<ColorFamily, Vec<Shade>>;

fn total(shades: &[Shade]) -> f32 {
    shades.iter().map(|shade| shade.share).sum()
}

fn mean(shades: &[Shade]) -> [f32; 3] {
    let mut sum = [0.0; 3];
    for shade in shades {
        for (sum, value) in sum.iter_mut().zip(shade.lab) {
            *sum += value * shade.share;
        }
    }
    sum.map(|value| value / total(shades))
}

fn most_used_first(families: &Families) -> Vec<ColorFamily> {
    let mut order: Vec<_> = families.keys().copied().collect();
    order.sort_by(|a, b| total(&families[b]).total_cmp(&total(&families[a])));
    order
}

fn families(shades: impl IntoIterator<Item = Shade>) -> Families {
    let mut families = Families::new();
    for shade in shades {
        families
            .entry(ColorFamily::of(shade.color))
            .or_default()
            .push(shade);
    }
    families
}

fn approved_shades(approved: &[ColorCounts]) -> Vec<Shade> {
    let mut uses: BTreeMap<[u8; 3], (f32, f32, usize)> = BTreeMap::new();
    for counts in approved {
        let pixels: u32 = counts.values().sum();
        for (&color, &count) in counts {
            let (share, most, clips) = uses.entry(color).or_default();
            let here = count as f32 / pixels as f32;
            *share += here / approved.len() as f32;
            *most = most.max(here);
            *clips += 1;
        }
    }
    uses.into_iter()
        .map(|(color, (share, most, clips))| Shade {
            color,
            lab: lab(color),
            share,
            most,
            clips,
        })
        .collect()
}

/// The colors of all directions come from one character, so a wrong cloak has a
/// color that is right on a gem. This many times its usual amount is a cloak.
const TOO_MUCH: f32 = 4.0;
/// Below this share of the clip an amount says nothing.
const SMALL_SHARE: f32 = 0.02;

/// A wrong color can be any color, so how much of the body it covers says as
/// much as the color itself.
const AMOUNT_WEIGHT: f32 = 0.15;

/// Two approved families this close in score fit about equally well.
const FAMILY_TIE: f32 = 0.03;
/// Two approved shades this close to the wanted one fit about equally well.
const SHADE_TIE: f32 = 0.01;

/// The items scored within `tie` of the best one, best first.
fn equally_good<T>(mut scored: Vec<(f32, T)>, tie: f32) -> Vec<T> {
    scored.sort_by(|a, b| a.0.total_cmp(&b.0));
    let limit = scored.first().map_or(0.0, |(best, _)| best + tie);
    scored
        .into_iter()
        .take_while(|(score, _)| *score <= limit)
        .map(|(_, item)| item)
        .collect()
}

/// `decided` holds the colors an approved match of the same action replaced.
/// They go the same way in every direction, however much each direction shows.
pub(crate) fn match_colors(
    own: &ColorCounts,
    approved: &[ColorCounts],
    decided: &[ColorMapping],
    seed: u64,
) -> ColorMatch {
    let approved = approved_shades(approved);
    let pixels: u32 = own.values().sum();
    let own_share = |color| {
        own.get(&color)
            .map_or(0.0, |&count| count as f32 / pixels as f32)
    };
    let (alike, differing): (Vec<_>, Vec<_>) = own
        .keys()
        .map(|&color| Shade {
            color,
            lab: lab(color),
            share: own_share(color),
            most: own_share(color),
            clips: 0,
        })
        .partition(|shade| {
            approved
                .iter()
                .find(|other| other.color == shade.color)
                .is_some_and(|other| {
                    shade.share < SMALL_SHARE || shade.share <= other.most * TOO_MUCH
                })
        });
    let shared: BTreeSet<_> = differing
        .iter()
        .filter(|shade| approved.iter().any(|other| other.color == shade.color))
        .map(|shade| ColorFamily::of(shade.color))
        .collect();
    let (_, targets): (Vec<_>, Vec<_>) = approved
        .into_iter()
        .partition(|target| differing.iter().any(|shade| shade.color == target.color));
    let decided: BTreeMap<_, _> = decided
        .iter()
        .filter(|mapping| targets.iter().any(|shade| shade.color == mapping.target))
        .map(|mapping| (mapping.source, mapping.target))
        .collect();
    // A color the clip has enough of is not the one it lacks.
    let lacking: Vec<_> = targets
        .iter()
        .copied()
        .filter(|target| own_share(target.color) * TOO_MUCH < target.share)
        .collect();
    let approved = families(targets);
    let lacking = if lacking.is_empty() {
        approved.clone()
    } else {
        families(lacking)
    };
    let differing = families(differing);
    let mut alike = families(alike);
    alike.retain(|family, _| !differing.contains_key(family));

    let mut seed_matters = false;
    let mut pick = |key: String, options: usize| {
        seed_matters |= options > 1;
        seeded_offset(&key, seed, options)
    };
    let order = most_used_first(&differing);
    let fits: Vec<Vec<_>> = order
        .iter()
        .map(|family| {
            let shades = &differing[family];
            let place = mean(shades);
            lacking
                .iter()
                .map(|(&to, other)| {
                    let distance = distance_squared(place, mean(other)).sqrt();
                    let amount = (total(shades) / total(other)).ln().abs();
                    (distance + AMOUNT_WEIGHT * amount, to)
                })
                .collect()
        })
        .collect();
    let mut taken = best_places(&fits);
    let groups = order
        .into_iter()
        .zip(&fits)
        .enumerate()
        .filter_map(|(index, (family, fits))| {
            let (score, best) = *fits.get(*taken.get(index)?)?;
            let options: Vec<_> = fits
                .iter()
                .enumerate()
                .filter(|(place, (other, to))| {
                    *to == best || (!taken.contains(place) && *other <= score + FAMILY_TIE)
                })
                .map(|(place, (_, to))| (place, *to))
                .collect();
            let shades = &differing[&family];
            let known = shades.iter().find_map(|shade| decided.get(&shade.color));
            let (place, to) = match known {
                Some(&color) => (taken[index], ColorFamily::of(color)),
                None => options[pick(format!("{family:?}"), options.len())],
            };
            taken[index] = place;
            let targets = if to == family {
                &approved[&to]
            } else {
                lacking.get(&to).unwrap_or(&approved[&to])
            };
            Some(ColorGroup {
                family,
                to,
                mappings: shade_mappings(shades, targets, to == family, &decided, &mut pick),
                shared: shared.contains(&family),
            })
        })
        .collect();
    ColorMatch {
        groups,
        matching: most_used_first(&alike),
        seed_matters,
    }
}

/// The place of each row's group so that the scores add up to the least. Two
/// groups share a place only when there are not enough: a clip with two wrong
/// materials lacks two right ones.
fn best_places<T>(fits: &[Vec<(f32, T)>]) -> Vec<usize> {
    const SHARED: f32 = 100.0;
    let mut best: BTreeMap<u32, (f32, Vec<usize>)> = BTreeMap::from([(0, (0.0, Vec::new()))]);
    for fit in fits {
        let mut next: BTreeMap<u32, (f32, Vec<usize>)> = BTreeMap::new();
        for (used, (sum, places)) in &best {
            for (place, (score, _)) in fit.iter().enumerate() {
                let bit = 1 << place;
                let sum = sum + score + if used & bit == 0 { 0.0 } else { SHARED };
                let known = next.get(&(used | bit));
                if known.is_none_or(|(known, _)| sum < *known) {
                    let places = places.iter().copied().chain([place]).collect();
                    next.insert(used | bit, (sum, places));
                }
            }
        }
        best = next;
    }
    best.into_values()
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, places)| places)
        .unwrap_or_default()
}

/// Light shades stay light and dark ones dark: across families only the
/// lightness, measured from the middle of each family, decides.
fn shade_mappings(
    shades: &[Shade],
    targets: &[Shade],
    same_family: bool,
    decided: &BTreeMap<[u8; 3], [u8; 3]>,
    pick: &mut impl FnMut(String, usize) -> usize,
) -> Vec<ColorMapping> {
    let shift = mean(targets)[0] - mean(shades)[0];
    let mut order: Vec<_> = shades.iter().collect();
    order.sort_by(|a, b| b.share.total_cmp(&a.share).then(a.color.cmp(&b.color)));
    order
        .into_iter()
        .map(|shade| {
            if let Some(&target) = decided.get(&shade.color) {
                return ColorMapping {
                    source: shade.color,
                    target,
                };
            }
            let scored = targets
                .iter()
                .map(|target| {
                    let distance = if same_family {
                        distance_squared(shade.lab, target.lab).sqrt()
                    } else {
                        (shade.lab[0] + shift - target.lab[0]).abs()
                    };
                    (distance, target)
                })
                .collect();
            let mut options = equally_good(scored, SHADE_TIE);
            let clips = options.iter().map(|target| target.clips).max();
            options.retain(|target| Some(target.clips) == clips);
            let [r, g, b] = shade.color;
            let picked = pick(format!("{r}.{g}.{b}"), options.len());
            ColorMapping {
                source: shade.color,
                target: options[picked].color,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEAL: [u8; 3] = [31, 138, 153];
    const DARK_TEAL: [u8; 3] = [20, 95, 108];
    const BLUE: [u8; 3] = [36, 71, 200];
    const DARK_BLUE: [u8; 3] = [22, 44, 130];
    const RED: [u8; 3] = [217, 67, 45];
    const GEM: [u8; 3] = [60, 200, 190];

    fn counts(colors: &[([u8; 3], u32)]) -> ColorCounts {
        colors.iter().copied().collect()
    }

    fn pairs(group: &ColorGroup) -> Vec<([u8; 3], [u8; 3])> {
        group
            .mappings
            .iter()
            .map(|mapping| (mapping.source, mapping.target))
            .collect()
    }

    #[test]
    fn plain_words_name_the_colors() {
        for (color, family) in [
            (TEAL, ColorFamily::Teal),
            (DARK_TEAL, ColorFamily::Teal),
            (BLUE, ColorFamily::Blue),
            (DARK_BLUE, ColorFamily::Blue),
            (RED, ColorFamily::Red),
            ([250, 185, 35], ColorFamily::Yellow),
            ([20, 5, 20], ColorFamily::Black),
            ([255, 250, 240], ColorFamily::White),
            ([170, 170, 185], ColorFamily::Gray),
            ([225, 170, 130], ColorFamily::Tan),
            ([110, 70, 45], ColorFamily::Brown),
            ([60, 150, 60], ColorFamily::Green),
        ] {
            assert_eq!(ColorFamily::of(color), family, "{color:?}");
        }
    }

    #[test]
    fn the_cloak_takes_the_color_it_lacks_and_keeps_its_shading() {
        let own = counts(&[(TEAL, 90), (DARK_TEAL, 30), (RED, 100)]);
        // The gem is nearer to teal, but far too small to be the cloak.
        let approved = counts(&[(BLUE, 95), (DARK_BLUE, 28), (RED, 100), (GEM, 1)]);
        let found = match_colors(&own, &[approved.clone(), approved], &[], 41);
        assert_eq!(found.matching, [ColorFamily::Red]);
        let [group] = found.groups.as_slice() else {
            panic!("{found:?}")
        };
        assert_eq!(
            (group.family, group.to),
            (ColorFamily::Teal, ColorFamily::Blue)
        );
        assert_eq!(pairs(group), [(TEAL, BLUE), (DARK_TEAL, DARK_BLUE)]);
        assert!(!found.seed_matters);
    }

    #[test]
    fn a_near_miss_snaps_to_the_same_approved_color() {
        let own = counts(&[([38, 72, 198], 50), (RED, 50)]);
        let found = match_colors(&own, &[counts(&[(BLUE, 50), (RED, 50)])], &[], 1);
        assert_eq!(pairs(&found.groups[0]), [([38, 72, 198], BLUE)]);
    }

    #[test]
    fn only_a_real_choice_follows_the_seed() {
        let own = counts(&[(TEAL, 50)]);
        // Two approved blues of the same lightness fit equally well.
        let approved = [counts(&[(BLUE, 50), ([37, 71, 199], 50)])];
        let result = |seed| match_colors(&own, &approved, &[], seed);
        assert!(result(1).seed_matters);
        assert_eq!(result(7), result(7));
        assert!((0..20).any(|seed| result(seed) != result(0)));
    }

    #[test]
    fn two_wrong_materials_take_two_right_ones() {
        // Purple alone would take blue too, and the plume would match the cloak.
        let purple = [110, 70, 180];
        let own = counts(&[(purple, 60), (TEAL, 40)]);
        let found = match_colors(&own, &[counts(&[(RED, 60), (BLUE, 40)])], &[], 1);
        let pairs: Vec<_> = found.groups.iter().flat_map(pairs).collect();
        assert_eq!(pairs, [(purple, RED), (TEAL, BLUE)]);
        // With one right color left, both take it.
        let found = match_colors(&own, &[counts(&[(BLUE, 40)])], &[], 1);
        assert!(
            found
                .groups
                .iter()
                .all(|group| group.to == ColorFamily::Blue)
        );
    }

    #[test]
    fn far_too_much_of_a_shared_color_differs_too() {
        // North-west has a teal cloak and blue gem, the others the reverse.
        let own = counts(&[(TEAL, 90), (RED, 100), (BLUE, 2)]);
        let approved = counts(&[(BLUE, 95), (RED, 100), (TEAL, 2)]);
        let found = match_colors(&own, &[approved], &[], 41);
        assert_eq!(pairs(&found.groups[0]), [(TEAL, BLUE)]);
        assert!(found.groups[0].shared);
        // A side view shows less of the same cloak than a back view.
        let less = counts(&[(BLUE, 30), (RED, 100), (TEAL, 1)]);
        let more = counts(&[(BLUE, 95), (RED, 100), (TEAL, 2)]);
        assert!(match_colors(&more, &[less], &[], 41).groups.is_empty());
    }

    #[test]
    fn nothing_differs_when_every_color_is_approved() {
        let own = counts(&[(BLUE, 5)]);
        let found = match_colors(&own, &[counts(&[(BLUE, 5), (RED, 5)])], &[], 1);
        assert!(found.groups.is_empty());
        assert_eq!(found.matching, [ColorFamily::Blue]);
    }

    #[test]
    fn an_approved_match_colors_the_other_directions_the_same() {
        let approved = [counts(&[(BLUE, 95), (DARK_BLUE, 28), (RED, 100)])];
        let first = match_colors(
            &counts(&[(TEAL, 90), (DARK_TEAL, 30), (RED, 100)]),
            &approved,
            &[],
            41,
        );
        let decided = first.groups[0].mappings.clone();
        // This direction shows mostly the dark side of the cloak.
        let own = counts(&[(TEAL, 10), (DARK_TEAL, 110), (RED, 100)]);
        let second = match_colors(&own, &approved, &decided, 41);
        assert_eq!(
            pairs(&second.groups[0]),
            [(DARK_TEAL, DARK_BLUE), (TEAL, BLUE)]
        );
        assert_ne!(
            pairs(&match_colors(&own, &approved, &[], 41).groups[0]),
            pairs(&second.groups[0])
        );
    }
}
