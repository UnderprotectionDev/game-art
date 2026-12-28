import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { unixProviderPath } from "./offline-codex-environment";

const fixture = `#!/bin/sh
if [ "$1" = "login" ]; then touch "$0.signed-in"; exit $?; fi
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}'
read -r line
read -r line
account() {
  if [ -f "$0.signed-in" ]; then
    printf '%s\\n' '{"id":'$1',"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}'
  else
    printf '%s\\n' '{"id":'$1',"result":{"account":null,"requiresOpenaiAuth":true}}'
  fi
}
account 2
read -r line
case "$line" in
  *'"method":"modelProvider/capabilities/read"'*)
    echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
    ;;
  *) exit 1;;
esac
read -r line
`;

test("signed-out Codex shows codex login and a recheck detects the new session", async () => {
  const packaged = process.env.PACKAGED_SMOKE === "1";
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  const fixtures = test.info().outputPath("codex login's bin");
  mkdirSync(fixtures, { recursive: true });
  const binary = resolve(fixtures, "codex");
  writeFileSync(binary, fixture, { mode: 0o755 });
  env.PATH = unixProviderPath(fixtures, env.PATH);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
    packaged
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
    const details = page.getByRole("region", { name: "Connection details" });
    await expect(
      details.getByText("Discovered", { exact: true })
    ).toBeVisible();
    await expect(
      details.getByText("Protocol verified", { exact: true })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Codex connection" })
        .getByText("Not signed in", { exact: true })
    ).toBeVisible();
    // Sign-in happens in Codex: the app only shows the command.
    await expect(page.locator(".connection-command code")).toHaveText(
      /codex login$/u
    );
    await expect(
      page.getByRole("button", { name: "Sign in with ChatGPT" })
    ).toHaveCount(0);
    await desktopApp.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({
          canceled: false,
          filePaths: [file],
        });
    }, binary);
    await page
      .getByRole("button", { name: "Choose Codex executable", exact: true })
      .click();
    await expect(details.getByText("Selected", { exact: true })).toBeVisible();
    const escapedPath = binary.replace("login's", "login'\\''s");
    await expect(page.locator(".connection-command code")).toHaveText(
      `$ '${escapedPath}' login`
    );
    await expect(
      page.getByText(`'${escapedPath}' login --device-auth`, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/ChatGPT session detected/u)).not.toBeVisible();
    execFileSync(binary, ["login"]);
    await page
      .getByRole("button", { name: /Recheck/u })
      .first()
      .click();
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
  } finally {
    await closeApp(desktopApp);
  }
});
