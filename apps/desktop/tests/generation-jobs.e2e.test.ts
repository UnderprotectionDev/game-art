import { createHash } from "node:crypto";
import {
  cpSync,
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
import crypto from "node:crypto";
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
      const reference = request.params.input.find(input => input.type === "localImage");
      let inputImages = number === 1 ? [] : number === 3 ? ["unrecognized-reference"] : undefined;
      if (reference) {
        const bytes = fs.readFileSync(reference.path);
        fs.writeFileSync(path.join(home,"reference-"+number+".png"), bytes);
        inputImages = number === 9 ? undefined : [{path:reference.path,sha256:number === 10 ? "0".repeat(64) : crypto.createHash("sha256").update(bytes).digest("hex")}];
      }
      const started = {type:"imageGeneration",id:"image",status:"in_progress"};
      const completed = {type:"imageGeneration",id:"image",status:"completed",savedPath:artifact,...(inputImages === undefined ? {} : {inputImages})};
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
  const approvedFixture = resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures/approved-knight"
  );
  cpSync(resolve(approvedFixture, "assets"), resolve(folder, "assets"), {
    recursive: true,
  });
  const approvedPng = readFileSync(
    resolve(folder, "assets/knight/revision.png")
  );
  const approvedRecord = readFileSync(
    resolve(folder, "assets/knight/revision.generation.json")
  );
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
    const composerHeading = page.getByRole("heading", {
      name: "Generate",
      exact: true,
    });
    const jobsHeading = page.getByRole("heading", {
      name: "Generation Jobs",
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    const wideComposer = await composerHeading.boundingBox();
    const wideJobs = await jobsHeading.boundingBox();
    if (!wideComposer || !wideJobs) {
      throw new Error("Desktop workspace headings are not visible");
    }
    expect(wideJobs.x).toBeGreaterThan(wideComposer.x);
    await page.setViewportSize({ width: 700, height: 660 });
    const narrowComposer = await composerHeading.boundingBox();
    const narrowJobs = await jobsHeading.boundingBox();
    if (!narrowComposer || !narrowJobs) {
      throw new Error("Narrow workspace headings are not visible");
    }
    expect(narrowJobs.y).toBeGreaterThan(narrowComposer.y);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    const controls = page.getByRole("region", { name: "Generation controls" });
    await expect(
      controls.getByText("First generation will verify the image tool.")
    ).toBeVisible();
    const capabilityDetails = controls.getByRole("button", {
      name: "Capability details",
    });
    await expect(capabilityDetails).toHaveAttribute("aria-expanded", "true");
    await expect(
      controls.getByText("Native controls unavailable")
    ).toBeVisible();
    await expect(controls.getByText(/Target Size:.*32 × 32/u)).toBeVisible();
    await expect(controls.getByRole("combobox")).toHaveCount(0);
    await capabilityDetails.click();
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
    const records = readdirSync(resolve(folder, "assets"))
      .filter((dir) => dir !== "knight")
      .map((dir) => {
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

    // Select a previously approved Revision by identity, not a renderer path.
    const revision = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
    const reference = page.getByLabel("Approved Revision Reference (optional)");
    await reference.selectOption(revision);
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toBeVisible();
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Raise the knight's sword overhead");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await generate.click();
    await expect(
      page.getByText("1/1 candidates ready · 1/1 successful")
    ).toBeVisible();
    const wire: unknown = JSON.parse(
      readFileSync(resolve(home, "request-8.json"), "utf-8")
    );
    expect(wire).toEqual({
      threadId: "thread-8",
      input: [
        {
          type: "text",
          text: expect.stringContaining("Use the attached Reference"),
          text_elements: [],
        },
        {
          type: "localImage",
          path: expect.stringMatching(/gameartcraft-turn-.*\/reference\.png$/u),
        },
      ],
    });
    const sent = readFileSync(resolve(home, "reference-8.png"));
    expect(sent).toEqual(approvedPng);
    const hash = createHash("sha256").update(sent).digest("hex");
    expect(hash).toBe(
      "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46"
    );
    const expected = [
      {
        role: "reference",
        sourceId: "b85a670f-ae81-4c1d-99e9-51fe8ea47abc",
        assetId: "81ca6336-3809-4716-a15d-1eaa75f5fe6b",
        revisionId: revision,
        sourceVersion: revision,
        sha256: hash,
      },
    ];
    const allRecords = () =>
      readdirSync(resolve(folder, "assets"))
        .filter((dir) => dir !== "knight")
        .map(
          (dir) =>
            JSON.parse(
              readFileSync(
                resolve(folder, "assets", dir, "source.generation.json"),
                "utf-8"
              )
            ) as unknown
        );
    expect(allRecords()).toContainEqual(
      expect.objectContaining({
        sourceId: expect.not.stringMatching(
          /^b85a670f-ae81-4c1d-99e9-51fe8ea47abc$/u
        ),
        assetId: null,
        revisionId: null,
        generation: expect.objectContaining({
          turnId: "turn-8",
          references: expected,
          sentReferences: expected,
          usedReferences: expected,
          observedInputImages: [{ sha256: hash, matchesSentReference: true }],
        }),
      })
    );
    expect(readFileSync(resolve(folder, "assets/knight/revision.png"))).toEqual(
      approvedPng
    );
    expect(
      readFileSync(resolve(folder, "assets/knight/revision.generation.json"))
    ).toEqual(approvedRecord);
    // Older providers may omit evidence; a conflicting reported hash is
    // retained independently and must not be described as verified use.
    const verifyUnknownReference = async (number: number, prompt: string) => {
      await page.getByLabel("Prompt", { exact: true }).fill(prompt);
      await generate.click();
      await expect(
        page.getByText("1/1 candidates ready · 1/1 successful")
      ).toHaveCount(number - 7);
      expect(allRecords()).toContainEqual(
        expect.objectContaining({
          generation: expect.objectContaining({
            turnId: `turn-${number}`,
            references: expected,
            sentReferences: expected,
            usedReferences: null,
            ...(number === 10
              ? {
                  observedInputImages: [
                    { sha256: "0".repeat(64), matchesSentReference: false },
                  ],
                }
              : {}),
          }),
        })
      );
    };
    await verifyUnknownReference(9, "Missing reference evidence");
    await verifyUnknownReference(10, "Mismatched reference evidence");
    await reference.selectOption("");
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toHaveCount(0);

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
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("11");
  } finally {
    await desktopApp.close();
  }
});
