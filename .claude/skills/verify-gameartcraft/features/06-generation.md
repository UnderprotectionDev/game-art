# AI Candidate Generation

Spec [06-generation](../../../../docs/specs/mvp-01-single-image-production/06-generation/spec.md) · Journey [generation.verify.ts](../journeys/generation.verify.ts)

## Sub-features

- Open **What's sent** by its visible name. Check the request count and distinguish the images sent to Codex from work done on this device.

- Text prompt, pixel art Target Size and Candidate count.
- A Source and versioned Generation Record for each Candidate.
- **Reuse request** in a finished job fills the draft with its prompt, reference, settings, art direction and count. It sends nothing.

- With references, the places on the stage show the drawn candidates when they arrive, with **N of N ready** and **Review candidates**. Generate then sends more of the same and is no longer the main button.
- **Image**, **Animation**, **UI kit** and **Effect** stay on top while a direction request is open, so they always lead back to normal generation. When all candidates are decided, the stage says so and offers **View job**.
- When the project has a Style Profile that is off, the summary above the button offers **Use <profile>**.

## How to get to it (user POV)

Open **Generate** in a writable project. Fill **Prompt**, choose **32** under **Target Size**, set **Candidate count (1–4)** to four and choose **Generate 4 candidates**. Open the corresponding **Jobs** row and look for **4 to review**.

## Driving it with Playwright (verify-gameartcraft)

Use `launchApp({ codex: "fake" })`. Check four separate turns and four `assets/<id>/source.png` files with adjacent `source.generation.json` files. Assert the Source bytes and SHA-256. Check that `generation.sentSettings.prompt` records the selected logical dimensions and asks for a clear silhouette, a limited palette, and large, uniformly sized square pixels. Check the requested size, count and turn identifiers.

## Gotchas

Target Size describes the local output. The fake provider returns its fixture at the fixture's original dimensions.

Focus Describe it before typing. Check the empty field has no premature error, the counter uses 8192 and the text stays clear of the counter.

The Art Direction journey opens **Approved Revision Reference (optional)** at 1440 and 774 px. It checks the selected thumbnail, name, size and **What’s sent**, then resolves a profile reference conflict.

**Ctrl+Enter** (**⌘↵** on macOS) in any field sends the request in all four forms and in **New tileset**. While a description or name is missing, it moves to the first empty field instead.

Check **Draft request** before sending. It names the kind of result, art type, Target Size, background and reference; the request count is the line below it. When the one reference has another size, **Use 48 × 64** takes that size; nothing changes before that. While something is missing, the hint under Generate names it, for example **Write a prompt to turn on Generate.** After changing the inputs, the Stage labels the earlier result **Previous job**. A new AI edit opens with its own change prompt.

[library-care.verify.ts](../journeys/library-care.verify.ts) reopens a project, writes an unsent draft and uses **Reuse request** from the job. A replaced draft offers **Undo** for eight seconds.

While the first connection check runs, the hint under Generate says **Checking Codex… Draft kept.** and no alert shows.
