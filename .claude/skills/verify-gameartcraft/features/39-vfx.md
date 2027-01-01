# 39 Effects: generate, review, clean and approve

## Generate

In **Generate**, choose **Effect** and describe the spell. Pick the kind of effect, how it plays, its frames, the target size and the candidate count. **Cast** and **Impact** start with **Once**, **Aura** and **Projectile** with **Loop**; **Plays** still changes it. **Text only** sends the words alone. The draft stays until its request is accepted, also when you switch to **Image** or **UI kit** and back.

Add up to three saved parts from the **Reference Set** shelf. The first one switches the form to **From reference**. Each part takes the first free role (glow, ring, sparks, smoke). Change the role on the stage: the set in `reference-sets/` keeps it for the next effect. **What's sent** shows the joined picture and the exact words.

## Review

The effect opens in **Jobs** and plays on snow and cave with one clock. **Checker** replaces the scenes, which no file ever gets. The frame strip shows how many rim pixels the background left in each frame. **Clean the edges** opens the editor. Without a rim, **Approve** comes first and **Edit the effect** opens the editor. A glow up to a quarter taller than its cell keeps every row, and its frame grows to hold it. A sheet that cannot be cut into frames says so on its card and does not count as ready. Its other candidates still work. The side panel then offers **Draw again…**, which fills the effect form with the same words and sends nothing, and **Set aside** instead of **Approve**.

The review opens on a candidate that still waits. **Set aside C-…** puts one away and moves to the next one that waits; **Bring back** undoes it. The cards say **approved** or **set aside**.

The approval suggests a short name from the description. After it the keyboard is on **Deliver to Godot…**.

## Effect editor

- **Inspect** compares the AI sheet with what was prepared from it.
- **Alpha** shows the rim on both grounds. **Clean the rim** gives it the nearest part color and erases nothing. When no part colors were sent, the rim is a guess. **Do you still see pink?** then offers **Clean the edges anyway**, which gives the edge the effect’s own color. **Cutoff** only shows what it would destroy.
- **Variant** changes the opacity and scale of every frame.
- Grid, Scale, Cutout, Palette, Eraser and AI edit are off for effects. Each says why.

**Back to review** leaves the editor while nothing is changed. After the first edit the same button is **Discard draft**.

**Save as new Candidate** writes a local copy to `vfx-candidates/` with its recipe and parent. It sends no AI request. **Approve** opens the clip editor, and the approved effect is listed under **Effects** in the Library. Only the candidate it came from leaves the ones waiting for you. An effect has no feet, so the clip editor shows its pivot and no ground line.

## Checks

- The [Generate journey](../journeys/vfx-generate.verify.ts) checks that the draft survives a visit to Jobs and a switch to **Image**, that adding a part switches the form, that the chosen role is saved on disk, that **What’s sent** shows the exact words, and that one candidate makes one request.
- The [full journey](../journeys/vfx.verify.ts) goes from saved parts to an approved clip and reopens both after a restart. On disk it checks one AI request in total, unchanged source PNGs, every partial alpha level in the decoded copies, and the recorded recipes and parents. Its fake sheet, `fixtures/vfx/stained-sheet.png`, leaves a rim. A second test uses plain green, which leaves none.

The full journey also cleans a magenta matte from an already-transparent sheet and verifies that every saved alpha level and the original effect color are preserved.

**Approve** opens the clip editor also when a UI kit, its manifest or its delivery was left open in the Library. The acceptance journey below covers this.

The main generation and editing paths capture 1440 × 900 and the smallest window.

## MVP 2 acceptance

The [acceptance journey](../journeys/mvp2.verify.ts) makes a walk, a goblin reskin, a terrain, a platform, a UI kit and an effect in one project with 12 fake requests, and delivers to one Godot game. It then closes the app and opens the same project with the renderer offline and Codex replaced by a probe. From the saved inputs it checks onion skin, timeline, pivots, sprite sheet, platform seams, the old atlas and its rebuild, nine-slice at two widths, one changed button state, and the effect on snow and cave. Godot loads each delivery. The job journal must stay the same.

The journey does not switch off the computer's network. On Windows it also checks that the app's processes have no connection outside the computer.
