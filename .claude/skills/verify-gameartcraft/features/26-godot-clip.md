# 26 Godot clip delivery

In an approved clip, choose **Make sheet**, then **Continue to Godot…**. The first time, use **Choose folder…** and **Use this project**. **Deliver 2 files** writes the approved sprite sheet PNG and its SpriteFrames to `res://gameartcraft/`.

**Redeliver walk** replaces both files at the original paths. If durations were edited in Godot, **Deliver, keep edited timing** preserves those changes and **Deliver with our timing** uses the approved clip's durations. GameArtCraft keeps a copy of the edited resource for either choice. A later Revision gets the same two choices while the files hold kept timing. The receipt then says **Kept from Godot**.

The screen looks at the files again when the window gets focus. If they changed since the last look, a delivery doesn’t start and the screen shows what is there now. A file that is already right is marked **Same** and isn’t written.

**Stop delivery** returns any file already written to its prior state. On reopening an unfinished delivery, **Finish** completes it and **Go back** restores prior files. The screen shows what is really at both paths. If someone else changed one of the files, **Finish** is off. **Go back** then ends the delivery, leaves that file alone and names it. Record the engine check from the delivery receipt.

## Running the proof

Set `GAC_VERIFY_GODOT` to the Godot 4.8 console binary and run the [26 journey](../journeys/godot-clip.verify.ts) using the verification skill's Playwright configuration. It drives a hidden compiled Electron instance with fake Codex and makes its own scratch copy of the [Godot fixture](../../../../apps/desktop/tests/fixtures/godot-clip).

| Evidence | What it checks |
| --- | --- |
| App screenshots and the regenerated F2 PNGs | A knight walk gets a new F2, a double-length F1, a pivot edit, a new order and hidden F3 before approval. |
| Delivered PNGs, SpriteFrames, `*-godot.json` and `*-godot.png` | The approved visible poses are packed in order. Godot renders those cells with full margins in four orientations, measures the frames at 240 fixed engine steps per second, and saves and reloads the resource. The engine PNG shows the first rendered frame. |
| Resized, edited-timing and recovered delivery evidence | The same scene bytes keep the SpriteFrames path and the same feet position. Both timing choices preserve a copy of the outside edit. The page presses Stop as soon as it shows. A read-only `.tres` then leaves one new file, so Go back has to restore the previous bytes and Finish has to complete the delivery after a restart. The read-only step works on Windows only. |
| Edited while the screen was open | The `.tres` is retimed while **Redeliver walk** is on screen. Pressing it shows both timing choices and leaves the two files as they are. |
| Both files changed and left alone | Both files change during an unfinished delivery. **Go back** ends it and their bytes stay. |
| Kept timing choice for a new Revision | R4 changes one duration after timing was kept from Godot. The app asks again, and the PNG is marked **Same** and keeps its modified time. |
| `file-names-at-200-*.png` | A note and the **Finish** button at twice their size, where the dot of `knight_walk.tres` must show. |
| Checked in Godot screenshot | The user records the check on the completed delivery. |

The Godot import uses a separate headless process. The rendering check uses its own off-screen, non-focusing window and reads a transparent Godot viewport. Screenshots come from the launched Electron instance.
