# Palette lock

Spec [08-palette-lock](../../../../docs/specs/mvp-01-single-image-production/08-palette-lock/spec.md) · Journey [art-direction.verify.ts](../journeys/art-direction.verify.ts).

## Sub-features

- Save and reopen a named 16-color palette.
- Apply **Palette Lock** to a Candidate.
- Constrain grid correction to a saved palette.
- Keep healthy palettes available when another palette file is damaged or from a newer version.

## How to get to it (user POV)

In **Art Direction**, choose **New palette**, fill **Palette name** and **Hex**, and choose **Save palette** (or press **Ctrl+S**). In the editor, open **Palette**, select the saved palette, turn on **Palette Lock**, and select **Apply lock**. The **Grid** tool also offers a **Grid palette** selector before **Apply grid**.

## Driving it with Playwright (verify-gameartcraft)

Check `palettes/<id>.json` for all 16 colors. Wait for **Palette Lock · Ember 16 · saved** and for **Grid 32×32 · saved** after the respective actions. Decode the new `assets/<id>/result.png` and check that its opaque colors belong to the palette. The grid sidecar records the palette snapshot in `local.parameters.palette`.

Open **Grid** from the newly saved Palette Lock Candidate and confirm **Keep Ember 16 lock** is selected. Grid samples the preserved Source, applies the inherited palette to the output, and records the Palette Lock Candidate as the direct parent. The journey checks the saved Grid PNG and verifies that the Source and Palette Lock PNG are unchanged. The direct **Grid palette** journey selects the same saved palette on the imported Candidate.

Reopen a project with one malformed palette file and one using a newer schema. In **Art Direction**, the Palettes sidebar shows the unavailable count, a reason and path for each file, and the unchanged-file message. Select Ember 16 in the same sidebar, then apply it in **Grid**. Check the result colors and confirm both unavailable palette files retained their original bytes.

Damage a palette file after choosing it in the editor. **Palette** shows **Selected Palette unavailable**, disables lock and remap, and changes palette only when the user picks one. A result already locked to that palette still names it, and its remap preview stops with an error.
