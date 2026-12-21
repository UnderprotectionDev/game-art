# Candidate Approval and Asset Lifecycle

Spec [13-candidate-approval](../../../../docs/specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · Journey [approval.verify.ts](../journeys/approval.verify.ts)

## Sub-features

- First approval creates one Asset with its first Revision.
- Approval shows the saved Candidate when the editor displays Before or an unapplied draft.
- Local correction adds a Revision to the same Asset and preserves its Source and earlier Revision.

## How to get to it (user POV)

Import a PNG, apply a grid in the editor, then choose **Approve C-…**. Name the result and choose **Approve new Asset**. In **Library → All assets**, choose **Edit locally** on the active Revision, then **Edit locally** in the editor. Apply a new grid and choose **Approve new Revision**.

## Driving it with Playwright (verify-gameartcraft)

Launch offline and import the fixture through `pickPath`. Verify that approval adds `assets/revision-<id>/result.png` and `result.generation.json`. The correction adds a second directory with the same Asset and Source IDs. Compare both original PNGs and their sidecars byte for byte and verify the correction is now active in the Library.

## Gotchas

In the grid and true size journey, open **Approve C-…** during an unapplied Alpha or Scale preview. The panel identifies the saved Candidate and shows its pixels. After saving Scale, **After** shows the saved result.

Opening a Revision starts in read-only mode. The editor's **Edit locally** action starts the correction Candidate.
