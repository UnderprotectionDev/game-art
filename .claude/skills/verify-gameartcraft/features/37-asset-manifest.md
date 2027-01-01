# 37 Asset manifest

Open a UI kit in **Library**. A complete kit offers **Deliver to Godot…**. A kit with at least one approved picture offers **Asset manifest**. The Export screen of a kit picture links there with **Open asset manifest**.

For the first delivery, **Choose folder…**, select the Godot project, then **Use this project**. The kit gets its own folder, such as `res://gameartcraft/brass_ui_kit/`. It holds one PNG for each delivered piece and `ui_manifest.json`, which maps each piece to its file.

- **States** shows the button states. It becomes **Pictures** with every piece when the panel or frame needs something, or when the kit has no states. A state that waits for its review shows that picture, faded. **Open file** opens the delivered PNG.
- After a delivery, **In your scene** keeps saying what to do with the Theme in Godot, and **Back to** the kit leaves.
- **Manifest file** shows the JSON as it is on disk.
- A kit that was never delivered opens **Deliver to Godot**. **Deliver 7 files** writes five pictures, the manifest and the [Theme](38-godot-theme.md).
- **Deliver Waiting** or **Deliver 2 pictures** first shows what will be written. The main button there, such as **Redeliver Waiting**, writes it.
- When several pictures wait, **Deliver only this** on a row asks for that one.
- **Review Waiting** and **Generate Waiting** lead to a piece that has no approval yet.
- After an approved change of one piece, its delivery opens **Waiting updated** with the old and the new picture. The kit name in the trail returns to the list. A row under **Deliveries to this path** opens that comparison again.
- A file changed outside the app shows **Edited**. **Replace edited Waiting** leads to the same screen. The delivery keeps a copy in the project before it writes.

## Journey

Set `GAC_VERIFY_GODOT` to the Godot 4.8 executable and run [asset-manifest.verify.ts](../journeys/asset-manifest.verify.ts). It uses the hidden compiled app, fake Codex with the Paper pictures, and a temporary copy of the Godot sample project. Without the variable the Godot steps are skipped and `notes.md` says so.

| Evidence | Check |
| --- | --- |
| `missing-states` | One of three states is delivered, one is approved only, one waits for review. The manifest on disk lists only what is delivered. |
| `three-approved-states`, `manifest-file` | Every path in the manifest leads to a PNG with the listed size and SHA-256, equal to the approved Revision. **Open file** hands those same files to the system. |
| `waiting-updated`, `ui_manifest.json` | After the redelivery there is one `waiting` record with the same path and a new SHA-256. Ready and Unavailable keep their records, bytes and modification times. |
| `notes.md` | Godot parses the manifest, loads every path, and a scene made before the redelivery shows the new Waiting. The scene file does not change. |
| `edited-outside` | After a restart, a PNG changed outside the app is reported and nothing is written. |
| `five-pictures-delivered` | A whole kit of five pictures is delivered at once. |

## Gotchas

- `shell.openPath` is replaced in the test, so no picture viewer opens on the desktop. That the system viewer shows the PNG is not covered.
- **Variant** makes a separate Asset. Use **Eraser** or another correction to give a kit piece its next Revision.
- Godot's import recolors fully clear pixels, so the engine check compares visible pixels.
