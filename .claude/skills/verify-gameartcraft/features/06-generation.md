# AI Candidate Generation

Spec [06-generation](../../../../docs/specs/mvp-01-single-image-production/06-generation/spec.md) · Journey [generation.verify.ts](../journeys/generation.verify.ts)

## Sub-features

- Text prompt, pixel art Target Size and Candidate count.
- A Source and versioned Generation Record for each Candidate.

## How to get to it (user POV)

Open **Generate** in a writable project. Fill **Prompt**, choose **32** under **Target Size**, set **Candidate count (1–4)** to four and choose **Generate 4 candidates**. Open the corresponding **Jobs** row and look for **4/4 done**.

## Driving it with Playwright (verify-gameartcraft)

Use `launchApp({ codex: "fake" })`. Check four separate turns and four `assets/<id>/source.png` files with adjacent `source.generation.json` files. Assert the Source bytes and SHA-256. Check that `generation.sentSettings.prompt` records the selected logical dimensions and asks for a clear silhouette, a limited palette, and large, uniformly sized square pixels. Check the requested size, count and turn identifiers.

## Gotchas

Target Size describes the local output. The fake provider returns its fixture at the fixture's original dimensions.

Focus Describe it before typing. Check the empty field has no premature error, the counter uses 8192 and the text stays clear of the counter.

The Art Direction journey opens **Approved Revision Reference (optional)** at 1440 and 774 px. It checks the selected thumbnail, name, size and **What’s sent**, then resolves a profile reference conflict.

Check **Draft request** before sending. After changing the inputs, the Stage labels the earlier result **Previous job**. A new AI edit opens with its own change prompt.
