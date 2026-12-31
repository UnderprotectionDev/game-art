use super::*;
use crate::projects::{OwnedProject, Projects};
use serde::Serializer;
use std::{collections::BTreeMap, sync::Arc};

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
    EditInvalid,
    WriteFailed,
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
    /// A repeated save with the same ID returns the first Candidate.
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

pub struct ProjectVfx(#[expect(dead_code, reason = "the slices read it")] Arc<OwnedProject>);

pub fn prepare_vfx(projects: &Projects, project_id: Uuid) -> Result<ProjectVfx, VfxError> {
    projects
        .lease()
        .filter(|project| project.project.id == project_id)
        .map(ProjectVfx)
        .ok_or(VfxError::ProjectRequired)
}

impl ProjectVfx {
    pub fn candidates(&self, _input: VfxCandidatesInput) -> Result<Vec<VfxCandidate>, VfxError> {
        Err(VfxError::EffectUnavailable)
    }

    pub fn open(&self, _input: VfxEffectInput) -> Result<Pictured<VfxEffect>, VfxError> {
        Err(VfxError::EffectUnavailable)
    }

    pub fn preview_edit(&self, _input: VfxEditInput) -> Result<Pictured<VfxEdit>, VfxError> {
        Err(VfxError::EffectUnavailable)
    }

    pub fn save_edit(&self, _input: SaveVfxEditInput) -> Result<VfxCandidate, VfxError> {
        Err(VfxError::EffectUnavailable)
    }
}
