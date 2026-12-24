# Codex Connection and Status Checks

Spec folder `docs/specs/mvp-01-single-image-production/03-codex-connection/` · Journey `journeys/connection.verify.ts`

## Sub-features

- Diagnose the selected executable and display its CLI version.
- Explain a missing executable and recover through the file picker.
- Confirm the image tool with the first successful generation.

## How to get to it (user POV)

Open a project and select **AI Connection** in the status bar. Use **Choose Codex executable** under **Runtime & account**. The status bar and AI Connection show **Connected**. Before the first successful generation, the Codex status tooltip and AI Connection both say that image tool availability is unverified. Submit one candidate from **Generate**, open **View job** while it runs and return to **AI Connection** to confirm the tool was verified in a turn.

## Driving it with Playwright (verify-gameartcraft)

Launch with `codex: "fake"`. Use `pickPath()` to select a missing executable, then the fake `bin/codex`. Check the diagnostics and capture both states. Use `plan(1, "pending")` to hold the first fake turn before it emits any image evidence. Check the normal waiting stage, the Generate lock reason and **View job**, then release the turn from the open job detail. Check `codex-home/count` in the session scratch directory.

Verify that Escape and Back return keyboard focus to the status bar's **AI Connection** and to **Open AI Connection** in **Generate**. Fixing the connection removes the Generate opener, so Back returns focus to the status bar.

## Gotchas

The fake starts with a signed-in ChatGPT account. This journey covers executable selection and first-turn verification. The separate `codex-login.e2e.test.ts` exercises the Terminal command for a selected executable with spaces and an apostrophe in its path. Real sign-in and CLI compatibility require separate evidence.

After a verified job, turn **Enable Codex** off and back on. **Last image job in this session** should show no observation when the new connection is ready. The previous job should still open from **Jobs**.
