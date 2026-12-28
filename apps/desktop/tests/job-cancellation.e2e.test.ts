import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";
import type { BrowserWindow } from "electron";

import { captureApproval } from "./approval-evidence";
import { closeApp, terminateTestApp, test } from "./close-app";
import {
  inSequence,
  jobStatus,
  openJob,
  slotCard,
  slotFacts,
  tabTo,
} from "./jobs-ui-helpers";
import { unixProviderPath } from "./offline-codex-environment";

function provider(home: string, png: string) {
  return `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
const home = ${JSON.stringify(home)};
const png = ${JSON.stringify(png)};
if (process.argv[2] === "--version") {
  console.log("codex-cli 0.174.0");
  process.exit(0);
}
const send = value => console.log(JSON.stringify(value));
let threadId, turnId, number;
const lines = readline.createInterface({input:process.stdin});
lines.on("line", line => {
  const {id, method} = JSON.parse(line);
  const response = result => send({id,result});
  switch(method) {
    case "initialize": response({codexHome:home,platformFamily:"unix",platformOs:"macos",userAgent:"fixture"}); break;
    case "account/read": response({requiresOpenaiAuth:true,account:{type:"chatgpt",email:null,planType:"pro"}}); break;
    case "modelProvider/capabilities/read": response({imageGeneration:true,webSearch:true}); break;
    case "account/rateLimits/read": response({rateLimits:{limitId:"codex",primary:{usedPercent:0}}}); break;
    case "config/read": response({config:{}}); break;
    case "thread/start":
      number = fs.existsSync(path.join(home,"requests")) ? Number(fs.readFileSync(path.join(home,"requests"),"utf-8"))+1 : 1;
      threadId = "thread-"+number; turnId = "turn-"+number;
      response({thread:{id:threadId,environments:[]}}); break;
    case "mcpServerStatus/list": response({data:[],nextCursor:null}); break;
    case "turn/start": {
      fs.writeFileSync(path.join(home,"requests"),String(number));
      if (fs.existsSync(path.join(home,"stall"))) {
        fs.writeFileSync(path.join(home,"owned-pid"),String(process.pid));
        setInterval(()=>{},1000); // intentionally ignore EOF until killed
      }
      response({turn:{id:turnId,status:"inProgress"}});
      if (fs.existsSync(path.join(home,"lost-turn"))) {
        lines.close();
        process.stdin.destroy();
        return;
      }
      if (fs.existsSync(path.join(home,"cancel-timeout"))) break;
      const publish = () => {
        const artifact = path.join(home,"generated_images",threadId,"image.png");
        fs.mkdirSync(path.dirname(artifact),{recursive:true});
        const corrupt = fs.existsSync(path.join(home,"corrupt"));
        if (corrupt) fs.writeFileSync(artifact,"not a PNG");
        else fs.copyFileSync(png,artifact);
        send({method:"item/started",params:{threadId,turnId,item:{type:"imageGeneration",id:"image",status:"in_progress"}}});
        const completed = {method:"item/completed",params:{threadId,turnId,item:{type:"imageGeneration",id:"image",status:"completed",savedPath:artifact}}};
        send(completed);
        send(completed);
        if (corrupt) send({method:"turn/completed",params:{threadId,turn:{id:turnId,status:"completed",error:null}}});
      };
      const holdPng = path.join(home,"hold-png");
      if (fs.existsSync(holdPng)) {
        const timer = setInterval(() => {
          if (fs.existsSync(holdPng)) return;
          clearInterval(timer);
          publish();
        }, 25);
        lines.once("close", () => clearInterval(timer));
      } else {
        publish();
      }
      break;
    }
    case "turn/interrupt":
      fs.appendFileSync(path.join(home,"interrupts"),"interrupt\\n");
      response({});
      if (!fs.existsSync(path.join(home,"stall")) && !fs.existsSync(path.join(home,"cancel-timeout"))) send({method:"turn/completed",params:{threadId,turn:{id:turnId,status:"interrupted",error:null}}});
      break;
  }
});
`;
}

