# 27 Tilesets

**Tilesets** (⌘3) sits between **Generate** and **Jobs**. The list is on the left, the open tileset beside it.

## Make

Choose **Platform** or **Texture**, describe the materials and pick the output rows. **Terrain** joins two approved textures and is described below. **Generate N** sends one request per candidate and opens the progress screen; **Review C-…** opens a ready candidate while others are still drawn, and **Show requests** goes back. The draft stays while other tabs are open. **Try SN again** asks again for a slot that failed or was stopped, also when it never got a picture and after a restart.

## Make a terrain

**Terrain** asks for no words. **On top** and **Below** list the approved textures; **Swap** trades them. Four checks show their real values. A texture without an approved candidate is named under them. The right side draws all 32 tiles from the two files, as a ground and as **32 tiles**; nothing is saved until **Build 32 tiles**, which sends no request and works offline.

Two textures that don't fit turn **Build 32 tiles** off with the reason. **Use …** picks one that fits; **Open in Editor** cuts the larger texture again at the smaller size and leaves the original as it is. A saved terrain in the list opens at full width; it reads **Out of date** once a source changed after its approval.

## Build and review a terrain

**Build 32 tiles** shows the tiles as they are drawn, on a grid or on the **Path** and **Island** grounds. The atlas is saved in one step after the last tile, so **Stop** leaves nothing behind. When a step fails, **Try again** goes on with the tiles that are done.

- **Path** and **Island** are sample grounds; the same **Seed** gives the same ground. Every broken join is a red line on the ground and in the dock. The arrows in the status walk them, **Only broken** shortens the dock, and a tile can be picked on the ground or in the dock. Escape lets go of it.
- **All joins** lists the broken pairs first and examples of the 512 others; **Show all** opens the rest. **Show on ground** finds a ground that holds the selected pair.
- **Match this edge** gives one side of a tile back the line its neighbours have and makes a new atlas; **Undo** brings the one before back. **Prepare again** is on once a source changed. **Approve with N breaks** accepts the faults and records that.

## Rebuild an out-of-date terrain

A source PNG that was saved again, or a texture with a newer approved Revision, turns only the terrains made from it **Out of date**. Nothing is rebuilt by itself.

- **In atlas**, **File now** and **Split** show the approved atlas and the changed file. **Other terrain** lists where the others stand. A file that is gone, unreadable, another size or no longer repeating turns **Rebuild atlas** off and says what would help.
- **Rebuild atlas** draws the tiles one by one from the files as they are now, next to the approved atlas. It is saved in one step at the end; **Stop** leaves nothing behind. When it fails, **Rebuild stopped** says why, with the space needed and free on a full disk, and **Try again** starts over.
- The new atlas opens in **Before**, **After** and **Split** on the same ground. **Approve atlas** makes the next Revision without asking for a name. **Discard new atlas** sets it aside, and the approved one is out of date again. A rebuilt atlas with a broken join opens the usual review instead.

## Review a platform set

- **Sample ground** and **Shuffled** are two levels that each use every tile of the set (23 or 47). **Compare** puts all ready candidates on the same ground. Pointing at a tile, or the dock below, selects it.
- **Joins that match** and **Outer sides clear** are measured on this Mac. A broken join is a red line where it occurs and an entry under **Joins that break**; the entry opens its place, on the other ground if only that one has it. When neither ground has it, a third choice, **Around tiles A and B**, shows a small ground with just that join; **Sample ground** leads back. A hole counts as a break, also when both sides have it. Tiles with art on an open side are dashed in amber and listed under **Sides that are not clear**.
- **Fill tile N** puts a missing tile together from others. If none holds its parts, **Make this candidate again** is offered, or **Undo the edits** when an edit made the hole. Added thin pieces are counted as **24 thin pieces added**, not as filled tiles. A set with a missing tile can't be approved.
- **Open in Editor**, then **Check this set**, measures an edit again. The Editor only erases, so it is not offered for a broken join: the footer has **Undo the edits** (or **Remove …**) for a change made here and **Make this candidate again** for an AI answer. A blocked side is still cleared in the Editor. **Approve … as it is** accepts faults and records that.
- **Add 6 extra tiles** shows **Before**, **After** and **Split** with the candidate's own tiles. **Tiles** opens individual inspection, including the six variants. A broken variant join opens the two actual atlas cells.

## Review a texture

**1 tile**, **3 × 3** and **Fill** show the source beside the prepared tile at a whole zoom, which the header names. **Outline one tile** marks a copy. **Sideways only** textures never stack. An edge pixel that is erased counts as a jump; the way out is the same as for a set.

## Approved

The next approval of a tileset becomes its next Revision. **Add thin pieces** (23 to 47 tiles) and **Add extra tiles** work offline. **Edit locally** on an approved set in the Library ends at **Check in Tilesets**, not at a plain approval. **AI edit** is off there and says to use the Tilesets tab; **Use as reference** stays. An approved set that was accepted with faults reads **N tiles break** in the list. **Send to Godot** is off and says why. Jobs, the title bar and the list show a corner of the ground, never the AI sheet.

## Journey

`journeys/tilesets.verify.ts` covers these paths with the fake Codex and checks the PNG sizes and records on disk. A join is broken for real with the 1 px Eraser: first on tile 5's right side, then on every tile that shares that side, which must still be reported. **Undo the edits** repairs it.

## Comparing with Paper

`--scene tilesets` or `--scene terrain` compares one part. The capture draws canvases without the GPU, because a hidden window on Windows loses them otherwise.

After `bun --filter @gameartcraft/desktop build --mode ux-audit`:

```sh
bun .claude/skills/verify-gameartcraft/audits/tilesets-parity/parity.ts --baseline <folder of Paper PNGs> --out /abs/evidence
```

It captures the approved screens in a hidden window, writes `diff/*.png` and `parity.txt`, and reports the title bar, body and status bar apart. The Paper PNGs are named after their screen (`a1EC.png`) and are not kept in the repo. Capture every other state with the state-machine audit and `STATES_SCENES=tilesets,terrain`.
