# Library and Generation History

Spec folder `docs/specs/mvp-01-single-image-production/17-library/` · Journey `journeys/library.verify.ts`, `journeys/library-care.verify.ts`

## Sub-features

- Browse pending Candidates and approved Assets after reopening.
- Search by Asset name and filter by a saved tag.
- Sort every view by **Newest**, **Name** or **Size**.
- Rename an Asset from the pencil next to its name or from the tile menu. All its Revisions show the new name.
- Right-click a tile for its actions. The tile is selected first.
- Browse Candidates that were set aside under **Set aside**; the view is listed only while it holds something.
- Open a shelf through **All N** when it has hidden Assets, or through the shelf breadcrumb in Asset detail. Use the **Library** breadcrumb to return.
- Read the approved Asset's prompt, settings and preserved Source.
- Keep a Record open while its AI turn ends. **Turn** changes from Unknown to the final status without reopening it.
- Open the selected Candidate or Asset by mouse and keyboard at 1280 and 1440 px, then return to its card.

## How to get to it (user POV)

In **Library**, switch between **Candidates** and **All assets**. Select a card and use the inspector's **Open Asset** (**Open** for a Candidate), press Enter on the card, or double-click it. Escape or the active **Library** tab returns to the selected card. Below 1151 px the inspector folds into the **Open Asset** bar above the shelves. In the Asset detail, use **Edit tags**. After reopening, use **Search assets** and select the tag under **Shelves**. Open the Asset's **Record** tab, select **Show full prompt** and expand **Original Source · preserved**.

## Driving it with Playwright (verify-gameartcraft)

Start with the populated-project fixture and fake Codex. Generate a knight, apply the 32 × 32 grid and approve it. Save the **Characters** tag. Open the **Characters** breadcrumb and verify that the group heading has focus. Return to **Library** and check that the selected result shows **AI generation** after target-size preparation. Close and reopen the project. Verify that `assets/revision-<id>/result.png`, its `result.generation.json` and the Source referenced in the Record match their stored hashes and remain byte-identical through reopen.

For the turn status, start with an empty project and `plan(1, "hold")`. Open the Candidate's Record while the turn runs, check **Turn** Unknown, then call `release(1)` and check **Turn** Completed on the same Record.

A rename writes `asset-names/<asset-id>.json`; the Generation Record keeps the name the Asset was approved with. Setting a Candidate aside selects its neighbour, so a row can be sorted out with one repeated action.

## Gotchas

Use the Asset name to search the Library. The short code on a tile, such as `C-B019` or `A-5A1A`, finds that result too. Use **Show full prompt** after opening the Record.

Open a tile with Enter. Check the full image in Fit, press 1 for actual pixels, scroll to zoom, drag or use arrows to pan and press 0 to fit. Return with the Library arrow and verify the selected tile is visible and focused. Compare Your description and Sent instructions in Record.

In **Candidates**, use **Prepare target size** to open Grid on a pixel-art Candidate that still needs its Target Size. The inspector says to apply that size first. The selected result shows the saved image dimensions.

Select an import with a saved derivative to see **Approved from this Source** and open its approved Revision. Jobs shows each approved result sharing a Slot’s Source.
