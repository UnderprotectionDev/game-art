# Final review of landing selection v2 (16-secim.md)

**Fix three truth errors, then spend the motion budget on fewer, larger moments.** v2 resolved the rule violations from the Astra review, but it now reads as a careful component catalogue. Most sections play once on entry or advance on a click. The page has no through-line motion and no heading system, and its only pin goes to a generic mask wipe. Several "proofs" also disagree with how MVP 1 actually works according to `docs/prd/mvp-01-single-image-production.md`. The previous review did not catch those, because it checked the proofs against the assets and not against the PRD.

Method: I read 16 against the PRD, the current hero and section code, and the asset files. I measured the hue mix and alpha of every PNG in `apps/web/public/landing` with pngjs. Nothing was rendered or profiled.

## 1. Consistency, truth and remaining violations

### The hero already does row 2

`hero.tsx` has a read-only prompt, a "Generate 4 candidates" button, a pick and a 3.5 s idle auto-pick (`IDLE_PICK_SECONDS`). Row 2 replays the same prompt and the same four archers, then asks the visitor to pick again. Row 0 says the choice made in the hero carries through the page, so v2 contradicts itself.

**Fix:** turn row 2 into **"Pick at 32×32"**. This is MVP 1 story 4 almost word for word (`mvp-01-single-image-production.md:55`): each candidate appears beside its grid-corrected 32×32 version, at 1:1 and enlarged, and one candidate loses a thin detail at 32×32. The hero sells "four candidates". Row 2 shows why the user picks the one they pick, which is the differentiator in lesson 17 of 12 §8. The Contact Sheet circle and strike marks (owner-liked) fit here: circle the hero pick, strike the candidate whose bow tip vanishes at 32×32.

### Truth table against the PRD

| MVP feature | v2 proof | Problem | Truthful fix |
| --- | --- | --- | --- |
| 1 prompt → 20 (row 3) | 16–20 new variants in a contact grid | Not an MVP 1 feature. One request returns 4. Twenty would take five staged runs, so this is the "implied benchmark" the truth rule forbids. It also puts a second grid right after row 2. | **Remove row 3** and the new-asset request. Move the contact-sheet marks to row 2. |
| Edit with words (row 4) | rewrite-diff plus the before/after archer | Fine. `-fire` is the real "Set the arrows on fire" result. | Keep. Drop the glyph cloud (section 2). |
| Locked recolour (row 5) | Prose instruction "Make the potion blue. Keep the cork." with refine-frame around the cork | MVP 1 recolour is a **local colour mapping** with no AI job (`mvp-01-single-image-production.md:57`): three red tones map to three blue tones, the cork shares tones and gets selected too, and the user adjusts the mapping. A prose prompt presents it as an AI instruction. | Show the mapping itself: three red swatches, three blue swatches, the cork caught and then released. Copy: "Map three reds to three blues. The cork stays. No AI job." (Signature B below.) |
| Parallel agent jobs (row 9) | Reuses the 4 jobs in `live-run-data.ts` | One of those jobs is "a blue potion with the same cork", which turns the local recolour into an AI agent job. That contradicts row 5 and the PRD. | Replace the potion job with a real AI job, such as a new item from a prompt. Add the PRD's real beat: one branch fails and only that branch reruns (`mvp-01-single-image-production.md:55`). |
| Alpha cleanup (row 7) | New dirty/clean pair from Sol imagegen, pixelreveal and Physics2D | An image model drawing both "dirty" and "clean" stages the result. Every current PNG has **0 semi-transparent pixels** (measured), and `clean-sweep-field.ts` `buildDirtySprite` synthesises the halo. MVP 1 has a transparency threshold that re-applies from the pre-cutoff source with no new job (`mvp-01-single-image-production.md:56`, `decisions.md:32`). | Use a real pre-cutoff source from the app's pipeline and the app's cleaned output. Make the proof a **threshold slider**: the bowstring disappears as the threshold rises and returns when it falls. Copy: "Re-applied from the source. No new AI job." Retro Diffusion's Pixel Fixer is the strongest competitor proof (12 §3 #14), and this beats it on honesty. |
| True size (06) | 96→32 computed in the browser with `downscaleMajority` in `toy-box-lens.tsx` | This is a landing-side imitation, not the app's file. The "real file" rule needs a PNG exported by the app. Separately, v2 bans "64×64" as invented, but MVP 1 defines a real 64×64 integer export where each pixel becomes a 2×2 block (`mvp-01-single-image-production.md:67,69`). Only the 96→64→32 *intermediate* was invented. | Ship app-exported 32×32 and 64×64 PNGs per archer. Show 32 → 64 as the real 2× export. |
| HD (06) | `-hd.png` revealed beside the 32×32 inside the scrubbed mask | HD is a separate art type, and local resampling adds no detail (`mvp-01-single-image-production.md:59,73`). Revealing it out of the 32×32 in one scrub reads as "the sprite became this". | Give HD its own unpinned panel after the pin, labelled "HD art type · 1024×1024", plus "same prompt" only if the provenance is verified. |
| PNG export (row 10) | "Download sample PNG" | The row doesn't name which file. | Use the selected archer's app-exported 32×32 PNG (and 64×64). Read the dimensions and alpha from the file, never from a constant. |

