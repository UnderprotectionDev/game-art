import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

import {
  inSequence,
  jobStatus,
  openJob,
  slotCard,
  slotFacts,
} from "./jobs-ui-helpers";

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
    case "thread/start":
      number = fs.existsSync(path.join(home,"requests")) ? Number(fs.readFileSync(path.join(home,"requests"),"utf-8"))+1 : 1;
      threadId = "thread-"+number; turnId = "turn-"+number;
      response({thread:{id:threadId}}); break;
    case "turn/start": {
      fs.writeFileSync(path.join(home,"requests"),String(number));
      if (fs.existsSync(path.join(home,"stall"))) {
        fs.writeFileSync(path.join(home,"owned-pid"),String(process.pid));
        setInterval(()=>{},1000); // intentionally ignore EOF until killed
      }
      response({turn:{id:turnId,status:"inProgress"}});
      const artifact = path.join(home,"generated_images",threadId,"image.png");
      fs.mkdirSync(path.dirname(artifact),{recursive:true});
      fs.copyFileSync(png,artifact);
      send({method:"item/started",params:{threadId,turnId,item:{type:"imageGeneration",id:"image",status:"in_progress"}}});
      send({method:"item/completed",params:{threadId,turnId,item:{type:"imageGeneration",id:"image",status:"completed",savedPath:artifact}}});
      break;
    }
    case "turn/interrupt":
      fs.appendFileSync(path.join(home,"interrupts"),"interrupt\\n");
      response({});
      if (!fs.existsSync(path.join(home,"stall"))) send({method:"turn/completed",params:{threadId,turn:{id:turnId,status:"interrupted",error:null}}});
      break;
  }
});
`;
}

test("keyboard cancellation, timeout and application shutdown preserve PNGs without replaying requests", async () => {
  test.setTimeout(45_000);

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
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userData = `--user-data-dir=${test.info().outputPath("user-data")}`;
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
  try {
    const page = await desktopApp.firstWindow();
    await page.getByRole("button", { name: "AI Connection →" }).click();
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
    await page
      .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
      .click();
    await openJob(page, "Knight");
    await slotCard(page, 1).click();
    await expect(slotFacts(page)).toContainText(/Checked · .*Still open/u);
    const cancel = page.getByRole("button", { name: "Cancel job" });
    await cancel.focus();
    await cancel.press("Enter");
    await expect(jobStatus(page, "Knight")).toHaveText("cancelled");
    await expect(slotFacts(page)).toContainText(/Checked · /u);
    await expect(slotFacts(page)).not.toContainText("Still open");
    await inSequence([2, 3, 4], async (ordinal) => {
      await slotCard(page, ordinal).click();
      await expect(slotFacts(page)).toContainText("Not sent");
    });
    expect(readFileSync(resolve(home, "requests"), "utf-8")).toBe("1");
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
    expect(readFileSync(resolve(home, "requests"), "utf-8")).toBe("1");
    // A separate explicit one-slot job receives a PNG but no terminal,
    // even after interrupt. Its owned fixture ignores EOF, exercising the
    // forced process boundary and the default post-PNG 5+5+5 budget.
    writeFileSync(resolve(home, "stall"), "yes");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Hanging turn fixture");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page
      .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
      .click();
    await openJob(page, "Hanging turn fixture");
    await expect(slotFacts(page)).toContainText(/Checked · .*Still open/u);
    await expect(slotFacts(page)).toContainText("Timed out", {
      timeout: 20_000,
    });
    expect(readFileSync(resolve(home, "requests"), "utf-8")).toBe("2");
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
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Quit with live turn");
    await page
      .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
      .click();
    await openJob(page, "Quit with live turn");
    await expect(slotFacts(page)).toContainText(/Checked · .*Still open/u);
  } finally {
    await desktopApp.close();
  }
  expect(readFileSync(resolve(home, "requests"), "utf-8")).toBe("3");
  expect(readFileSync(resolve(home, "interrupts"), "utf-8")).toBe(
    "interrupt\ninterrupt\ninterrupt\n"
  );
  const reopened = await launch();
  try {
    const page = await reopened.firstWindow();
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
    expect(readFileSync(resolve(home, "requests"), "utf-8")).toBe("3");
  } finally {
    await reopened.close();
  }
});
