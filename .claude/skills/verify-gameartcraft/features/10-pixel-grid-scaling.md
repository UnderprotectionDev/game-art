# Pixel grid correction and integer scaling

Spec [10-pixel-grid-scaling](../../../../docs/specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md) · Journey [grid-and-real-size.verify.ts](../journeys/grid-and-real-size.verify.ts).

## Sub-features

- Correct an imported pixel-art Source to a 32 × 32 grid.
- Without a grid in the image, or with **Area sampling**, choose **Colors** (Automatic, up to 16, 24, 32 or 48, or all, blended) and **Fill the frame**, which trims empty edges. Both are hidden while a pixel grid decides the cells.
- **Fill the frame** fits the entire visible silhouette even with **Crop** selected. When a Source has a dark, contrasting outline, the limited palette keeps a Source contour color. A thin detail keeps its own color when that color has no similar interior neighbor.
- Scale the corrected Candidate to 64 × 64 with identical 2 × 2 pixel blocks.
- Scale a Pixel art import at its source size and its same-size edits directly when both edges are at most 128 px.
- Editing the selected Palette refreshes Grid. Apply saves the colors shown on the canvas.
- While a local save is in progress, other tools and approval wait for the saved Candidate.
- Grid and Scale open on any saved result and start again from the image below it, so a new factor or size never multiplies the old one. **Remove scale** returns to the unscaled image as a step of its own, so **Undo** brings the scale back. After an edit on a scaled sprite, **Bring back to 64×64** saves a **Scale removed** step while preserving each uniform block’s exact RGBA. For mixed blocks, the inspector names how many sprite pixels have mixed colors or alpha and shows the result before **Apply 64×64** or **Cancel**.
- **Undo** and **Redo** (⌘Z, ⇧⌘Z) in the status capsule walk every saved step of the open editor. The steps chip in **Lineage** lists them and shows any of them. No file is deleted. The [step history tests](../../../../apps/desktop/tests/editor-history.e2e.test.ts) cover the whole sequence.
- Without a pixel grid in the image the sampling choice is hidden. When its cells give another size than the target, **Use 32×32** picks that size.
- **Go back to C-…** shows the saved result that already has the previewed pixels, also after Undo, after a restart, and when it was made earlier from the same Source. Leaving then asks nothing, because nothing is lost.
- **Apply** is disabled when the saved result already has exactly the previewed pixels. A result that requires Grid preparation for Scale can still save a grid with identical pixels.
- Settings chosen in other tools stay when a tool saves a new image. **Manual grid reset** appears when the new image has other dimensions. The [editor settings tests](../../../../apps/desktop/tests/editor-settings.e2e.test.ts) cover Grid, Scale, Cutout, Alpha, Palette and HD size.

## How to get to it (user POV)

In **Image editor**, choose **Grid**, select **32** under **Target size**, and choose **Apply grid**. Open **Scale**, check the **2×** factor and 64 × 64 output, then select **Apply 2×**.

## Driving it with Playwright (verify-gameartcraft)

Wait for **Grid 32×32 · saved** and **Scale 2× · saved** in **Lineage**. Decode each saved `assets/<id>/result.png`, compare the 2 × 2 blocks, and verify the previous PNG and sidecar bytes after scaling. **Jobs** stays empty.

The Bring back journey erases a sprite pixel after scaling, checks the saved PNG against the edited scale blocks and checks that alpha 90 survives. **Undo** returns to the edited scaled Candidate.

The [save-lock Electron tests](../../../../apps/desktop/tests/editor-save-lock.e2e.test.ts) hold a Grid save, attempt Scale and check that approval is disabled. After release, Scale saves from the Grid Candidate. The tests also edit a Palette while Grid is open and compare the refreshed canvas to the saved PNG.

## Gotchas

If Scale shows **Set the pixel grid first** or **Make it a sprite first**, choose **Open Grid** and apply Grid to the current Candidate. The potion journey scales an import directly and compares all 1,024 straight RGBA blocks in the exported PNG to the original 32 × 32 sprite.

**Zoom in** changes the view. **Apply 2×** saves a new Candidate. Canvas readback premultiplies alpha, so the journey compares decoded display RGBA.

In an image with its own pixel grid, select **Area sampling** for a thin edge missed by the cell center. Compare the preview, then select **Auto** to restore pitch and phase before applying. The saved Source must stay unchanged.
