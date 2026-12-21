# Manual cleanup

Spec folder `docs/specs/mvp-01-single-image-production/16-manual-cleanup/` · Journey `journeys/transparency-and-cleanup.verify.ts`.

## Sub-features

- Erase a pixel with a 1 px brush and undo the stroke.
- Save the edited draft as a Candidate while preserving the approved Revision.

## How to get to it (user POV)

Choose an approved Asset in **Library** and click **Edit locally**. Click **Edit locally** again in the read-only editor, choose **Eraser** and **1 px**, then click the pixel. Use **Undo stroke**, erase again, and choose **Save as new Candidate**.

## Driving it with Playwright (verify-gameartcraft)

- Wait for **Eraser draft canvas** to accept input, then sample the same pixel before erasing, after erasing, and after undo. Look for the stroke count to return to zero and check that no Candidate was written.
- Save and decode `assets/<candidate-id>/result.png` to verify zero alpha at the erased pixel. Check the `manualCleanup` record links to the existing Revision. Compare the approved PNG and sidecar bytes and check **Jobs** is empty.

## Gotchas

Input coordinates depend on the fitted canvas size. Calculate the click from the canvas bounds and the fixture dimensions.

Erase a pixel, submit Search assets and choose Keep editing. Try switching to Scale and keep editing again. Check the stroke remains undoable. Repeat with Save as new Candidate and verify Scale uses the saved image.
