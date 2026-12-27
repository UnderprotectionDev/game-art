# 22.03 animation strategy experiment

The capture uses the approved knight Revision from 06.03. The same PNG served as the Reference in every product Job. The experiment calls Rust `Projects`, `Connection`, and `Jobs` through the existing reference generation workflow. It follows the 14.03 capture pattern. The capture shell cleared the inherited T3 `CODEX_HOME` so the installed CLI used the existing default local Codex session. [Approved knight Revision](../approved-knight/assets/knight/revision.png) · [14.03 capture pattern](../background-transparency/real/README.md)

## Evidence

| Route | Initial Sources | One-pose replacement |
| --- | --- | --- |
| Sheet-first | [2 × 2 sheet](sheet.png) | [Passing pose](sheet-replacement.png) |
| One request per pose | [Left contact](left-contact.png), [left passing](left-passing.png), [right contact](right-contact.png), [right passing](right-passing.png) | [Passing pose](single-replacement.png) |

The JSON next to each Source records the product Job count, Attempt and terminal outcome, reference hash, and original and portable PNG hashes. The test verifies the product record's sent reference against the immutable Revision and verifies pixel equality after re-encoding the Sources without provider metadata. The provider did not emit an observed-reference record for these requests. The comparison therefore uses the product's sent-reference record and the actual candidate PNGs.

The [comparison image](comparison.png) shows the raw 64 × 64 frames and the same frames after the product's Palette Remap. Rows are sheet raw, sheet remapped, individual raw, and individual remapped. Columns are left contact, left passing, right contact, right passing, and replacement. The [playback cells](playback-64.png) hold each of the four source poses twice in order. The top row uses the sheet. The bottom row uses individual Sources. One complete loop uses eight cells on either route.

The [head mask previews](head-lock-trials.png) show the first pose from each route after Palette Remap. Columns are base, full, scaled, and partial. The top row uses the sheet. The bottom row uses the individual Source. Each overlay is a review image. The preview copies only positive-alpha mask pixels at the stated integer origin. It uses the approved 32 × 32 Revision head with the canonical 2× nearest resize for the 64 × 64 trial. The scaled trial resizes the same head mask to the measured target region. The partial trial places the smaller interior helmet mask. [Comparison measurements](comparison.json) record changed RGBA pixels and mask pixels that fall outside the receiver's foreground.

The replay uses a fixed 2 × 2 crop at exact Source midpoints and nearest sampling. The experiment's cell and ground checks use alpha ≥128. The ground row is the inclusive bottom of each foreground bounding box. Color membership uses visible pixels with alpha >0. Alpha counts record zero, partial, and opaque pixels separately. Loop differences compare the last and first cells at the same origin. RGBA comparisons include all four channels.

## Replay offline

```powershell
cargo test -p gameartcraft-core --locked --test animation_strategy_replay
```

Set `GAC_ANIMATION_REPLAY_OUTPUT` to a scratch directory to regenerate the comparison images and measurements. The replay runs with a fresh Project and confirms its Job journal stays empty.

## Capture a new paired sample

Use a fresh output directory and a selected native Codex executable. The first command checks the local App-server session and spends zero image requests. The second makes one sheet request, four individual requests, and one replacement per route. It stops at the first terminal failure. The two replacements use the same approved Revision and phase prompt, as the current product workflow accepts one Reference per Job.

```powershell
$env:GAC_TEST_CODEX = '<absolute path to codex executable>'
cargo test -p gameartcraft-core --locked --test animation_strategy_real animation_strategy_preflight -- --ignored --exact --nocapture
$env:GAC_TEST_REAL_GENERATION = '1'
$env:GAC_ANIMATION_OUTPUT = '<fresh output directory>'
cargo test -p gameartcraft-core --locked --test animation_strategy_real capture_animation_strategy -- --ignored --exact --nocapture
```

Point `GAC_ANIMATION_REPLAY_INPUT` at the new capture to replay it. Review all poses and measurements before treating the run as new decision evidence. The replay parameters and manual landmarks in the [decision](../../../../../docs/specs/mvp-02-godot-game-assets/22-animation-generation/tickets/03-decide-the-frame-generation-strategy.md) describe the committed sample.
