use super::{
    measure,
    pixels::{Edge, EditedFrame, edit_frame},
    request::GeneratedEffect,
    *,
};
use crate::{
    animations::{clip_editor::DEFAULT_DURATION_MS, decode},
    editing::encode_verified_png,
    projects::{OwnedProject, Projects},
    storage::project_files::{
        self, ClipWriteError, SavedPicture, SavedVfxEdit, VfxCandidateRecord, png_hash,
    },
};
use image::{DynamicImage, RgbaImage};
use serde::Serializer;
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
};
use time::OffsetDateTime;
use tokio_util::sync::CancellationToken;

/// What an edit does to every frame. Each edit starts from saved pixels, so
/// the steps never add up.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxRecipe {
    /// Colours nearer to the removed background than this take the nearest own
    /// colour. Never changes alpha.
    pub edge_colour: Option<u8>,
    pub opacity: u8,
    /// Percent of the drawn size. The picture keeps its size.
    pub scale: u8,
}

impl VfxRecipe {
    pub(crate) fn valid(&self) -> bool {
        self.edge_colour.is_none_or(|limit| limit <= 100)
            && (5..=100).contains(&self.opacity)
            && (25..=100).contains(&self.scale)
    }
}

/// An effect the AI drew, or one made from it on this Mac.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxCandidate {
    pub result_id: Uuid,
    /// None for the effect the AI drew.
    pub parent_result_id: Option<Uuid>,
    /// None for the effect the AI drew.
    pub recipe: Option<VfxRecipe>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum VfxError {
    ProjectRequired,
    PartUnavailable,
    EffectUnavailable,
    /// The AI's picture can't be cut into its frames.
    SheetInvalid,
    EditInvalid,
    WriteFailed,
    ActionConflict,
}

/// PNGs by SHA-256, beside the answer that names them. Only their names are
/// serialized, in the same order.
#[derive(Serialize)]
pub struct Pictured<T> {
    #[serde(flatten)]
    pub answer: T,
    #[serde(serialize_with = "names")]
    pub pictures: BTreeMap<String, Vec<u8>>,
}

