# Offline Local Work

Spec folder `docs/specs/mvp-01-single-image-production/21-offline-local-work/` · Journeys `journeys/offline.verify.ts` and [MVP 1 workflow](../journeys/mvp.verify.ts)

The MVP workflow starts with four fake-provider Candidates and continues offline in the same project. Track packaged acceptance and the in-game check separately in [21.03](../../../../docs/specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md).

## Sub-features

- Open and search an existing Library offline while Generate and AI Edit explain the connection requirement. The stage header shows the reason with an **Open AI Connection** button; the footer reads "Offline. Draft kept."
- Import a PNG, apply local pixel tools, approve and export a 64 × 64 PNG.
- Recover the Asset and Original Source after reopening with an empty Jobs list.

## How to get to it (user POV)

Use **Open project…** and **Search assets**. From **Import PNG**, choose **Import and edit**. Apply **Cutout**, **Alpha**, **Grid** and **Scale**. Approve the sprite, then reopen it with **Edit locally** to use **Variant** and **Eraser**. Approve the final Candidate and use **Export PNG…** in **All assets**.

## Driving it with Playwright (verify-gameartcraft)

Use the default offline session and copy in the populated-project fixture. Pick an external PNG and check that `assets/<source-folder>/source.png` and `source.generation.json` preserve the original bytes and hash. Use `saveTo()`, then open the export at 1:1 inside the app and compare its decoded RGBA pixels. Reopen the project and inspect the approved Asset, Source and Jobs.

## Gotchas

The harness emulates offline mode for Electron and supplies a failing local CLI. It leaves the host network alone. Keep the verified export in the evidence folder before the scratch directory is deleted.
