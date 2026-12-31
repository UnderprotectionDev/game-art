//! The slots owned by the kit and the Godot text resource that draws them.
use super::GodotUiKitListedPicture;
use crate::{
    exports::godot_files::tres::{self, Section, Value},
    ui_kits::{NineSliceCentre, NineSliceFill, NineSliceSettings, UiKitPiece},
};
use std::{collections::BTreeSet, fmt::Write};

const MARGINS: [&str; 4] = [
    "texture_margin_left",
    "texture_margin_top",
    "texture_margin_right",
    "texture_margin_bottom",
];
const AXES: [&str; 2] = ["axis_stretch_horizontal", "axis_stretch_vertical"];

pub(super) fn slots(piece: UiKitPiece) -> &'static [&'static str] {
    match piece {
        UiKitPiece::Panel => &["Panel/styles/panel", "PanelContainer/styles/panel"],
        UiKitPiece::Ready => &[
            "Button/styles/normal",
            "Button/styles/hover",
            "Button/styles/pressed",
        ],
        UiKitPiece::Unavailable => &["Button/styles/disabled"],
        _ => &[],
    }
}

fn fill(fill: NineSliceFill) -> u8 {
    match fill {
        NineSliceFill::Stretch => 0,
        NineSliceFill::Tile => 1,
        NineSliceFill::TileFit => 2,
    }
}

fn edges(settings: NineSliceSettings) -> [u32; 4] {
    [settings.left, settings.top, settings.right, settings.bottom]
}

pub(super) struct Theme {
    text: String,
    sections: Vec<Section>,
}

fn typed(section: &Section, kind: &str, resource_type: &str) -> bool {
    section.kind == kind && section.attribute("type").and_then(Value::text) == Some(resource_type)
}

