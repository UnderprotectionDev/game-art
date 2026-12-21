# Style profile

Spec [09-style-profile](../../../../docs/specs/mvp-01-single-image-production/09-style-profile/spec.md) · Journey [art-direction.verify.ts](../journeys/art-direction.verify.ts).

## Sub-features

- Save a named profile with written rules, an art type and a locked palette.
- Select a saved profile for a job, then run an independent job with **Off**.

## How to get to it (user POV)

In **Art Direction**, open **No profile** and choose **Create profile**. Fill **Profile name** and **Style rules**, choose **Pixel art**, set **Profile palette**, switch on **Profile Palette Lock**, and choose **Save profile**. In **Generate**, choose **Alevli** or **Off** under **Style Profile for this job**.

## Driving it with Playwright (verify-gameartcraft)

Launch with `codex: "fake"`, request one candidate per job, and wait for **1/1 done** in **Jobs**. Check `style-profile.json` and the styled Candidate's `assets/<id>/result.generation.json` for Pixel art, palette and lock. The Off Candidate's `source.generation.json` records the independent HD settings. The profile file retains its bytes.

## Gotchas

Choose **HD** before applying the Pixel art profile to make the override visible. **Off** restores the composer settings used before applying the profile.
