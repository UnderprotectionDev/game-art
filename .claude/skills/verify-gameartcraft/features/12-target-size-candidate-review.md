# Candidate Comparison at Target Size

Spec [12-target-size-candidate-review](../../../../docs/specs/mvp-01-single-image-production/12-target-size-candidate-review/spec.md) · Journey [candidate-review.verify.ts](../journeys/candidate-review.verify.ts)

## Sub-features

- Original Source and 32 × 32 prepared Candidate shown side by side with 1:1 and enlarged previews.
- **Grid uncertain** marking, an **Estimated** pitch badge in the inspector, manual pixel pitch and phase, and preview handoff to approval.

## How to get to it (user POV)

Choose **Review candidates** in Generate or open **N to review** in the titlebar. The Jobs tab badge shows only the number; its description is `N to review`. Compare opens on the first unapproved Candidate. In job detail, **Review C-…** opens Compare on that slot. Select the card marked **Grid uncertain** and choose **Adjust grid**. Change **Pitch X/Y** and **Phase X/Y** and wait for **up to date**. Check **Compare** again, then return to **Single** and choose **Keep C-… with this grid** to see the selected preview in the approval dialog.

## Driving it with Playwright (verify-gameartcraft)

Give fake Codex the two sword fixtures, the uncertain draft and a clean grid fixture. Confirm job completion is announced while Art Direction is open. After approval, reopen Compare from Library and confirm the count drops and selection skips the approved slot. Inspect the **Source / Prepared** region. Check dimensions, decoded pixels and binary alpha. Confirm the **Estimated** badge, target-size help text and matching X and Y pitches before editing. Confirm only the selected prepared view changes and approval displays its exact pixels.

## Gotchas

The comparison and grid adjustments are temporary. Check that `assets/<id>/source.png`, `source.generation.json` and the fake request count stay unchanged through the approval preview.