impl Theme {
    pub(super) fn empty() -> Self {
        Self::read(b"[gd_resource type=\"Theme\" format=3]\n\n[resource]\n")
            .expect("An empty Theme is readable")
    }

    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        let text = std::str::from_utf8(bytes).ok()?;
        let sections = tres::parse(text)?;
        let header = sections.first()?;
        if !typed(header, "gd_resource", "Theme")
            || header.attribute("format")?.number()? != 3.0
            || sections.last()?.kind != "resource"
            || sections
                .iter()
                .filter(|section| section.kind == "resource")
                .count()
                != 1
        {
            return None;
        }
        Some(Self {
            text: text.to_owned(),
            sections,
        })
    }

    pub(super) fn has_uid(&self) -> bool {
        self.sections[0].attribute("uid").is_some()
    }

    fn resource(&self) -> &Section {
        &self.sections[self.sections.len() - 1]
    }

    fn referenced(
        &self,
        value: &Value,
        call: &str,
        kind: &str,
        resource_type: &str,
    ) -> Option<(usize, &Section)> {
        let id = value.reference(call)?;
        let mut found = self.sections.iter().enumerate().filter(|(_, section)| {
            section.kind == kind && section.attribute("id").and_then(Value::text) == Some(id)
        });
        let (index, section) = found.next()?;
        (found.next().is_none() && typed(section, kind, resource_type)).then_some((index, section))
    }

    fn style(&self, value: &Value) -> Option<(usize, &Section, usize, &str)> {
        let (index, style) =
            self.referenced(value, "SubResource", "sub_resource", "StyleBoxTexture")?;
        let (texture_index, texture) = self.referenced(
            style.property("texture")?,
            "ExtResource",
            "ext_resource",
            "Texture2D",
        )?;
        Some((
            index,
            style,
            texture_index,
            texture.attribute("path")?.text()?,
        ))
    }

    pub(super) fn draws(
        &self,
        piece: UiKitPiece,
        path: &str,
        settings: Option<NineSliceSettings>,
    ) -> bool {
        slots(piece).iter().all(|slot| {
            let mut values = self
                .resource()
                .properties
                .iter()
                .filter(|(key, _)| key == slot);
            let value = values.next();
            if values.next().is_some() {
                return false;
            }
            match (value, settings) {
                (None, None) => true,
                (Some((_, value)), Some(settings)) => {
                    self.style(value).is_some_and(|(_, style, _, texture)| {
                        texture == path && matches_settings(style, settings)
                    })
                }
                _ => false,
            }
        })
    }

    /// Whether a slot of ours holds more than we wrote: an own style of the
    /// user, or additions to our style. Drawing the piece loses that.
    pub(super) fn extends_ours(&self, pictures: &[GodotUiKitListedPicture]) -> bool {
        [
            UiKitPiece::Panel,
            UiKitPiece::Ready,
            UiKitPiece::Unavailable,
        ]
        .into_iter()
        .any(|piece| {
            let is_ours = pictures
                .iter()
                .any(|picture| picture.piece == piece && picture.margins.is_some());
            slots(piece)
                .iter()
                .filter_map(|slot| self.resource().property(slot))
                .any(|value| {
                    !is_ours
                        || self.style(value).is_none_or(|(_, style, ..)| {
                            style.properties.iter().any(|(key, _)| {
                                !matches!(key.as_str(), "texture" | "draw_center")
                                    && !MARGINS.contains(&key.as_str())
                                    && !AXES.contains(&key.as_str())
                            })
                        })
                })
        })
    }

    /// Whether a section is still used once the slots and `dropped` are gone.
    fn is_used(
        &self,
        call: &str,
        index: usize,
        slots: &BTreeSet<&str>,
        dropped: &BTreeSet<usize>,
    ) -> bool {
        let Some(id) = self.sections[index].attribute("id").and_then(Value::text) else {
            return true;
        };
        self.sections
            .iter()
            .enumerate()
            .filter(|(at, _)| !dropped.contains(at))
            .flat_map(|(_, section)| section.properties.iter().map(move |held| (section, held)))
            .any(|(section, (key, value))| {
                !(section.kind == "resource" && slots.contains(key.as_str()))
                    && value.refers(call, id)
            })
    }

    /// The text with these pictures in their slots. The rest of the file, such
    /// as another slot or a font of the user, stays as it is. A file without an
    /// identity gets `uid`.
    pub(super) fn drawing(&self, pictures: &[&GodotUiKitListedPicture], uid: &str) -> String {
        let owned: BTreeSet<_> = pictures
            .iter()
            .flat_map(|picture| slots(picture.piece).iter().copied())
            .collect();
        let resource = self.resource();
        let (mut dropped, mut textures): (BTreeSet<_>, BTreeSet<_>) = owned
            .iter()
            .filter_map(|slot| self.style(resource.property(slot)?))
            .map(|(style, _, texture, _)| (style, texture))
            .unzip();
        dropped.retain(|style| !self.is_used("SubResource", *style, &owned, &BTreeSet::new()));
        textures.retain(|texture| !self.is_used("ExtResource", *texture, &owned, &dropped));
        dropped.append(&mut textures);

        let free = |mut id: String| {
            while self.sections.iter().enumerate().any(|(at, section)| {
                !dropped.contains(&at) && section.attribute("id").and_then(Value::text) == Some(&id)
            }) {
                id.push('_');
            }
            id
        };
        let [mut links, mut styles, mut filled] = [const { String::new() }; 3];
        for picture in pictures {
            let Some(settings) = picture.margins else {
                continue;
            };
            let index = picture.piece as usize;
            let (texture, style) = (free(index.to_string()), free(format!("{index}_style")));
            let path = &picture.res_path;
            let _ = write!(
                links,
                "\n\n[ext_resource type=\"Texture2D\" path=\"{path}\" id=\"{texture}\"]"
            );
            let _ = writeln!(
                styles,
                "[sub_resource type=\"StyleBoxTexture\" id=\"{style}\"]\ntexture = ExtResource(\"{texture}\")"
            );
            for (key, edge) in MARGINS.into_iter().zip(edges(settings)) {
                let _ = writeln!(styles, "{key} = {edge}.0");
            }
            for (key, axis) in AXES.into_iter().zip([settings.across, settings.down]) {
                let _ = writeln!(styles, "{key} = {}", fill(axis));
            }
            if settings.centre == NineSliceCentre::Empty {
                styles.push_str("draw_center = false\n");
            }
            styles.push('\n');
            for slot in slots(picture.piece) {
                let _ = writeln!(filled, "{slot} = SubResource(\"{style}\")");
            }
        }

        let header = self.sections[0].end;
        if self.sections[0].attribute("uid").is_none() {
            links.insert_str(0, &format!(" uid=\"{uid}\"]"));
        } else {
            links.insert(0, ']');
        }
        let mut edits = vec![
            (header - 1..header, links),
            (resource.start..resource.start, styles),
        ];
        edits.extend(dropped.iter().map(|&at| {
            let Section { start, end, .. } = self.sections[at];
            let after = &self.text[end..];
            let blank = after.len() - after.trim_start().len();
            (start..end + blank, String::new())
        }));
        edits.extend(
            resource
                .properties
                .iter()
                .zip(&resource.spans)
                .filter(|((key, _), _)| owned.contains(key.as_str()))
                .map(|(_, span)| {
                    let after = &self.text[span.end..];
                    let line = after.split_inclusive('\n').next().unwrap_or_default();
                    let blank = if line.trim().is_empty() {
                        line.len()
                    } else {
                        0
                    };
                    (span.start..span.end + blank, String::new())
                }),
        );
        edits.sort_by_key(|(range, _)| std::cmp::Reverse(range.start));
        let mut text = self.text.clone();
        for (range, new) in edits {
            text.replace_range(range, &new);
        }
        if !text.ends_with('\n') {
            text.push('\n');
        }
        text + &filled
    }
}

fn matches_settings(style: &Section, settings: NineSliceSettings) -> bool {
    let number = |key| style.property(key).map_or(Some(0.0), Value::number);
    MARGINS
        .into_iter()
        .zip(edges(settings))
        .all(|(key, edge)| number(key) == Some(f64::from(edge)))
        && AXES
            .into_iter()
            .zip([settings.across, settings.down])
            .all(|(key, axis)| number(key) == Some(f64::from(fill(axis))))
        && style
            .property("draw_center")
            .map_or(Some(true), Value::truth)
            == Some(settings.centre == NineSliceCentre::Draw)
}
