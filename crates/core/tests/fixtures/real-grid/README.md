# Archived real pixel-art candidates — 10.01 / 12.03

Original, unmodified PNGs; no provider requests were made for this replay. Raw prompts, session logs, account data and full Generation Records are deliberately not copied. SHA-256 was verified against the original result metadata and the PNG bytes.

## Provenance

The 2 December 2026 App-server archive is the project's own local spike backup, `spike/evidence/_app-server/`. Its three listed output files have completed turns, matching `output.png` / `provider-output.png` hashes, reported RGBA dimensions and actual alpha. `remaining-draft-01` received a smooth bottle reference, not a logical-grid guide (its input image is not the grid guide). The historical membership experiment explicitly classified it as unguided. The gem had no input image.

| Fixture | Archive evidence entry | Dimensions | SHA-256 |
| --- | --- | --- | --- |
| `clean-guided.png` | `membership-grid-01/output.png` | 1254×1254 | `7cadfe482313c35d255db5e630c0a686befb973230d1b51d1a01dc17bba9757d` |
| `uncertain-draft.png` | `remaining-draft-01/output.png` | 1254×1254 | `a1bb77e55c491b73350888f2b7628d79aba7ba67dfba5d119e88d6b7c8fb2ac7` |
| `unguided-gem.png` | `remaining-grace-live-01/output.png` | 1312×1199 | `fc364ef997f03d28f06fadd33e108130b35ccd8101ebbbeff7057e5002067563` |

The guided candidate's actual sent raster `membership-grid-01/input-1.png` is retained unchanged as `grid-guide-input.png` (1024×1024, SHA-256 `1ad3af8cc1c3ea626627c9122c6682e604dc1aa9f93a89829b442219e9201377`). The membership experiment's associated logical guide `_membership-quality/grid-guided-01/guide-32.png` is `grid-guide-logical.png` (32×32, SHA-256 `85e030ddd41b5370279354287b6cd7e10a2319dd05415068959135aa1f7ce3f8`). The experiment result associates those hashes with the guided output and records pitch X/Y 39.34375, phase X 37.0086 / Y 36.7726, accepted; draft pitch X 35.90625 / Y 30.90625, phase X 15.9736 / Y 21.7104, rejected. These are historical measurements, not the current detector's confidence scores.

The 06.02 acceptance temp project and journal could not be found after the machine restart. Instead, three real pixel-art Candidates are recovered from the retained local `~/Downloads/Project X/assets/<attempt-id>/source.png` and its corresponding `source.generation.json`: provider `codex-app-server`, Job `72e67e0f-ba82-4038-94ae-b49eb34c09c4`, separate slots/attempts/turns, `pngStatus: verified`, `turnStatus: completed`, no sent references, requested Target Size 64×64 with auto grid. The three distinct PNG hashes match both Source and result metadata. They are not the original 06.02 four-knight set and are evaluated here at 32×32 to match phase 12's comparison scenario.

| Fixture | Generation Attempt ID | Dimensions | SHA-256 |
| --- | --- | --- | --- |
| `character-a.png` | `2dea0921-2d7d-4f5b-aab9-652e5bb5ed64` | 1145×1374 | `e8d668ecd82ca312bb7d0665e0af0ef89ee1538dc738ada4e5acd1bd1dcd6565` |
| `character-b.png` | `2fc85b71-c888-4278-9f3f-54eeac1d96de` | 1199×1312 | `b3c6884e83df862520f33ad03573e52962371d976fbab05d5af49a946e364d84` |
| `character-c.png` | `3c8a5af8-d3e2-4e7f-a668-1ab8f85dcc9a` | 1199×1312 | `0845bb78338c9eaff7a4a57499dae84d4cdaa57c3ff321b3c30c9c6696d3d287` |

## Reproduction

Import the immutable PNGs through the real Rust Project editing seam (not a fake provider). Reproduce the exact automatic and manual 32×32 previews and print both independent axis measurements:

```sh
mkdir -p /tmp/gac-grid-calibration
GAC_GRID_CALIBRATION_OUTPUT=/tmp/gac-grid-calibration \
  cargo test -p gameartcraft-core --locked --test pixel_grid \
  real_candidate_grid_calibration_replays_source_and_manual_previews_offline -- --exact --nocapture
```

The test checks binary alpha, unchanged Sources and previews, an empty Job journal and Project reopening. With `GAC_GRID_CALIBRATION_OUTPUT` set, it writes PNGs for visual review. With the variable unset, it compares decoded RGBA with the reviewed `calibration/*-auto.png` and `*-manual.png` baselines. Since 25 December 2026 the five `*-auto.png` files without a trusted grid hold the source-palette result (algorithm version 7). Their earlier version 4 pixels are kept unchanged as `*-area.png` and must match `colors: "all"`. The 10.01 test repeats exact targets 16/32/64/128 for the clean sample and 32/64 for the draft. The [historical comparison sheet](calibration/comparison.png) records the 32×32 outputs used for the [original ticket decision](../../../../../docs/specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md).
