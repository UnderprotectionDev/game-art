# 26 Godot clip delivery

In an approved clip, choose **Make sheet**, then **Deliver to Godot…**. The first time, use **Choose folder…** and **Use this project**. **Deliver 2 files** writes the approved sprite sheet PNG and its SpriteFrames to `res://gameartcraft/`. The files are named after the character and the clip, `knight_walk`. A clip whose own name already starts with its character, such as the reskin **Goblin walk**, doesn't repeat it: `goblin_walk.tres` with the animation `walk`. The receipt keeps the code for your scene and **Copy**.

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

## The directions of a character

On **Character card → Animations**, stop on a direction and choose **Deliver to Godot…**. The approved directions of that action go to one SpriteFrames, with one PNG each, in a folder of the character: `res://gameartcraft/knight/`.

- The first delivery offers **Deliver 9 files** for eight directions. A direction that isn't approved is named and stays out. An action that leaves the ground opens on **Frames** with its root offset, others on **Directions**.
- Later only the directions that changed are picked, for example **Redeliver walk_nw**. The table says **Left alone** for the files of the others. The cards on **Directions** add or drop a direction.
- A direction that isn't picked goes back as it is in the file. Its regions, margins, durations, speed and loop stay, also when someone edited them in Godot. If the file can't be read back faithfully, the app doesn't deliver over it.
- An animation deleted in Godot has the word **Deleted** on its card and stays deleted. The screen says **walk_w is gone from the file**, and **Bring walk_w back** picks it. The receipt of a later delivery says and offers the same.
- A frame that was pointed at another direction's PNG in Godot can't stay when that PNG changes. The app names its direction and delivers only after **Also replace walk_s**.
- Timing that was edited in Godot asks for the same two choices as a single clip. Stopping, **Finish**, **Go back**, the receipt and **Record my check** also work the same way.
- **Back to Knight Walks**, **Cancel** and the second part of the trail go back to the card.

The [direction delivery journey](../journeys/direction-delivery.verify.ts) needs `GAC_VERIFY_GODOT` too. It does everything through the UI of hidden compiled Electron with fake Codex.

| Evidence | What it checks |
| --- | --- |
| `wrong-side-review`, `matrix-rejected`, `redo-with-reason` | The first north-west walk comes back seen from the side. It is rejected as **Wrong direction**, the seven others stay approved, and Generate opens with the reason as its note. |
| `corrected-review` | The corrected walk stands between West and North. Its camera and sword hand can be checked by eye. |
| `first-delivery`, `first-receipt`, `walk-1-godot.*` | Eight views and eight walks are approved and delivered. Godot draws and plays every walk. |
| `redelivery`, `redelivery-receipt`, `walk-2-godot.*` | North-west is redone once more and approved. Only `knight_walk.tres` and `walk_nw.png` get new bytes or a new time. The other seven walks have the same records, times and drawn pixels. |
| `jump-delivery`, `jump-receipt`, `jump-godot.*` | Every direction jumps to its own height, set in the clip editor. Five cells play four drawings, and Godot saves and loads them unchanged. |

Godot draws the scene's sprite in a viewport and compares it with the delivered cell. On macOS it runs with `--embedded`, so it has a renderer but no window and never takes the focus. Elsewhere its window is off screen.
