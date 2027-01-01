# 23 Clip editing

The clip editor turns a generated clip into an approved one: which frames play, in what order, for how long, and where their feet stand. Once every frame is decided, clip review offers **Approve clip…**, which opens the editor with its approval already asked for, and **Continue to clip edit**. For an approved clip the same place offers **Deliver to Godot…** and **Edit clip**. An approved clip opens from **Jobs → Saved clips → Edit clip**, or in the Library from **Animations** in its character's details and on its page. There, clips that still wait for approval offer **Review clip**. Clip review keeps the frames as generated: an approved clip says **Approved as A-…/R1** and **Open A-…/R1** leads to it. **Compare loops** in clip review opens up to three clips of the same character and motion name.

The [23 journey](../journeys/clip-editing.verify.ts) has one test for each part and shares its steps in [`clip-editing.steps.ts`](../journeys/clip-editing.steps.ts). Every test has its own app and project, so run them with `--workers=3`.

- **Timeline.** Select a frame, then **Plays / Hidden**, the duration field, **1× / 2× / 3×**, **← Earlier / Later →**, **Reset frame** and **Delete frame…**. Alt with an arrow lifts a frame, letting go of Alt drops it and Escape puts it back. Dragging does the same. **+ F1 at end** repeats the first picture without an AI request. **Onion skin** shows the visible neighbours. The status bar’s **Shortcuts** lists the clip keys under **Clip editor**. A duration of 0 is refused and holds approval back.
- **Loop.** The base and the working edit play side by side. The row says what was measured and the card keeps **Your note** (**Not set / Intended / Stutter**). In **Compare loops** the user presses **Choose**, compares two outlines and continues with **Edit C-… as clip**.
- **Align.** **Pivot**, **Root offset** and **Ground line** take numbers. The close-up offers **Lower n px** or **Keep in the air**, then **Put on the line**. **Pivot to all** copies one pivot.
- **Approval.** **Approve as R1…** names a new Asset. Later approvals offer **Approve new Revision** or **Approve separate Asset**. On the saved bar, **Show in Library** opens the character’s Asset page. **Animations** lists both the original and any separate Asset with the number of frames that play. The editor title includes hidden frames. A failed approval keeps the edit and offers **Try again** and **Copy details**.
- **Leaving.** An edit that can't be written shows **Last change not saved** with **Save again**. Back asks **Leave without your last change?** and quitting asks **Quit GameArtCraft?**.
- **Sprite sheet.** **Make sheet** opens the [sprite sheet preview](24-sprite-sheet.md) from an approved clip with no working changes. Saved clip rows in Jobs and the Library can also open the approved Revision while a working edit exists.

## What proves it

| Claim | Evidence in the journey |
| --- | --- |
| A hidden frame is skipped, a held one lasts twice as long | `measurePlayback()` reads the stage in every display frame and `playback.json` keeps the order and the median time of each frame |
| One ground line, a kept height in the air, nothing cut | `drawn()` reads the opaque pixels the app painted and compares rows and counts |
| R1 never changes | SHA-256 of every file below `clips/` before and after later edits and approvals, in `clip-hashes.json` |
| Warnings and false alarms | `notes.md` of both `loops:` tests with their screenshots |
| The design's states | Screenshots named after the Paper frames, at 1440 × 900, and `narrow-*` at 760 × 550 |

The numbers from `measurePlayback()` are times between two changes of the stage, exact to one display frame. They leave out the delay of the display.

## Gotchas

- Walk presets put every pose on one torso column and one ground row, so they never jump. A custom motion named **Walk** keeps the poses where the sheet has them, and still counts as the same motion in **Compare loops**.
- `movedSheet()` writes a 128 × 128 sheet from the fixture, with every pose on one row and then moved by whole pixels. A pose may not touch the edge of its cell. The **Drawing reaches the cell edge** note of the design therefore can't come from the sheet alone. A frame lifted until the canvas grows does touch the edge, and Align then says **none, F2 at edge**.
- The loop check compares the step from the last to the first frame with the other steps, for each axis on its own. A walk that drifts 2 px a pose and snaps back 6 px is marked, also when a frame inside rises 5 px. One pose that sits 6 px off is marked too, as long as less than half of the frames stand out of line.
- A contact frame held for twice its time at the loop point is marked **F1 stays 160 ms**. That is wanted here, so the mark is a question and never blocks approval.
- `blockFolder()` denies new files in `clips` or `clip-edits` and leaves the old ones readable. The app then reports that the project folder can't be written. Don't replace the folder with a file: approval reads the clip again first, and would fail because R1 is gone, not because of the write. A full disk is covered by core tests only.
- The bottom status bar says **Can’t write** from a failed clip write until the next one that works, then **Writable** again.
- Rebuild the core and the renderer together with `bun run build:desktop`. When they disagree on the contract, the editor shows **This clip didn’t open**.
- Back leads to where the editor was opened from: clip review, Saved clips or the Library. In the Library the only Asset is already selected, and a press on it closes its details.
- A running clip is captured at whatever time it has reached, so positions differ from the design's −80 ms.
- On Windows the fake Codex is compiled with `bun`. When `bun` is only an npm shim, put the folder of `bun.exe` first in `PATH`, otherwise launch fails with `spawnSync bun ENOENT`.
