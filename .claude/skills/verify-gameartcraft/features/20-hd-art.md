# HD artwork preparation

Spec folder `docs/specs/mvp-01-single-image-production/20-hd-art/` · Journeys `journeys/hd-art.verify.ts`, `journeys/large-images.verify.ts`.

## Sub-features

- Generate HD art with the style profile off and preserve native gradated alpha.
- Clean up with the eraser, prepare a 4K delivery, and verify its exported dimensions and transparency.
- See **Too large to prepare** under **FIT** when the current image, Target Size and fit exceed the processing budget. **Prepare HD delivery** stays disabled until a smaller Target Size is chosen. Images up to 4096 × 4096 always fit.
- In the editor, **Cutout** says it is for pixel art. A full background is normal for HD, so the alpha check doesn't ask for a review.

## How to get to it (user POV)

In **Generate**, choose **HD** and **4K** with the style profile off. Review the completed Candidate and **Open in Editor**. See **Native alpha detected** in **Alpha**, then use **Eraser**. In **HD size**, review **Source Size**, **Target Size** and **Actual Size**, then select the **Cover** framing card (shown when the aspect ratios differ; **Reset** returns the draft) and **Prepare HD delivery**. Approve and use **Export PNG** from the Library.

## Driving it with Playwright (verify-gameartcraft)

- Generate a pixel-art job with a locked palette first, then verify switching to HD clears the lock and the HD editor omits the pixel-art grid tools.
- Confirm the editor shows 4 × 2 source and 3840 × 2160 target separately. Inspect the `hdResize` record in `assets/<candidate-id>/result.generation.json`, reopen the export at **1:1**, and decode `red-cape-4k.png` for full dimensions and transparent and partially transparent pixels.

## Gotchas

The fake provider returns the 4 × 2 fixture regardless of the target. **Prepare HD delivery** resizes it locally, and **Cover** crops to the target aspect ratio. Before that, a frame on the image shows what stays.
