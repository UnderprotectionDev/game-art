# Pixel grid correction and integer scaling

Spec [10-pixel-grid-scaling](../../../../docs/specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md) · Journey [grid-and-real-size.verify.ts](../journeys/grid-and-real-size.verify.ts).

## Sub-features

- Correct an imported pixel-art Source to a 32 × 32 grid.
- Scale the corrected Candidate to 64 × 64 with identical 2 × 2 pixel blocks.

## How to get to it (user POV)

In **Image editor**, choose **Grid**, select **32** under **Target size**, and choose **Apply grid**. Open **Scale**, check the **2×** factor and 64 × 64 output, then select **Apply 2×**.

## Driving it with Playwright (verify-gameartcraft)

Wait for **grid 32×32 · saved** and **2× scale · saved** in **Lineage**. Decode each saved `assets/<id>/result.png`, compare the 2 × 2 blocks, and verify the previous PNG and sidecar bytes after scaling. **Jobs** stays empty.

## Gotchas

If Scale asks to prepare the grid first, choose **Open Grid** and apply Grid to the current Candidate. The potion journey compares all 1,024 straight RGBA blocks in the exported PNG to the saved 32 × 32 grid.

**Zoom in** changes the view. **Apply 2×** saves a new Candidate. Canvas readback premultiplies alpha, so the journey compares decoded display RGBA.

Select Area sampling for a thin edge missed by the cell center. Compare the preview, then select **Auto** to restore pitch and phase before applying. The saved Source must stay unchanged.
