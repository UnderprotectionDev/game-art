import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { unixProviderPath } from "./offline-codex-environment";

function fixture(capability: boolean) {
  return `#!/bin/sh
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"codex-cli/0.174.0"}}'
read -r line
read -r line
echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":${capability},"webSearch":true}}'
read -r line
`;
}

test("diagnosis distinguishes general image capability from tool verification", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("codex-bin");
  mkdirSync(fixtures, { recursive: true });
  const installed = resolve(fixtures, "codex");
  writeFileSync(installed, fixture(true), { mode: 0o755 });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = unixProviderPath(fixtures, env.PATH);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  try {
    const page = await desktopApp.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
    await expect(page.getByText("First job", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Choose Codex executable" })
    ).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "Connection details" })
    ).toBeVisible();
    if (process.env.PACKAGED_SMOKE === "1") {
      await page.screenshot({
        path: test.info().outputPath("ai-connection.png"),
      });
    }
    writeFileSync(installed, fixture(false), { mode: 0o755 });
    await page.getByRole("button", { name: "Recheck" }).click();
    await expect(page.getByText("Unsupported", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Generation and AI Edit are unavailable/u)
    ).toBeVisible();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toHaveCount(0);
  } finally {
    await closeApp(desktopApp);
  }
});
