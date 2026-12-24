# 14.03 background transparency decision — local calibration

The subsequent actual three-request paired experiment is recorded in [real/README.md](real/README.md). It does not replace these controlled local fixtures.

These seven 32×32 input PNGs are **hand-authored analytical fixtures**, not App-server output or a fake provider. They use original pixel shapes and known RGBA values; the composite fixtures are deliberate counterexamples. They may be reused by 14.01/02. No account or prompt data is included.

| Input | Known properties |
| --- | --- |
| `knight-native.png` | Native RGBA. Sword at (29,7) and (30,6) has alpha 96/64, RGB (209,226,235); core at (15,15) is (146,175,192,255). Detached one-pixel noise at (4,4), alpha 12. |
| `knight-opaque.png` | Flat green (30,210,80) background, otherwise exactly the same opaque foreground and opaque sword tip; RGBA container, all alpha 255. |
| `knight-composited.png` | The native knight (without detached noise) composited against flat green; the tip is mixed RGB (75,214,119), alpha 255. The original fractional coverage is not available from this file. Algorithm v2 estimates it from neighboring foreground pixels. |
| `gradient-background.png` | Opaque gold object above row-based RGB gradient (25+y,105+y,145+y). Known key (40,120,160), tolerance 16; tolerance 1 cannot remove the background. |
| `potion-native.png` | Soft blue edges of alpha 64/128/192 and detached glow; use PreserveGradients. |
| `potion-composited.png` | The potion composited against green; no recoverable native alpha. |
| `knight-separated.png` | Native knight with meaningful detached opaque gold pixel at (4,4); automatic single-object cleanup must refuse. |

## Reproduction

```sh
cargo test -p gameartcraft-core --locked --test background_transparency -- --nocapture
mkdir -p /tmp/gac-background-calibration
GAC_BACKGROUND_CALIBRATION_OUTPUT=/tmp/gac-background-calibration \
  cargo test -p gameartcraft-core --locked --test background_transparency \
  decision_fixtures_round_trip_through_product_pixels_without_ai_jobs -- --exact
```

The test opens a temporary real Project, imports Sources via 07.01, calls the Rust background primitive, writes and re-decodes pre-threshold PNGs, and recomputes low (32), high (128) and restored (32) from that same preserved file. It uses the existing real pixel grid (manual pitch 1) and integer-scale Candidate path to produce 32×32 and 64×64, copies delivery PNGs and reopens them with the real export inspection decoder. It checks all RGBA pixels (each 64px result contains exact 2×2 blocks), the independently specified sword/core RGB values, preserved Source/pre-threshold bytes and empty product Job journal before and after reopening the Project. Intermediate PNG imports are an **experiment-only** bridge to the existing grid path, not the 14.01 Candidate/lineage persistence implementation or 18.01 export publication.

The `calibration/*-pre.png` files are actual method output; `*-32.png` and `*-64.png` are actual product grid/scale PNGs, compared by decoded RGBA in normal tests. Review [comparison.png](calibration/comparison.png): composite display on neutral gray, no Photoshop/renderer alterations to data; the left panels enlarge pixels by nearest 3×; the right panels display the real 64×64 results. The native high threshold visibly removes two tip pixels; restored returns them. Flat opaque tip remains present at every cutoff. Potion binary cutoff is refused by design.

The `calibration/knight-composited-*.png` files and the composite row of `comparison.png` are **archived v1 output**, where the tip stays green at every cutoff. Algorithm v2 cleans it: (30,6) becomes RGBA (209,226,235,64) and (29,7) becomes (209,226,235,95). The tip then disappears at the high cutoff and returns at the low one. The normal test asserts these v2 pixels directly and does not compare them with the archived files. Keep the files, because the paired [real experiment](real/README.md) test reads `knight-composited-low-32.png` as its recorded local result. Running the command above with `GAC_BACKGROUND_CALIBRATION_OUTPUT` writes no composite files.

The test also inspects three **historical, real** unchanged App-server Sources in [real-grid](../real-grid/README.md): `clean-guided.png`, `uncertain-draft.png`, `character-a.png`. All three have actual transparency, partial and visible alpha; all three accept PreserveGradients unchanged, while SingleObject conservatively requests review. These were not requested for 14.03 and have no paired opaque background experiment or matching fresh Journal here. They do not satisfy actual App-server comparison acceptance.

### Source file hashes

```text
b8347b93800e298b95d0d5f5fa133c74252312d8833efaf5cf760c98398f12ac  gradient-background.png
b3457d8e06fa7ddf62333c06914e16f9610a92919ace16c44711e547e5d4d4ab  knight-composited.png
0dc3e2477bccc6b122c0d9b4cea7ac211f002ac3777e4f185eb9dad721b9c8af  knight-native.png
5706e9fc79ba9f7202176b9bf2fcef9bedfec37c8a4e845c0dd03d8c4e79c02f  knight-opaque.png
60eaae631c6a74e825da96c21182d35d462523402450f6cb759fc6dd9413de2d  knight-separated.png
de84ee6b7d2033f9c457df7cc2e589f931a5d159751e86182a7dda8f5783612d  potion-composited.png
52b11f04bd1ce64a559d238aac45277e4abcaa458462eb0fb809abd2354cf8bb  potion-native.png

```
