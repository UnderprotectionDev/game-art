# Palette and color tools

Spec folder `docs/specs/mvp-01-single-image-production/15-palette-color-tools/` · Journey `journeys/color-tools.verify.ts`.

## Sub-features

- Preview and apply a saved palette to an imported PNG.
- Map three red tones to blue, see the matching pixels, and approve the variant as a separate Asset.

## How to get to it (user POV)

Save a palette in **Art Direction**. Import a PNG, open **Palette**, choose that palette, then choose **Preview remap** and **Apply remap**. For a variant, select an approved Asset in **Library**, choose **Edit locally**, then **Variant**. Pick colors on the image, set the target swatches, and choose **Save as variant Candidate**. Approve with **Approve separate Asset**.

## Driving it with Playwright (verify-gameartcraft)

- A raw AI image has no sprite pixels to remap: **Preview remap** says **Set the size first** and offers **Open Grid**.
- Use **Split** and **1:1** for the remap preview. Compare it with the decoded `assets/<candidate-id>/result.png` and check the `paletteRemap` record in `result.generation.json`.
- Verify four matches including the cork, then constrain **Painted area** to the liquid row and verify three matches. In a 64 × 64 image, verify the height error for Y = 30 and height = 64, then draw a valid area in **Before**, another in **After**, and save with the same mappings. Decode the saved variant and check that its separate Revision points to the Candidate. Compare the original Source and Revision bytes and look for both Assets in **All assets**.

## Gotchas

One source tone appears in both cork and liquid. Use the `1× preview` to sample the rendered pixels without the painted-area outline. Canvas rounds some RGB values when reading partially transparent pixels.

Import a sprite in the palette's own colors. Verify **Palette match**, that **Preview remap** stays disabled, and that the project still contains only the import.
