import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { javascriptCodexEnvironment } from "./offline-codex-environment";

const fixture = `#!/usr/bin/env node
import { existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
const signedIn = (process.platform === "win32" ? process.execPath : process.argv[1]) + ".signed-in";
if (process.argv[2] === "login") {
  writeFileSync(signedIn, "");
} else if (process.argv[2] === "--version") {
  console.log("codex-cli 0.174.0");
} else {
  createInterface({input:process.stdin}).on("line",line=>{
    const {id,method}=JSON.parse(line);
    if(id===undefined)return;
    let result;
    if(method==="initialize") result={codexHome:process.env.CODEX_HOME,platformFamily:"unix",platformOs:"macos",userAgent:"fixture"};
    else if(method==="account/read") result={account:existsSync(signedIn)?{type:"chatgpt",email:null,planType:"pro"}:null,requiresOpenaiAuth:true};
    else if(method==="modelProvider/capabilities/read") result={imageGeneration:true,webSearch:true};
    else return;
    console.log(JSON.stringify({id,result}));
  });
}
`;

test("signed-out Codex shows codex login and a recheck detects the new session", async () => {
  const packaged = process.env.PACKAGED_SMOKE === "1";
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("codex login's bin");
  mkdirSync(fixtures, { recursive: true });
  const windows = process.platform === "win32";
  const binary = resolve(fixtures, windows ? "codex.exe" : "codex");
  const env = javascriptCodexEnvironment(
    fixtures,
    resolve(fixtures, "home"),
    fixture
  );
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
    const executable = windows
      ? `& '${binary.replaceAll("'", "''")}'`
      : `'${binary.replaceAll("'", "'\\''")}'`;
    await expect(page.locator(".connection-command code")).toHaveText(
      `${windows ? "PS>" : "$"} ${executable} login`
    );
    await expect(
      page.getByText(`${executable} login --device-auth`, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/ChatGPT session detected/u)).not.toBeVisible();
    if (windows) {
      await expect(
        page.getByText("Run the command in PowerShell, then recheck")
      ).toBeVisible();
      execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", `${executable} login`],
        { windowsHide: true }
      );
    } else {
      execFileSync(binary, ["login"]);
    }
    await page
      .getByRole("button", { name: /Recheck/u })
      .first()
      .click();
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
  } finally {
    await closeApp(desktopApp);
  }
});
