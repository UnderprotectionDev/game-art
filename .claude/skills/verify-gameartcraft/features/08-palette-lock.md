# Palette lock

Spec [08-palette-lock](../../../../docs/specs/1-mvp/08-palette-lock/spec.md) · Journey [art-direction.verify.ts](../journeys/art-direction.verify.ts).

## Sub-features

- Save and reopen a named 16-color palette.
- Apply **Palette Lock** to a Candidate.
- Constrain grid correction to a saved palette.

## How to get to it (user POV)

In **Art Direction**, choose **New palette**, fill **Palette name** and **Hex**, and choose **Save palette**. In the editor, open **Palette**, select the saved palette, turn on **Palette Lock**, and select **Apply lock**. The **Grid** tool also offers a **Grid palette** selector before **Apply grid**.

## Driving it with Playwright (verify-gameartcraft)

Check `palettes/<id>.json` for all 16 colors. Wait for **Palette Lock · Ember 16 · saved** and for **grid 32×32 · saved** after the respective actions. Decode the new `assets/<id>/result.png` and check that its opaque colors belong to the palette. The grid sidecar records the palette snapshot in `local.parameters.palette`.

## Gotchas

Known product gap (found 2026-12-16): Grid reports **Grid unavailable** when opened from the newly saved Palette Lock Candidate, because `grid_input_record` in `crates/core/src/storage/project_files/records.rs` accepts only Import/AI Sources, approved Revisions and grid preparations. That journey is marked `test.fail()`; remove the mark when the gap is fixed. The inheritance journey retains the assertion for **Keep Ember 16 lock**. The direct **Grid palette** journey selects the same saved palette on the imported Candidate.
