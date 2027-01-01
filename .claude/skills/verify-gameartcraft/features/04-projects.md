# Projects and Project Folders

Spec folder `docs/specs/mvp-01-single-image-production/04-projects/` · Journeys `journeys/projects.verify.ts`, `journeys/everyday-use.verify.ts`, `journeys/damaged-records.verify.ts`, `journeys/large-project.verify.ts`

## Sub-features

- Create a project inside a chosen folder and keep its existing files.
- Submit with no name and then no folder. Cancel, verify focus returns to **Create project** and press Enter to start again. Cancel a failed open and verify focus returns to **Open project**.
- Recover a populated Library after closing the project.
- Explain why a second instance cannot write, then acquire ownership when the first releases it.
- Reopen a recent project from the start screen or the **Project switcher**. An unreachable folder stays listed. **Remove … from recent projects** changes only the list.
- Switch projects while one is open. The other folder is read first; without a readable project a message appears and the open project stays.
- Use the menu keys: ⌘O, ⇧⌘N, ⇧⌘W, ⌘1–5, ⌘K, ⌘I. **Shortcuts** in the status bar or ⌘/ lists them.
- Check ⌘1–5 in order against Library, Generate, Tilesets, Jobs and Art Direction. On Windows use Ctrl.
- Open **Keyboard shortcuts** and check that it includes the help shortcut and **Nine-slice** under Editor tools.
- Create two projects with the same name in different folders. Verify the switcher shows the other folder and the start screen identifies a missing folder. Removing the last recent entry returns focus to **Open project**.
- Open a project with damaged records: the Library notice counts them, **Show files** groups the paths under each reason with its count, healthy Assets still edit and export.
- Import, approve, export and inspect a PNG in a project with 300 approved Assets.
- After **Create project** picks a folder, the keyboard stays in the form. **Project already in use** names the folder that another GameArtCraft window owns; **Retry** opens it once that window lets go.

## How to get to it (user POV)

Choose **Create project**, enter a **Project name**, choose a folder and select **Create Project**. Use **Import PNG** to add a Source. Try **Open project…** on the same folder in a second instance. After the first instance uses **Project switcher → Close Project**, select **Retry** in the second and check **Candidates**.

## Driving it with Playwright (verify-gameartcraft)

Launch two sessions and point both folder pickers at the first session's project folder. Capture the second session's ownership alert and the reopened Candidate preview. Compare the bytes in `gameartcraft.json`, `assets/<source-folder>/source.png` and `source.generation.json` before contention and after reopen.

The damaged-records journey opens a disposable copy of the damaged-project fixture. It checks the missing PNG and dependent records at 774 px, verifies the folder passed to Finder or File Explorer, then opens Amber knight R2 in the editor and exports it. The original project files retain their hashes. A second journey searches Previous revisions and Imported PNGs separately. To use a different project with these records, set `GAC_VERIFY_DAMAGED_PROJECT` and optionally `GAC_VERIFY_HEALTHY_ASSET` (defaults to the first unnamed Asset for external projects).

The large project journey writes 300 approved Assets, each with its own imported Candidate, before it opens the folder. It records how long each step takes in `notes.md`. Run it on the packaged app when record reading or the file pickers change.

## Gotchas

Closing a project, also for **Create project** (Ctrl+Shift+N), asks first while a job still has work. It names the job. Closing stops the running request (**Stop jobs and close**). Candidates that were never sent wait for **Continue** after reopening, so a job that only has those closes without a question.

Recent projects live in `user-data/desktop-state.json`. Close the first session with `keepRoot` and launch again on the same root to see them.

Keep the first session alive until both sessions finish their checks. Closing the project releases the write lock. Closing the harness session also deletes its scratch directory.
