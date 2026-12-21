# Actual size view

Spec [11-real-size-view](../../../../docs/specs/mvp-01-single-image-production/11-real-size-view/spec.md) · Journey [grid-and-real-size.verify.ts](../journeys/grid-and-real-size.verify.ts).

## Sub-features

- Return from a zoomed preview to **1:1** and read the actual pixel size.
- Reopen the 32 × 32 and 64 × 64 PNGs in **Library** → **Inspect PNG**.
- Raise and lower a saved alpha threshold to restore a fine detail without starting a job.

## How to get to it (user POV)

In **Image editor**, open **Inspect**, zoom in, then choose **1:1** to compare **Source**, **Target** and **Actual**. For a PNG with native alpha, open **Alpha**, choose **Set threshold**, and change **Alpha cutoff (0–255)** before applying it. Lower the cutoff on the saved result to recover the knight's sword tip.

## Driving it with Playwright (verify-gameartcraft)

Compare the canvas buffer and its device-pixel bounds with the decoded PNG size. On the knight fixture, sample (30, 6). A cutoff of 128 clears the pixel and lowering it to 32 restores it. Compare both `assets/<id>/result.png` files and their preserved `pre-threshold.png` bytes. **Jobs** stays empty.

## Gotchas

The hidden Electron run measures the current display scale. Physical monitor transitions remain a manual check. The threshold journey uses `knight-native.png` for its soft-alpha tip.

The PNG export journey also opens **Compare last exported** in Library. It checks both cards in Fit, 1:1 and a fixed zoom against the rendered image sizes.
