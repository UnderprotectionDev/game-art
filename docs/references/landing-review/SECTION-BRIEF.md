# Landing v4 · section build brief (shared by all section builders)

Repo root: `/Users/underprotection/worktrees/t3/game-art-craft/t3-6958cefd-e6e6379007c13a77`. Landing code: `apps/web/src/features/product/`.

## Read first
- `docs/references/landing/16-secim.md` — the spec (Turkish). Your rows in "Bölüm bölüm seçim (v4)", the rules table, "Üç imza anı", and "Ücretli bileşenler" (paid references we recreate from scratch; notes and screenshots in `docs/references/landing-review/paid-recreate.md`).
- `docs/prd/1-mvp.md` lines 50–80 — the real MVP 1 behaviour each section must show truthfully.
- Reference implementation to match in quality and structure: `ui/views/sections/pick-at-size.tsx` + `pick-at-size.css` (section shell, mono label + ScrambleText, SplitText line-mask heading, Canvas 2D pixel work, ScrollTrigger once, reduced-motion path, native form controls).
- Helpers: `lib/gsap.ts` (all GSAP plugins registered; import from there), `lib/pixel-ops.ts` (loadImageData, paint, downscaleMajority, changedPixels, pixelateBlocks, ditherMix, paletteOf, thinPixels…), `landing-content.ts` (ARCHER_STYLES, archerArt(key, "base"|"aim"|"fire"|"hd"), LANDING_ART).
- Palette tokens live on `.gac-landing` in `ui/landing.css`: `--night-0..3`, `--coal-0/1`, `--pale`, `--muted`, `--mint`, `--reed`. Fonts: `var(--font-sans)` (Mitr), `var(--font-mono)` (Atkinson Hyperlegible Mono).

## Assets
- `apps/web/public/landing/`: `archer-{moss,pocket,ink,briar}.png` (96×96), `-aim.png`, `-hd.png` (1024, ~1.8 MB each), `potion-red.png` / `potion-blue.png` (48×48).
- `apps/web/public/landing/v3/`: `archer-<key>-edit.png` ("Give the archer a blue hood", same alpha), `archer-moss-raw.png` (+ `.json`: un-cleaned source on #163D57 with a 2 px halo).
- `apps/web/public/landing/field/`: 20 assets + `manifest.json` (ignore `_sheet.png`).
- Need a new asset? Say so in your report; don't invent one.

## Hard rules
- English copy. Never the words "Codex" or "MMORPG". No story/narrative framing: each section = feature name (mono label `NN / Name`), one big Mitr heading, one short mono line saying what it does, then the live proof. Label demos "Interactive example" when the output is simulated.
- Section heading sizes like pick-at-size (clamp ~40–96 px). Full-viewport sections, no card grids, no outer boxed cards, no tilted cards, no one-sided accent stripes, no keycaps, no fake app windows/screenshots, no cursor-side floating preview, no modal.
- Colours: page chrome/effects only from the tokens; orange only on action buttons; mint = selected/active state; no glow blobs or random coloured orbs. Product art keeps its own colours.
- Pixel crispness: `image-rendering: pixelated`, integer scales only, `steps()` eases for pixel changes, nearest-neighbour everything.
- Motion: GSAP only (no new dependencies, no three/ogl/motion). Only ONE pinned section on the page (06 True size). Others: ScrollTrigger `once` entrances or scroll-linked without pin, plus user interaction. Every section must work with `prefers-reduced-motion: reduce` (show finished state, controls still work) and without hover (touch).
- Accessibility: native controls (button, input range, radio) with labels; keyboard operable; visible focus (mint outline).
- Performance: Canvas 2D (no WebGL), no rAF loops when idle or offscreen, lazy-decode HD only near entry.
- Code: React 19 function components, one `<name>.tsx` + `<name>.css` per section (import the css in the tsx), logic split into small helpers if needed (oxlint enforces complexity ≤ 20, no bitwise ops, `require-unicode-regexp`, no nested ternaries, consistent-return, promise-function-async). Keep the exported component name and props `({ archer }: { archer: ArcherKey })` of the stub you replace.
- Only touch YOUR files (the stubs named in your task + new helper files prefixed with your section name). Do NOT edit `index.tsx`, `landing-page.tsx`, `hero.tsx`, `boot-loader.tsx`, `landing.css`, other sections, or `lib/*` (if you need a new pixel helper, put it in your own `<section>-ops.ts`).
- Do not commit. Format only with `bun run format` from the repo root.

## Verify (all must pass; report the output)
1. `bun run format` (repo root)
2. `bunx oxlint --type-aware -c oxlint.config.mjs apps/web` → no errors
3. `cd apps/web && bunx tsc --noEmit && bunx vite build` → exit 0, prerenders `/` and `/downloads`
4. Visual: `cd apps/web && bunx vite preview --port <unique port> --host 127.0.0.1`, then a Playwright script (Chromium is installed in the repo's node_modules; put the script inside `apps/web` temporarily and delete it after) that sets `sessionStorage.setItem("gac-booted","1")` in an init script, loads `/`, scrolls each of your sections into view, waits for the animation, and screenshots at 1440×900 and 390×844 (plus a mid-animation frame and one after an interaction). Look at the screenshots yourself and fix what looks wrong. Report console errors (must be none). Kill your preview server after.
5. Save final screenshots to `docs/references/landing-review/shots/v4/<section>/`.

A "done" without passing checks and screenshots counts as failed.
