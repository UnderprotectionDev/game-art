//! The small `SpriteFrames` text resource a clip is delivered as. The reader
//! accepts what Godot makes of it on a re-save, and nothing beyond our subset.
use super::{model::GodotClipFrame, tres};
use crate::animations::{ClipPlays, clip_editor::Point};
use std::fmt::Write;

const LONGEST_MS: f64 = 60_000.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Rect {
    pub(super) x: i32,
    pub(super) y: i32,
    pub(super) width: i32,
    pub(super) height: i32,
}

impl Rect {
    pub(super) const ZERO: Self = Self {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
    };
}

impl std::fmt::Display for Rect {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let Self {
            x,
            y,
            width,
            height,
        } = self;
        write!(formatter, "Rect2({x}, {y}, {width}, {height})")
    }
}

/// One cell of the picture. The margin adds the clear edges its region lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Cell {
    pub(super) region: Rect,
    pub(super) margin: Rect,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct SpriteFrames {
    /// The picture's `res://` path.
    pub(super) picture: String,
    pub(super) animation: String,
    pub(super) plays: ClipPlays,
    pub(super) pivot: Point,
    pub(super) cells: Vec<Cell>,
    pub(super) durations_ms: Vec<u32>,
}

impl SpriteFrames {
    pub(super) fn write(&self, frames: &[GodotClipFrame], uid: Option<&str>) -> String {
        let uid = uid.map_or_else(String::new, |uid| format!(" uid=\"{uid}\""));
        let mut text = format!(
            "[gd_resource type=\"SpriteFrames\" format=3{uid}]\n\n\
             [ext_resource type=\"Texture2D\" path=\"{}\" id=\"1\"]\n",
            self.picture
        );
        let shortest = self.durations_ms.iter().copied().min().unwrap_or(1);
        let mut entries = Vec::with_capacity(frames.len());
        for ((frame, cell), duration_ms) in frames.iter().zip(&self.cells).zip(&self.durations_ms) {
            let id = frame.id;
            // Writing to a String cannot fail.
            let _ = write!(
                text,
                "\n[sub_resource type=\"AtlasTexture\" id=\"frame_{id}\"]\n\
                 atlas = ExtResource(\"1\")\nregion = {}\n",
                cell.region
            );
            if cell.margin != Rect::ZERO {
                let _ = writeln!(text, "margin = {}", cell.margin);
            }
            entries.push(format!(
                "{{\n\"duration\": {:?},\n\"texture\": SubResource(\"frame_{id}\")\n}}",
                f64::from(*duration_ms) / f64::from(shortest)
            ));
        }
        let _ = write!(
            text,
            "\n[resource]\nanimations = [{{\n\"frames\": [{}],\n\"loop\": {},\n\
             \"name\": &\"{}\",\n\"speed\": {:?}\n}}]\n\
             metadata/gameartcraft_pivot = Vector2({}, {})\n",
            entries.join(", "),
            self.plays == ClipPlays::Loop,
            self.animation,
            1000.0 / f64::from(shortest),
            self.pivot.x,
            self.pivot.y
        );
        text
    }

    /// None for anything but one clip in our own form.
    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        let sections = tres::parse(std::str::from_utf8(bytes).ok()?)?;
        let [header, parts @ .., resource] = sections.as_slice() else {
            return None;
        };
        if header.kind != "gd_resource"
            || header.attribute("type")?.text()? != "SpriteFrames"
            || resource.kind != "resource"
        {
            return None;
        }
        let mut picture = None;
        let mut atlases = Vec::new();
        for part in parts {
            let id = part.attribute("id")?.text()?;
            match (part.kind.as_str(), part.attribute("type")?.text()?) {
                ("ext_resource", "Texture2D") if picture.is_none() => {
                    picture = Some((id, part.attribute("path")?.text()?));
                }
                ("sub_resource", "AtlasTexture") => atlases.push((id, part)),
                _ => return None,
            }
        }
        let (picture_id, picture) = picture?;
        let cell = |texture: &tres::Value| {
            let id = texture.reference("SubResource")?;
            let (_, atlas) = atlases.iter().find(|(name, _)| *name == id)?;
            let (mut region, mut margin) = (None, Rect::ZERO);
            let mut on_picture = false;
            for (key, value) in &atlas.properties {
                match key.as_str() {
                    "atlas" => on_picture = value.reference("ExtResource")? == picture_id,
                    "region" => region = Some(rect(value)?),
                    "margin" => margin = rect(value)?,
                    _ => return None,
                }
            }
            on_picture.then_some(Cell {
                region: region?,
                margin,
            })
        };
        let (mut pivot, mut animation) = (None, None);
        for (key, value) in &resource.properties {
            match key.as_str() {
                "animations" => match value.list()? {
                    [only] => animation = Some(only.map()?),
                    _ => return None,
                },
                "metadata/gameartcraft_pivot" => {
                    let [x, y] = value.numbers("Vector2")?;
                    pivot = Some(Point { x, y });
                }
                _ => return None,
            }
        }
        let (mut frames, mut plays, mut name, mut speed) = (None, None, None, None);
        for (key, value) in animation? {
            match key.text()? {
                "frames" => frames = Some(value.list()?),
                "loop" => plays = Some(value.truth()?),
                "name" => name = Some(value.text()?),
                "speed" => speed = Some(value.number()?),
                _ => return None,
            }
        }
        let speed = speed?;
        let (mut cells, mut durations_ms) = (Vec::new(), Vec::new());
        for frame in frames? {
            let (mut duration, mut texture) = (None, None);
            for (key, value) in frame.map()? {
                match key.text()? {
                    "duration" => duration = Some(value.number()?),
                    "texture" => texture = Some(value),
                    _ => return None,
                }
            }
            cells.push(cell(texture?)?);
            durations_ms.push(milliseconds(duration?, speed)?);
        }
        Some(Self {
            picture: picture.to_owned(),
            animation: name?.to_owned(),
            plays: if plays? {
                ClipPlays::Loop
            } else {
                ClipPlays::Once
            },
            pivot: pivot?,
            cells,
            durations_ms,
        })
    }

    pub(super) fn differs_only_in_timing(&self, other: &Self) -> bool {
        self.durations_ms.len() == other.durations_ms.len()
            && self.durations_ms != other.durations_ms
            && Self {
                durations_ms: other.durations_ms.clone(),
                ..self.clone()
            } == *other
    }
}

fn rect(value: &tres::Value) -> Option<Rect> {
    let [x, y, width, height] = value.numbers("Rect2")?;
    Some(Rect {
        x,
        y,
        width,
        height,
    })
}

/// Godot shows a frame for `duration / speed` seconds.
fn milliseconds(duration: f64, speed: f64) -> Option<u32> {
    let ms = (duration / speed * 1000.0).round();
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "The range was checked and the value is whole"
    )]
    (1.0..=LONGEST_MS).contains(&ms).then_some(ms as u32)
}

/// The identity Godot gave the file, which scenes may use instead of its path.
pub(super) fn header_uid(bytes: &[u8]) -> Option<String> {
    let text = std::str::from_utf8(bytes).ok()?;
    let header = text.trim_start().strip_prefix("[gd_resource ")?;
    let header = header.lines().next()?;
    let (_, rest) = header.split_once("uid=\"")?;
    let (uid, _) = rest.split_once('"')?;
    uid.strip_prefix("uid://")
        .is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_alphanumeric()))
        .then(|| uid.to_owned())
}
