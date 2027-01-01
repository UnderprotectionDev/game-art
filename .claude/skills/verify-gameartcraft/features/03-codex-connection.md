# Codex Connection and Status Checks

Spec folder `docs/specs/mvp-01-single-image-production/03-codex-connection/` · Journeys `journeys/connection.verify.ts` and `journeys/worker-recovery.verify.ts`

## Sub-features

- Diagnose the selected executable and display its CLI version.
- On Windows, check the PowerShell command for the selected executable. Switching accounts must only start login after logout succeeds.
- Explain a missing executable and recover through the file picker. On Windows the message should name `codex.exe` and omit Finder and Dock instructions.
- Confirm the image tool with the first successful generation.
- Retry the local worker after automatic recovery stops and reopen the saved project.
- Reload the workspace after the window crashes, and choose **Reload workspace** or **Quit** when it crashes again within a minute.

## How to get to it (user POV)

Open a project and select **AI Connection** in the status bar. Use **Choose Codex executable** under **Runtime & account**. The status bar and AI Connection show **Connected**. Before the first successful generation, the Codex status tooltip and AI Connection both say that image tool availability is unverified. Submit one candidate from **Generate**, open **View job** while it runs and return to **AI Connection** to confirm the tool was verified in a turn.

When the local worker fails repeatedly, **Local worker unavailable** appears. Select **Retry connection**, then reopen the saved project when the launcher returns.

## Driving it with Playwright (verify-gameartcraft)

Launch with `codex: "fake"`. Use `pickPath()` to select a missing executable, then the fake `bin/codex`. Check the diagnostics and capture both states. Use `plan(1, "pending")` to hold the first fake turn before it emits any image evidence. Check the normal waiting stage, the Generate lock reason and **View job**, then release the turn from the open job detail. Check `codex-home/count` in the session scratch directory.

The local worker journey creates a project and makes replacement worker processes exit at launch. Capture **Local worker unavailable**. Restore worker startup, activate **Retry connection** with the keyboard, and capture the restored launcher before reopening the project. Check the application and core versions, write ownership and the saved manifest.

The renderer journey crashes the window process three times and answers the native messages with `answerMessages()`. It checks the first notice, **Quit** followed by **Keep working**, and **Reload workspace**. After each crash the project must be writable and its manifest unchanged.

Verify that Escape and Back return keyboard focus to the status bar's **AI Connection** and to **Open AI Connection** in **Generate**. Fixing the connection removes the Generate opener, so Back returns focus to the status bar.

## Gotchas

The fake starts with a signed-in ChatGPT account. This journey covers executable selection and first-turn verification. The separate `codex-login.e2e.test.ts` exercises the Terminal command for a selected executable with spaces and an apostrophe in its path. Real sign-in and CLI compatibility require separate evidence.

After a verified job, turn **Enable Codex** off and back on. **Last image job in this session** should show no observation when the new connection is ready. The previous job should still open from **Jobs**.
