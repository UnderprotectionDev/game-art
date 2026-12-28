# Actual size view

Spec [11-real-size-view](../../../../docs/specs/mvp-01-single-image-production/11-real-size-view/spec.md) · Journeys [grid-and-real-size.verify.ts](../journeys/grid-and-real-size.verify.ts) and [preview-scale.verify.ts](../journeys/preview-scale.verify.ts).

## Sub-features

- Return from a zoomed preview to **1:1** and read the actual pixel size.
- Reopen the 32 × 32 and 64 × 64 PNGs in **Library** → **Inspect PNG**.
- Read the true preview scale of a prepared Candidate in **Generate**, **Jobs** and **Compare**.
- Zoom in and move the image with the wheel, the middle button or a drag. Ctrl and the wheel zoom around the pointer. Every tool and both panes of **Split** keep the same area. The [stage tests](../../../../apps/desktop/tests/editor-stage.e2e.test.ts) cover it.
- Raise and lower a saved alpha threshold to restore a fine detail without starting a job.
- **True size** draws a sprite at exactly 1× in every tool, and at 2× up to 64 px.
- Change the **Image background** in **True size** to see the main canvas on checkerboard, dark, light or grass.

## How to get to it (user POV)

In **Image editor**, open **Inspect**, zoom in, then choose **1:1** to compare **Source**, **Target** and **Actual**. For a PNG with native alpha, open **Alpha** and change **Alpha cutoff (0–255)** before applying it. An image without partly transparent pixels shows **Edges are already clean** and no cutoff. Lower the cutoff on the saved result to recover the knight's sword tip.

In **Generate** and **Jobs**, the prepared Candidate opens at **Fit** and the button shows its scale, for example **Fit 7×**. A scale counts screen pixels for each image pixel. Choose **1×**, **4×**, **8×** or **12×** for a fixed scale and scroll when the image is larger than the stage. The **1:1** preview has its own column beside the image. The line below names each size, for example **Prepared 64 × 64 · Source 1254 × 1254 · Transparent**.

## Driving it with Playwright (verify-gameartcraft)

Compare the canvas buffer and its device-pixel bounds with the decoded PNG size. On the knight fixture, sample (30, 6). A cutoff of 128 clears the pixel and lowering it to 32 restores it. Compare both `assets/<id>/result.png` files and their preserved `pre-threshold.png` bytes. **Jobs** stays empty.

For the preview scale, multiply the image's bounds by `devicePixelRatio` and divide by the prepared size. The result is a whole number and equals the pressed button's label, also after the window grows. Change the grid in **Jobs** and check that **Generate** shows the same 1:1 pixels.

## Gotchas

The hidden Electron run measures the current display scale. Physical monitor transitions remain a manual check. The threshold journey uses `knight-native.png` for its soft-alpha tip.

The PNG export journey also opens **Compare last exported** in Library. It checks both cards in Fit, 1:1 and a fixed zoom against the rendered image sizes.
