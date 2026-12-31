# 39 Effects: generate, review, clean and approve

## Generate

In **Generate**, choose **Effect** and describe the spell. Pick the kind of effect, how it plays, its frames, the target size and the candidate count. **Text only** sends the words alone.

Add up to three saved parts from the **Reference Set** shelf. The first one switches the form to **From reference**. Each part takes the first free role (glow, ring, sparks, smoke). Change the role on the stage: the set in `reference-sets/` keeps it for the next effect. **What's sent** shows the joined picture and the exact words.

## Review

The effect opens in **Jobs** and plays on snow and cave with one clock. **Checker** replaces the scenes, which no file ever gets. The frame strip shows how many rim pixels the background left in each frame. **Clean the edges** opens the editor. Without a rim, **Approve** comes first and **Edit the effect** opens the editor.

## Effect editor

- **Inspect** compares the AI sheet with what was prepared from it.
- **Alpha** shows the rim on both grounds. **Clean the rim** gives it the nearest part colour and erases nothing. **Cutoff** only shows what it would destroy.
- **Variant** changes the opacity and scale of every frame.
- Grid, Scale, Cutout, Palette, Eraser and AI edit are off for effects. Each says why.

**Save as new Candidate** writes a local copy to `vfx-candidates/` with its recipe and parent. It sends no AI request. **Approve** opens the clip editor, and the approved effect is listed under **Effects** in the Library.

## Checks

- The [Generate journey](../journeys/vfx-generate.verify.ts) checks that the draft survives a visit to Jobs, that adding a part switches the form, that the chosen role is saved on disk, that **What’s sent** shows the exact words, and that one candidate makes one request.
- The [full journey](../journeys/vfx.verify.ts) goes from saved parts to an approved clip and reopens both after a restart. On disk it checks one AI request in total, unchanged source PNGs, every partial alpha level in the decoded copies, and the recorded recipes and parents. Its fake sheet, `fixtures/vfx/stained-sheet.png`, leaves a rim. A second test uses plain green, which leaves none.

Both capture 1440 × 900 and the smallest window.
