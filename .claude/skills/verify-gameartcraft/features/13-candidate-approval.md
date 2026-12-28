# Candidate Approval and Asset Lifecycle

Spec [13-candidate-approval](../../../../docs/specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · Journey [approval.verify.ts](../journeys/approval.verify.ts), [keep-candidates.verify.ts](../journeys/keep-candidates.verify.ts)

## Sub-features

- First approval creates one Asset with its first Revision.
- A generated Candidate's name starts as the job title plus the slot number. Optional tags are saved with the new Asset.
- An imported PNG and the local results made from it start with the file name in readable form.
- A Candidate that still needs its size names both sizes in the panel and leads to Grid or **HD size**. No name is asked before that.
- After a save, **Next Candidate** opens the panel of the job's next unapproved Candidate.
- **Set aside** takes a Candidate out of review without deleting it. **Set aside the other N** clears the rest of the job after a pick, **Set aside all N** a job with no pick. **Undo** and **Bring back** reverse it.
- Approval shows the saved Candidate when the editor displays Before or an unapplied draft.
- Local correction adds a Revision to the same Asset and preserves its Source and earlier Revision.
- **Retry R1** reloads an unreadable local correction preview. Recorded Candidate approval offers **Retry** for its Source Revision.

## How to get to it (user POV)

Import a PNG, apply a grid in the editor, then choose **Keep C-…**. Name the result and choose **Approve new Asset**. In **Library → All assets**, choose **Edit locally** on the active Revision, then **Edit locally** in the editor. Apply a new grid and choose **Approve new Revision**.

To keep all Candidates of a job, choose **Review candidates** in Generate, then **Keep C-…**. The name is filled in and selected. Press Enter in **Name** or choose **Approve new Asset**. To tag first, type in **Tags** and press Enter. Enter in an empty **Tags** field approves. Choose **Next Candidate** and repeat. The last Candidate offers no **Next Candidate**.

## Driving it with Playwright (verify-gameartcraft)

Launch offline and import the fixture through `pickPath`. Verify that approval adds `assets/revision-<id>/result.png` and `result.generation.json`. The correction adds a second directory with the same Asset and Source IDs. Compare both original PNGs and their sidecars byte for byte and verify the correction is now active in the Library.

For setting aside, read `set-aside/<result-id>.json` in the project folder and the **Jobs** tab description (`3 to review`). The PNG and its record stay where they were.

For the four Candidate flow, count pointer clicks from **Keep C-…** to the last save and check `asset-tags/<asset-id>.json` on disk. Repeat with the keyboard only.

## Gotchas

In the grid and true size journey, choose **Keep C-…** during an unapplied Alpha or Scale preview, then **Keep C-… without it**. The panel identifies the saved Candidate and the editor shows it in **Inspect**, so open the tool again to continue. After saving Scale, **After** shows the saved result.

**Next Candidate** is not offered for AI Edit jobs, where approving one result makes its siblings outdated, and skips HD Candidates that still need **HD size**.

Tags appear on the receipt right after the save. Later, find them in **Library**.

**Edit locally** opens the Revision with every tool ready; the first saved edit makes the correction Candidate and the Revision itself stays unchanged. Only a Revision that a newer one replaced opens as a viewer, with **Color variant** and a link to the active Revision.
