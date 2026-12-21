# Codex Connection and Status Checks

Spec folder `docs/specs/mvp-01-single-image-production/03-codex-connection/` · Journey `journeys/connection.verify.ts`

## Sub-features

- Diagnose the selected executable and display its CLI version.
- Explain a missing executable and recover through the file picker.
- Confirm the image tool with the first successful generation.

## How to get to it (user POV)

Open a project and select **AI Connection** in the status bar. Use **Choose Codex executable** under **Runtime & account**. A valid connection starts at **Verify on first job**. Submit one candidate from **Generate**, then return to **AI Connection** to confirm the tool was verified in a turn.

## Driving it with Playwright (verify-gameartcraft)

Launch with `codex: "fake"`. Use `pickPath()` to select a missing executable, then the fake `bin/codex`. Check the diagnostics and capture both states. After submitting one candidate, check `codex-home/count` in the session scratch directory.

## Gotchas

The fake starts with a signed-in ChatGPT account. This journey covers executable selection and first-turn verification. The separate `codex-login.e2e.test.ts` exercises the Terminal command for a selected executable with spaces and an apostrophe in its path. Real sign-in and CLI compatibility require separate evidence.

After a verified job, turn **Enable Codex** off and back on. **Last image job in this session** should show no observation when the new connection is ready. The previous job should still open from **Jobs**.
