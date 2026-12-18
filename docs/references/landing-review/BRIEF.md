# Visual review brief: UI libraries for the GameArtCraft landing page

## Product
GameArtCraft is a macOS desktop app that generates and edits game pixel art with AI:
- prompt → 4 candidates → pick
- edit with words
- new pose from a reference
- recolour with locked parts (e.g. keep the cork)
- alpha cleanup
- true-size check (1:1, 32×32)
- HD illustration
- PNG export
- several AI agent jobs running in parallel

The landing page is a download page ("Download for macOS"). It is built with React 19, GSAP 3 (all plugins) and Canvas/WebGL. The UI is dark charcoal (#141414/#191919/#232323). The art uses a night-lake teal-navy palette (#0B1E28/#0C2C3E/#163D57, pale #CDD6D1), and orange appears only on action buttons. Fonts are Mitr and Atkinson Hyperlegible Mono. Assets are rich MMORPG-style pixel art: knights, mages, items and HD illustrations.

## What the owner wants
The owner says earlier reviews never really looked. Study every site down to the finest detail:
- **Every** component, block, section, page and template, including every variant. Tailark, for example, has block categories (Hero Section, Features, Bento, Code Demo, How It Works, Integrations, Stats, Testimonials, Call To Action, Footer, Pricing, Comparator, FAQs, Team, Contact…), each with several variants and themes (e.g. https://tailark.com/blocks/quartz/hero-section). Open every one.
- Free **and** paid/Pro items. Paid demos are usually viewable, and we will recreate similar ones later, so list the good paid ones too.

## Method
1. Enumerate the full list of components, blocks, pages and templates (sidebar, sitemap.xml, registry JSON or GitHub). Skip nothing.
2. Render each one with Playwright in Chromium. Use the playwright package in `/Users/underprotection/worktrees/t3/game-art-craft/t3-6958cefd-e6e6379007c13a77/node_modules` via a small Node script, and work in batches.
   - Wait for the animation, then take a screenshot.
   - For hover-, scroll- or drag-driven demos, interact and take a second shot.
3. Make labelled contact sheets of about 12 shots each. LOOK at them yourself with the Read tool before judging. Never judge from text alone.
4. Judge visually. Pick an item only if it is striking and original, and could serve a GameArtCraft section with pixel-art content in the night palette. Good fits:
   - headline/kinetic typography
   - hero ideas
   - galleries and drag/explore canvases
   - feature lists with hover previews
   - agent/job flow visualisations
   - before/after comparisons
   - pixel, dither or canvas effects
   - CTA and footer ideas
   - scroll storytelling
5. Reject generic SaaS filler. Still note when a block's layout or composition is good even if its content is generic. Example: a Tailark hero with a tabbed product preview could become tabs of pixel-art scenes.

## Output (durable: the machine may restart at any time)
- **Report file:** write your report into THIS folder, `/Users/underprotection/worktrees/t3/game-art-craft/t3-6958cefd-e6e6379007c13a77/docs/references/landing-review/`, under the file name given in your task.
  - Create it within your first few minutes and append after EVERY site, so partial work survives.
  - Give each site its own section:
    - **Covered:** a compact list of every item seen, with URL and free/paid.
    - **Liked:** for each item, its URL, free/paid, what you see (one line), and which GameArtCraft section or feature it could serve and how.
    - **Notes:** licence and code availability, if known.
- **Screenshots and sheets:** put them in `/Users/underprotection/worktrees/t3/game-art-craft/t3-6958cefd-e6e6379007c13a77/docs/references/landing-review/shots/<site>/`. They are temporary and won't be committed.
- Do not edit any other repo files.
- Reply with a short Liked summary: links plus one line each.
