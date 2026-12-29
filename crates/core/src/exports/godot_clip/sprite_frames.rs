//! The small `SpriteFrames` text resource that clips are delivered as. The reader
//! accepts what Godot makes of it on a re-save, and nothing beyond our subset.
use super::model::GodotClipFrame;
use crate::{
    animations::{ClipPlays, clip_editor::Point},
    exports::godot_files::tres,
};
use std::{collections::BTreeMap, fmt::Write, sync::Arc};

const LONGEST_MS: f64 = 60_000.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(in crate::exports) struct Rect {
    pub(in crate::exports) x: i32,
    pub(in crate::exports) y: i32,
    pub(in crate::exports) width: i32,
    pub(in crate::exports) height: i32,
}

impl Rect {
    pub(in crate::exports) const ZERO: Self = Self {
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

/// One cell of a picture. The margin adds the clear edges its region lacks.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(in crate::exports) struct Cell {
    /// The picture's `res://` path.
    pub(in crate::exports) picture: Arc<str>,
    pub(in crate::exports) region: Rect,
    pub(in crate::exports) margin: Rect,
}

/// How long each frame of an animation shows, in Godot's own numbers. Two are
/// equal when every frame shows for the same milliseconds.
#[derive(Clone, Debug)]
pub(in crate::exports) struct Timing {
    speed: f64,
    durations: Vec<f64>,
}

impl Timing {
    /// The shortest frame sets the speed, so every duration reads back exactly.
    pub(in crate::exports) fn of(frames: &[GodotClipFrame]) -> Self {
        let ms = || frames.iter().map(|frame| f64::from(frame.duration_ms));
        let shortest = ms().reduce(f64::min).unwrap_or(1.0);
        Self {
            speed: 1000.0 / shortest,
            durations: ms().map(|ms| ms / shortest).collect(),
        }
    }

    /// Godot shows a frame for `duration / speed` seconds.
    pub(in crate::exports) fn milliseconds(&self) -> Option<Vec<u32>> {
        self.durations
            .iter()
            .map(|duration| {
                let ms = (duration / self.speed * 1000.0).round();
                #[allow(
                    clippy::cast_possible_truncation,
                    clippy::cast_sign_loss,
                    reason = "The range was checked and the value is whole"
                )]
                (1.0..=LONGEST_MS).contains(&ms).then_some(ms as u32)
            })
            .collect()
    }
}

impl PartialEq for Timing {
    fn eq(&self, other: &Self) -> bool {
        self.milliseconds() == other.milliseconds()
    }
}

#[derive(Clone, Debug, PartialEq)]
pub(in crate::exports) struct Animation {
    pub(in crate::exports) plays: ClipPlays,
    pub(in crate::exports) cells: Vec<Cell>,
    pub(in crate::exports) timing: Timing,
}

#[derive(Clone, Debug, PartialEq)]
pub(in crate::exports) struct SpriteFrames {
    pub(in crate::exports) pivot: Point,
    /// By name; their order in the file means nothing to Godot.
    pub(in crate::exports) animations: BTreeMap<String, Animation>,
}

/// An animation's place in the text, and the ids of its one picture and of each
/// frame's cell.
pub(in crate::exports) struct Entry {
    pub(in crate::exports) name: String,
    pub(in crate::exports) picture_id: String,
    pub(in crate::exports) cell_ids: Vec<String>,
}