### Remaining constraint violations

- **The palette rule rejects the core art.** v2 line 22 checks the pixels of every displayed asset. Measured: each archer is roughly 50–55% warm hues (`HERO_PROMPT` says "red cloak"), Pocket is about 45% violet, the red potion is 53% red, and `-fire` adds flame orange. Applied literally, the rule removes the hero archers and the recolour source. **Rescope it:** the palette governs page chrome, effects, backgrounds and UI. Product art is the subject and is exempt, but the gallery stays curated.
- **The existing lens is a banned pattern.** `toy-box-lens.tsx` `loupeAt` places the magnifier beside the cursor and marks lost pixels in magenta `[228, 92, 214]`. v2 says to reuse "the existing lens logic". State that only the sampling is reused: the fixed inspection window replaces the placement, and lost pixels are marked in pale or mint.
- **Mint is overloaded.** Target corners, the lateral indicator, focus and the Pixel Trail are all mint. If the trail is mint everywhere the pointer goes, mint no longer means "selected". See section 4.
- **Lateral indicator.** "A small indicator at the side" must not become a vertical rail line, which is a one-sided stripe. Use dots and text only.
- **Text effects stack up.** ScrambleText labels, the glyph cloud and rewrite-diff all play within about two viewports, and three text tricks back to back read as template.
- **Assistive text is unspecified.** No row says what assistive technology reads for scrambled labels. Expose the final text through `aria-label` or visually hidden text from frame 0.

## 2. Is v2 too conservative? Yes.

v2 also discards participatory mechanics the current build already has: hold-to-burn in `edit-hold.tsx` and sweep-to-clean in `clean-sweep.tsx`. It replaces them with watch-once reveals. The previous review fixed truth and pins but never asked where the page *peaks*. An Awwwards page needs two or three moments a visitor would screen-record. v2 has none after the hero.

**Missing baseline:** v2 has no heading system. Use one SplitText line-mask reveal on every H2, adapted from 15 #3 text-masking with stepped easing. It is cheap, consistent and an active GSAP use, and 13 already proposed it.

### Three signature moments

**A. "All the way down": the one pin, rebuilt.** Replace the image-mask-on-scroll wipe.

1. The selected archer's real 32×32 sits inline in a sentence at 1:1: "This is 32 pixels." This is the "actual-size comma" from 12 §7 #21.
2. Pin and scrub step the scale through integer factors only: 1, 2, 3, 4, 6, 8, 12, 16×. Use Canvas 2D `drawImage` with smoothing off and no tweening between steps.
3. A pixel grid fades in from 6×. At 16×, the crosshair reads 0–31 under the pointer or keyboard focus.
4. A **split-flap** label (owner-liked, returned) flips `32×32 · 1:1` → `64×64 · 2× export`. The real 64 file then shows its 2×2 blocks.
5. The pin releases, and the HD panel follows unpinned.

This proves true size the way only pixel art can, with no WebGL.

