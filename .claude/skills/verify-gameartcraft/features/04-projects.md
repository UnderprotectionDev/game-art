# Projects and Project Folders

Spec folder `docs/specs/mvp-01-single-image-production/04-projects/` · Journeys `journeys/projects.verify.ts`, `journeys/everyday-use.verify.ts`, `journeys/damaged-records.verify.ts`, `journeys/large-project.verify.ts`

## Sub-features

- Create a project inside a chosen folder and keep its existing files.
- Recover a populated Library after closing the project.
- Explain why a second instance cannot write, then acquire ownership when the first releases it.
- Reopen a recent project from the start screen or the **Project switcher**. An unreachable folder stays listed. **Remove … from recent projects** changes only the list.
- Switch projects while one is open. The other folder is read first; without a readable project a message appears and the open project stays.
- Use the menu keys: ⌘O, ⇧⌘N, ⇧⌘W, ⌘1–4, ⌘K, ⌘I. **Shortcuts** in the status bar or ⌘/ lists them.
- Open a project with damaged records: the Library notice counts them, **Show files** groups the paths under each reason with its count, healthy Assets still edit and export.
- Import, approve, export and inspect a PNG in a project with 300 approved Assets.

## How to get to it (user POV)

Choose **Create project**, enter a **Project name**, choose a folder and select **Create Project**. Use **Import PNG** to add a Source. Try **Open project…** on the same folder in a second instance. After the first instance uses **Project switcher → Close Project**, select **Retry** in the second and check **Candidates**.

## Driving it with Playwright (verify-gameartcraft)

Launch two sessions and point both folder pickers at the first session's project folder. Capture the second session's ownership alert and the reopened Candidate preview. Compare the bytes in `gameartcraft.json`, `assets/<source-folder>/source.png` and `source.generation.json` before contention and after reopen.

Damaged records require `GAC_VERIFY_DAMAGED_PROJECT` to point to a folder with missing or broken records. The journey opens a copy, resizes to 774 px, expands **Show files**, and checks the missing PNG paths and the folder sent by **Show project in Finder**. It returns to the wide layout, edits and exports the Asset named by `GAC_VERIFY_HEALTHY_ASSET` (the first unnamed Asset by default), then checks that every pre-existing file is byte-identical. Without the variable the journey is skipped. The project reopen test covers a fixture with a missing Source.

The large project journey writes 300 approved Assets, each with its own imported Candidate, before it opens the folder. It records how long each step takes in `notes.md`. Run it on the packaged app when record reading or the file pickers change.

## Gotchas

Recent projects live in `user-data/desktop-state.json`. Close the first session with `keepRoot` and launch again on the same root to see them.

Keep the first session alive until both sessions finish their checks. Closing the project releases the write lock. Closing the harness session also deletes its scratch directory.
