# Library and Generation History

Spec folder `docs/specs/mvp-01-single-image-production/17-library/` · Journeys `journeys/library.verify.ts`, `journeys/library-care.verify.ts`, [damaged records and search scopes](../journeys/damaged-records.verify.ts), [window sizes and overflow](../journeys/viewport-overflow.verify.ts)

## Sub-features

- Browse pending Candidates and approved Assets after reopening.
- Clear an unsuccessful search with the keyboard. The search field should regain focus, ready for another query.
- See one card for a chain of local edits, titled with its source and last step (`fern · 64×64 grid`). **Earlier steps** opens the results it was made from. AI Candidates never fold.
- See every import under **Imported PNGs** with **Not used yet**, **Newest: 64×64 grid** or **Used in …**. An import with results opens the newest one and keeps **Edit original** as its second action. A result whose file is damaged offers **Edit original** too, in the Library and in every editor tool.
- Remove an unapproved import or local result with the steps only it uses, then bring it back with **Undo**.
- Land on the new Asset, or on the result last shown, when leaving the editor. After **Undo** that earlier result has its own card.
- Search by Asset name and filter by a saved tag.
- In Candidates, search for a missing path and then `assets/knight/source.png`. The populated project shows AI Candidate 33333333 for the second query on Windows and macOS.
- **Compare in Jobs** opens an unapproved AI Candidate beside the others of its request.
- Sort every view by **Newest**, **Name** or **Size**.
- Rename an Asset from the pencil next to its name or from the tile menu. All its Revisions show the new name. An approved clip or effect has the same pencil in its inspector; its next Godot delivery offers the new name.
- Right-click a tile for its menu. It holds the same delivery as the inspector: **Export PNG…** and, where the project can deliver, **Deliver to Godot…**.
- Move between the tiles of all shelves, clips included, with the arrow keys. The inspector follows. The shelves are one Tab stop, so Tab leaves for the inspector.
- Right-click a tile for its actions. The tile is selected first.
- Browse Candidates that were set aside under **Set aside**; the view is listed only while it holds something.
- **Shelves** groups by kind: **Images**, the views and the animations of each character (**Goblin · Views**, **Goblin · Animations**), each UI kit, **Tilesets**, **Animations** and **Effects**. Every clip of a character that has direction clips stands on that character's shelf; single clips of other characters share **Animations**. A clip tile plays while it is pointed at or selected. Its inspector offers **Deliver to Godot**, **Edit clip** and **Sprite sheet**; a clip that waits for approval offers **Review clip**.
- On a shelf named after a character or a kit, a tile shows only what the shelf doesn't say: **South-east view**, **Ready**, **East walk**. Its accessible name and its title stay complete.
- Open a shelf through **All N** when it has hidden Assets, or through the shelf breadcrumb in Asset detail. Use the **Library** breadcrumb to return.
- Read the approved Asset's prompt, settings and preserved Source.
- Keep a Record open while its AI turn ends. **Turn** changes from Unknown to the final status without reopening it.
- Open the selected Candidate or Asset by mouse and keyboard at 1280 and 1440 px, then return to its card.
- Enter in **Search assets** hands the keyboard to the selected result: a second Enter opens it, the arrow keys move between the results.
- The **Animations** of a character in the inspector also list its direction clips, one line per action (**Walk · 4 directions · in the Character card**).

## How to get to it (user POV)

In **Library**, switch between **Candidates** and **All assets**. Press Enter on a card or double-click it. An Asset's inspector also has **Open Asset**; a Candidate's inspector keeps its buttons for review and editing. Escape or the active **Library** tab returns to the selected card. Below 1151 px the inspector folds into the **Open Asset** bar above the shelves. In the Asset detail, use **Edit tags**. After reopening, use **Search assets** and select the tag under **Shelves**. Open the Asset's **Record** tab, select **Show full prompt** and expand **Original Source · preserved**.

## Driving it with Playwright (verify-gameartcraft)

Start with the populated-project fixture and fake Codex. Generate a knight, apply the 32 × 32 grid and approve it. Save the **Characters** tag. Open the **Characters** breadcrumb and verify that the group heading has focus. Return to **Library** and check that the selected result shows **AI generation** after target-size preparation. Close and reopen the project. Verify that `assets/revision-<id>/result.png`, its `result.generation.json` and the Source referenced in the Record match their stored hashes and remain byte-identical through reopen.

For the turn status, start with an empty project and `plan(1, "hold")`. Open the Candidate's Record while the turn runs, check **Turn** Unknown, then call `release(1)` and check **Turn** Completed on the same Record.

For removal, compare `assets/` before **Remove**, after it and after **Undo**. The files move to `trash/<id>/` and return with the same bytes.

A rename writes `asset-names/<asset-id>.json`; the Generation Record keeps the name the Asset was approved with. Setting a Candidate aside selects its neighbour, so a row can be sorted out with one repeated action.

## Gotchas

**Remove** acts at once for one result. **Remove…** asks first when earlier steps go too. The **Undo** notification stays for ten seconds. AI Candidates and results an approved Revision uses offer neither. An import with results offers **Remove its N results first**, which selects the newest one in **Candidates**. A Candidate that another result was made from offers the same.

On the shared **Animations** shelf and under **Clips to review**, a clip's tile also names its character. Searching for the character finds its clips too.

Use the Asset name to search the Library. The short code on a tile, such as `C-B019` or `A-5A1A`, finds that result too. Use **Show full prompt** after opening the Record.

Open a tile with Enter. Check the full image in Fit, press 1 for actual pixels, scroll to zoom, drag or use arrows to pan and press 0 to fit. Return with the Library arrow and verify the selected tile is visible and focused. Compare Your description and Sent instructions in Record.

In **Candidates**, use **Prepare at …** to open Grid on an import or pixel-art AI Candidate awaiting its sprite size. The selected result shows the saved image dimensions.

Select an import with a saved derivative to see **Approved from this Source** and open its approved Revision. Jobs shows each approved result sharing a Slot’s Source.

An empty project shows only **Import PNG** in the toolbar. Zoom, sort and layout appear with the first item.
