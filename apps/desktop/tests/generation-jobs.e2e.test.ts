import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

function providerFixture(home: string, png: string) {
  // The fake CLI implements only the documented App-server messages. Each
  // thread/start and turn/start is counted outside project storage.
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
const notify = (method, params) => send({method, params});
const response = (id, result) => send({id, result});
let threadId;
let turnId;
let number;
const lines = readline.createInterface({input: process.stdin});
lines.on("line", line => {
  const request = JSON.parse(line);
  switch (request.method) {
    case "initialize":
      response(request.id, {codexHome:home,platformFamily:"unix",platformOs:"macos",userAgent:"fixture"});
      break;
    case "account/read":
      response(request.id, {requiresOpenaiAuth:true,account:{type:"chatgpt",email:null,planType:"pro"}});
      break;
    case "modelProvider/capabilities/read":
      notify("account/updated", {authMode:"chatgpt",planType:"pro",reason:"workspaceRoutingReady"});
      response(request.id, {imageGeneration:true,webSearch:true});
      break;
    case "account/rateLimits/read":
      response(request.id,{rateLimits:{limitId:"codex",primary:fs.existsSync(path.join(home,"quota"))?{usedPercent:100,resetsAt:1900000000}:{usedPercent:0}}});
      break;
    case "thread/start":
      number = fs.existsSync(path.join(home,"count")) ? Number(fs.readFileSync(path.join(home,"count"),"utf-8"))+1 : 1;
      threadId = "thread-"+number;
      turnId = "turn-"+number;
      response(request.id,{thread:{id:threadId}});
      break;
    case "turn/start": {
      fs.writeFileSync(path.join(home,"count"),String(number));
      fs.writeFileSync(path.join(home,"request-"+number+".json"),JSON.stringify(request.params));
      const failure = fs.existsSync(path.join(home,"unavailable"));
      const terminal = (status, error) => notify("turn/completed",{threadId,turn:{id:turnId,status,error}});
      if (failure) {
        response(request.id,{turn:{id:turnId,status:"inProgress"}});
        terminal("failed",{message:"Image generation tool is unavailable.",codexErrorInfo:null,additionalDetails:null});
        return;
      }
      if (number === 4) {
        response(request.id,{turn:{id:turnId,status:"inProgress"}});
        terminal("failed",{message:"Synthetic generation failure",codexErrorInfo:null,additionalDetails:null});
        return;
      }
      const artifact = path.join(home,"generated_images",threadId,"image.png");
      fs.mkdirSync(path.dirname(artifact),{recursive:true});
      fs.copyFileSync(png,artifact);
      const started = {type:"imageGeneration",id:"image",status:"in_progress"};
      const completed = {type:"imageGeneration",id:"image",status:"completed",savedPath:artifact,...(number === 1 ? {inputImages:[]} : number === 3 ? {inputImages:["unrecognized-reference"]} : {})};
      notify("item/started",{threadId,turnId,item:started});
      notify("item/completed",{threadId:"foreign-thread",turnId,item:completed});
      notify("item/completed",{threadId,turnId,item:completed});
      notify("item/completed",{threadId,turnId,item:completed});
      response(request.id,{turn:{id:turnId,status:"inProgress"}});
      if (number === 1) {
        const timer = setInterval(() => {
          if (fs.existsSync(path.join(home,"release"))) {
            clearInterval(timer);
            terminal("completed",null);
          }
        },25);
        lines.on("close",()=>clearInterval(timer));
      } else {
        terminal("completed",null);
      }
      break;
    }
    case "turn/interrupt":
      response(request.id,{});
      notify("turn/completed",{threadId,turn:{id:turnId,status:"interrupted",error:null}});
      break;
  }
});
`;
}

test("tracks real fake-provider PNG events separately from terminal outcomes and first-turn availability", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const home = test.info().outputPath("provider");
  const fixtures = test.info().outputPath("codex-bin");
  const folder = test.info().outputPath("art");
  mkdirSync(home, { recursive: true });
  mkdirSync(fixtures, { recursive: true });
  mkdirSync(folder, { recursive: true });
  const png = resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
  );
  writeFileSync(resolve(fixtures, "codex"), providerFixture(home, png), {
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
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await desktopApp.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page.getByLabel("Project name").fill("Queue fixture");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText("Project open")).toBeVisible();
    const controls = page.getByRole("region", { name: "Generation controls" });
    await expect(
      controls.getByText("First generation will verify the image tool.")
    ).toBeVisible();
    await expect(
      controls.getByText("Native controls unavailable")
    ).toBeVisible();
    await expect(controls.getByText(/Target Size:.*32 × 32/u)).toBeVisible();
    await expect(controls.getByRole("combobox")).toHaveCount(0);
    await page.getByLabel("Prompt", { exact: true }).fill("Tiny knight");
    const generate = page.getByRole("button", { name: "Generate candidates" });
    await generate.focus();
    await generate.press("Enter");
    await expect(
      page.getByText("Verified candidate / waiting for turn", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("1/4 candidates ready · 0/4 successful")
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Verified candidate" })
    ).toBeVisible();
    await expect(
      page.getByText(/Image tool verified in a turn/u)
    ).toBeVisible();
    await expect(
      controls.getByText(
        "Image tool verified in this session. Individual turns may still fail."
      )
    ).toBeVisible();
    writeFileSync(resolve(home, "release"), "yes");
    await expect(
      page.getByText("3/4 candidates ready · 3/4 successful")
    ).toBeVisible();
    await expect(page.getByText("Failed", { exact: true })).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("4");
    const sentPrompt =
      "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.\n\nCreate pixel art. Request a transparent background.\n\nTiny knight";
    for (const number of [1, 2, 3, 4]) {
      const wire: unknown = JSON.parse(
        readFileSync(resolve(home, `request-${number}.json`), "utf-8")
      );
      expect(wire).toStrictEqual({
        threadId: `thread-${number}`,
        input: [{ type: "text", text: sentPrompt, text_elements: [] }],
      });
    }
    const records = readdirSync(resolve(folder, "assets")).map((dir) => {
      const record: unknown = JSON.parse(
        readFileSync(
          resolve(folder, "assets", dir, "source.generation.json"),
          "utf-8"
        )
      );
      return record;
    });
    expect(records).toHaveLength(3);
    for (const number of [1, 2, 3]) {
      expect(records).toContainEqual(
        expect.objectContaining({
          width: 2,
          height: 2,
          hasAlpha: true,
          targetSize: { width: 32, height: 32 },
          generation: expect.objectContaining({
            turnId: `turn-${number}`,
            threadId: `thread-${number}`,
            toolId: "image",
            prompt: "Tiny knight",
            pngStatus: "verified",
            turnStatus: "completed",
            requestedSettings: {
              candidateCount: 4,
              artType: "pixelArt",
              targetSize: { width: 32, height: 32 },
              grid: "auto",
              transparentBackground: true,
            },
            sentSettings: { prompt: sentPrompt },
            references: [],
            usedReferences: number === 1 ? [] : null,
          }),
        })
      );
    }

    // Retry is a new attempt of slot 4, not a second Generation Job.
    const priorAttempts = await page.getByText(/^Attempt /u).allTextContents();
    const retry = page.getByRole("button", { name: "Retry slot 4" });
    await expect(page.getByRole("button", { name: /Retry slot/u })).toHaveCount(
      1
    );
    await retry.focus();
    await retry.press("Enter");
    await expect(
      page.getByText("4/4 candidates ready · 4/4 successful")
    ).toBeVisible();
    await expect(page.getByText(/^Attempt /u)).toHaveCount(5);
    const after = await page.getByText(/^Attempt /u).allTextContents();
    expect(after.slice(0, 4)).toEqual(priorAttempts);
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    await expect(page.getByRole("button", { name: /Retry slot/u })).toHaveCount(
      0
    );

    // Account quota read confirms exhaustion before any turn. Explicit
    // recheck alone does not spend quota or replace the previous job's PNGs.
    writeFileSync(resolve(home, "quota"), "yes");
    await page.getByLabel("Prompt", { exact: true }).fill("Quota pause test");
    await page.getByLabel("Candidate count (1–4)").fill("2");
    await generate.click();
    await expect(
      page.getByText("ChatGPT usage limit reached. New submissions are paused.")
    ).toBeVisible();
    await expect(page.getByText(/Reported reset:/u)).toBeVisible();
    await expect(generate).toBeDisabled();
    await expect(
      page.getByText("4/4 candidates ready · 4/4 successful")
    ).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    rmSync(resolve(home, "quota"));
    await page.getByRole("button", { name: "Recheck usage limit" }).click();
    const resume = page.getByRole("button", { name: "Continue generation" });
    await expect(resume).toBeVisible();
    await expect(generate).toBeDisabled();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    await resume.focus();
    await resume.press("Enter");
    await expect(
      page.getByText("2/2 candidates ready · 2/2 successful")
    ).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("7");

    // Explicit tool error, not a generic missing PNG or an agent message.
    await page.getByRole("button", { name: "Recheck" }).click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    writeFileSync(resolve(home, "unavailable"), "yes");
    await page.getByLabel("Prompt", { exact: true }).fill("Tool error test");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await generate.click();
    await expect(
      page.getByText("0/1 candidates ready · 0/1 successful")
    ).toBeVisible();
    await expect(
      page.getByText("Image tool unavailable", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(/Generation and AI Edit are unavailable/u)
    ).toBeVisible();
    await expect(
      controls.getByText("Image generation unavailable in this session.")
    ).toBeVisible();
    await expect(generate).toBeDisabled();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("8");
  } finally {
    await desktopApp.close();
  }
});
