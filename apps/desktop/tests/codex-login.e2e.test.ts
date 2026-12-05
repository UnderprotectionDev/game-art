import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

const authUrl = "https://auth.openai.com/oauth/authorize?state=fixture";

const fixture = `#!/bin/sh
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
  *'"method":"account/login/start"'*)
    if [ -f "$0.reject-url" ]; then
      echo '{"id":3,"result":{"type":"chatgpt","loginId":"fixture","authUrl":"https://auth.openai.com/oauth/authorize?state=fixture#unexpected-fragment"}}'
      read -r line
      echo '{"id":4,"result":{"status":"canceled"}}'
      exit
    fi
    echo '{"id":3,"result":{"type":"chatgpt","loginId":"fixture","authUrl":"${authUrl}"}}'
    until [ -f "$0.signed-in" ]; do sleep 0.05; done
    echo '{"method":"account/login/completed","params":{"loginId":"fixture","success":true,"error":null}}'
    read -r line
    account 4
    ;;
  *'"method":"modelProvider/capabilities/read"'*)
    echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
    ;;
  *) exit 1;;
esac
read -r line
`;

test("native browser sign-in is user initiated, restricted and rechecked", async () => {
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
  const fixtures = test.info().outputPath("codex-login-bin");
  mkdirSync(fixtures, { recursive: true });
  const binary = resolve(fixtures, "codex");
  writeFileSync(binary, fixture, { mode: 0o755 });
  writeFileSync(`${binary}.reject-url`, "");
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const desktopApp = await electron.launch(
    packaged
      ? {
          env,
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop] }
  );
  try {
    const page = await desktopApp.firstWindow();
    // Stub the OS browser boundary; never open a real account or URL.
    const opened = test.info().outputPath("opened-url");
    await desktopApp.evaluate(({ shell }, file) => {
      shell.openExternal = async (url) => {
        process.getBuiltinModule("node:fs")?.writeFileSync(file, url);
        await Promise.resolve();
      };
    }, opened);
    const signIn = page.getByRole("button", { name: "Sign in with ChatGPT" });
    await expect(signIn).toBeEnabled();
    expect(existsSync(opened)).toBeFalsy();
    await signIn.click();
    await expect(
      page.getByText(/Could not start browser sign-in/u)
    ).toBeVisible();
    expect(existsSync(opened)).toBeFalsy();
    unlinkSync(`${binary}.reject-url`);
    await expect(signIn).toBeEnabled();
    await signIn.focus();
    await signIn.press("Enter");
    await expect(
      page.getByText(/Complete sign-in in your browser/u)
    ).toBeVisible();
    expect(readFileSync(opened, "utf-8")).toBe(authUrl);
    await expect(page.getByText(/ChatGPT session detected/u)).not.toBeVisible();
    // The provider completes its own browser flow; the app must recheck.
    writeFileSync(`${binary}.signed-in`, "");
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
    await expect(page.getByText(/state=fixture/u)).not.toBeVisible();
  } finally {
    await desktopApp.close();
  }
});
