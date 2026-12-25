# Single PNG import

Spec [07-png-import](../../../../docs/specs/mvp-01-single-image-production/07-png-import/spec.md) · Journey [import.verify.ts](../journeys/import.verify.ts).

## Sub-features

- Preview one external PNG before importing it.
- Drop one PNG anywhere on the window to start the same import.
- Preserve the original while creating a project Source and an approval-pending Candidate.
- Recover and edit the same Candidate after moving the external PNG.
- Close the Project while a large PNG is still being imported. Nothing from that import is saved.

## How to get to it (user POV)

In **Library**, choose **Import PNG**, pick a file, and select **Import and edit**. To recover the result, close the Project with the **Project switcher**, move the original PNG, and use **Open Project**. Select the Candidate and choose **Open in Editor**.

## Driving it with Playwright (verify-gameartcraft)

Use `pickPath` for the file and project folder. **Selected PNG preview** appears before `assets/` exists. After confirmation, compare the external bytes with `assets/<id>/source.png` and verify `source.generation.json` records an import. The same Candidate ID and **Approval pending** appear after reopening offline.

For a drop, send `Input.dispatchDragEvent` (`dragEnter`, `dragOver`, `drop`) with `files: [path]` through a CDP session. A `DataTransfer` built in the page has no file path, so the app rejects it.

## Gotchas

A drop takes one `.png` file. Several files or another type show a message and import nothing. A drop does nothing while a dialog is open.

The external file picker only prepares a preview. Wait for **Import and edit** to open **Image editor** before reading the saved files.

The import header shortens long file paths with `~` and a middle ellipsis. Match the full external path with `getByTitle`, not `getByText`.

The Close journey writes a PNG of about 100 MB made of noise. A smaller or compressible file is imported before Close is pressed, so the journey would prove nothing.
