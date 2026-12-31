//! Reads the sections and values of a Godot text resource.
use std::ops::Range;
use uuid::Uuid;

const MAX_DEPTH: usize = 16;

pub(in crate::exports) enum Value {
    Number(f64),
    /// A `String` or a `StringName`.
    Text(String),
    Bool(bool),
    Null,
    List(Vec<Value>),
    Map(Vec<(Value, Value)>),
    /// `Rect2(…)`, `SubResource("…")` and the like.
    Call(String, Vec<Value>),
}

pub(in crate::exports) struct Section {
    pub(in crate::exports) kind: String,
    attributes: Vec<(String, Value)>,
    pub(in crate::exports) properties: Vec<(String, Value)>,
    /// Where each property is in the file.
    pub(in crate::exports) spans: Vec<Range<usize>>,
    /// Where its text begins, as a byte of the file.
    pub(in crate::exports) start: usize,
    /// Where its text ends, as a byte of the file.
    pub(in crate::exports) end: usize,
}

impl Section {
    pub(in crate::exports) fn property(&self, name: &str) -> Option<&Value> {
        self.properties
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value)
    }

    pub(in crate::exports) fn attribute(&self, name: &str) -> Option<&Value> {
        self.attributes
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value)
    }
}

impl Value {
    pub(in crate::exports) fn number(&self) -> Option<f64> {
        match self {
            Self::Number(number) => Some(*number),
            _ => None,
        }
    }

    pub(in crate::exports) fn text(&self) -> Option<&str> {
        match self {
            Self::Text(text) => Some(text),
            _ => None,
        }
    }

    pub(in crate::exports) fn list(&self) -> Option<&[Self]> {
        match self {
            Self::List(values) => Some(values),
            _ => None,
        }
    }

    pub(in crate::exports) fn map(&self) -> Option<&[(Self, Self)]> {
        match self {
            Self::Map(entries) => Some(entries),
            _ => None,
        }
    }

    /// Godot 4.8 saves a loop as the number 1.
    pub(in crate::exports) fn truth(&self) -> Option<bool> {
        match self {
            Self::Bool(truth) => Some(*truth),
            Self::Number(0.0) => Some(false),
            Self::Number(1.0) => Some(true),
            _ => None,
        }
    }

    fn arguments(&self, function: &str) -> Option<&[Self]> {
        match self {
            Self::Call(name, arguments) if name == function => Some(arguments),
            _ => None,
        }
    }

    /// The id inside `SubResource("id")` or `ExtResource("id")`.
    pub(in crate::exports) fn reference(&self, function: &str) -> Option<&str> {
        match self.arguments(function)? {
            [id] => id.text(),
            _ => None,
        }
    }

    /// Whether this value, or one inside it, is `function("id")`.
    pub(in crate::exports) fn refers(&self, function: &str, id: &str) -> bool {
        self.reference(function) == Some(id)
            || match self {
                Self::List(values) | Self::Call(_, values) => {
                    values.iter().any(|value| value.refers(function, id))
                }
                Self::Map(entries) => entries
                    .iter()
                    .any(|(key, value)| key.refers(function, id) || value.refers(function, id)),
                _ => false,
            }
    }

    pub(in crate::exports) fn floats<const N: usize>(&self, function: &str) -> Option<[f64; N]> {
        let numbers: Option<Vec<_>> = self.arguments(function)?.iter().map(Self::number).collect();
        numbers?.try_into().ok()
    }

    /// Whole numbers only; ours always are.
    pub(in crate::exports) fn numbers<const N: usize>(&self, function: &str) -> Option<[i32; N]> {
        let numbers = self
            .arguments(function)?
            .iter()
            .map(|argument| {
                let number = argument.number()?;
                let whole = number.fract() == 0.0 && number.abs() <= f64::from(i32::MAX);
                #[allow(
                    clippy::cast_possible_truncation,
                    reason = "The range was checked and the value is whole"
                )]
                whole.then_some(number as i32)
            })
            .collect::<Option<Vec<_>>>()?;
        numbers.try_into().ok()
    }
}

pub(in crate::exports) fn parse(text: &str) -> Option<Vec<Section>> {
    let mut reader = Reader(text);
    let mut sections: Vec<Section> = Vec::new();
    loop {
        reader.skip();
        if reader.0.is_empty() {
            return Some(sections);
        }
        let start = text.len() - reader.0.len();
        if reader.take('[') {
            let mut section = reader.header()?;
            section.start = start;
            sections.push(section);
        } else {
            let (key, rest) = reader.0.split_once('=')?;
            reader.0 = rest;
            let value = reader.value(0)?;
            // Godot also reads a key in quotes.
            let key = key.trim().trim_matches('"').to_owned();
            let section = sections.last_mut()?;
            section.properties.push((key, value));
            section.spans.push(start..text.len() - reader.0.len());
        }
        sections.last_mut()?.end = text.len() - reader.0.len();
    }
}

struct Reader<'a>(&'a str);

impl<'a> Reader<'a> {
    /// Skips white space and `;` comments.
    fn skip(&mut self) {
        loop {
            self.0 = self.0.trim_start();
            if !self.0.starts_with(';') {
                return;
            }
            self.0 = self.0.split_once('\n').map_or("", |(_, rest)| rest);
        }
    }

