use super::{
    sheet::{PreparedSheet, prepare_sheet},
    *,
};
use crate::{animations::decode, storage::project_files};
use image::RgbaImage;

impl ProjectVfx {
    pub fn send_preview(
        &self,
        _input: VfxSendPreviewInput,
    ) -> Result<Pictured<VfxSendPreview>, VfxError> {
        Err(VfxError::PartUnavailable)
    }
}

/// Stand-in: the request slice brings the real one.
pub(crate) struct GeneratedEffect {
    pub intent: VfxIntent,
    pub parts: Vec<(VfxPart, RgbaImage)>,
    pub source_result_id: Uuid,
    pub sheet: PreparedSheet,
}

impl ProjectVfx {
    pub(crate) fn generated(
        &self,
        job_id: Uuid,
        result_id: Uuid,
    ) -> Result<GeneratedEffect, VfxError> {
        let project = &self.0;
        let answer = project_files::vfx_answer(project, job_id, result_id)
            .map_err(|_| VfxError::EffectUnavailable)?;
        let parts = answer
            .intent
            .parts
            .iter()
            .map(|part| {
                let picture = project_files::resolve_picture(
                    &project.project,
                    part.result_id,
                    &project.cancellation,
                )
                .map_err(|_| VfxError::PartUnavailable)?;
                let picture = decode(&picture.bytes).map_err(|_| VfxError::PartUnavailable)?;
                Ok((*part, picture))
            })
            .collect::<Result<_, VfxError>>()?;
        let sheet = prepare_sheet(&answer.source, answer.intent.frames, answer.size)
            .map_err(|_| VfxError::EffectUnavailable)?;
        Ok(GeneratedEffect {
            intent: answer.intent,
            parts,
            source_result_id: result_id,
            sheet,
        })
    }
}
