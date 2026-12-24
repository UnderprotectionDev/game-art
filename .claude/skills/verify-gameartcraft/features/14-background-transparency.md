# Background transparency

Spec folder `docs/specs/mvp-01-single-image-production/14-background-transparency/` · Journeys `journeys/transparency-and-cleanup.verify.ts`, `journeys/large-images.verify.ts`.

## Sub-features

- Sample a chroma-key color and compare the opaque source with a transparent preview.
- Review highlighted separate pieces in **After** and explicitly include their removal.
- Open **Eraser** when the border does not match. After saving local erasures, **Alpha** offers **Remove background**.
- Apply the cutout to save a Candidate and preserve the PNG used for later alpha adjustments.
- See **Image too large** as soon as **Cutout** opens on an image above 16,777,216 pixels (4096 × 4096). No preview runs and **Apply cutout** is absent. **Alpha** shows the same notice and disables **Set threshold** for native alpha. HD **Preserve native alpha** stays available.

## How to get to it (user POV)

From **Library**, choose **Import PNG** and **Import and edit**. Open **Cutout**, sample the background in **Before**, check **After**, then choose **Apply cutout**. If the preview highlights separate pieces, choose **Remove this piece** or **Remove these N pieces** first.

## Driving it with Playwright (verify-gameartcraft)

- Stub the file picker with the opaque knight fixture. Capture the Before and After panes and verify that previewing adds no directory under `assets/`.
- Apply and decode `assets/<candidate-id>/result.png`. The background pixel has alpha 0 and the knight and sword tip have alpha 255. Compare `pre-threshold.png` to the result and check the Source PNG and sidecar bytes.

- Import a 64 × 64 sprite with three stray pixels. Capture the three highlighted pixels, choose **Remove these 3 pieces**, then apply. Verify that neither preview writes an asset and that the saved PNG keeps the body RGBA while clearing the background and all three stray pixels.

## Gotchas

The preview canvas can become visible before it finishes drawing. Poll its background alpha before capturing.