    fn take(&mut self, expected: char) -> bool {
        self.skip();
        let rest = self.0.strip_prefix(expected);
        self.0 = rest.unwrap_or(self.0);
        rest.is_some()
    }

    fn word(&mut self, part: impl Fn(char) -> bool) -> &'a str {
        self.skip();
        let end = self.0.find(|character| !part(character));
        let (word, rest) = self.0.split_at(end.unwrap_or(self.0.len()));
        self.0 = rest;
        word
    }

    fn name(&mut self) -> Option<&'a str> {
        let name = self.word(|character| character.is_ascii_alphanumeric() || character == '_');
        (!name.is_empty()).then_some(name)
    }

    fn header(&mut self) -> Option<Section> {
        let kind = self.name()?.to_owned();
        let mut attributes = Vec::new();
        while !self.take(']') {
            let name = self.name()?.to_owned();
            if !self.take('=') {
                return None;
            }
            attributes.push((name, self.value(0)?));
        }
        Some(Section {
            kind,
            attributes,
            properties: Vec::new(),
            spans: Vec::new(),
            start: 0,
            end: 0,
        })
    }

    fn items<T>(
        &mut self,
        end: char,
        mut item: impl FnMut(&mut Self) -> Option<T>,
    ) -> Option<Vec<T>> {
        let mut items = Vec::new();
        while !self.take(end) {
            items.push(item(self)?);
            if !self.take(',') && !self.0.starts_with(end) {
                return None;
            }
        }
        Some(items)
    }

    fn value(&mut self, depth: usize) -> Option<Value> {
        if depth > MAX_DEPTH {
            return None;
        }
        self.skip();
        match self.0.chars().next()? {
            '[' => {
                self.take('[');
                Some(Value::List(
                    self.items(']', |reader| reader.value(depth + 1))?,
                ))
            }
            '{' => {
                self.take('{');
                let entries = self.items('}', |reader| {
                    let key = reader.value(depth + 1)?;
                    if !reader.take(':') {
                        return None;
                    }
                    Some((key, reader.value(depth + 1)?))
                })?;
                Some(Value::Map(entries))
            }
            '&' => {
                self.take('&');
                self.text()
            }
            '"' => self.text(),
            '-' | '+' | '.' | '0'..='9' => {
                let number = self.word(|character| {
                    character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '+')
                });
                number.parse().ok().map(Value::Number)
            }
            _ => {
                let name = self.name()?;
                match name {
                    "true" => return Some(Value::Bool(true)),
                    "false" => return Some(Value::Bool(false)),
                    "null" | "nil" => return Some(Value::Null),
                    "inf" => return Some(Value::Number(f64::INFINITY)),
                    "inf_neg" => return Some(Value::Number(f64::NEG_INFINITY)),
                    "nan" => return Some(Value::Number(f64::NAN)),
                    _ => {}
                }
                // The types of `Array[int]([…])`.
                if self.take('[') {
                    self.word(|character| character != ']');
                    if !self.take(']') {
                        return None;
                    }
                }
                if !self.take('(') {
                    return None;
                }
                let arguments = self.items(')', |reader| reader.value(depth + 1))?;
                Some(Value::Call(name.to_owned(), arguments))
            }
        }
    }

    fn text(&mut self) -> Option<Value> {
        if !self.take('"') {
            return None;
        }
        let mut text = String::new();
        let mut characters = self.0.char_indices();
        while let Some((index, character)) = characters.next() {
            match character {
                '"' => {
                    self.0 = &self.0[index + 1..];
                    return Some(Value::Text(text));
                }
                '\\' => text.push(match characters.next()?.1 {
                    'n' => '\n',
                    't' => '\t',
                    'r' => '\r',
                    escaped @ ('"' | '\'' | '\\') => escaped,
                    _ => return None,
                }),
                _ => text.push(character),
            }
        }
        None
    }
}

/// An identity for a resource that Godot hasn't seen yet. Its Quick Load leaves
/// out a resource without one. Godot writes 63 bits with these characters.
pub(in crate::exports) fn new_uid() -> String {
    const DIGITS: &[u8; 34] = b"abcdefghijklmnopqrstuvwxy012345678";
    let mut id = Uuid::new_v4().as_u64_pair().1 & (u64::MAX >> 1);
    let mut uid = Vec::new();
    while id > 0 {
        uid.push(char::from(DIGITS[(id % 34) as usize]));
        id /= 34;
    }
    format!("uid://{}", uid.iter().rev().collect::<String>())
}

/// The identity Godot gave the file, which scenes may use instead of its path.
pub(in crate::exports) fn header_uid(bytes: &[u8]) -> Option<String> {
    let text = std::str::from_utf8(bytes).ok()?;
    let header = text.trim_start().strip_prefix("[gd_resource ")?;
    let header = header.lines().next()?;
    let (_, rest) = header.split_once("uid=\"")?;
    let (uid, _) = rest.split_once('"')?;
    uid.strip_prefix("uid://")
        .is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_alphanumeric()))
        .then(|| uid.to_owned())
}