fn names<S: Serializer>(
    pictures: &BTreeMap<String, Vec<u8>>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.collect_seq(pictures.keys())
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxSendPreviewInput {
    pub project_id: Uuid,
    pub prompt: String,
    pub target_size: u32,
    pub vfx: VfxIntent,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxSentImage {
    pub name: &'static str,
    pub width: u32,
    pub height: u32,
    pub picture: String,
}

/// What every request of the job sends, without sending it.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxSendPreview {
    /// The joined parts. None for a text-only effect.
    pub image: Option<VfxSentImage>,
    /// The text, word for word. One entry for each paragraph.
    pub text: Vec<String>,
    /// Asked for when Codex can't draw a transparent background.
    pub fallback_background: String,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxCandidatesInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxEffectInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VfxEditInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    pub recipe: VfxRecipe,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveVfxEditInput {
    pub project_id: Uuid,
    pub job_id: Uuid,
    pub result_id: Uuid,
    pub recipe: VfxRecipe,
    /// An identical retry returns the verified Candidate.
    pub operation_id: Uuid,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxMeasure {
    pub visible: u32,
    /// Pixels that are neither fully clear nor fully solid.
    pub soft: u32,
    /// Pixels that still hold the removed background's colour.
    pub rim: u32,
    /// Own pixels an edit recoloured.
    pub own_colour_lost: u32,
    /// Pixels whose alpha an edge colour edit changed.
    pub transparency_changed: u32,
    /// Soft pixels a cutoff would erase.
    pub cutoff_erases: u32,
    pub touches_edge: bool,
    /// One-pixel lines a smaller scale breaks.
    pub broken_lines: u32,
}

/// In picture pixels.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxBox {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

/// Pictures are SHA-256 names of PNGs in [`Pictured::pictures`].
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxFrame {
    pub duration_ms: u32,
    pub picture: String,
    /// The cell of the untouched AI sheet.
    pub source: String,
    /// Only the rim. None without one.
    pub rim: Option<String>,
    /// Around the top of the rim, where the eye finds it first. None without
    /// one.
    pub rim_box: Option<VfxBox>,
    /// Alpha as grey.
    pub alpha: String,
    /// What a cutoff would leave. An example that is never saved.
    pub cutoff: String,
    pub measure: VfxMeasure,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxSource {
    pub result_id: Uuid,
    pub width: u32,
    pub height: u32,
    /// The flat colour Codex drew behind the effect. None for alpha.
    pub background: Option<String>,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxOwnColour {
    pub colour: String,
    /// The part it came from. None when it was read from the effect.
    pub part: Option<VfxPart>,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxEdge {
    /// The lowest limit that reaches the first own colour.
    pub suggested: u8,
    pub own_colours: Vec<VfxOwnColour>,
    /// Index of the own colour nearest to the removed background.
    pub nearest_own_colour: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub embedded_matte: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxEffect {
    pub job_id: Uuid,
    pub result_id: Uuid,
    /// From the effect the AI drew to this one.
    pub lineage: Vec<VfxCandidate>,
    pub picture_size: u32,
    pub plays: ClipPlays,
    pub frames: Vec<VfxFrame>,
    /// None while fewer than two frames play.
    pub loop_jump: Option<bool>,
    pub source: VfxSource,
    /// None when no background was removed.
    pub edge: Option<VfxEdge>,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxEditFrame {
    pub picture: String,
    /// The colour the edit took away. None without a change.
    pub taken: Option<String>,
    /// Around the longest line a smaller scale breaks. None without one.
    pub broken_line: Option<VfxBox>,
    pub measure: VfxMeasure,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxRecoloured {
    /// Index into the effect's own colours.
    pub own_colour: usize,
    /// Frame numbers from 1.
    pub frames: Vec<u32>,
    pub pixels: u32,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VfxEdit {
    pub frames: Vec<VfxEditFrame>,
    pub recoloured: Vec<VfxRecoloured>,
}

pub struct ProjectVfx(pub(super) Arc<OwnedProject>);

pub fn prepare_vfx(projects: &Projects, project_id: Uuid) -> Result<ProjectVfx, VfxError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(ProjectVfx)
        .ok_or(VfxError::ProjectRequired)
}

/// PNGs of an answer, by their hash.
#[derive(Default)]
struct Pictures(BTreeMap<String, Vec<u8>>);

impl Pictures {
    fn add(&mut self, picture: &RgbaImage) -> Result<String, VfxError> {
        let png = encode_verified_png(&DynamicImage::ImageRgba8(picture.clone()))
            .map_err(|_| VfxError::EffectUnavailable)?;
        let name = png_hash(&png);
        self.0.insert(name.clone(), png);
        Ok(name)
    }
}

pub(super) fn ensure_open(token: &CancellationToken) -> Result<(), VfxError> {
    if token.is_cancelled() {
        Err(VfxError::ProjectRequired)
    } else {
        Ok(())
    }
}

/// An effect with the pixels every edit of it starts from.
struct Loaded {
    drawn: GeneratedEffect,
    /// From the effect the AI drew to this one.
    lineage: Vec<VfxCandidate>,
    frames: Vec<RgbaImage>,
    /// What the edit that saved it did to each frame.
    edits: Vec<SavedVfxEdit>,
    /// None when no background was removed.
    edge: Option<Edge>,
}

impl Loaded {
    fn edited(
        &self,
        recipe: VfxRecipe,
        token: &CancellationToken,
    ) -> Result<Vec<EditedFrame>, VfxError> {
        if !recipe.valid() || (recipe.edge_colour.is_some() && self.edge.is_none()) {
            return Err(VfxError::EditInvalid);
        }
        let edited = self
            .frames
            .iter()
            .map(|frame| {
                ensure_open(token)?;
                Ok(edit_frame(frame, self.edge.as_ref(), recipe))
            })
            .collect::<Result<Vec<_>, _>>()?;
        if edited.iter().enumerate().any(|(index, frame)| {
            frame.measure.visible == 0
                && !(self.drawn.intent.plays == ClipPlays::Once && index + 1 == edited.len())
        }) {
            return Err(VfxError::EditInvalid);
        }
        Ok(edited)
    }
}

impl ProjectVfx {
    /// `job_id` is None before there is a Job.
    pub(super) fn run<T>(
        &self,
        operation: &'static str,
        job_id: Option<Uuid>,
        work: impl FnOnce() -> Result<T, VfxError>,
    ) -> Result<T, VfxError> {
        let open = || ensure_open(&self.0.cancellation);
        let result = open().and_then(|()| work());
        open().and(result).inspect_err(|error| {
            tracing::warn!(project_id = %self.0.project.id, ?job_id, operation, ?error, "Effect operation failed");
        })
    }

    fn load(&self, job_id: Uuid, result_id: Uuid) -> Result<Loaded, VfxError> {
        let folder = &self.0.project.folder;
        let saved = project_files::saved_frames(folder, result_id)
            .map_err(|_| VfxError::EffectUnavailable)?;
        let mut lineage = Vec::new();
        let mut seen = BTreeSet::new();
        let mut drawn_id = result_id;
        let mut next = saved.as_ref().map(|saved| saved.record.clone());
        while let Some(record) = next {
            if record.job_id != job_id || !seen.insert(record.result_id) {
                return Err(VfxError::EffectUnavailable);
            }
            lineage.push(record.candidate());
            drawn_id = record.parent_result_id;
            next = project_files::read_vfx_candidate(folder, drawn_id)
                .map_err(|_| VfxError::EffectUnavailable)?;
        }
        lineage.push(VfxCandidate {
            result_id: drawn_id,
            parent_result_id: None,
            recipe: None,
        });
        lineage.reverse();

        let drawn = self.generated(job_id, drawn_id)?;
        let sheet = &drawn.sheet;
        let edge = match sheet.background {
            Some(key) => Edge::new(key, &drawn.parts, &sheet.frames),
            None => {
                let keys = sheet.embedded_hint.into_iter().chain(
                    Some(drawn.fallback_background).filter(|key| Some(*key) != sheet.embedded_hint),
                );
                let mut edge = None;
                for key in keys {
                    ensure_open(&self.0.cancellation)?;
                    edge = Edge::embedded(key, &drawn.parts, &sheet.frames);
                    if edge.is_some() {
                        break;
                    }
                }
                edge
            }
        };
        ensure_open(&self.0.cancellation)?;
        let (frames, edits) = match saved {
            None => (sheet.frames.clone(), Vec::new()),
            Some(saved) => {
                let frames = saved
                    .frames
                    .iter()
                    .map(|png| {
                        decode(png)
                            .ok()
                            .filter(|frame| frame.dimensions() == (sheet.size, sheet.size))
                            .ok_or(VfxError::EffectUnavailable)
                    })
                    .collect::<Result<_, _>>()?;
                (frames, saved.record.edits)
            }
        };
        Ok(Loaded {
            drawn,
            lineage,
            frames,
            edits,
            edge,
        })
    }

    /// The effects the AI drew for a Job, then the ones made from them.
    pub fn candidates(&self, input: VfxCandidatesInput) -> Result<Vec<VfxCandidate>, VfxError> {
        self.run("candidates", Some(input.job_id), || {
            let drawn = project_files::vfx_result_ids(&self.0, input.job_id)
                .map_err(|_| VfxError::EffectUnavailable)?;
            let saved = project_files::read_vfx_candidates(&self.0.project.folder)
                .map_err(|_| VfxError::EffectUnavailable)?;
            Ok(drawn
                .into_iter()
                .map(|result_id| VfxCandidate {
                    result_id,
                    parent_result_id: None,
                    recipe: None,
                })
                .chain(
                    saved
                        .iter()
                        .filter(|record| record.job_id == input.job_id)
                        .map(VfxCandidateRecord::candidate),
                )
                .collect())
        })
    }

    pub fn open(&self, input: VfxEffectInput) -> Result<Pictured<VfxEffect>, VfxError> {
        self.run("open", Some(input.job_id), || {
            let loaded = self.load(input.job_id, input.result_id)?;
            let (drawn, edge) = (&loaded.drawn, loaded.edge.as_ref());
            let mut pictures = Pictures::default();
            let mut frames = Vec::with_capacity(loaded.frames.len());
            for (index, (frame, source)) in loaded
                .frames
                .iter()
                .zip(&drawn.sheet.source_cells)
                .enumerate()
            {
                ensure_open(&self.0.cancellation)?;
                let mut measure = measure::measure(frame, edge);
                if let Some(edit) = loaded.edits.get(index) {
                    measure.own_colour_lost = edit.own_colour_lost;
                    measure.transparency_changed = edit.transparency_changed;
                    measure.broken_lines = edit.broken_lines;
                }
                let rim = edge
                    .filter(|_| measure.rim > 0)
                    .map(|edge| measure::rim(frame, edge));
                frames.push(VfxFrame {
                    duration_ms: DEFAULT_DURATION_MS,
                    picture: pictures.add(frame)?,
                    source: pictures.add(source)?,
                    rim: rim.as_ref().map(|rim| pictures.add(rim)).transpose()?,
                    rim_box: rim.as_ref().and_then(measure::rim_box),
                    alpha: pictures.add(&measure::alpha(frame))?,
                    cutoff: pictures.add(&measure::cutoff(frame))?,
                    measure,
                });
            }
            let (width, height) = drawn.sheet.source_size;
            Ok(Pictured {
                answer: VfxEffect {
                    job_id: input.job_id,
                    result_id: input.result_id,
                    picture_size: drawn.sheet.size,
                    plays: drawn.intent.plays,
                    frames,
                    loop_jump: measure::loop_jump(&loaded.frames),
                    source: VfxSource {
                        result_id: drawn.source_result_id,
                        width,
                        height,
                        background: drawn.sheet.background.map(hex),
                    },
                    edge: edge.map(|edge| VfxEdge {
                        suggested: edge.suggested(),
                        own_colours: edge
                            .own_colours()
                            .iter()
                            .map(|own| VfxOwnColour {
                                colour: hex(own.colour),
                                part: own.part,
                            })
                            .collect(),
                        nearest_own_colour: edge.nearest_own_colour(),
                        embedded_matte: edge.embedded_matte().map(hex),
                    }),
                    lineage: loaded.lineage,
                },
                pictures: pictures.0,
            })
        })
    }

    pub fn preview_edit(&self, input: VfxEditInput) -> Result<Pictured<VfxEdit>, VfxError> {
        self.run("preview_edit", Some(input.job_id), || {
            let edited = self
                .load(input.job_id, input.result_id)?
                .edited(input.recipe, &self.0.cancellation)?;
            let mut pictures = Pictures::default();
            let mut recoloured: BTreeMap<usize, VfxRecoloured> = BTreeMap::new();
            let mut frames = Vec::with_capacity(edited.len());
            for (number, frame) in (1..).zip(&edited) {
                for (&own_colour, pixels) in &frame.recoloured {
                    let own = recoloured.entry(own_colour).or_insert(VfxRecoloured {
                        own_colour,
                        frames: Vec::new(),
                        pixels: 0,
                    });
                    own.frames.push(number);
                    own.pixels += pixels;
                }
                frames.push(VfxEditFrame {
                    picture: pictures.add(&frame.picture)?,
                    taken: frame
                        .taken
                        .as_ref()
                        .map(|taken| pictures.add(taken))
                        .transpose()?,
                    broken_line: frame.broken_line,
                    measure: frame.measure,
                });
            }
            Ok(Pictured {
                answer: VfxEdit {
                    frames,
                    recoloured: recoloured.into_values().collect(),
                },
                pictures: pictures.0,
            })
        })
    }

    pub fn save_edit(&self, input: SaveVfxEditInput) -> Result<VfxCandidate, VfxError> {
        self.run("save_edit", Some(input.job_id), || {
            // Two saves with one ID must not both find nothing.
            let _saving = self.0.approval.lock().map_err(|_| VfxError::WriteFailed)?;
            if input.operation_id.is_nil() {
                return Err(VfxError::EditInvalid);
            }
            let folder = &self.0.project.folder;
            let verified = |result_id| {
                project_files::saved_frames(folder, result_id).map_err(|_| VfxError::ActionConflict)
            };
            let mut earlier = verified(input.operation_id)?;
            if earlier.is_none() {
                // Older edits used a different UUID for the result folder.
                let legacy = project_files::read_vfx_candidates(folder)
                    .map_err(|_| VfxError::WriteFailed)?
                    .into_iter()
                    .find(|record| record.operation_id == input.operation_id);
                if let Some(record) = legacy {
                    earlier = Some(verified(record.result_id)?.ok_or(VfxError::ActionConflict)?);
                }
            }
            if let Some(earlier) = earlier {
                let record = earlier.record;
                if record.operation_id != input.operation_id
                    || record.job_id != input.job_id
                    || record.parent_result_id != input.result_id
                    || record.recipe != input.recipe
                {
                    return Err(VfxError::ActionConflict);
                }
                return Ok(record.candidate());
            }
            let records = project_files::RecordLookup::disk(folder);
            records
                .scan_pictures(&self.0.cancellation)
                .map_err(|_| VfxError::WriteFailed)?;
            if records.picture_identity(input.operation_id).is_ok() {
                return Err(VfxError::ActionConflict);
            }
            let loaded = self.load(input.job_id, input.result_id)?;
            let edited = loaded.edited(input.recipe, &self.0.cancellation)?;
            let frames = edited
                .iter()
                .map(|frame| {
                    encode_verified_png(&DynamicImage::ImageRgba8(frame.picture.clone()))
                        .map_err(|_| VfxError::WriteFailed)
                })
                .collect::<Result<Vec<_>, _>>()?;
            let record = VfxCandidateRecord {
                schema_version: VfxCandidateRecord::SCHEMA_VERSION,
                result_id: input.operation_id,
                job_id: input.job_id,
                operation_id: input.operation_id,
                parent_result_id: input.result_id,
                source_result_id: loaded.drawn.source_result_id,
                ai_requests: 0,
                algorithm_version: VfxCandidateRecord::ALGORITHM_VERSION,
                recipe: input.recipe,
                intent: loaded.drawn.intent,
                edits: edited
                    .iter()
                    .map(|frame| SavedVfxEdit {
                        own_colour_lost: frame.measure.own_colour_lost,
                        transparency_changed: frame.measure.transparency_changed,
                        broken_lines: frame.measure.broken_lines,
                    })
                    .collect(),
                pictures: frames
                    .iter()
                    .enumerate()
                    .map(|(pose, png)| SavedPicture {
                        pose,
                        sha256: png_hash(png),
                    })
                    .collect(),
                created_at: OffsetDateTime::now_utc(),
            };
            project_files::publish_vfx_candidate(&self.0, &record, &frames).map_err(|error| {
                match error {
                    ClipWriteError::Closed => VfxError::ProjectRequired,
                    ClipWriteError::Io(error) if error.kind() == std::io::ErrorKind::AlreadyExists => VfxError::ActionConflict,
                    ClipWriteError::Io(error) => {
                        tracing::warn!(result_id = %record.result_id, kind = ?error.kind(), "Edited effect not saved");
                        VfxError::WriteFailed
                    }
                }
            })?;
            tracing::info!(job_id = %record.job_id, result_id = %record.result_id, parent_result_id = %record.parent_result_id, operation_id = %record.operation_id, "Edited effect saved");
            Ok(record.candidate())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vfx::sheet::PreparedSheet;
    use image::Rgba;

    #[test]
    fn a_closed_project_ends_an_edit_before_its_next_frame() {
        let frames = vec![RgbaImage::from_pixel(8, 8, Rgba([90, 200, 160, 255])); 4];
        let loaded = Loaded {
            drawn: GeneratedEffect {
                intent: VfxIntent {
                    effect: VfxKind::Aura,
                    plays: ClipPlays::Loop,
                    frames: 4,
                    parts: Vec::new(),
                },
                title: String::new(),
                parts: Vec::new(),
                source_result_id: Uuid::nil(),
                fallback_background: [0; 3],
                sheet: PreparedSheet {
                    size: 8,
                    frames: Vec::new(),
                    source_cells: Vec::new(),
                    source_size: (32, 8),
                    background: None,
                    embedded_hint: None,
                },
            },
            lineage: Vec::new(),
            frames,
            edits: Vec::new(),
            edge: None,
        };
        let recipe = VfxRecipe {
            edge_colour: None,
            opacity: 70,
            scale: 100,
        };
        let token = CancellationToken::new();
        assert_eq!(loaded.edited(recipe, &token).unwrap().len(), 4);
        token.cancel();
        assert_eq!(
            loaded.edited(recipe, &token).err(),
            Some(VfxError::ProjectRequired)
        );
    }
}
