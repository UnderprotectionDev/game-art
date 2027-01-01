# PNG export

Spec: `docs/specs/mvp-01-single-image-production/18-png-export/`. Journey: `journeys/png-export.verify.ts`.

## Sub-features

- Quick export: **Export PNG…** opens the native save dialog, writes and verifies the file, then shows a notification with **Show in Finder** and **View receipt**. Cancelling the dialog changes nothing.
- **Export again to <file>** rewrites the selected Revision's latest file while no later export replaced it.
- The **PNG export** page reviews the prepared result, shows receipts, and takes over when a quick export fails.
- Read-back: the written file is decoded from disk and checked for size, alpha, pixel grid, palette and aspect.
- Replace prompt when the target file exists; cancelling keeps the old file.
- **Export receipts** lists deliveries per Asset, each bound to its approved Revision. Open it from Asset detail, or from the Library inspector when receipt issues are present. Tied writes to the same path or for the same Asset show **Order unknown**.
- The **Export receipt issues** notice names unreadable records and destinations whose pending writes could not be confirmed. Unreadable records stay unchanged. A waiting write is checked again on the next history load.

## How to get to it (user POV)

Quick path: Library → **All assets** → select the Asset → in **Selected result**, the Revision article → **Export PNG…** → choose a file → notification. The Asset detail header and the approval success dialog start the same path. From the approval success dialog the export stays where you are: Jobs stays open, and an open Library draft is kept.

Full page: **Review export** in the same article or in the Asset detail's **Exports** section → the **PNG export** region → **Export PNG** → choose a file.

## Driving it with Playwright (verify-gameartcraft)

- Precondition in the journey: a project, a saved palette, an imported PNG gridded to 32 × 32 with that palette, approved as "Knight 32".
- `s.saveTo(output)` before pressing **Export PNG…** (quick path) or **Export PNG** (page); `saveTo(output, 0)` answers the replace prompt with cancel.
- `s.saveFromDefault(lastUsedFolder, picks)` behaves like the macOS panel: it opens in the folder of an absolute default path, else in `lastUsedFolder`, and saves the proposed name. `s.dialogLog()` returns the folders it opened in and the message boxes shown. The journey that makes the project folder the last-used folder sets `app.setPath("desktop", …)` to a scratch folder first.
- Proof of the quick path: the **Notifications** region shows `Exported E-…` and `knight-32.png · 32 × 32 px · verified`, the **PNG export** region stays hidden, and the file is on disk. The journey replaces `shell.showItemInFolder` so no Finder window opens.
- A failed quick export: save into a folder with mode `0o500`; the page opens with **Export failed** and the retry note, and no file exists.
- Before writing, the page has no table, only the header **Will verify written PNG**, and **Preparation** reads `Grid 32×32 from … source`.
- Proof on the receipt: heading **Decoded from disk**, text `32 × 32 px · decoded`, and the **Verified written PNG** table rows passing.
- Receipt recovery journey: empty a receipt JSON after the first export. **Export receipts** names that file, a second export writes identical PNG bytes, and the damaged file stays empty. Move the second receipt to its `.deferred` name and take reading rights on the destination folder away: mode `0o000`, or an `icacls` deny on Windows (`denyFolder` in `harness.ts`). Open **Export receipts** again to see the waiting destination. Restore permissions and reopen history to see the completed receipt. On Windows the receipt goes on waiting, because no file identity is recorded that could prove the delivery. The journey captures both states and restores permissions during cleanup.
- Interrupted work journey: with the project closed, plant a staging folder, an export trace with its partial `.gac-export-<id>.tmp`, and similarly named user files. Opening the project removes the staging folder. Selecting the Asset loads the export history, which removes the export temp and its trace. The user files keep their bytes.
- Proof on disk: the file exists only after export, starts with the PNG signature, and its IHDR says 32 × 32 (`pngSize`). The journey copies it into the evidence folder as `knight-32.png`.

## Gotchas

- `Export PNG…` with an ellipsis writes straight from the save dialog; `Export PNG` on the page does the same from the review. The Revision number is shown in the R-chip and on the export screen.
- A notification stays for about 10 seconds. A second export adds another one, so match its `E-…` id.
- The export is validated against the project's palette files. Editing `assets/<id>/result.generation.json` by hand makes validation fail on purpose (the e2e test does this); a journey must not.
- Exported files live outside the project folder by design. The Save panel opens in the last export's folder, then Desktop, then Pictures. A file chosen inside the project shows a message naming the project folder and reopens the panel; the export record lists only writes made from GameArtCraft, the folder is not watched.

Check the export receipt against the saved Revision, PNG dimensions and destination path, including a subsequent export to the same path.

The default check uses the approved 32 × 32 Knight fixture with 499 visible pixels and alpha levels 1 through 254. Set `GAC_VERIFY_ALPHA_PNG` to run the archived Forest Knight R2 with 496 partial-alpha pixels instead. The approval and decoded receipt report that no pixels are fully opaque. Verify all exported alpha values against the imported image and use the light and dark backgrounds to inspect the result.