**B. "Map the reds": the recolour as a drag.** Use Draggable with snapping (15 #15, without inertia).

1. Drag a blue swatch onto a red swatch. The liquid repaints tone by tone with a 4×4 ordered-dither step of about 480 ms (12 §4 #5), cell by cell.
2. Cork pixels that share the tone flash as "also selected", which is true to the PRD. Tap the cork tone to unmap it, and the cork snaps back.
3. Keyboard path: arrow keys to choose a swatch, Enter to map.

This replaces refine-frame and the wipe, and it is the page's main participatory moment.

**C. "Your archer rides the page": continuity.** The lateral indicator's current marker *is* the picked archer at true 32×32.

1. On entering each chapter, a GSAP Flip hands the sprite from the indicator into the chapter's stage, in place with no modal, and back out on leave. This applies 15 #11 motionpath-waypoints as Flip handoffs.
2. Before the CTA, the sprite lands beside the orange "Download for macOS" button.

The hero stays untouched because the ride starts after the hero exit. It turns "the selected archer carries the story" from a data fact into something the visitor watches.

### Other returns and placements

- **Return:** split-flap-text in Signature A, the Contact Sheet marks in row 2, and text-masking (15 #3) on headings.
- **Keep out despite owner interest:** pixel-art-night (a night *city* breaks the lake motif and adds a second scene), Drizzle rain, Flair Cannon (its burst lands on a navigating click), card-swap and flip-carousel (they hide candidates), and the directional marquee (filler).
- **Also keep the threshold slider** in alpha (section 1). It is not a signature, but it is the best proof on the page.

## 3. Performance and accessibility budget

- **One desktop pin is right.** It is now spent on the right thing (Signature A).
- **"Everything else plays once" is too strict.** The NN/g objection is to scroll hijacking and pinning, not to scroll-linked scrub. Allow unpinned `scrub` for the indicator progress and heading reveals. Zero pins on mobile and reduced motion stays.
- **At most one WebGL context is right, and zero is achievable.** The hero-exit dither looks native at low resolution: render about 240×135 cells in Canvas 2D and upscale with `image-rendering: pixelated`. Delete `live-run-refine.ts` (WebGL2 per fog canvas) and `toy-box-morph-gl.ts`. Without the deletion, the cap is fiction.
- **Missing byte budget.** Each archer HD PNG is 1.77–1.89 MB, the field HD PNGs are 2.0–2.15 MB, and `scene.png` is 470 KB.
  - Load only the selected archer's HD, on approach.
  - Display AVIF or WebP and keep the PNG for download only.
  - Targets: LCP ≤ 2.5 s, CLS 0, INP < 200 ms.
  - One shared GSAP ticker, with canvases sleeping offscreen.
- **Fixed layers.** The header, indicator, trail and sticky footer are four fixed layers. Check WCAG 2.4.11 so focused elements are never hidden under the header or footer.
- **Accessibility gaps:**
  - A pause control for loops longer than 5 s (WCAG 2.2.2): lattice, dithered-logo and snake idle.
  - Keyboard equivalents for every Draggable: swatches, threshold slider, comparison divider and grid.
  - A reduced-motion path that shows final states, not first frames.

## 4. Pixel Trail v2 settings

The cell-unit correction, fading to transparent, Click Burst off and the 300–400 ms max age are right. Change four things:

1. **Colour.** Use pale `#CDD6D1` stepping through about 0.45, 0.3, 0.15 and 0 opacity, not mint. Mint marks selection.
2. **Cell size and grid.** Derive the cell from the page's art-pixel scale: an integer multiple of the sprite display scale, not a fixed 8 px. Anchor cells to a document-space grid so they line up with the art, and clear the trail on scroll, because a viewport-fixed trail smears while scrolling. Compute the gap in device pixels.
3. **Where it turns off.** Also disable it over *every* art stage or canvas, not only comparison and drag areas. Otherwise it paints over the pixels the visitor is asked to inspect.
4. **Cost.** Cap new cells per frame (about 24) and stop the loop when idle.

## 5. OriginKit list and new assets

OriginKit is paid, behind credits or a subscription (14:17, 14:39). Many of its components are WebGL or three.js, which is excluded. Fetch less:

| Component | Decision | Reason |
| --- | --- | --- |
| `snake-404` | Fetch | Owner-liked and self-contained. |
| `draggable-grid` | Fetch only if it has no extra dependency | GSAP Draggable plus snap is about 100 lines to write. |
| `morphing-glyph-cloud` | Drop | Text-effect stacking, and paid. |
| `pixelreveal` | Drop | The threshold slider replaces it, and a checkerboard reveal is a few lines of Canvas 2D. |
| `footer-02` | Drop | `finale-stones.tsx` already exists, so the stones are "Var", not "CLI". |

**Missing new assets** (the v2 list has only two, and one of them should go):

1. App-exported **32×32 and 64×64** PNGs for all four archers. They feed row 2, the pin and the PNG download. Include one candidate that loses a detail at 32×32.
2. A real **pre-cutoff alpha source** and the app's cleaned output, from the app's pipeline and not imagegen. Ship the pre-cutoff RGBA so the threshold runs live, which is the same local operation the app performs.
3. The **potion mapping record**: three red → three blue tone pairs taken from the existing PNGs (they differ only in rows 26–42), plus confirmation that blue came from the mapping.
4. A **fourth AI job output** to replace the potion job in the live run.
5. **HD provenance**, plus AVIF or WebP display derivatives.
6. An **OG/social image and favicon**. No plan mentions them, and an Awwwards submission needs them.
7. **Drop** the 16–20 variant set.

## Verdict

1. **Keep** boot loader and Four Shadows unchanged. They are approved and already prove prompt → 4 candidates → pick.
2. **Swap** row 2 from a second pick to "Pick at 32×32" with Contact Sheet marks. The hero already does the pick, and the 32×32 comparison is MVP 1's real differentiator.
3. **Remove** row 3 (1 prompt → 20 variants) and its new assets. Twenty results from one request is not an MVP 1 feature.
4. **Swap** row 5's prose instruction and refine-frame for a draggable swatch mapping with the cork released (Signature B). MVP 1 recolour is local tone mapping with no AI job.
5. **Swap** row 9's potion job for a real AI job and add one fail-and-retry branch. Recolour is not an agent job, and the PRD's partial retry is the honest parallel story.
6. **Swap** row 7's pixelreveal and Physics2D for a threshold slider on a real pre-cutoff source and app output. It proves cleanup interactively and drops synthetic halos.
7. **Swap** the pin's image-mask-on-scroll for an integer-step zoom from 1:1 to 16× with crosshair and split-flap 32→64 (Signature A). The only pin should carry the strongest product proof.
8. **Swap** HD from inside the pin to its own unpinned "HD art type" panel. This avoids implying the sprite became the illustration.
9. **Add** "your archer rides the page": the indicator marker is the 32×32 sprite, handed off with Flip (Signature C). It gives the page a through-line.
10. **Add** one SplitText line-mask heading system for all H2s. v2 has no typographic motion language.
11. **Swap** the palette rule's scope to page chrome, effects and UI, and exempt product art. As written it rejects the red-cloaked archers and the red potion.
12. **Swap** the reuse of `toy-box-lens.tsx` to its sampling only. Its loupe sits beside the cursor and marks lost pixels in magenta.
13. **Remove** morphing-glyph-cloud. It stacks a third text effect onto Scramble labels and rewrite-diff, and it costs paid credits.
14. **Swap** the Pixel Trail from a mint tail to pale steps, an art-scale document grid, off over art stages and cleared on scroll. Mint must keep meaning "selected".
15. **Keep** one desktop pin and at most one WebGL context, and target zero with a Canvas 2D hero-exit dither. Allow unpinned scrub elsewhere so the page isn't all entry-only.
16. **Add** a byte budget, with lazy HD for the selected archer only and AVIF or WebP for display. Four HD PNGs at about 1.8 MB each are the page's real performance risk.
17. **Remove** pixelreveal and footer-02 from the OriginKit fetch list, keep snake-404, and make draggable-grid conditional. Paid code should buy only what Canvas 2D and GSAP can't do cheaply.
18. **Add** these assets: app-exported 32×32 and 64×64 PNGs per archer, the real alpha pair, the potion mapping record, a fourth job output and the OG image. The current list misses everything the truth rule depends on.
19. **Keep** dither-upload pose, rewrite-diff, DrawSVG fanout with lattice, draggable asset grid, vertical tabs, the press and ripple CTA with a light magnet, Sticky Footer and snake-404. They are sound and within the constraints.
