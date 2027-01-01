# Palette and color tools

Spec folder `docs/specs/mvp-01-single-image-production/15-palette-color-tools/` · Journeys `journeys/color-tools.verify.ts`, `journeys/everyday-use.verify.ts`.

## Sub-features

- Start a palette from the colors of an approved image: **New palette…** in the **Palette** card of the Asset detail. An image with more than 32 colors is reduced to its most used distinct shades.
- A new mapping reads **New color…** until a target is chosen. The variant's approval starts with the name **<Asset> variant**, numbered when it is taken.
- **Target color** lists the colors of every saved palette under the picker. One click sets the target.
- **Choose each color yourself** under the remap's **COLOR CHANGE** opens **Variant**, for when the nearest palette color is not the one you want.
- **Add color** in Art Direction selects the **Hex** value, so the next key types the new color.
- Preview and apply a saved palette to an imported PNG.
- With no saved palette, **New palette…** in the Palette tool opens Art Direction. Saving returns to the same image and tool.
- A three-digit **Hex** becomes the full color when the field loses focus.
- Map three red tones to blue, see the matching pixels, and approve the variant as a separate Asset.

## How to get to it (user POV)

Save a palette in **Art Direction**. Import a PNG, open **Palette**, choose that palette, then choose **Preview remap** and **Apply remap**. For a variant, select an approved Asset in **Library**, choose **Edit locally**, then **Variant**. Pick colors on the image, set the target swatches, and choose **Save as variant Candidate**. Approve with **Approve separate Asset**.

## Driving it with Playwright (verify-gameartcraft)

- A raw AI image has no sprite pixels to remap: **Preview remap** says **Set the size first** and offers **Open Grid**.
- The remap preview is saved with **Apply remap** in the panel. **Keep** in the header asks first while a preview is not applied.
- Use **Split** and **1:1** for the remap preview. Compare it with the decoded `assets/<candidate-id>/result.png` and check the `paletteRemap` record in `result.generation.json`.
- Verify four matches including the cork, then constrain **Painted area** to the liquid row and verify three matches. In a 64 × 64 image, verify the height error for Y = 30 and height = 64, then draw a valid area in **Before**, another in **After**, and save with the same mappings. Decode the saved variant and check that its separate Revision points to the Candidate. Compare the original Source and Revision bytes and look for both Assets in **All assets**.

## Gotchas

One source tone appears in both cork and liquid. Use the `1× preview` to sample the rendered pixels without the painted-area outline. Canvas rounds some RGB values when reading partially transparent pixels.

Import a sprite in the palette's own colors. Verify **Palette match**, that **Preview remap** stays disabled, and that the project still contains only the import.