test("cancellation, timeout and shutdown preserve only checked PNGs without replaying requests", async () => {
  test.setTimeout(60_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const home = test.info().outputPath("provider");
  const fixtures = test.info().outputPath("bin");
  const folder = test.info().outputPath("project");
  for (const directory of [home, fixtures, folder]) {
    mkdirSync(directory, { recursive: true });
  }
  const png = resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
  );
  writeFileSync(resolve(fixtures, "codex"), provider(home, png), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = unixProviderPath(fixtures, env.PATH);
  const userData = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const holdPng = resolve(home, "hold-png");
  const requestCountPath = resolve(home, "requests");
  const launch = async () =>
    await electron.launch(
      process.env.PACKAGED_SMOKE === "1"
        ? {
            env,
            args: [userData],
            executablePath: resolve(
              desktop,
              "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
            ),
          }
        : { env, executablePath: electronPath, args: [desktop, userData] }
    );
  const desktopApp = await launch();
  const appProcess = desktopApp.process();
  try {
    const page = await desktopApp.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await desktopApp.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByLabel("Project name").fill("Cancellation fixture");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Prompt", { exact: true }).fill("Knight");
    writeFileSync(holdPng, "yes");
    await page
      .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
      .click();
    await openJob(page, "Knight");
    await tabTo(page, slotCard(page, 1));
    await page.keyboard.press("Enter");
    await expect(slotFacts(page)).toContainText("Still open");
    // The slot can show an open attempt before turn/start reaches the provider.
    await expect
      .poll(() =>
        existsSync(requestCountPath)
          ? readFileSync(requestCountPath, "utf-8")
          : ""
      )
      .toBe("1");
    const factsBehindDialog = page.getByRole("list", {
      name: "Slot facts",
      includeHidden: true,
    });
    const cancel = page.getByRole("button", { name: "Cancel job" });
    await tabTo(page, cancel);
    await page.keyboard.press("Enter");
    const confirmation = page.getByRole("alertdialog", { name: /^Cancel J-/u });
    const keepRunning = confirmation.getByRole("button", {
      name: "Keep running",
    });
    await expect(keepRunning).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(cancel).toBeFocused();
    expect(readFileSync(requestCountPath, "utf-8")).toBe("1");
    await page.keyboard.press("Enter");
    // Base UI sets the dialog's initial focus on the next animation frame.
    await expect(keepRunning).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      confirmation.getByRole("button", { name: /^Cancel J-/u })
    ).toBeFocused();
    // The checked PNG starts a five-second grace period. Release it once
    // the confirmation is ready, after completing the keyboard checks.
    rmSync(holdPng);
    await expect(factsBehindDialog).toContainText(/Checked · .*Still open/u);
    await page.keyboard.press("Enter");
    await expect(jobStatus(page, "Knight")).toHaveText("cancelled");
    await expect(slotFacts(page)).toContainText(/Checked · /u);
    await expect(slotFacts(page)).not.toContainText("Still open");
    await inSequence([2, 3, 4], async (ordinal) => {
      await slotCard(page, ordinal).click();
      await expect(slotFacts(page)).toContainText("Not sent");
    });
    expect(readFileSync(requestCountPath, "utf-8")).toBe("1");
    expect(readFileSync(resolve(home, "interrupts"), "utf-8")).toBe(
      "interrupt\n"
    );
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    await page.getByRole("button", { name: "Open Project" }).click();
    await openJob(page, "Knight");
    await expect(jobStatus(page, "Knight")).toHaveText("cancelled");
    await slotCard(page, 1).click();
    await expect(slotFacts(page)).toContainText(/Checked · /u);
    await expect(slotCard(page, 1).locator("img")).toBeVisible();
    expect(readFileSync(requestCountPath, "utf-8")).toBe("1");
    const startSingleSlot = async (prompt: string) => {
      await page.getByRole("tab", { name: "Generate", exact: true }).click();
      await page.getByLabel("Prompt", { exact: true }).fill(prompt);
      await page.getByLabel("Candidate count (1–4)").fill("1");
      await page
        .getByRole("button", { name: "Generate 1 candidate", exact: true })
        .click();
      await openJob(page, prompt);
    };
    // A separate explicit one-slot job receives a PNG but no terminal,
    // even after interrupt. Its owned fixture ignores EOF, exercising the
    // forced process boundary and the default post-PNG 5+5+5 budget.
    writeFileSync(resolve(home, "stall"), "yes");
    await startSingleSlot("Hanging turn fixture");
    await expect(slotFacts(page)).toContainText(/Checked · .*Still open/u);
    await expect(slotFacts(page)).toContainText("Timed out", {
      timeout: 20_000,
    });
    expect(readFileSync(requestCountPath, "utf-8")).toBe("2");
    expect(readFileSync(resolve(home, "interrupts"), "utf-8")).toBe(
      "interrupt\ninterrupt\n"
    );
    const pid = Number(readFileSync(resolve(home, "owned-pid"), "utf-8"));
    await expect
      .poll(() => {
        try {
          process.kill(pid, 0);
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
    await expect(slotFacts(page)).toContainText(/Checked · .*Timed out/u);
    rmSync(resolve(home, "stall"));
    writeFileSync(resolve(home, "corrupt"), "yes");
    await startSingleSlot("Corrupt PNG fixture");
    await expect(jobStatus(page, "Corrupt PNG fixture")).toHaveText(
      "PNG error"
    );
    await expect(
      page.getByText("PNG unavailable", { exact: true })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Review C-/u })).toHaveCount(
      0
    );
    rmSync(resolve(home, "corrupt"));

    writeFileSync(resolve(home, "lost-turn"), "yes");
    await startSingleSlot("Lost turn fixture");
    await expect(jobStatus(page, "Lost turn fixture")).toHaveText("S1 unknown");
    rmSync(resolve(home, "lost-turn"));

    writeFileSync(resolve(home, "cancel-timeout"), "yes");
    await startSingleSlot("Cancel without a terminal");
    await expect.poll(() => readFileSync(requestCountPath, "utf-8")).toBe("5");
    await expect(slotFacts(page)).toContainText("Still open");
    await cancel.press("Enter");
    await expect(confirmation).toBeVisible();
    await confirmation
      .getByRole("button", { name: /^Cancel J-/u })
      .press("Enter");
    await expect(jobStatus(page, "Cancel without a terminal")).toHaveText(
      "cancelled",
      { timeout: 15_000 }
    );
    await expect(slotFacts(page)).toContainText("Timed out");
    await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(
      0
    );
    rmSync(resolve(home, "cancel-timeout"));

    writeFileSync(holdPng, "yes");
    await startSingleSlot("Quit with live turn");
    await expect(slotFacts(page)).toContainText("Still open");

    const appWindow = await desktopApp.browserWindow(page);
    await appWindow.evaluate((window: BrowserWindow) => {
      window.setContentSize(1440, 900);
    });
    const quitDialog = page.getByRole("alertdialog", {
      name: "Quit GameArtCraft?",
    });
    await desktopApp.evaluate(({ app }) => {
      app.quit();
    });
    await expect(
      quitDialog.getByRole("button", { name: "Keep working" })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(quitDialog).toBeHidden();
    await expect(slotFacts(page)).toContainText("Still open");

    await appWindow.evaluate((window: BrowserWindow) => {
      window.close();
    });
    await expect(quitDialog).toContainText(/J-[0-9A-F]+ is still active/u);
    await captureApproval(page, "10.3-application-quit");
    rmSync(holdPng);
    await expect(factsBehindDialog).toContainText(/Checked · .*Still open/u);
    const closed = desktopApp.waitForEvent("close");
    await quitDialog
      .getByRole("button", { name: "Stop jobs and quit" })
      .click();
    await closed;
  } finally {
    // Success already awaited the real quit. On failure, a pending quit
    // confirmation would also block Playwright's graceful close.
    if (appProcess.exitCode === null && appProcess.signalCode === null) {
      terminateTestApp(appProcess);
    }
  }
  expect(readFileSync(requestCountPath, "utf-8")).toBe("6");
  expect(readFileSync(resolve(home, "interrupts"), "utf-8")).toBe(
    "interrupt\ninterrupt\ninterrupt\ninterrupt\n"
  );
  const assets = resolve(folder, "assets");
  const sourceHashes = () =>
    readdirSync(assets)
      .toSorted()
      .map(
        (attempt) =>
          [
            attempt,
            createHash("sha256")
              .update(readFileSync(resolve(assets, attempt, "source.png")))
              .digest("hex"),
          ] as const
      );
  const expectedHash = createHash("sha256")
    .update(readFileSync(png))
    .digest("hex");
  const savedSources = sourceHashes();
  expect(savedSources.map(([, hash]) => hash)).toEqual([
    expectedHash,
    expectedHash,
    expectedHash,
  ]);
  const reopened = await launch();
  try {
    const page = await reopened.firstWindow();
    // A reopened window is fitted to the display, and small CI displays
    // would otherwise get the narrow layout.
    await reopened.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
    });
    await reopened.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).click();
    await inSequence(
      ["Knight", "Hanging turn fixture", "Quit with live turn"],
      async (title) => {
        await openJob(page, title);
        await slotCard(page, 1).click();
        await expect(slotFacts(page)).toContainText(/Checked · /u);
        await expect(slotFacts(page)).not.toContainText("Still open");
      }
    );
    await openJob(page, "Corrupt PNG fixture");
    await expect(jobStatus(page, "Corrupt PNG fixture")).toHaveText(
      "PNG error"
    );
    await openJob(page, "Lost turn fixture");
    await expect(jobStatus(page, "Lost turn fixture")).toHaveText("S1 unknown");
    await openJob(page, "Cancel without a terminal");
    await expect(jobStatus(page, "Cancel without a terminal")).toHaveText(
      "cancelled"
    );
    expect(sourceHashes()).toEqual(savedSources);
    expect(readFileSync(requestCountPath, "utf-8")).toBe("6");
  } finally {
    await closeApp(reopened);
  }
});
