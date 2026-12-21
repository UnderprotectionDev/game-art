# Projects and Project Folders

Spec folder `docs/specs/1-mvp/04-projects/` · Journeys `journeys/projects.verify.ts`, `journeys/damaged-records.verify.ts`

## Sub-features

- Create a project inside a chosen folder and keep its existing files.
- Recover a populated Library after closing the project.
- Explain why a second instance cannot write, then acquire ownership when the first releases it.
- Open a project with damaged records: the Library notice counts them, **Show files** groups the paths under each reason with its count, healthy Assets still edit and export.

## How to get to it (user POV)

Choose **Create project**, enter a **Project name**, choose a folder and select **Create Project**. Use **Import PNG** to add a Source. Try **Open project…** on the same folder in a second instance. After the first instance uses **Project switcher → Close Project**, select **Retry** in the second and check **Candidates**.

## Driving it with Playwright (verify-gameartcraft)

Launch two sessions and point both folder pickers at the first session's project folder. Capture the second session's ownership alert and the reopened Candidate preview. Compare the bytes in `gameartcraft.json`, `assets/<source-folder>/source.png` and `source.generation.json` before contention and after reopen.

Damaged records: set `GAC_VERIFY_DAMAGED_PROJECT` to a folder with missing or broken records (for example a temp copy of a user's project). The journey copies it again, opens the copy with **Open project…**, expands the notice, checks missing PNG paths and the folder sent to Finder, opens the Asset named by `GAC_VERIFY_HEALTHY_ASSET` (the first unnamed Asset by default) with **Edit locally**, exports it and checks every pre-existing file is byte-identical. Without the variable the journey is skipped; `apps/desktop/tests/project-reopen.e2e.test.ts` covers the fixture case.

## Gotchas

Keep the first session alive until both sessions finish their checks. Closing the project releases the write lock. Closing the harness session also deletes its scratch directory.
