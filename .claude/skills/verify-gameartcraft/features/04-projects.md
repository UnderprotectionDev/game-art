# Projects and Project Folders

Spec folder `docs/specs/1-mvp/04-projects/` · Journey `journeys/projects.verify.ts`

## Sub-features

- Create a project inside a chosen folder and keep its existing files.
- Recover a populated Library after closing the project.
- Explain why a second instance cannot write, then acquire ownership when the first releases it.

## How to get to it (user POV)

Choose **Create project**, enter a **Project name**, choose a folder and select **Create Project**. Use **Import PNG** to add a Source. Try **Open project…** on the same folder in a second instance. After the first instance uses **Project switcher → Close Project**, select **Retry** in the second and check **Candidates**.

## Driving it with Playwright (verify-gameartcraft)

Launch two sessions and point both folder pickers at the first session's project folder. Capture the second session's ownership alert and the reopened Candidate preview. Compare the bytes in `gameartcraft.json`, `assets/<source-folder>/source.png` and `source.generation.json` before contention and after reopen.

## Gotchas

Keep the first session alive until both sessions finish their checks. Closing the project releases the write lock. Closing the harness session also deletes its scratch directory.
