---
name: verify-gameartcraft
description: Drive the real GameArtCraft Electron desktop app the way a user does (create a project, import or generate art, edit, approve, export) and keep screenshots, notes and written files as proof. Use to prove an MVP 1 or MVP 2 desktop change works end to end, after unit and e2e tests pass, or when a subagent claims a UI change is done.
---

# Verify GameArtCraft

This skill proves desktop behaviour on the compiled Electron app, not on components. Every journey launches its own hidden instance with its own user data and project folder, drives it through the UI with Playwright, checks what landed on disk, and keeps the evidence. It never touches the user's real Codex account or projects.

Run all commands from the repository or worktree root. On Windows the fake provider needs `bun.exe` on PATH. If npm installed only a command shim on PATH, add the binary directory for this PowerShell session before running the journeys.

```powershell
$bunBin = Join-Path (npm.cmd root -g) 'bun/bin'
if (Test-Path (Join-Path $bunBin 'bun.exe')) {
  $env:Path = "$bunBin;$env:Path"
}
Get-Command bun.exe
```

## 1. Doctor

```sh
bun .claude/skills/verify-gameartcraft/doctor.ts
```

`doctor: ok` means the Electron binary, native addon and desktop build exist and are newer than their sources. Any other line names the fix, usually `bun run build:desktop`. Run doctor first, and again whenever a journey fails in a way that looks unrelated to your change: a stale build shows old UI.

## 2. Launch and drive

```sh
unset ELECTRON_RUN_AS_NODE
bunx playwright test -c .claude/skills/verify-gameartcraft/playwright.config.ts journeys/png-export.verify.ts
```

- Omit the final file argument to select every journey. Add `--list` to inspect test names without launching Electron. Name the journeys for the feature you changed; the [feature map](features/README.md) says which file covers which spec area.
- `ELECTRON_RUN_AS_NODE` is exported by T3 and other Electron shells and turns Electron into Node; the harness strips it, unset it anyway.
- Windows stay hidden and never take focus (`GAC_BACKGROUND_TEST=1`, set by the config). Use `GAC_SHOW_TEST_WINDOWS=1` only when the user asks to watch.
- Packaged app instead of the dev build: `bun run package:smoke` once (`bun run package:smoke:win` on Windows), then add `GAC_VERIFY_PACKAGED=1`. The Windows package is only for local checks. macOS is the published platform.
- For the state-machine and design-variant audits only, also run `bun --filter @gameartcraft/desktop build --mode ux-audit`. Those audit configs select the separate renderer in hidden Electron. The application package excludes it.
- Ready means usable: `launchApp()` waits for the start screen's **Create project** button and asserts the window is hidden and unfocused in background mode.

Instances are independent (temp user-data and project folders), so two runs can go side by side. Playwright runs journeys one at a time inside a run.

## 3. Write a journey

Put new journeys in `journeys/<area>.verify.ts`. Start from [`journeys/png-export.verify.ts`](journeys/png-export.verify.ts) and the API in [`harness.ts`](harness.ts):

| Call | Use |
| --- | --- |
| `launchApp({ codex })` | `codex: "offline"` (default) makes Codex unavailable. `"fake"` starts the e2e fake app-server, compiled to `codex.exe` with `bun` on Windows; steer request `n` with `plan(n, mode, png)` and `release(n)` |
| `launchApp({ root })` with `scratchRoot()` | launch on prepared app data (`user-data/`) or on the root an earlier session kept with `close({ keepRoot: true })`; delete that root yourself |
| `pickPath(path)` / `saveTo(path, button)` | answer the next native open / save dialog (and the replace prompt) |
| `answerMessages(buttons)` / `dialogLog()` | press one button index per native message box, in order / read the messages shown |
| `activate(locator)` | focus and press Enter, the keyboard path the app supports |
| `capture(label)` / `note(line)` | numbered screenshot / line in `notes.md`, both kept as evidence |
| `projectFolder`, `root` | empty project folder, and scratch space removed on `close()` |

`bun run format:check` and `bun run lint` cover these files; the root typecheck does not, so also run `bunx tsc -p .claude/skills/verify-gameartcraft`.

Selectors: use roles and accessible names (`getByRole("button", { name: "Import PNG" })`). The e2e tests in `apps/desktop/tests/*.e2e.test.ts` already use the current names; copy from them.

For approved animation PNGs, use the [sprite sheet journey](journeys/sprite-sheet.verify.ts). It shares the fake walk, approval and project reopening steps with clip editing, and compares the PNG on disk with the approved pose files.

Set `GAC_VERIFY_GODOT` before running the full suite. Without it, some Godot tests skip and others record that engine checks did not run.

For [Godot TileSet delivery](features/29-godot-tileset.md), set `GAC_VERIFY_GODOT` to the Godot 4.8 executable and run [godot-tileset.verify.ts](journeys/godot-tileset.verify.ts). Each test uses its own Godot project and keeps the saved maps, renders and engine reports. On Windows the renderer opens on an isolated desktop.

For the whole of MVP 2 in one project, set `GAC_VERIFY_GODOT` and run [mvp2.verify.ts](journeys/mvp2.verify.ts) on the packaged app. It makes the project with fake Codex, closes it, and repeats the local work offline.

## 4. Evidence and proof standard

Evidence goes to `test-results/verify-gameartcraft/<GAC_VERIFY_RUN>/<test>/`: numbered screenshots, `notes.md`, copies of files the journey wrote (the scratch root is deleted), and Playwright's failure trace. Use a unique label for each run. Playwright cleans the output directory when a label is reused. Omit `GAC_VERIFY_RUN` to use the timestamp generated by the config.

A proof:

- drives the real user path through the UI; no IPC calls, internal setters or test-only endpoints. Native dialogs are answered only through `pickPath`/`saveTo`/`answerMessages`;
- captures the action and the resulting state, not only the last screen;
- checks side effects on disk next to the screen: project files, sidecar JSON, exported PNG bytes (`pngSize` in the export journey reads the IHDR), originals left untouched;
- uses AI only through `codex: "fake"`.

When the app does not do what the spec says, the journey keeps failing and the gap goes into that feature's **Gotchas**. Never weaken a journey to make it pass.

## 5. Cleanup

`close()` closes only the Electron instance its session started and deletes that session's scratch root. Evidence stays. If a run was killed mid-way, identify the interrupted session's scratch root and remove only that directory. Never kill Electron or GameArtCraft by process name, the user may have their own instance open.

## 6. Keep the map honest

Each delivered spec area of `docs/specs/mvp-01-single-image-production/` and `docs/specs/mvp-02-godot-game-assets/` has a file in [`features/`](features/README.md). When a change adds or renames a user-facing control, update the journey and the feature file in the same change. Run `/pstack:maintain-verification-skill` to re-check the map against the app.
