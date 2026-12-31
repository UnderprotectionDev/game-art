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

pub(super) fn write(pictures: &[GodotUiKitListedPicture], uid: Option<&str>) -> String {
    let mut text = r#"[gd_resource type="Theme" format=3"#.to_owned();
    if let Some(uid) = uid {
        let _ = write!(text, " uid=\"{uid}\"");
    }
    text.push_str("]\n");
    let styled = || {
        pictures
            .iter()
            .filter_map(|picture| picture.margins.map(|settings| (picture, settings)))
    };
    for (picture, _) in styled() {
        let id = picture.piece as usize;
        let path = &picture.res_path;
        let _ = writeln!(
            text,
            "\n[ext_resource type=\"Texture2D\" path=\"{path}\" id=\"{id}\"]"
        );
    }
    for (picture, settings) in styled() {
        let id = picture.piece as usize;
        let _ = writeln!(
            text,
            "\n[sub_resource type=\"StyleBoxTexture\" id=\"{id}_style\"]\ntexture = ExtResource(\"{id}\")"
        );
        for (key, edge) in MARGINS.into_iter().zip(edges(settings)) {
            let _ = writeln!(text, "{key} = {edge}.0");
        }
        for (key, axis) in AXES.into_iter().zip([settings.across, settings.down]) {
            let _ = writeln!(text, "{key} = {}", fill(axis));
        }
        if settings.centre == NineSliceCentre::Empty {
            text.push_str("draw_center = false\n");
        }
    }
    text.push_str("\n[resource]\n");
    for (picture, _) in styled() {
        let id = picture.piece as usize;
        for slot in slots(picture.piece) {
            let _ = writeln!(text, "{slot} = SubResource(\"{id}_style\")");
        }
    }
    text
}

pub(super) struct Theme {
    sections: Vec<Section>,
}

fn typed(section: &Section, kind: &str, resource_type: &str) -> bool {
    section.kind == kind && section.attribute("type").and_then(Value::text) == Some(resource_type)
}

impl Theme {
    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        let sections = tres::parse(std::str::from_utf8(bytes).ok()?)?;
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
        Some(Self { sections })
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

    pub(super) fn has_additions(&self, pictures: &[GodotUiKitListedPicture]) -> bool {
        let owned: BTreeSet<_> = pictures
            .iter()
            .filter(|picture| picture.margins.is_some())
            .flat_map(|picture| slots(picture.piece).iter().copied())
            .collect();
        let mut used = BTreeSet::new();
        for (key, value) in &self.resource().properties {
            let Some((index, style, texture, _)) =
                self.style(value).filter(|_| owned.contains(key.as_str()))
            else {
                return true;
            };
            if style.properties.iter().any(|(key, _)| {
                !matches!(key.as_str(), "texture" | "draw_center")
                    && !MARGINS.contains(&key.as_str())
                    && !AXES.contains(&key.as_str())
            }) {
                return true;
            }
            used.extend([index, texture]);
        }
        used.len() != self.sections.len() - 2 || !self.sections[0].properties.is_empty()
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
