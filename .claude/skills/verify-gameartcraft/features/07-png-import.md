# Single PNG import

Spec [07-png-import](../../../../docs/specs/mvp-01-single-image-production/07-png-import/spec.md) · Journey [import.verify.ts](../journeys/import.verify.ts).

## Sub-features

- Preview one external PNG before importing it.
- Choose a sprite size: 16, 32, 64, 128, **Custom** or **Source size**. Sizes that are not smaller than the source are not offered.
- Keep the file name, mode and sprite size through a restart. An import that needs another size asks for **Prepare at 64×64** instead of approval.
- Start from the art's own size when the PNG is an exact enlargement: "This art is 32×32, enlarged 16×."
- Recognize a PNG the Project already has: open its newest work (**Open C-1234 · 64×64**, or the Asset by name) or **Import again**.
- Start on the main button, and give focus back to **Import PNG** on **Cancel** or Escape.

- Drop one PNG anywhere on the window to start the same import.

- Preserve the original while creating a project Source and an approval-pending Candidate.
- Recover and edit the same Candidate after moving the external PNG.
- Close the Project while a large PNG is still being imported. Nothing from that import is saved.

## How to get to it (user POV)

In **Library**, choose **Import PNG**, pick a file, and select **Import and edit**. To recover the result, close the Project with the **Project switcher**, move the original PNG, and use **Open Project**. Select the Candidate, titled with its file name, and choose **Open in Editor**. If it still needs its sprite size, choose **Prepare at …** to open Grid. Import the same file again to see **Already in this project**. Its main button names what it opens: the newest unapproved result, the Asset, or the import itself when nothing was made from it.

## Driving it with Playwright (verify-gameartcraft)

Use `pickPath` for the file and project folder. **Selected PNG preview** appears before `assets/` exists. After confirmation, compare the external bytes with `assets/<id>/source.png` and verify `source.generation.json` records an import. The same Candidate ID, its file name and **Approval pending** (**Needs a size** when another sprite size was chosen) appear after reopening offline.

For a drop, send `Input.dispatchDragEvent` (`dragEnter`, `dragOver`, `drop`) with `files: [path]` through a CDP session. A `DataTransfer` built in the page has no file path, so the app rejects it.

## Gotchas

**Sprite width** and **Sprite height** exist only after **Custom** is pressed. The editor's Grid tool keeps its own **Target width** and **Target height**.

Importing one file twice in a journey stops at **Already in this project**. Press **Import again** to go on.

A drop takes one `.png` file. Several files or another type show a message and import nothing. A drop does nothing while a dialog is open.

The external file picker only prepares a preview. Wait for **Import and edit** to open **Image editor** before reading the saved files.

The import header shortens long file paths with `~` and a middle ellipsis. Match the full external path with `getByTitle`, not `getByText`.

The Close journey writes a PNG of about 100 MB made of noise. A smaller or compressible file is imported before Close is pressed, so the journey would prove nothing.
