# PNG export

Spec: `docs/specs/mvp-01-single-image-production/18-png-export/`. Journey: `journeys/png-export.verify.ts`.

## Sub-features

- Export one approved Revision to a PNG file chosen in a native save dialog.
- Read-back: the written file is decoded from disk and checked for size, alpha, pixel grid, palette and aspect.
- Replace prompt when the target file exists; cancelling keeps the old file.
- Export receipts per Asset, each bound to the Revision it came from.

## How to get to it (user POV)

Library → **All assets** → select the Asset → in **Selected result**, the Revision article → **Export PNG…** → the **PNG export** region → **Export PNG** → choose a file.

## Driving it with Playwright (verify-gameartcraft)

- Precondition in the journey: a project, a saved palette, an imported PNG gridded to 32 × 32 with that palette, approved as "Knight 32".
- `s.saveTo(output)` before pressing **Export PNG**; `saveTo(output, 0)` answers the replace prompt with cancel.
- `s.saveFromDefault(lastUsedFolder, picks)` behaves like the macOS panel: it opens in the folder of an absolute default path, else in `lastUsedFolder`, and saves the proposed name. `s.dialogLog()` returns the folders it opened in and the message boxes shown. The journey that makes the project folder the last-used folder sets `app.setPath("desktop", …)` to a scratch folder first.
- Proof on screen: heading **Decoded from disk**, text `32 × 32 px · decoded`, and the **Verified written PNG** table rows passing.
- Proof on disk: the file exists only after export, starts with the PNG signature, and its IHDR says 32 × 32 (`pngSize`). The journey copies it into the evidence folder as `knight-32.png`.

## Gotchas

- The Library Export PNG button label ends with an ellipsis (`Export PNG…`); the Revision number is shown in the R-chip and on the export screen.
- The export is validated against the project's palette files. Editing `assets/<id>/result.generation.json` by hand makes validation fail on purpose (the e2e test does this); a journey must not.
- Exported files live outside the project folder by design. The Save panel opens in the last export's folder, then Desktop, then Pictures. A file chosen inside the project shows a message naming the project folder and reopens the panel; the export record lists only writes made from GameArtCraft, the folder is not watched.

Check the export receipt against the saved Revision, PNG dimensions and destination path, including a subsequent export to the same path.

Set `GAC_VERIFY_ALPHA_PNG` to the archived 32 × 32 Forest Knight R2. The approval and decoded receipt report that no pixels are fully opaque. Verify all exported alpha values against the imported image and use the light and dark backgrounds to inspect the result.
