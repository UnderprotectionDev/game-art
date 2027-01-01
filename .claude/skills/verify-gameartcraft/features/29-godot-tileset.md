# 29 Godot 4 TileSet delivery

Open an approved terrain atlas or platform set and choose **Deliver to Godot…**. For the first delivery, **Choose folder…**, select the Godot project, then **Use this project**. **Deliver 2 files** writes the atlas PNG and Godot TileSet to `res://gameartcraft/`. Beside the atlas the selected tile shows what it joins: a filled mark joins the ground, a dark dashed one stays open. The receipt lists what was written and read back, and **In your scene** says where the TileSet goes in Godot.

When a texture changes, use **Rebuild atlas**, approve it and reopen delivery. **Deliver to Godot…** on an out-of-date atlas opens **This atlas is out of date**, and **Rebuild in Terrain** leads back to the rebuild. The delivery preview lists the files it will write and the tile positions it will preserve.

**Add extra tiles** and **Add thin pieces** can extend an approved platform set. Approve each change and send it to the same Godot project. New tiles are added at stable atlas positions and the TileSet retains additions such as a physics layer.

## Journey

Set `GAC_VERIFY_GODOT` to the Godot 4.8 executable and run [godot-tileset.verify.ts](../journeys/godot-tileset.verify.ts). It uses hidden compiled Electron, fake Codex with recorded art, and temporary copies of the Godot project fixture. The fixture drives Godot's **Terrains** tab in Connect mode and saves the painted scene. The render runs on an isolated Windows desktop.

| Evidence | Check |
| --- | --- |
| Terrain captures, `brush.json` and `r1-check.json` | First delivery makes a TileSet that places both terrain types and transition alternatives with the Godot brush. The report counts empty cells, missing tiles and mismatched joins with both endpoints. |
| Terrain R2 captures, `file-hashes.json` and `r*-map.png` | Replacing grass at the same path marks the atlas stale after restart. The approved rebuild changes the atlas and the rendered grass. The TileSet and scene hashes, UID, sources, atlas coordinates and alternatives stay the same. |
| Platform captures, `r*-check.json` and `r*-map.png` | The 23-tile set grows to 29 and then 53. The TileSet retains its UID and the user-added physics layer. Each old painted cell retains its tile and the rendered maps match pixel for pixel. |
| Slice captures, `r*-ground-check.json`, `r*-rocks-check.json`, `r*-platform-check.json` and `r*-map.png` | One Project delivers Grass on dirt, Stone Dirt and a platform set to one Godot project. One scene paints them on three layers. Replacing grass while the app is open and redelivering changes only the grass atlas file. Every painted cell keeps its tile, and only the grass map looks different. |

## Gotchas

- Godot settles a drag one cell at a time, so platform ground is one cell thick for a moment. A 23-tile set borrows its closest approved tile for the shapes it lacks. `proof.gd` therefore compares open edges too, because a wrong tile can still have matching joins.
- After you replace a picture on disk, open the tileset list again. It shows **Out of date** only after it reads the files.
- Godot's headless `ResourceSaver.save` can omit the UID when it saves the physics edit. The fixture reapplies the existing UID through Godot before redelivery and keeps a copy of the resulting resource.