impl SpriteFrames {
    pub(in crate::exports) fn write(&self, entries: &[Entry], uid: Option<&str>) -> String {
        let uid = uid.map_or_else(String::new, |uid| format!(" uid=\"{uid}\""));
        let mut text = format!("[gd_resource type=\"SpriteFrames\" format=3{uid}]\n\n");
        let entries = || {
            entries
                .iter()
                .filter_map(|entry| Some((entry, self.animations.get(&entry.name)?)))
        };
        // Writing to a String cannot fail.
        for (Entry { picture_id, .. }, animation) in entries() {
            if let Some(cell) = animation.cells.first() {
                let _ = writeln!(
                    text,
                    "[ext_resource type=\"Texture2D\" path=\"{}\" id=\"{picture_id}\"]",
                    cell.picture
                );
            }
        }
        let mut animations = Vec::new();
        for (entry, animation) in entries() {
            let Entry {
                name,
                picture_id,
                cell_ids,
            } = entry;
            let mut frames = Vec::with_capacity(cell_ids.len());
            let cells = cell_ids.iter().zip(&animation.cells);
            for (index, ((id, cell), duration)) in
                cells.zip(&animation.timing.durations).enumerate()
            {
                // A frame repeated in Godot shares its cell.
                if !cell_ids[..index].contains(id) {
                    let _ = write!(
                        text,
                        "\n[sub_resource type=\"AtlasTexture\" id=\"{id}\"]\n\
                         atlas = ExtResource(\"{picture_id}\")\nregion = {}\n",
                        cell.region
                    );
                    if cell.margin != Rect::ZERO {
                        let _ = writeln!(text, "margin = {}", cell.margin);
                    }
                }
                frames.push(format!(
                    "{{\n\"duration\": {duration:?},\n\"texture\": SubResource(\"{id}\")\n}}"
                ));
            }
            animations.push(format!(
                "{{\n\"frames\": [{}],\n\"loop\": {},\n\"name\": &\"{name}\",\n\"speed\": {:?}\n}}",
                frames.join(", "),
                animation.plays == ClipPlays::Loop,
                animation.timing.speed,
            ));
        }
        let _ = write!(
            text,
            "\n[resource]\nanimations = [{}]\n\
             metadata/gameartcraft_pivot = Vector2({}, {})\n",
            animations.join(", "),
            self.pivot.x,
            self.pivot.y
        );
        text
    }

    /// None for anything but animations in our own form.
    pub(in crate::exports) fn read(bytes: &[u8]) -> Option<Self> {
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
        let mut pictures = Vec::<(&str, Arc<str>)>::new();
        let mut atlases = Vec::new();
        for part in parts {
            let id = part.attribute("id")?.text()?;
            match (part.kind.as_str(), part.attribute("type")?.text()?) {
                ("ext_resource", "Texture2D") => {
                    pictures.push((id, part.attribute("path")?.text()?.into()));
                }
                ("sub_resource", "AtlasTexture") => atlases.push((id, part)),
                _ => return None,
            }
        }
        let cell = |texture: &tres::Value| {
            let id = texture.reference("SubResource")?;
            let (_, atlas) = atlases.iter().find(|(name, _)| *name == id)?;
            let (mut picture, mut region, mut margin) = (None, None, Rect::ZERO);
            for (key, value) in &atlas.properties {
                match key.as_str() {
                    "atlas" => {
                        let id = value.reference("ExtResource")?;
                        picture = pictures.iter().find(|(name, _)| *name == id);
                    }
                    "region" => region = Some(rect(value)?),
                    "margin" => margin = rect(value)?,
                    _ => return None,
                }
            }
            Some(Cell {
                picture: Arc::clone(&picture?.1),
                region: region?,
                margin,
            })
        };
        let (mut pivot, mut entries) = (None, None);
        for (key, value) in &resource.properties {
            match key.as_str() {
                "animations" => entries = Some(value.list()?),
                "metadata/gameartcraft_pivot" => {
                    let [x, y] = value.numbers("Vector2")?;
                    pivot = Some(Point { x, y });
                }
                _ => return None,
            }
        }
        let mut animations = BTreeMap::new();
        for entry in entries? {
            let (name, animation) = animation(entry, cell)?;
            if animations.insert(name, animation).is_some() {
                return None;
            }
        }
        Some(Self {
            pivot: pivot?,
            animations,
        })
    }
}

fn animation(
    entry: &tres::Value,
    cell: impl Fn(&tres::Value) -> Option<Cell>,
) -> Option<(String, Animation)> {
    let (mut frames, mut plays, mut name, mut speed) = (None, None, None, None);
    for (key, value) in entry.map()? {
        match key.text()? {
            "frames" => frames = Some(value.list()?),
            "loop" => plays = Some(value.truth()?),
            "name" => name = Some(value.text()?),
            "speed" => speed = Some(value.number()?),
            _ => return None,
        }
    }
    let (mut cells, mut durations) = (Vec::new(), Vec::new());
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
        durations.push(duration?);
    }
    let timing = Timing {
        speed: speed?,
        durations,
    };
    timing.milliseconds()?;
    let plays = if plays? {
        ClipPlays::Loop
    } else {
        ClipPlays::Once
    };
    let animation = Animation {
        plays,
        cells,
        timing,
    };
    Some((name?.to_owned(), animation))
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
