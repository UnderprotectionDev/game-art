# 28 Terrain transitions

A terrain is a tileset of 32 tiles that joins two approved textures. It is made in the **Tilesets** tab, on this computer and without an AI request.

## Make a terrain

**Terrain** asks for no words. **On top** and **Below** list the approved textures; **Swap** trades them. Four checks show their real values. An approved texture leads here with **Build a terrain…**, which puts it **On top**. A texture without an approved candidate is named under them. The right side draws all 32 tiles from the two files, as a ground and as **32 tiles**; nothing is saved until **Build 32 tiles**, which sends no request and works offline.

Two textures that don't fit turn **Build 32 tiles** off with the reason. **Use …** picks one that fits; **Open in Editor** cuts the larger texture again at the smaller size and leaves the original as it is. A saved terrain in the list opens at full width; it reads **Out of date** once a source changed after its approval.

## Build and review a terrain

**Build 32 tiles** shows the tiles as they are drawn, on a grid or on the **Path** and **Island** grounds. The atlas is saved in one step after the last tile, so **Stop** leaves nothing behind. While that save runs, **Stop** and the **Tilesets** button are off. When a step fails, **Try again** goes on with the tiles that are done.

- **Path** and **Island** are sample grounds; the same **Seed** gives the same ground. Every broken join is a red line on the ground and in the dock. The arrows in the status walk them, **Only broken** shortens the dock, and a tile can be picked on the ground or in the dock. Escape lets go of it. The ground, the picked tile and the zoom stay while the terrain is open, also through a rebuild. Before, After and Split also keep their selection as the rebuild finishes.
- **All joins** lists the broken pairs first and examples of the 512 others; **Show all** opens the rest. **Show on ground** finds a ground that holds the selected pair.
- **Match this edge** gives one side of a tile back the line its neighbours have and makes a new atlas; **Undo** brings the one before back. **Prepare again** is on once a source changed. **Approve with N breaks** accepts the faults and records that. After the approval the keyboard is on **Deliver to Godot…**.

## Rebuild an out-of-date terrain

A source PNG that was saved again, or a texture with a newer approved Revision, turns only the terrains made from it **Out of date**. Nothing is rebuilt by itself. If a source changes while a candidate is waiting for review, that candidate is out of date and must be rebuilt before approval.

- **In atlas**, **File now** and **Split** show the approved atlas and the changed file. **Other terrain** lists where the others stand. A file that is gone, unreadable, another size or no longer repeating turns **Rebuild atlas** off and says what would help.
- **Rebuild atlas** draws the tiles one by one from the files as they are now, next to the approved atlas. It is saved in one step at the end; **Stop** leaves nothing behind. When it fails, **Rebuild stopped** says why, with the space needed and free on a full disk, and **Try again** starts over.
- The new atlas opens in **Before**, **After** and **Split** on the same ground. **Approve atlas** makes the next Revision without asking for a name. **Discard new atlas** sets it aside, and the approved one is out of date again. A rebuilt atlas with a broken join opens the usual review instead.

## Journey

`journeys/terrain.verify.ts` makes four textures with the fake Codex, then goes offline. It builds grass on dirt and snow on stone, breaks tile 29 with the Eraser, repairs it with **Match this edge** and approves both. Another grass is then saved over the approved PNG: after a restart only the grass atlas is **Out of date**. It is rebuilt, discarded, rebuilt again and approved, and the old atlas keeps its bytes.

Set `GAC_VERIFY_GODOT` to the Godot 4.8 console binary to paint each approved atlas with the engine's terrain brush. The journey keeps a picture and a JSON file per atlas:

- The path and the island contain both full terrain types and transition tiles. They have no empty cells, and all 432 joins meet.
- The two open grounds are filled up to their rim. No tile ends in empty space, so the brush leaves the outermost 56 cells empty. Away from the rim every join meets. `mismatchedAtRim` records neighbours that don't meet next to an empty cell, which happens with the lower texture.

Without the variable the journey notes that the engine did not run. The approved atlas opens [Godot TileSet delivery](29-godot-tileset.md) through **Deliver to Godot…**. When the source changes and can still be read, reopen the atlas and choose **Rebuild atlas**.

`audits/tilesets-parity/parity.ts --scene terrain` compares the screens with Paper, see [27](27-tileset-terrain.md#comparing-with-paper).
