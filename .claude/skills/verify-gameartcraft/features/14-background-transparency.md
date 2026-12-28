# Background transparency

Spec folder `docs/specs/mvp-01-single-image-production/14-background-transparency/` · Journeys `journeys/transparency-and-cleanup.verify.ts`, `journeys/large-images.verify.ts`.

## Sub-features

- Sample a chroma-key color and compare the opaque source with a transparent preview.
- Review highlighted separate pieces in **After** and explicitly include their removal.
- On a plain background with soft edges, **Color distance** opens at the smallest value that separates the art. The value stays editable.
- A refused cutout names its cause and offers one step: **Use distance N**, **Use #RRGGBB** or **Open Eraser**. If a smaller distance leaves pieces that the suggested one clears, **Use distance N** replaces **Remove these N pieces**.
- **Remove enclosed areas** appears above **Apply cutout** when the art closes off background-colored areas. It is off by default, and the areas are striped in **After**, so they show on art of any color. Applied without it, the step reads **Cutout · 1 enclosed area kept** and **Undo and choose again** reopens the choice.
- A saved cutout with background on its edge, opened again, offers **Edit original**. Without an original it offers **Open Eraser**.
- Open **Eraser** when something else touches the border. After saving local erasures, **Alpha** offers **Remove background**.
- Apply the cutout to save a Candidate and preserve the PNG used for later alpha adjustments.
- After a cutout, **Alpha** shows **Edges are already clean** because no soft pixel is left.
- See **Image too large** as soon as **Cutout** opens on a pixel-art image above 16,777,216 pixels (4096 × 4096). Import now takes such a PNG only as **HD**, so this concerns earlier projects. No preview runs and **Apply cutout** is absent. **Alpha** shows the same notice and offers no cutoff for native alpha. HD keeps its native alpha without a step of its own.

## How to get to it (user POV)

From **Library**, choose **Import PNG** and **Import and edit**. Open **Cutout**, sample the background in **Before**, check **After**, then choose **Apply cutout**. If the preview highlights separate pieces, choose **Remove this piece** or **Remove these N pieces** first.

## Driving it with Playwright (verify-gameartcraft)

- Stub the file picker with the opaque knight fixture. Capture the Before and After panes and verify that previewing adds no directory under `assets/`.
- Apply and decode `assets/<candidate-id>/result.png`. The background pixel has alpha 0 and the knight and sword tip have alpha 255. Compare `pre-threshold.png` to the result and check the Source PNG and sidecar bytes.

- Import a 64 × 64 sprite with three stray pixels. Capture the three highlighted pixels, choose **Remove these 3 pieces**, then apply. Verify that neither preview writes an asset and that the saved PNG keeps the body RGBA while clearing the background and all three stray pixels.

- Import a generated 1254 × 1254 frame that closes off a very large background area. Apply **Cutout** and **Alpha**, open **Cutout** again, then reopen the Candidate from the Library. Each time the area is striped and the window stays open.
- `apps/desktop/tests/background.e2e.test.ts` covers the suggested distance, each refusal step and the enclosed area on a soft-edged 600 × 600 sprite.

## Gotchas

The preview canvas can become visible before it finishes drawing. Poll its background alpha before capturing.
