# 29 Godot 4 TileSet delivery

Open an approved terrain atlas or platform set and choose **Send to Godot**. For the first delivery, **Choose folder…**, select the Godot project, then **Use this project**. **Deliver 2 files** writes the atlas PNG and Godot TileSet to `res://gameartcraft/`. The receipt lists what was written and read back.

When a texture changes, use **Rebuild atlas**, approve it and reopen delivery. The delivery preview lists the files it will write and the tile positions it will preserve.

**Add extra tiles** and **Add thin pieces** can extend an approved platform set. Approve each change and send it to the same Godot project. New tiles are added at stable atlas positions and the TileSet retains additions such as a physics layer.

## Journey

Set `GAC_VERIFY_GODOT` to the Godot 4.8 executable and run [godot-tileset.verify.ts](../journeys/godot-tileset.verify.ts). It uses hidden compiled Electron, fake Codex with recorded art, and temporary copies of the Godot project fixture. The fixture drives Godot's **Terrains** tab in Connect mode and saves the painted scene. The render runs on an isolated Windows desktop.

| Evidence | Check |
| --- | --- |
| Terrain captures, `brush.json` and `r1-check.json` | First delivery makes a TileSet that places both terrain types and transition alternatives with the Godot brush. The report counts empty cells, missing tiles and mismatched joins with both endpoints. |
| Terrain R2 captures, `file-hashes.json` and `r*-map.png` | Replacing grass at the same path marks the atlas stale after restart. The approved rebuild changes the atlas and the rendered grass. The TileSet and scene hashes, UID, sources, atlas coordinates and alternatives stay the same. |
| Platform captures, `r*-check.json` and `r*-map.png` | The 23-tile set grows to 29 and then 53. The TileSet retains its UID and the user-added physics layer. Each old painted cell retains its tile and the rendered maps match pixel for pixel. |

## Gotchas

- Deliver a terrain, close GameArtCraft, replace the approved grass PNG at its current path, then reopen the terrain. When the new texture can be read, **Send to Godot** is hidden, so the journey uses **Rebuild atlas** directly. The **This atlas is out of date** delivery screen and its **Rebuild in Terrain** button are unverified on this path.
- Godot's headless `ResourceSaver.save` can omit the UID when it saves the physics edit. The fixture reapplies the existing UID through Godot before redelivery and keeps a copy of the resulting resource.
