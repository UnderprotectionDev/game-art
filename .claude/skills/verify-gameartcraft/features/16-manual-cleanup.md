# Manual cleanup

Spec folder `docs/specs/mvp-01-single-image-production/16-manual-cleanup/` · Journey `journeys/transparency-and-cleanup.verify.ts`.

## Sub-features

- Erase a pixel with a 1 px brush and undo the stroke. On large images, switch from the proportional default to 1 px for detail work.
- Save the edited draft as a Candidate while preserving the approved Revision.
- **Open R2** uses the draft guard when R2 replaces R1. **Keep** can still save the edit as a separate Asset.
- Switch from the Jobs editor to Library and back to resume the same draft. **Leave without saving?** asks before navigation replaces an editor with unsaved work, including opening a specific job or using approval receipt actions that replace the Library editor. Close Project and Quit also check drafts on hidden tabs. If a later prompt cancels Close Project, drafts on both tabs stay editable.
- Below 940 px the dock keeps one row of icons; tool names stay in the tooltip and accessible name.

## How to get to it (user POV)

Choose an approved Asset in **Library** and click **Edit locally**. Choose **Eraser** and **1 px**, then click the pixel. Use **Undo stroke**, erase again, and choose **Save as new Candidate**.

## Driving it with Playwright (verify-gameartcraft)

- Wait for **Eraser draft canvas** to accept input, then sample the same pixel before erasing, after erasing, and after undo. Look for the stroke count to return to zero and check that no Candidate was written.
- Save and decode `assets/<candidate-id>/result.png` to verify zero alpha at the erased pixel. Check the `manualCleanup` record links to the existing Revision. Compare the approved PNG and sidecar bytes and check **Jobs** is empty.

- The [generation journey](../journeys/generation.verify.ts) checks the Jobs tab round trip using the stroke count and the erased pixel, then uses the editor breadcrumb to check the leave dialog.

## Gotchas

A raw AI Candidate has no pixel grid yet. **Eraser** and **Scale** then show **Prepare the pixel grid first** with **Open Grid**. Apply Grid before testing strokes on it.

Input coordinates depend on the fitted canvas size. Calculate the click from the canvas bounds and the fixture dimensions.

Erase a pixel, submit Search assets and choose Keep editing. Try switching to Scale and keep editing again. Check the stroke remains undoable. Repeat with Save as new Candidate and verify Scale uses the saved image.
