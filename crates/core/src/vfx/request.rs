use super::*;

impl ProjectVfx {
    pub fn send_preview(
        &self,
        _input: VfxSendPreviewInput,
    ) -> Result<Pictured<VfxSendPreview>, VfxError> {
        Err(VfxError::PartUnavailable)
    }
}
