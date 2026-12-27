# 24 Sprite sheet

**Make sheet** in an unchanged, approved clip opens the **Sprite sheet** preview. **Sprite sheet** in a saved clip row in Jobs or in the Library opens the same preview, including when the clip has a working edit. The app writes one transparent PNG at `sprite-sheets/<assetId>.<revisionId>/<character>_<clip>.png` inside the project.

The [24 journey](../journeys/sprite-sheet.verify.ts) generates a four-frame walk with fake Codex, approves R1, then moves F3 after F4, hides F2, doubles contact frame F1, moves F3's pivot and lifts F4. After approval, R2 has cells for F1, F4 and F3, in that order.

- **Preview.** **Previous cell**, **Next cell** and **Play / Pause** show the visible frames. The strip marks the hidden frame without giving it a cell. **Preview ground** offers **Checker**, **Dark**, **Light** and **Grass**. **1:1** hides that choice and shows the PNG at true size on all four grounds. **Fit** returns to the cells.
- **Revision.** Pick R1 in **Revision** to see its four-cell sheet. **Back to clip** returns to the editor. Opening R2 with a working edit shows what the approved sheet leaves out. **Continue to Godot…** opens [Godot clip delivery](26-godot-clip.md) for the selected Revision.
- **Failure.** When writing fails, the preview offers **Try again** and **Copy details**. Restoring write access lets the same sheet save.

## What proves it

| Claim | Evidence in the journey |
| --- | --- |
| Visible frames are packed in approval order | Every RGBA byte of each cell is compared with its `pose-*.png` in the approved Revision folder. The canvas uses one common pivot column and ground line, including F4's deliberate height. |
| Timing follows the approved clip | `playback.json` records the preview frame changes and shows the doubled hold on F1. |
| R1 and R2 can both be packed | `walk-r1.png`, `walk-r2.png` and named screenshots of both Revisions. |
| The approved sheet can be reproduced offline | The journey removes the first PNG, reopens the project offline through the harness and compares the regenerated file byte for byte. |
| A failed write keeps both approved Revisions and the working edit | `denyFolder()` leaves the target readable and blocks writes. The project file hashes are checked after the failure and after a successful retry. |

## Gotchas

- Run on a build that includes both the sprite-sheet core and the desktop screen. The contract-only build can complete editing and approval, then stops at the disabled **Make sheet** button.
- The RGBA check uses the saved pose pixels and placement in `clips/`. The preview ground and zoom are screen settings and leave the PNG bytes unchanged.
- The journey denies writes on the Revision's output folder after removing its first PNG. This tests a write failure while keeping the project and its Revisions readable.
- A sheet exceeding 64 MiB of raw RGBA displays “This sprite sheet is too large to prepare” and leaves the approved Revision available.
