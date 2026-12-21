# 14.03 paired App-server experiment — 10 Dec 2026

Three actual one-candidate requests through the existing Rust App-server provider, with explicit user opt-in for these three quota-consuming requests. CLI 0.172.0; the two sanitized diagnosis summaries report an eligible existing ChatGPT session and image-generation capability. No login/session changes, credentials, raw provider transcripts, full prompts, or journal databases are included here.

[Comparison](comparison.png) is a display-only contact sheet on neutral gray; each local/native PNG is displayed with nearest sampling. Actual product 32 and 64 PNGs are separate. The local inputs and outputs are in the parent [calibration](../README.md), not synthetic substitutes for native output.

| Case | Reference fixture (actual sent approved Revision) | Paired local evidence | Native evidence |
| --- | --- | --- | --- |
| Knight | [knight-composited](../knight-composited.png) | [pre](../calibration/knight-composited-pre.png), [low](../calibration/knight-composited-low-32.png), [high](../calibration/knight-composited-high-32.png), [restored](../calibration/knight-composited-restored-64.png) | [journal summary](knight/evidence.json), [Source](knight/source.png), [pre](knight/pre.png), [32](knight/gradual-32.png), [64](knight/gradual-64.png) |
| Gradient | [gradient-background](../gradient-background.png) | [pre](../calibration/gradient-background-pre.png), [low](../calibration/gradient-background-low-32.png), [high](../calibration/gradient-background-high-32.png), [restored](../calibration/gradient-background-restored-64.png) | [journal summary](gradient/evidence.json), [Source](gradient/source.png), [pre](gradient/pre.png), [32](gradient/gradual-32.png), [64](gradient/gradual-64.png) |
| Potion | [potion-composited](../potion-composited.png) | PreserveGradients correctly refused opaque separation. [potion-native](../potion-native.png) is a separate analytic control, not the result of local separation. | [journal summary](potion/evidence.json), [Source](potion/source.png), [pre](potion/pre.png), [32](potion/gradual-32.png), [64](potion/gradual-64.png) |

## What the summaries establish

All three jobs have one request (one candidate), one journal Attempt, bound turn/tool, Completed terminal and Succeeded Slot; record verification checked matching job, attempt, turn/tool, Source SHA and sent reference SHA. Observed provider reference evidence was present. This is the actual product journal count, not an assertion about the provider's internal calls or quota cost. The first run completed the knight job and captured the Source before a local InvalidGrid error (1254/32 did not satisfy quarter-pixel grid validation). No second knight request was made. The second run started at gradient, obtained gradient then potion in a single temporary Project (cumulative 1 and 2 jobs). The knight's original Project was dropped after the local error, so the post-processing raw Source byte and journal checks in that Project did not complete. Gradient and potion passed both checks. Every captured case was then replayed locally in a fresh empty journal (zero AI requests).

`sourceSha256` is the verified original provider PNG hash. `portableSourceSha256` identifies this metadata-free re-encoding. Decoded image equality was asserted before capture, not byte equality between the provider encoding and the sanitized one. All inputs were sent using the normal product import/approval and reference APIs. No actual IDs, file paths or provider records are exported beyond hashes and summary fields.

The preserved PNG contains exactly the native Source RGBA. These three native Sources fail the conservative SingleObject profile; cutoff 32, 128, and 32 reapply fail for knight/gradient, not forced or silently substituted. PreserveGradients keeps RGBA and refuses both binary cutoffs for all three. The native outputs shown are explicitly **gradual** previews, not successful SingleObject or restored binary results. The grid is a fixed experimental manual pitch (dimension / 32 rounded to the nearest quarter pixel, here 39.25; phase 0; Pad), not a validated native grid/pixel-art detection. The 64 PNGs are actual integer-scale results reopened by delivery inspection; each pixel equals its 32 PNG parent at (x/2, y/2). Native 32 counts are:

| Case     | alpha 0 | alpha 1–254 | alpha 255 |
| -------- | ------: | ----------: | --------: |
| Knight   |     798 |         224 |         2 |
| Gradient |     870 |         148 |         6 |
| Potion   |     775 |         249 |         0 |

The AI knight omitted the diagonal sword tip **at Source**, so lowering a threshold cannot restore it. The local opaque composite preserved the tip shape but retained two mixed green pixels; the source had already lost fractional coverage. The native gradient object lost the exact local silhouette and palette. The AI potion separated its background but redraws the bottle and loses the separate glow; the graded alpha is real, not proof of faithful extraction. Across the targets, count visible pixels within per-channel distance 16 of the documented background key ([30,210,80] for knight/potion, [40,120,160] for gradient): zero in each native 32 and each successful local 32. This does not rule out blended background colors. As another explicit comparison, count visible pixels with G>R+20 and G>B+20: local composite knight 2, native knight 0, native potion 3 (the latter cannot be attributed solely to the background). 64 duplicates each count fourfold. These are limited color tests, not automated semantic judgments.

## Reproduce without quota

The replay PNGs and the `processing.gradual32` counts reflect the binary-alpha targets from issue #131. The historical comparison and experiment counts above show the original results. On replay the green pixel count for Potion is 1.

```sh
cargo test -p gameartcraft-core --locked --test background_transparency
cargo test -p gameartcraft-core --locked --test background_transparency_real \
  captured_background_evidence_replays_without_ai -- --exact
```

The normal regression replay reads the sanitized PNGs, processes each in a temporary Project with no provider and verifies decoded output equality. The local calibration exercises the same reference fixtures and product grid/scale/inspection APIs. These are experiment-only intermediate imports; not new Candidate lineage, Revision correction or packed Electron acceptance.

## Fresh generation (manual, only with a new explicit quota opt-in)

```sh
GAC_TEST_CODEX="$(command -v codex)" GAC_TEST_REAL_GENERATION=1 \
  GAC_BACKGROUND_REAL_OUTPUT=/tmp/new-gac-paired-evidence \
  cargo test -p gameartcraft-core --locked --test background_transparency_real \
  real_background_pairs -- --ignored --exact --nocapture
```

Output directory must not already exist. One request per case sequentially; stop on the first terminal/provider/quota failure. With separately authorized remaining samples only, `GAC_BACKGROUND_REAL_START_AT=gradient` or `potion` selects the remaining suffix. Never rerun a successful/uncertain prior turn. For a local error after saving a Source/summary, use a scratch copy of the captured case and run only the offline replay:

```sh
GAC_BACKGROUND_CAPTURED_CASE=/tmp/captured-case-copy \
  cargo test -p gameartcraft-core --locked --test background_transparency_real \
  replay_captured_background -- --ignored --exact
```

No account is read by offline replay. See [ticket 14.03](../../../../../../docs/specs/mvp-01-single-image-production/14-background-transparency/tickets/03-decide-the-background-removal-method.md) for which criteria remain open and the method decision.
