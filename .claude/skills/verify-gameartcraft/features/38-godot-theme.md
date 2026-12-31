# 38 Godot UI Theme

Approve the pieces of a UI kit, then save their margins in **Nine-slice**. **Go to Godot export** opens **Deliver to Godot** for a kit that was never delivered.

- **State mapping** shows which picture becomes the panel, `normal` and `disabled`. Hover and pressed use Ready. Waiting and Frame have no place in the Theme and stay PNGs that the game shows.
- **Panel sizes** draws the panel at two widths with the saved margins. A kit without a panel has **Button sizes**.
- A panel without saved margins stays out of the Theme. Ready and Unavailable stretch as a whole until you save button margins. **Set panel margins** and **Set button margins** lead to Nine-slice.
- **Deliver 7 files** writes the pictures, `<kit>.tres` and `ui_manifest.json`.
- **Deliver Waiting**, then **Redeliver Waiting**, writes its PNG and the manifest. The Theme is **Left alone**.
- After margins change, **Deliver new margins**, then **Update the Theme**, writes the Theme and the manifest, and no PNG. Fonts, colours and other styles that the user added to the Theme stay.
- A missing Theme shows **Theme missing** for its delivered bindings. A Theme edited outside the app shows **Replace edited brass_ui_kit.tres**. The delivery keeps a copy in the project before it writes.

## Journey

Set `GAC_VERIFY_GODOT` to the Godot 4.8 executable and run [godot-theme.verify.ts](../journeys/godot-theme.verify.ts). Without it the journey is skipped. It uses the hidden compiled app, fake Codex with the Paper pictures, and a temporary copy of the Godot sample project. [godot-theme.engine.ts](../journeys/godot-theme.engine.ts) builds one scene that links to the Theme by its path and reads it again after each delivery.

| Evidence | Check |
| --- | --- |
| `02-state-mapping`, `03-panel-sizes` | The delivery and both sizes before anything is written. |
| `godot-first.png` | Two panel widths hold two titles. Their corners and edges equal the PNG. Every button state shows its picture. The margins in Godot equal the saved ones. |
| `06-waiting-updated`, `godot-waiting-updated.png` | Only `ui_waiting.png` and `ui_manifest.json` changed on disk. The unchanged scene shows the new Waiting. |
| `09-theme-updated`, `godot-new-margins.png` | New margins reach the same scene and no PNG is written. |
| `10-theme-edited-outside` | After a restart without a connection, an edited Theme is reported and not overwritten until asked. |

## Gotchas

- Godot needs a window to draw on macOS. The proof opens it outside the desktop and without focus.
- Godot's import recolours fully clear pixels, so visible pixels are compared.
