# 26 Godot clip delivery

In an approved clip, choose **Make sheet**, then **Continue to Godot…**. The first time, use **Choose folder…** and **Use this project**. **Deliver 2 files** writes the approved sprite sheet PNG and its SpriteFrames to `res://gameartcraft/`.

**Redeliver walk** replaces both files at the original paths. If durations were edited in Godot, **Deliver, keep edited timing** preserves those changes and **Deliver with our timing** uses the approved clip's durations. GameArtCraft keeps a copy of the edited resource for either choice.

**Stop delivery** returns any file already written to its prior state. On reopening an unfinished delivery, **Finish** completes it and **Go back** restores prior files. Record the engine check from the delivery receipt.

## Running the proof

Set `GAC_VERIFY_GODOT` to the Godot 4.8 console binary and run the [26 journey](../journeys/godot-clip.verify.ts) using the verification skill's Playwright configuration. It drives a hidden compiled Electron instance with fake Codex and makes its own scratch copy of the [Godot fixture](../../../../apps/desktop/tests/fixtures/godot-clip).

| Evidence | What it checks |
| --- | --- |
| App screenshots and the regenerated F2 PNGs | A knight walk gets a new F2, a double-length F1, a pivot edit, a new order and hidden F3 before approval. |
| Delivered PNGs, SpriteFrames, `*-godot.json` and `*-godot.png` | The approved visible poses are packed in order. Godot renders those cells with full margins in four orientations, measures the frames at 240 fixed engine steps per second, and saves and reloads the resource. The engine PNG shows the first rendered frame. |
| Resized, edited-timing and recovered delivery evidence | The same scene bytes keep the SpriteFrames path and the same feet position. Both timing choices preserve a copy of the outside edit. The page presses Stop as soon as it shows. A read-only `.tres` then leaves one new file, so Go back has to restore the previous bytes and Finish has to complete the delivery after a restart. The read-only step works on Windows only. |
| Checked in Godot screenshot | The user records the check on the completed delivery. |

The Godot import uses a separate headless process. The rendering check uses its own off-screen, non-focusing window and reads a transparent Godot viewport. Screenshots come from the launched Electron instance.
