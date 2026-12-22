import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { captureApproval } from "./approval-evidence";
import {
  createPalette,
  onlyPaletteId,
  createProfile,
  selectProfilePalette,
} from "./art-direction-helpers";
import {
  approveButton,
  drawnScale,
  jobStatus,
  showJobHistory,
  openJob,
  reviewSelected,
  reviewedResultId,
  slotCard,
  slotFacts,
} from "./jobs-ui-helpers";

function providerFixture(
  home: string,
  png: string,
  reviewPngs: Record<number, string> = {}
) {
  // The fake CLI implements only the documented App-server messages. Each
  // thread/start and turn/start is counted outside project storage.
  return `#!/usr/bin/env node
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import readline from "node:readline";
const home = ${JSON.stringify(home)};
const png = ${JSON.stringify(png)};
const reviewPngs = ${JSON.stringify(reviewPngs)};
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
    case "config/read":
      response(request.id, {config: {}});
      break;
    case "thread/start":
      number = fs.existsSync(path.join(home,"count")) ? Number(fs.readFileSync(path.join(home,"count"),"utf-8"))+1 : 1;
      threadId = "thread-"+number;
      turnId = "turn-"+number;
      response(request.id,{thread:{id:threadId,environments:[]}});
      break;
    case "mcpServerStatus/list":
      response(request.id, {data: [], nextCursor: null});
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
      fs.copyFileSync(reviewPngs[number] ?? png,artifact);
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

/** Decoded RGBA pixels of a displayed PNG at its natural size. */
async function decodeImage(image: Locator) {
  return await image.evaluate(async (element) => {
    if (element instanceof HTMLCanvasElement) {
      const context = element.getContext("2d");
      if (!context) {
        throw new Error("Canvas unavailable");
      }
      return [
        ...context.getImageData(0, 0, element.width, element.height).data,
      ];
    }
    if (!(element instanceof HTMLImageElement)) {
      throw new TypeError("Missing prepared image");
    }
    await element.decode();
    const canvas = document.createElement("canvas");
    canvas.width = element.naturalWidth;
    canvas.height = element.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas unavailable");
    }
    context.drawImage(element, 0, 0);
    return [...context.getImageData(0, 0, canvas.width, canvas.height).data];
  });
}

const revisionIdentity = z.object({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  sourceId: z.uuid(),
  sha256: z.string(),
});

async function approveReferencedPose({
  page,
  folder,
  home,
  knight,
  published,
  knightPng,
  knightRecordBytes,
}: {
  page: Page;
  folder: string;
  home: string;
  knight: z.infer<typeof revisionIdentity>;
  published: string;
  knightPng: Buffer;
  knightRecordBytes: Buffer;
}) {
  const revision = knight.revisionId;
  // Reference generation never approves automatically. Review and explicitly
  // approve the new pose as a separate Asset, not a correction Revision.
  await openJob(page, "Raise the knight's sword overhead");
  await reviewSelected(page);
  const select = approveButton(page);
  await expect(select).toBeEnabled({ timeout: 20_000 });
  const poseResultId = await reviewedResultId(page);
  const poseDirs = readdirSync(resolve(folder, "assets"));
  const poseSourceRecord = poseDirs
    .flatMap((dir) => {
      const path = resolve(folder, "assets", dir, "source.generation.json");
      if (!existsSync(path)) {
        return [];
      }
      const bytes = readFileSync(path);
      const record = z
        .object({ resultId: z.uuid(), sourceId: z.uuid() })
        .parse(JSON.parse(bytes.toString()));
      return record.resultId === poseResultId ? [{ path, bytes, record }] : [];
    })
    .at(0);
  if (!poseSourceRecord) {
    throw new Error("Pose Candidate was not persisted");
  }
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Compare with reference" })
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Reference Revision" })
  ).toBeVisible();
  await select.press("Enter");
  const variant = page.getByRole("dialog", {
    name: "Approve separate Asset",
  });
  await expect(
    variant.getByText(`R-${revision.slice(0, 4).toUpperCase()} · source Asset`)
  ).toBeVisible();
  await expect(variant.getByText("Separate Asset · Revision 1")).toBeVisible();
  const posePreview = await variant
    .getByRole("img", { name: "Candidate to approve" })
    .getAttribute("src");
  if (
    posePreview === null ||
    !posePreview.startsWith("data:image/png;base64,")
  ) {
    throw new Error("Pose approval did not display the prepared PNG");
  }
  await variant.getByLabel("Asset name").fill("Asset test");
  await variant
    .getByRole("button", { name: "Approve separate Asset" })
    .press("Enter");
  await expect(variant.getByText("Approved", { exact: true })).toBeVisible();
  const variantDirs = readdirSync(resolve(folder, "assets")).filter(
    (dir) => !poseDirs.includes(dir)
  );
  expect(variantDirs).toHaveLength(1);
  const posePublished = resolve(folder, "assets", variantDirs[0] ?? "invalid");
  const variantRecord: unknown = JSON.parse(
    readFileSync(resolve(posePublished, "result.generation.json"), "utf-8")
  );
  expect(variantRecord).toMatchObject({
    assetId: expect.any(String),
    revisionId: expect.any(String),
    sourceId: poseSourceRecord.record.sourceId,
    lineage: [poseResultId],
    linkedSources: [knight.sourceId],
    width: 32,
    height: 32,
  });
  const independent = revisionIdentity.parse(variantRecord);
  expect(independent.assetId).not.toBe(knight.assetId);
  expect(independent.revisionId).not.toBe(knight.revisionId);
  expect(readFileSync(resolve(posePublished, "result.png"))).toEqual(
    Buffer.from(posePreview.split(",")[1] ?? "", "base64")
  );
  expect(readFileSync(poseSourceRecord.path)).toEqual(poseSourceRecord.bytes);
  expect(readFileSync(resolve(published, "result.png"))).toEqual(knightPng);
  expect(readFileSync(resolve(published, "result.generation.json"))).toEqual(
    knightRecordBytes
  );
  expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("8");
  await variant
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .press("Enter");
}

test("tracks real fake-provider PNG events separately from terminal outcomes and first-turn availability", async () => {
  // The full workflow spans 11 provider turns, offline review, and a reload.
  test.setTimeout(60_000);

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
  const reviewFixtures = resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures"
  );
  writeFileSync(
    resolve(fixtures, "codex"),
    providerFixture(home, png, {
      1: resolve(reviewFixtures, "target-review/sword-tip-kept.png"),
      2: resolve(reviewFixtures, "target-review/sword-tip-lost.png"),
      3: resolve(reviewFixtures, "real-grid/uncertain-draft.png"),
      5: resolve(reviewFixtures, "real-grid/clean-guided.png"),
      8: resolve(reviewFixtures, "target-review/sword-tip-kept.png"),
    }),
    { mode: 0o755 }
  );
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
    await page.getByLabel("Project name").fill("Ormancı Platformer");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    expect(
      JSON.parse(readFileSync(resolve(folder, "gameartcraft.json"), "utf-8"))
    ).toMatchObject({
      name: "Ormancı Platformer",
    });
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const composerHeading = page.getByRole("heading", {
      name: "Generate",
      exact: true,
    });
    const stage = page.getByRole("heading", { name: "Stage", exact: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    const wideComposer = await composerHeading.boundingBox();
    const wideStage = await stage.boundingBox();
    if (!wideComposer || !wideStage) {
      throw new Error("Desktop workspace headings are not visible");
    }
    expect(wideStage.x).toBeGreaterThan(wideComposer.x);
    await page.setViewportSize({ width: 700, height: 660 });
    const narrowComposer = await composerHeading.boundingBox();
    const narrowStage = await stage.boundingBox();
    if (!narrowComposer || !narrowStage) {
      throw new Error("Narrow workspace headings are not visible");
    }
    expect(narrowStage.y).toBeGreaterThan(narrowComposer.y);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await expect(
      page.getByText("First generation will verify the image tool.")
    ).toBeVisible();
    await page.getByRole("button", { name: "Capability details" }).click();
    const controls = page.getByRole("dialog", { name: "Before you spend" });
    await expect(
      controls.getByText("Native controls unavailable")
    ).toBeVisible();
    await expect(controls.getByText(/Target Size · 32 × 32/u)).toBeVisible();
    await expect(
      controls.getByRole("combobox", { name: "Pixel grid" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Prompt", { exact: true }).fill("Tiny knight");
    const generate = page.getByRole("button", {
      name: /^Generate [1-4] candidates?$/u,
    });
    const targetSizes = page.getByRole("group", { name: "Target Size" });
    await targetSizes.getByRole("button", { name: "W×H" }).click();
    await page.getByRole("spinbutton", { name: "Target width" }).fill("160");
    await expect(page.getByRole("alert")).toContainText(
      "Pixel art targets must be 1–128 pixels on each side."
    );
    await expect(generate).toBeDisabled();
    await targetSizes.getByRole("button", { name: "32", exact: true }).click();
    await expect(generate).toBeEnabled();
    await generate.focus();
    await generate.press("Enter");
    await expect(
      page.getByRole("button", { name: /^Candidate 01 · turn pending/u })
    ).toBeVisible();
    const toolbar = page.getByRole("toolbar", {
      name: "Candidate preview tools",
    });
    const sourceView = toolbar.getByRole("button", {
      name: "Source",
      exact: true,
    });
    await sourceView.focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      toolbar.getByRole("button", { name: "Prepared 32 × 32", exact: true })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    const preparedImage = page.getByRole("img", {
      name: "Prepared candidate",
      exact: true,
    });
    await expect(preparedImage).toBeVisible();
    const fitScale = await drawnScale(preparedImage, 32);
    expect(fitScale).toBeCloseTo(Math.round(fitScale), 2);
    await expect(toolbar.getByRole("button", { name: /^Fit/u })).toContainText(
      `${Math.round(fitScale)}×`
    );
    await toolbar.getByRole("button", { name: "12×", exact: true }).click();
    expect(await drawnScale(preparedImage, 32)).toBeCloseTo(12, 2);
    await page
      .getByRole("button", { name: "Review candidates", exact: true })
      .click();
    // A checked PNG is reported apart from its still-open turn.
    await expect(slotFacts(page)).toContainText("Checked · 128 × 128");
    await expect(slotFacts(page)).toContainText("Still open");
    await expect(
      page
        .getByRole("region", { name: "Job detail" })
        .getByRole("img", { name: "Prepared candidate" })
    ).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(jobStatus(page, "Tiny knight")).toHaveText("3 queued");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    const activity = page.getByRole("button", {
      name: /Tiny knight 1\/4 ready · Open Jobs/u,
    });
    await expect(activity).toBeVisible();
    await expect(activity.locator("img")).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("03-active-job.png"),
      scale: "css",
    });
    await activity.click();
    await expect(
      page.getByRole("tab", { name: "Jobs", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await page.setViewportSize({ width: 1440, height: 900 });
    await openJob(page, "Tiny knight");
    await page.setViewportSize({ width: 700, height: 660 });
    await reviewSelected(page);
    await page
      .getByRole("button", { name: "Compare", exact: true })
      .press("Enter");
    await expect(
      page
        .getByRole("region", { name: "Source / Prepared" })
        .getByRole("img", { name: "Prepared preview at 1:1" })
    ).toHaveCount(1);
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/Image tool verified in a turn/u)
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("02.1-connected-narrow.png"),
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: test.info().outputPath("02.1-connected.png"),
    });
    await page.setViewportSize({ width: 700, height: 660 });
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "Capability details" }).click();
    await expect(
      controls.getByText(
        "Image tool verified in this session. Individual turns may still fail."
      )
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1440, height: 900 });
    writeFileSync(resolve(home, "release"), "yes");
    await openJob(page, "Tiny knight");
    await expect(jobStatus(page, "Tiny knight")).toHaveText("S4 failed");
    await slotCard(page, 4).click();
    await expect(slotFacts(page)).toContainText("Failed");
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("4");
    const sentPrompt =
      "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.\n\nCreate pixel art. Design a sprite that reads clearly at a logical size of 32 x 32 pixels. Use a clear silhouette, a limited color palette, and large, uniformly sized square pixels on a single grid. Keep the full sprite large in the frame with a small margin. Separate the defining features with high-contrast, solid color clusters and hard edges. Avoid antialiasing, gradients, and fine texture. Request a transparent background.\n\nTiny knight";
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
          width: number === 3 ? 1254 : 128,
          height: number === 3 ? 1254 : 128,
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
    const retry = page.getByRole("button", {
      name: "Retry S4 · 1 new AI request",
    });
    await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(
      1
    );
    await retry.focus();
    await retry.press("Enter");
    await expect(jobStatus(page, "Tiny knight")).toHaveText("4/4 done");
    const inspector = page.getByRole("complementary", {
      name: "Slot inspector",
    });
    await expect(inspector).toContainText("Attempt 2");
    // Earlier slots keep their single recorded Attempt.
    await slotCard(page, 1).click();
    await expect(inspector).toContainText("Attempt 1");
    await slotCard(page, 3).click();
    await expect(inspector).toContainText("Attempt 1");
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(
      0
    );

    // The target-size review is local, including when network access is off.
    const assetsBeforeReview = readdirSync(resolve(folder, "assets"), {
      recursive: true,
    });
    await page.context().setOffline(true);
    await slotCard(page, 1).click();
    const stageZoom = page.getByRole("toolbar", { name: "Stage zoom" });
    await stageZoom
      .getByRole("button", { name: "1×", exact: true })
      .press("ArrowRight");
    await expect(
      stageZoom.getByRole("button", { name: "4×", exact: true })
    ).toBeFocused();
    const stageImage = page.getByRole("toolbar", { name: "Stage image" });
    const preparedButton = stageImage.getByRole("button", {
      name: /^Prepared/u,
    });
    await preparedButton.press("ArrowRight");
    const sourceButton = stageImage.getByRole("button", { name: /^Source/u });
    await expect(sourceButton).toBeFocused();
    await sourceButton.press("Enter");
    await expect(sourceButton).toHaveAttribute("aria-pressed", "true");
    await preparedButton.click();
    await reviewSelected(page);
    await page
      .getByRole("button", { name: "Compare", exact: true })
      .press("Enter");
    const compare = page.getByRole("region", { name: "Source / Prepared" });
    const candidates = compare.locator(".jobs-compare-card");
    await expect(candidates).toHaveCount(4);
    await expect(
      compare.getByRole("img", { name: "Source", exact: true })
    ).toHaveCount(4);
    await expect(
      compare.getByRole("img", { name: "Prepared preview at 1:1" })
    ).toHaveCount(4);
    await expect(
      compare.getByRole("img", { name: "Prepared preview", exact: true })
    ).toHaveCount(4);
    const first = candidates.first();
    const actual = first.getByRole("img", { name: "Prepared preview at 1:1" });
    const enlarged = first.getByRole("img", {
      name: "Prepared preview",
      exact: true,
    });
    await expect(actual).toHaveAttribute("width", "32");
    await expect(actual).toHaveAttribute("height", "32");
    const enlargedScale = await drawnScale(enlarged, 32);
    expect(enlargedScale).toBeCloseTo(Math.round(enlargedScale), 2);
    expect(enlargedScale).toBeGreaterThan(1);
    await expect(compare.getByText(/^All targets/u)).toContainText(
      `${Math.round(enlargedScale)}×`
    );
    expect(
      await actual.evaluate(
        (image) =>
          Number(getComputedStyle(image).width.replace("px", "")) *
          window.devicePixelRatio
      )
    ).toBeCloseTo(32);
    await expect(enlarged).toHaveCSS("image-rendering", "pixelated");
    expect(await decodeImage(actual)).toEqual(await decodeImage(enlarged));
    const cardPixels = async () =>
      await Promise.all(
        [0, 1, 2, 3].map(
          async (index) =>
            await decodeImage(
              candidates
                .nth(index)
                .getByRole("img", { name: "Prepared preview at 1:1" })
            )
        )
      );
    const beforeAdjustment = await cardPixels();
    expect(beforeAdjustment.map((pixels) => pixels.length)).toEqual([
      4096, 4096, 4096, 4096,
    ]);
    const tip = (index: number) => {
      const offset = (5 * 32 + 25) * 4;
      return beforeAdjustment[index]?.slice(offset, offset + 4);
    };
    expect(tip(0)).toEqual([255, 240, 0, 255]);
    expect(tip(1)).toEqual([0, 0, 0, 0]);
    await expect(candidates.nth(2)).toContainText("Grid uncertain");
    await expect(candidates.nth(3)).not.toContainText("Grid uncertain");

    // The last card must leave its selection and badge inside the viewport.
    const last = candidates.last();
    await last.press("Enter");
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(last.getByText("Selected", { exact: true })).toBeInViewport({
      ratio: 1,
    });
    expect(
      await last.evaluate((card) => {
        const row = card.closest("ol");
        return (
          row !== null &&
          row.scrollWidth <= row.clientWidth &&
          card.scrollWidth <= card.clientWidth
        );
      })
    ).toBe(true);
    // Selecting a Candidate moves the single selection.
    await candidates.nth(0).press("Enter");
    await expect(candidates.nth(0)).toHaveAttribute("aria-pressed", "true");
    await candidates.nth(2).press("Enter");
    await expect(candidates.nth(0)).toHaveAttribute("aria-pressed", "false");
    await expect(candidates.nth(2)).toHaveAttribute("aria-pressed", "true");

    // The uncertain Candidate alone gets a new local preview.
    await page
      .getByRole("button", { name: "Adjust grid", exact: true })
      .press("Enter");
    const grid = page.getByRole("region", { name: "Pixel grid" });
    const pitchX = grid.getByLabel("Pitch X", { exact: true });
    await pitchX.fill("");
    await expect(
      page.getByRole("button", { name: "Open in Editor", exact: true })
    ).toBeDisabled();
    await pitchX.fill("19");
    await grid.getByLabel("Pitch Y", { exact: true }).fill("20");
    await grid.getByLabel("Phase X", { exact: true }).fill("0.5");
    await grid.getByLabel("Phase Y", { exact: true }).fill("9.5");
    await expect(grid.getByText("4 values changed")).toBeVisible();
    await grid.getByRole("button", { name: "Crop", exact: true }).click();
    const prepared = page.getByRole("region", { name: "Prepared" });
    await expect(prepared.locator("output")).toHaveText("up to date");
    const approveGrid = approveButton(page);
    await expect(approveGrid).toBeEnabled();
    const afterAdjustment = await decodeImage(
      prepared.getByRole("img", { name: "Prepared preview at 1:1" })
    );
    expect(
      afterAdjustment.some(
        (pixel, index) => pixel !== beforeAdjustment[2]?.[index]
      )
    ).toBe(true);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect
      .poll(async () => {
        const pixels = await cardPixels();
        return pixels[2];
      })
      .toEqual(afterAdjustment);
    await page.getByRole("button", { name: "Single", exact: true }).click();
    await expect(pitchX).toHaveValue("19");
    await expect(
      grid.getByRole("button", { name: "Crop", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    const editorTrigger = page.getByRole("button", {
      name: "Open in Editor",
      exact: true,
    });
    await expect(editorTrigger).toBeEnabled();
    await editorTrigger.press("Enter");
    // The editor opens in place of the review, on the reviewed Candidate,
    // and starts on Grid with the reviewed settings because the 32 × 32
    // target is not applied yet.
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    await expect(
      editor.getByRole("heading", { name: /^Edit C-/u })
    ).toBeVisible();
    await expect(
      editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name: "Grid", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    const editorInspector = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    await expect(
      editorInspector
        .getByRole("group", { name: "Target size" })
        .getByRole("button", { name: "32", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    // The Grid tool starts from the reviewed manual grid, not detection.
    await expect(editorInspector.getByLabel("Grid pitch X")).toHaveValue(
      "19.0"
    );
    await expect(editorInspector.getByLabel("Grid pitch Y")).toHaveValue(
      "20.0"
    );
    await expect(editorInspector.getByLabel("Grid phase X")).toHaveValue("0.5");
    await expect(editorInspector.getByLabel("Grid phase Y")).toHaveValue("9.5");
    const editorImage = editor.getByRole("img", {
      name: "Grid correction preview",
    });
    await expect(editorImage).toBeVisible();
    await editor.getByRole("button", { name: "1:1" }).click();
    await expect(editorImage).toHaveAttribute("width", "32");
    await expect
      .poll(
        async () =>
          await editorImage.evaluate((canvas) => {
            if (!(canvas instanceof HTMLCanvasElement)) {
              throw new TypeError("Missing editor grid preview");
            }
            return [
              ...(canvas.getContext("2d")?.getImageData(0, 0, 32, 32).data ??
                []),
            ];
          })
      )
      .toEqual(afterAdjustment);
    // Leaving the editor returns to the unchanged manual review.
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs", exact: true })
      .click();
    await expect(editor).toHaveCount(0);
    await expect(pitchX).toHaveValue("19");
    await expect(
      grid.getByRole("button", { name: "Crop", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("region", { name: "Candidate review" }).screenshot({
      path: test.info().outputPath("manual-grid-comparison.png"),
    });
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    expect(readdirSync(resolve(folder, "assets"), { recursive: true })).toEqual(
      assetsBeforeReview
    );
    // The chosen, manually reviewed target is committed locally while
    // offline. No other Candidate or Generation Attempt is rewritten.
    const originalDirs = readdirSync(resolve(folder, "assets"));
    const sourceRecords = originalDirs.flatMap((dir) => {
      const path = resolve(folder, "assets", dir, "source.generation.json");
      return existsSync(path) ? [{ path, bytes: readFileSync(path) }] : [];
    });
    const selectedResultId = await reviewedResultId(page);
    await approveGrid.press("Enter");
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible();
    const exactPreview = await approval
      .getByRole("img", { name: "Candidate to approve" })
      .getAttribute("src");
    if (
      exactPreview === null ||
      !exactPreview.startsWith("data:image/png;base64,")
    ) {
      throw new Error("The selected target PNG was not displayed");
    }
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    const newDirs = readdirSync(resolve(folder, "assets")).filter(
      (dir) => !originalDirs.includes(dir)
    );
    expect(newDirs).toHaveLength(1);
    const published = resolve(folder, "assets", newDirs[0] ?? "invalid");
    const knightRecordBytes = readFileSync(
      resolve(published, "result.generation.json")
    );
    const revisionRecord: unknown = JSON.parse(knightRecordBytes.toString());
    const knight = revisionIdentity.parse(revisionRecord);
    const knightPng = readFileSync(resolve(published, "result.png"));
    expect(revisionRecord).toMatchObject({
      assetId: expect.any(String),
      revisionId: expect.any(String),
      width: 32,
      height: 32,
      lineage: [selectedResultId],
      local: {
        parameters: {
          fit: "crop",
          manualGrid: { pitchX: 19, pitchY: 20, phaseX: 0.5, phaseY: 9.5 },
        },
      },
    });
    expect(knightPng).toEqual(
      Buffer.from(exactPreview.split(",")[1] ?? "", "base64")
    );
    for (const source of sourceRecords) {
      expect(readFileSync(source.path)).toEqual(source.bytes);
    }
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await page.context().setOffline(false);

    // Account quota read confirms exhaustion before any turn. Explicit
    // recheck alone does not spend quota or replace the previous job's PNGs.
    writeFileSync(resolve(home, "quota"), "yes");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Prompt", { exact: true }).fill("Quota pause test");
    await page.getByLabel("Candidate count (1–4)").fill("2");
    await generate.click();
    await expect(
      page.getByText("ChatGPT usage limit reached. New submissions are paused.")
    ).toBeVisible();
    await expect(page.getByText(/Reported reset:/u)).toBeVisible();
    await expect(generate).toBeDisabled();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);
    await expect(jobStatus(page, "Tiny knight")).toHaveText("4/4 done");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    rmSync(resolve(home, "quota"));
    await page.getByRole("button", { name: "Recheck usage limit" }).click();
    const resume = page.getByRole("button", { name: "Continue generation" });
    await expect(resume).toBeVisible();
    await expect(generate).toBeDisabled();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("5");
    await resume.focus();
    await resume.press("Enter");
    await expect(page.getByText("2 of 2 ready", { exact: true })).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("7");

    // Select the just-approved Revision without closing/reopening the Project.
    const revision = knight.revisionId;
    await page
      .getByRole("button", { name: "From reference", exact: true })
      .click();
    const reference = page.getByLabel("Approved Revision Reference (optional)");
    await reference.selectOption(revision);
    await expect(
      page.getByText(/Generate an independent Variant/u)
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toBeVisible();
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Raise the knight's sword overhead");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await generate.click();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);
    await expect(
      jobStatus(page, "Raise the knight's sword overhead")
    ).toHaveText("1/1 done");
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
    expect(sent).toEqual(knightPng);
    const hash = createHash("sha256").update(sent).digest("hex");
    expect(hash).toBe(knight.sha256);
    const expected = [
      {
        role: "reference",
        sourceId: knight.sourceId,
        assetId: knight.assetId,
        revisionId: revision,
        sourceVersion: revision,
        sha256: hash,
      },
    ];
    const allRecords = () =>
      readdirSync(resolve(folder, "assets"))
        .filter((dir) =>
          existsSync(resolve(folder, "assets", dir, "source.generation.json"))
        )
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
          new RegExp(`^${knight.sourceId}$`, "u")
        ),
        lineage: [revision],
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
    await approveReferencedPose({
      page,
      folder,
      home,
      knight,
      published,
      knightPng,
      knightRecordBytes,
    });

    // Older providers may omit evidence; a conflicting reported hash is
    // retained independently and must not be described as verified use.
    const verifyUnknownReference = async (number: number, prompt: string) => {
      await page.getByRole("tab", { name: "Generate", exact: true }).click();
      await page.getByLabel("Prompt", { exact: true }).fill(prompt);
      await generate.click();
      await page.getByRole("tab", { name: "Jobs", exact: true }).click();
      await showJobHistory(page);
      await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
      await expect(
        page.locator(".jobs-rail-status", { hasText: /^1\/1 done$/u })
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
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "Text only", exact: true }).click();
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toHaveCount(0);

    // Explicit tool error, not a generic missing PNG or an agent message.
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await page.getByRole("button", { name: "Recheck" }).click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    writeFileSync(resolve(home, "unavailable"), "yes");
    await page.getByLabel("Prompt", { exact: true }).fill("Tool error test");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await generate.click();
    await openJob(page, "Tool error test");
    await expect(jobStatus(page, "Tool error test")).toHaveText("S1 failed");
    await expect(
      page
        .getByRole("region", { name: "Job detail" })
        .getByText("Image tool unavailable", { exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/Generation and AI Edit are unavailable/u)
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("02.3-observed-unavailable.png"),
    });
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "Capability details" }).click();
    await expect(
      controls.getByText("Image generation unavailable in this session.")
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(generate).toBeDisabled();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("11");
    await page.reload();
    await openJob(page, "Tiny knight");
    await slotCard(page, 3).click();
    await reviewSelected(page);
    await expect(pitchX).toHaveValue("19");
    await expect(
      grid.getByRole("button", { name: "Crop", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect
      .poll(async () => {
        const pixels = await cardPixels();
        return pixels[2];
      })
      .toEqual(afterAdjustment);
  } finally {
    await desktopApp.close();
  }
});

test("applies Alevli to one actual turn and leaves a subsequent Off job independent", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const executablePath: unknown = createRequire(import.meta.url)("electron");
  if (typeof executablePath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const home = test.info().outputPath("provider");
  const fixtures = test.info().outputPath("codex-bin");
  const folder = test.info().outputPath("art");
  mkdirSync(home, { recursive: true });
  mkdirSync(fixtures, { recursive: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(resolve(home, "release"), "yes");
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
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath, args: [desktop, userDataArg] }
  );
  try {
    const page = await app.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByLabel("Project name").fill("Style fixture");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    const colors = Array.from(
      { length: 16 },
      (_, n) => `#${n.toString(16).padStart(2, "0")}0000`
    );
    await createPalette(page, "Ember 16", colors);
    const paletteId = onlyPaletteId(folder);
    await createProfile(page);
    await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
    await page
      .getByRole("textbox", { name: "Style rules" })
      .fill("Warm outlines; strong silhouettes");
    await selectProfilePalette(page, "Ember 16");
    await page
      .getByRole("switch", { name: "Profile Palette Lock" })
      .press("Space");
    const revision = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
    await page.getByRole("button", { name: "Use knight as reference" }).click();
    await page.getByRole("button", { name: "Rename…" }).click();
    await page
      .getByRole("textbox", { name: "Reference name" })
      .fill("Woodland knight reference");
    await page.getByRole("button", { name: "Done" }).click();
    const saveProfile = page.getByRole("button", { name: "Save profile" });
    // Selecting a Revision starts an asynchronous verification. Keyboard
    // presses do not auto-wait for an enabled button as clicks do.
    await expect(saveProfile).toBeEnabled();
    await saveProfile.press("Enter");
    await expect(
      page.getByRole("textbox", { name: "Profile name" })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const choice = page.getByLabel("Style Profile for this job");
    await expect(choice.getByRole("option", { name: "Alevli" })).toHaveCount(1);
    await expect(choice).toHaveValue("");
    const profileBytes = readFileSync(resolve(folder, "style-profile.json"));
    const paletteBytes = readFileSync(
      resolve(folder, "palettes", `${paletteId}.json`)
    );
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await page
      .getByRole("button", { name: "From reference", exact: true })
      .click();
    const reference = page.getByLabel("Approved Revision Reference (optional)");
    await reference.selectOption(revision);
    await choice.selectOption({ label: "Alevli" });
    await page.getByLabel("Prompt", { exact: true }).fill("Styled knight");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    const generate = page.getByRole("button", {
      name: /^Generate [1-4] candidates?$/u,
    });
    await expect(page.getByText(/Choose one Reference/u)).toBeVisible();
    await expect(generate).toBeDisabled();
    await reference.selectOption("");
    await expect(reference).toHaveValue("");
    await expect(
      page
        .getByRole("region", { name: "Reference for this job" })
        .getByText(/From the Style Profile/u)
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Reference for this job" })
        .getByRole("strong")
        .filter({ hasText: "Woodland knight reference" })
    ).toBeVisible();
    await page
      .getByRole("region", { name: "Reference for this job" })
      .screenshot({
        path: test.info().outputPath("04-reference-from-profile.png"),
        scale: "css",
      });
    await expect(
      page.getByRole("button", { name: "Pixel art", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("switch", { name: "Profile Palette Lock" })
    ).toBeChecked();
    await page
      .getByRole("group", { name: "Target Size" })
      .getByRole("button", { name: "W×H" })
      .click();
    await page.getByRole("spinbutton", { name: "Target width" }).fill("24");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("40");
    await generate.press("Enter");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);
    const styled = jobStatus(page, "Styled knight");
    await expect(styled).toHaveText("1/1 done");
    const wireOn: unknown = JSON.parse(
      readFileSync(resolve(home, "request-1.json"), "utf-8")
    );
    const styledPrompt = z
      .object({ input: z.tuple([z.object({ text: z.string() }), z.unknown()]) })
      .parse(wireOn).input[0].text;
    expect(styledPrompt).toContain("logical size of 24 x 40 pixels");
    expect(styledPrompt).toContain("Warm outlines; strong silhouettes");
    expect(styledPrompt).toContain("Palette: Ember 16");
    expect(wireOn).toEqual({
      threadId: "thread-1",
      input: [
        {
          type: "text",
          text: styledPrompt,
          text_elements: [],
        },
        {
          type: "localImage",
          path: expect.stringMatching(/gameartcraft-turn-.*\/reference\.png$/u),
        },
      ],
    });
    expect(JSON.stringify(wireOn)).not.toContain("Woodland knight reference");
    expect(readFileSync(resolve(home, "reference-1.png"))).toEqual(approvedPng);
    const attempt = readdirSync(resolve(folder, "assets")).find((dir) =>
      existsSync(resolve(folder, "assets", dir, "result.generation.json"))
    );
    if (attempt === undefined) {
      throw new Error("Locked result not published");
    }
    const onRecord: unknown = JSON.parse(
      readFileSync(
        resolve(folder, "assets", attempt, "result.generation.json"),
        "utf-8"
      )
    );
    expect(onRecord).toEqual(
      expect.objectContaining({
        sourcePath: `assets/${attempt}/source.png`,
        imagePath: `assets/${attempt}/result.png`,
        generation: expect.objectContaining({
          paletteLockAlgorithmVersion: "1",
          requestedSettings: expect.objectContaining({
            artType: "pixelArt",
            paletteLock: true,
            styleProfile: expect.objectContaining({ name: "Alevli" }),
            palette: expect.objectContaining({ id: paletteId, colors }),
            targetSize: { width: 24, height: 40 },
          }),
          sentSettings: { prompt: styledPrompt },
          sentReferences: [expect.objectContaining({ revisionId: revision })],
          turnStatus: "completed",
        }),
      })
    );
    expect(JSON.stringify(onRecord)).not.toContain("Woodland knight reference");
    expect(
      readFileSync(resolve(folder, "assets", attempt, "source.png"))
    ).toEqual(readFileSync(png));
    const locked = readFileSync(
      resolve(folder, "assets", attempt, "result.png")
    );
    const pixels = await page.evaluate(
      async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(image, 0, 0);
        return [...context.getImageData(0, 0, image.width, image.height).data];
      },
      `data:image/png;base64,${locked.toString("base64")}`
    );
    expect(pixels).toEqual([
      0, 0, 0, 0, 15, 0, 0, 255, 15, 0, 0, 255, 15, 0, 0, 255,
    ]);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const previewTools = page.getByRole("toolbar", {
      name: "Candidate preview tools",
    });
    await previewTools
      .getByRole("button", { name: "Source", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "Source candidate", exact: true })
    ).toHaveAttribute(
      "src",
      `data:image/png;base64,${readFileSync(png).toString("base64")}`
    );
    await expect(page.getByText("Source · before Palette Lock")).toBeVisible();
    await previewTools.getByRole("button", { name: "Green matte" }).click();
    await expect(page.locator(".composer-image-canvas")).toHaveCSS(
      "background-color",
      "rgb(94, 125, 74)"
    );
    await previewTools.getByRole("button", { name: "Light matte" }).click();
    await expect(page.locator(".composer-image-canvas")).toHaveCSS(
      "background-color",
      "rgb(217, 217, 217)"
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await choice.selectOption("");
    await page.getByRole("button", { name: "Text only", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "HD", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("img", { name: "Selected approved Revision" })
    ).toHaveCount(0);
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Independent guardian");
    await generate.press("Enter");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);
    const off = jobStatus(page, "Independent guardian");
    await expect(off).toHaveText("1/1 done");
    const wireOff: unknown = JSON.parse(
      readFileSync(resolve(home, "request-2.json"), "utf-8")
    );
    expect(wireOff).toEqual({
      threadId: "thread-2",
      input: [
        {
          type: "text",
          text: "Use the built-in image generation tool exactly once to create one final PNG image. Do not use scripts or draw a substitute image.\n\nCreate HD artwork, not pixel art. Request a transparent background.\n\nIndependent guardian",
          text_elements: [],
        },
      ],
    });
    const offAttempt = readdirSync(resolve(folder, "assets")).find(
      (dir) => dir !== "knight" && dir !== attempt
    );
    if (offAttempt === undefined) {
      throw new Error("Off result missing");
    }
    const offRecord: unknown = JSON.parse(
      readFileSync(
        resolve(folder, "assets", offAttempt, "source.generation.json"),
        "utf-8"
      )
    );
    expect(offRecord).toEqual(
      expect.objectContaining({
        sourcePath: `assets/${offAttempt}/source.png`,
        imagePath: `assets/${offAttempt}/source.png`,
        generation: expect.objectContaining({
          sentReferences: [],
          requestedSettings: {
            artType: "hd",
            candidateCount: 1,
            grid: "none",
            targetSize: null,
            transparentBackground: true,
          },
        }),
      })
    );
    expect(
      readFileSync(resolve(folder, "assets", offAttempt, "source.png"))
    ).toEqual(readFileSync(png));
    expect(readFileSync(resolve(folder, "style-profile.json"))).toEqual(
      profileBytes
    );
    expect(
      readFileSync(resolve(folder, "palettes", `${paletteId}.json`))
    ).toEqual(paletteBytes);
    expect(readFileSync(resolve(folder, "assets/knight/revision.png"))).toEqual(
      approvedPng
    );
    expect(
      readFileSync(resolve(folder, "assets/knight/revision.generation.json"))
    ).toEqual(approvedRecord);
    // An approved result from an actual profiled job appears in the Paper
    // Made with strip. An unrelated approved Revision remains in Replace.
    await openJob(page, "Styled knight");
    await reviewSelected(page);
    const approve = approveButton(page);
    await expect(approve).toBeEnabled({ timeout: 20_000 });
    await approve.click();
    const approval = page.getByRole("dialog", {
      name: "Approve new Asset",
    });
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await expect(
      page.getByText("Made with Alevli", { exact: true })
    ).toBeVisible();
    const strip = page.locator(".ad-reference-strip").getByRole("button");
    await expect(strip).toHaveCount(1);
    await strip.click();
    await expect(strip).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save profile", exact: true })
    ).toBeDisabled();
    await page.screenshot({
      path: test.info().outputPath("03-profile-made-with.png"),
      scale: "css",
    });
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);
    await expect(styled).toHaveText("1/1 done");
    await expect(off).toHaveText("1/1 done");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(choice).toHaveValue("");
    await page.context().setOffline(true);
    await openJob(page, "Independent guardian");
    await reviewSelected(page);
    await approveButton(page).click();
    await approval.getByLabel("Asset name").fill("Source sized guardian");
    await approval.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page
      .getByRole("button", { name: "Source sized guardian", exact: true })
      .click();
    const output = test.info().outputPath("hd-source.png");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () =>
        await Promise.resolve({ canceled: false, filePath });
    }, output);
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Review export" })
      .click();
    const panel = page.getByRole("region", { name: "PNG export" });
    await panel
      .getByRole("button", { name: "Export PNG", exact: true })
      .click();
    await expect(
      panel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    const source = PNG.sync.read(readFileSync(png));
    const delivered = PNG.sync.read(readFileSync(output));
    expect([delivered.width, delivered.height]).toEqual([
      source.width,
      source.height,
    ]);
    expect(delivered.data).toEqual(source.data);
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("2");
  } finally {
    await app.close();
  }
});

test("blocks Generate and AI Edit while offline without adding a job", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("bin");
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  cpSync(
    resolve(
      import.meta.dirname,
      "../../../crates/core/tests/fixtures/approved-knight"
    ),
    folder,
    { recursive: true }
  );
  writeFileSync(
    resolve(bin, "codex"),
    providerFixture(home, resolve(folder, "assets/knight/revision.png")),
    {
      mode: 0o755,
    }
  );
  writeFileSync(resolve(home, "release"), "");
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.CODEX_HOME = home;
  const dataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [dataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, dataArg] }
  );
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const generateTab = page.getByRole("tab", {
      name: "Generate",
      exact: true,
    });
    const libraryTab = page.getByRole("tab", { name: "Library", exact: true });
    const jobsTab = page.getByRole("tab", { name: "Jobs", exact: true });
    const journal = page.getByRole("navigation", { name: "Generation jobs" });
    const offlineReason = page
      .getByText("Offline. Generation and AI Edit require a connection.", {
        exact: true,
      })
      .filter({ visible: true });
    const generate = page.getByRole("button", {
      name: /^Generate [1-4] candidates?$/u,
    });
    const prompt = page.getByRole("textbox", { name: "Prompt" });
    await jobsTab.click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    await expect(
      journal.getByRole("button", { name: "All 0", exact: true })
    ).toBeVisible();
    await generateTab.click();
    await prompt.fill("Draw a shield");
    await expect(generate).toBeEnabled();

    await page.context().setOffline(true);
    await expect(generate).toBeDisabled();
    await expect(offlineReason).toBeVisible();
    // Exercise the form's own submit guard as well as the disabled button.
    await generate.evaluate((button: HTMLButtonElement) => {
      button.form?.requestSubmit(button);
    });
    await jobsTab.click();
    await expect(
      journal.getByRole("button", { name: "All 0", exact: true })
    ).toBeVisible();
    expect(existsSync(resolve(home, "count"))).toBe(false);

    await page.context().setOffline(false);
    await libraryTab.click();
    await page.getByRole("button", { name: "All assets 1" }).click();
    await page
      .getByRole("button", { name: "Asset 81ca6336", exact: true })
      .click();
    const aiEdit = page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "AI edit…", exact: true });
    await aiEdit.press("Enter");
    await expect(
      page.getByRole("region", { name: "Source Revision" })
    ).toBeVisible();
    const editPrompt = "Make the sword blue";
    await prompt.fill(editPrompt);
    const submitEdit = page.getByRole("button", { name: "Generate 1 edit" });
    await expect(submitEdit).toBeEnabled();

    await page.context().setOffline(true);
    await expect(submitEdit).toBeDisabled();
    // AI Edit keeps its own stage alert; the footer only says the draft stays.
    await expect(
      page
        .getByText("Offline. Generation and AI Edit require a connection.", {
          exact: true,
        })
        .filter({ visible: true })
    ).toBeVisible();
    await submitEdit.evaluate((button: HTMLButtonElement) => {
      button.form?.requestSubmit(button);
    });
    await libraryTab.click();
    await expect(aiEdit).toBeDisabled();
    await expect(
      page
        .locator(
          '[title="Offline. Generation and AI Edit require a connection."]'
        )
        .filter({ visible: true })
    ).toBeVisible();
    await aiEdit.press("Enter");
    await expect(
      page.getByRole("img", { name: "Approved Revision preview" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit locally", exact: true })
      .click();
    const editor = page.getByRole("region", { name: "Image editor" });
    await editor.getByRole("button", { name: "Edit locally" }).click();
    await editor
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    const inspector = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    await inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "16", exact: true })
      .click();
    await inspector.getByRole("button", { name: "Apply grid" }).click();
    await expect(
      editor.locator(".editor-tool-mount:not([hidden])").getByLabel("Lineage")
    ).toContainText("grid 16×16 · saved");
    await jobsTab.click();
    await expect(
      journal.getByRole("button", { name: "All 0", exact: true })
    ).toBeVisible();
    expect(existsSync(resolve(home, "count"))).toBe(false);

    await page.context().setOffline(false);
    await generateTab.click();
    await expect(prompt).toHaveValue(editPrompt);
    await expect(submitEdit).toBeEnabled();
    expect(existsSync(resolve(home, "count"))).toBe(false);
    await submitEdit.press("Enter");
    await openJob(page, editPrompt);
    await expect(jobStatus(page, editPrompt)).toHaveText("1/1 done");
    await expect(
      journal.getByRole("button", { name: "All 1", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Jobs overview" }).click();
    const aiRequests = page.getByRole("region", { name: "AI requests" });
    const available = aiRequests.getByText(
      "AI is available. No usage limit reported.",
      { exact: true }
    );
    await expect(available).toBeVisible();
    await page.context().setOffline(true);
    await expect(available).toBeHidden();
    const jobsOffline = page
      .getByText("Offline. Generation and AI Edit require a connection.", {
        exact: true,
      })
      .filter({ visible: true });
    await expect(jobsOffline).toBeVisible();
    await openJob(page, editPrompt);
    await expect(jobsOffline).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("1");
  } finally {
    await app.close();
  }
});

function expectDoubledPng(input: Buffer, output: Buffer) {
  const source = PNG.sync.read(input);
  const disk = PNG.sync.read(output);
  expect([disk.width, disk.height]).toEqual([
    source.width * 2,
    source.height * 2,
  ]);
  const expected = Buffer.alloc(disk.data.length);
  for (let y = 0; y < disk.height; y += 1) {
    for (let x = 0; x < disk.width; x += 1) {
      const from = (Math.floor(y / 2) * source.width + Math.floor(x / 2)) * 4;
      source.data.copy(expected, (y * disk.width + x) * 4, from, from + 4);
    }
  }
  expect(disk.data.equals(expected)).toBe(true);
}

test("AI Edit sends the exact approved Revision and preserves the existing PNG delivery through approval and offline re-export", async () => {
  test.setTimeout(90_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("bin");
  for (const path of [folder, home, bin]) {
    mkdirSync(path, { recursive: true });
  }
  const approvalArt = process.env.GAC_APPROVAL_CORRECTION_ART;
  const fixture =
    approvalArt === undefined
      ? resolve(
          import.meta.dirname,
          "../../../crates/core/tests/fixtures/target-review/sword-tip-kept.png"
        )
      : resolve(approvalArt, "keeper-32.png");
  const edited = resolve(home, "blue-sword.png");
  const delivery = test.info().outputPath("knight.png");
  writeFileSync(resolve(bin, "codex"), providerFixture(home, edited), {
    mode: 0o755,
  });
  // Release the first fake turn as soon as it has produced its artifact.
  writeFileSync(resolve(home, "release"), "");
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  const dataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [dataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, dataArg] }
  );
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(7000);
    const makeBlueSword = async () => {
      const blue = await page.evaluate(async (base64) => {
        const input = new Image();
        input.src = `data:image/png;base64,${base64}`;
        await input.decode();
        const canvas = document.createElement("canvas");
        canvas.width = input.naturalWidth;
        canvas.height = input.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Canvas is unavailable");
        }
        ctx.drawImage(input, 0, 0);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let changed = 0;
        for (let pixel = 0; pixel < image.data.length; pixel += 4) {
          const [red, green, blueChannel, alpha] = image.data.subarray(
            pixel,
            pixel + 4
          );
          if (
            red === 255 &&
            green === 240 &&
            blueChannel === 0 &&
            alpha === 255
          ) {
            image.data.set([0, 80, 255, 255], pixel);
            changed += 1;
          }
        }
        ctx.putImageData(image, 0, 0);
        return { png: canvas.toDataURL("image/png").split(",")[1], changed };
      }, readFileSync(fixture).toString("base64"));
      expect(blue.changed).toBeGreaterThan(0);
      return Buffer.from(blue.png, "base64");
    };
    const editedBytes =
      approvalArt === undefined
        ? await makeBlueSword()
        : readFileSync(resolve(approvalArt, "correction-source.png"));
    writeFileSync(edited, editedBytes);
    const chooseInput = async (path: string) => {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({
            canceled: false,
            filePaths: [filePath],
          });
      }, path);
    };
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await chooseInput(folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Knight edit");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await chooseInput(fixture);
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "Import PNG" })
      .first()
      .press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    // The imported Source opens in the editor; approving its unedited input
    // replaces the old "Review original" action.
    const importEditor = page.getByRole("region", { name: "Image editor" });
    await importEditor.getByRole("button", { name: /^Approve C-/u }).click();
    const firstApproval = page.getByRole("dialog", {
      name: "Approve new Asset",
    });
    await firstApproval.getByLabel("Asset name").fill("Asset test");
    await firstApproval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(
      firstApproval.getByText("Approved", { exact: true })
    ).toBeVisible();
    const assetId = await firstApproval
      .locator(".approval-receipt-asset")
      .getAttribute("title");
    const revisionId = await firstApproval
      .locator(".approval-receipt-revision")
      .getAttribute("title");
    if (assetId === null || revisionId === null) {
      throw new Error("Original approval identity is unavailable");
    }
    await firstApproval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page
      .getByRole("button", {
        name: "Asset test",
        exact: true,
      })
      .click();
    const oldRevision = page.getByRole("article", {
      name: `Revision ${revisionId}`,
    });
    const oldPreview = await oldRevision
      .getByRole("img", { name: "Approved Revision preview" })
      .getAttribute("src");
    const exportWorkspace = page.getByRole("region", { name: "PNG export" });
    const exportRevision = async (revision: Locator, destination: string) => {
      await app.evaluate(({ dialog }, path) => {
        dialog.showSaveDialog = async () =>
          await Promise.resolve({ canceled: false, filePath: path });
      }, destination);
      await revision
        .getByRole("button", { name: "Review export" })
        .press("Enter");
      const save = exportWorkspace.getByRole("button", {
        name: "Export PNG",
        exact: true,
      });
      await expect(save).toBeEnabled();
      await save.press("Enter");
      await expect(
        exportWorkspace.getByRole("heading", { name: "Decoded from disk" })
      ).toBeVisible();
      return readFileSync(destination);
    };
    const delivered = await exportRevision(oldRevision, delivery);
    await exportWorkspace
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    const revisionDir = readdirSync(resolve(folder, "assets")).find(
      (directory) => directory.startsWith("revision-")
    );
    if (revisionDir === undefined) {
      throw new Error("Original Revision was not saved");
    }
    const originalPng = resolve(folder, "assets", revisionDir, "result.png");
    const originalSidecar = resolve(
      folder,
      "assets",
      revisionDir,
      "result.generation.json"
    );
    const originalBytes = readFileSync(originalPng);
    const sourcePreview = `data:image/png;base64,${originalBytes.toString("base64")}`;
    const originalRecord = readFileSync(originalSidecar);
    const original = revisionIdentity.parse(
      JSON.parse(originalRecord.toString("utf-8"))
    );
    expect(original.revisionId).toBe(revisionId);
    expect(original.assetId).toBe(assetId);

    const prompt =
      approvalArt === undefined
        ? "Make the sword blue"
        : "Keeper · lantern fix";
    await page
      .getByRole("tab", { name: "Generate", exact: true })
      .press("Enter");
    await page.getByRole("textbox", { name: "Prompt" }).fill(prompt);
    await page
      .getByRole("tab", { name: "Library", exact: true })
      .press("Enter");
    await oldRevision
      .getByRole("button", { name: "AI edit…", exact: true })
      .press("Enter");
    const source = page.getByRole("region", {
      name: "Source Revision",
      exact: true,
    });
    await expect(source.getByText(revisionId, { exact: true })).toBeVisible();
    await expect(
      source.getByRole("img", { name: "Selected approved Revision" })
    ).toHaveAttribute("src", sourcePreview);
    await expect(source.getByRole("combobox")).toHaveCount(0);
    const revisionPreviewTools = page.getByRole("toolbar", {
      name: "Revision preview tools",
    });
    const preview = page
      .locator(".composer-revision-pane")
      .filter({ has: page.locator(".composer-edit-real-size") });
    const checkMatte = async (name: string, color: string) => {
      await revisionPreviewTools.getByRole("button", { name }).click();
      await expect(preview.locator(".composer-image-canvas")).toHaveCSS(
        "background-color",
        color
      );
      await expect(preview.locator(".composer-edit-real-size")).toHaveCSS(
        "background-color",
        color
      );
    };
    await checkMatte("Green matte", "rgb(94, 125, 74)");
    await checkMatte("Light matte", "rgb(217, 217, 217)");
    await expect(page.getByText(/can change the entire image/u)).toBeVisible();
    const editPrompt = page.getByRole("textbox", { name: "Prompt" });
    await expect(editPrompt).toHaveValue("");
    await editPrompt.fill(prompt);
    if (approvalArt !== undefined) {
      await page
        .getByRole("group", { name: "Target Size" })
        .getByRole("button", { name: "64", exact: true })
        .click();
    }
    const submit = page.getByRole("button", { name: "Generate 1 edit" });
    await expect(submit).toBeEnabled();
    expect(existsSync(resolve(home, "count"))).toBe(false);
    await submit.press("Enter");
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("1");

    const attempt = readdirSync(resolve(folder, "assets")).find((directory) => {
      const png = resolve(folder, "assets", directory, "source.png");
      return existsSync(png) && readFileSync(png).equals(editedBytes);
    });
    if (attempt === undefined) {
      throw new Error("Edited Source was not saved");
    }
    const wire = z
      .object({
        input: z.array(
          z.object({ type: z.string(), text: z.string().optional() })
        ),
      })
      .parse(
        JSON.parse(readFileSync(resolve(home, "request-1.json"), "utf-8"))
      );
    const sentPrompt = wire.input.find((input) => input.type === "text")?.text;
    expect(sentPrompt).toContain("Edit the attached approved Revision");
    expect(sentPrompt).toContain("Render the edited image as pixel art.");
    expect(sentPrompt).not.toContain("logical size");
    expect(sentPrompt).toContain(prompt);
    expect(wire.input.map(({ type }) => type)).toEqual(["text", "localImage"]);
    expect(readFileSync(resolve(home, "reference-1.png"))).toEqual(
      originalBytes
    );
    expect(
      readFileSync(resolve(folder, "assets", attempt, "source.png"))
    ).toEqual(editedBytes);
    const sourceRecord: unknown = JSON.parse(
      readFileSync(
        resolve(folder, "assets", attempt, "source.generation.json"),
        "utf-8"
      )
    );
    const reference = {
      ...original,
      role: "editSource",
      sourceVersion: revisionId,
    };
    expect(sourceRecord).toMatchObject({
      sourceId: expect.not.stringMatching(
        new RegExp(`^${original.sourceId}$`, "u")
      ),
      assetId: null,
      revisionId: null,
      sha256: createHash("sha256").update(editedBytes).digest("hex"),
      lineage: [revisionId],
      generation: {
        prompt,
        sentSettings: { prompt: sentPrompt },
        references: [reference],
        sentReferences: [reference],
        usedReferences: [reference],
        observedInputImages: [
          { sha256: original.sha256, matchesSentReference: true },
        ],
      },
    });
    expect(readFileSync(delivery)).toEqual(delivered);
    expect(readFileSync(originalPng)).toEqual(originalBytes);
    await reviewSelected(page);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Compare with current" })
    ).toBeVisible();
    const approve = approveButton(page);
    await expect(approve).toBeEnabled({ timeout: 20_000 });
    await approve.press("Enter");
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await expect(
      correction.getByRole("img", { name: "Previous approved Revision" })
    ).toHaveAttribute("src", sourcePreview);
    await expect(
      correction.getByRole("button", { name: "Approve separate Asset" })
    ).toHaveCount(0);
    await captureApproval(page, "correction");
    chmodSync(folder, 0o555);
    try {
      await correction
        .getByRole("button", { name: "Approve new Revision" })
        .press("Enter");
      await expect(correction.getByRole("alert")).toContainText(
        "Could not save"
      );
      await captureApproval(page, "correction-failed", true);
    } finally {
      chmodSync(folder, 0o755);
    }
    await correction.getByRole("button", { name: "Retry save" }).press("Enter");
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
    await captureApproval(page, "correction-saved");
    await expect(
      correction
        .getByText("Asset test", {
          exact: true,
        })
        .last()
    ).toBeVisible();
    const currentId = await correction
      .locator(".approval-receipt-revision")
      .getAttribute("title");
    if (currentId === null) {
      throw new Error("Correction approval identity is unavailable");
    }
    expect(currentId).not.toBe(revisionId);
    await correction
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    const current = page.getByRole("article", {
      name: `Revision ${currentId}`,
    });
    await page.getByRole("button", { name: /^All assets/u }).click();
    // The tile names the Asset and its active R2.
    const assetTile = page.getByRole("button", { name: /^Asset test R2$/u });
    await assetTile.press("Space");
    await expect(
      current.getByText("Active Revision", { exact: true })
    ).toBeAttached();
    // The previous Revision's export receipt stays in the Asset detail.
    await assetTile.dblclick();
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await detail
      .getByRole("button", { name: "Export receipts", exact: true })
      .click();
    const receipts = page.getByRole("region", { name: "PNG export" });
    await receipts
      .getByRole("button", { name: "Open current PNG" })
      .press("Enter");
    const exportViewer = receipts.getByRole("region", {
      name: "Export file",
      exact: true,
    });
    await expect(
      exportViewer.getByRole("img", { name: "Export file preview" })
    ).toBeVisible();
    await expect(receipts.getByText(/R1 ← SRC-/u)).toBeVisible();
    await receipts
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await detail
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await page.getByRole("button", { name: /^Previous revisions/u }).click();
    await expect(
      oldRevision.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await expect(
      oldRevision.getByRole("button", { name: /^AI edit/iu })
    ).toHaveCount(0);
    await expect(
      oldRevision.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", oldPreview ?? "");
    expect(readFileSync(originalPng)).toEqual(originalBytes);
    expect(readFileSync(originalSidecar)).toEqual(originalRecord);
    expect(readFileSync(delivery)).toEqual(delivered);
    await page
      .getByRole("tab", { name: "Generate", exact: true })
      .press("Enter");
    await expect(
      page.getByText(/source revision is no longer active/iu)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate 1 edit" })
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Use active Revision" })
      .press("Enter");
    await expect(source.getByText(currentId, { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Prompt" })).toHaveValue(
      prompt
    );
    await expect(
      page.getByRole("button", { name: "Generate 1 edit" })
    ).toBeEnabled();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("1");

    const correctionDir = readdirSync(resolve(folder, "assets")).find(
      (dir) => dir.startsWith("revision-") && dir !== revisionDir
    );
    if (correctionDir === undefined) {
      throw new Error("AI correction was not saved");
    }
    const correctionPng = resolve(
      folder,
      "assets",
      correctionDir,
      "result.png"
    );
    const corrected = readFileSync(correctionPng);
    const correctionRecord = revisionIdentity.parse(
      JSON.parse(
        readFileSync(
          resolve(folder, "assets", correctionDir, "result.generation.json"),
          "utf-8"
        )
      )
    );
    expect(correctionRecord).toMatchObject({
      revisionId: currentId,
      assetId,
      sha256: createHash("sha256").update(corrected).digest("hex"),
    });
    await page.context().setOffline(true);
    await expect(submit).toBeDisabled();
    await page.getByRole("button", { name: "Project switcher" }).click();
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    await chooseInput(folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await assetTile.press("Space");
    await expect(
      current.getByRole("button", { name: "AI edit…", exact: true })
    ).toBeDisabled();
    await current.getByRole("button", { name: "Edit locally" }).click();
    await importEditor.getByRole("button", { name: "Edit locally" }).click();
    const editorTools = importEditor.getByRole("toolbar", {
      name: "Editor tools",
    });
    const active = importEditor.locator(".editor-tool-mount:not([hidden])");
    const lineage = active.getByLabel("Lineage");
    await editorTools
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    await active
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await active.getByRole("button", { name: "Apply grid" }).click();
    await expect(lineage).toContainText("grid 32×32 · saved");
    const gridResultId = await importEditor.getAttribute("data-result-id");
    if (gridResultId === null) {
      throw new Error("Offline grid Candidate was not saved");
    }
    const gridPng = readFileSync(
      resolve(folder, "assets", gridResultId, "result.png")
    );
    await editorTools
      .getByRole("button", { name: "Scale", exact: true })
      .click();
    await active.getByRole("button", { name: "Apply 2×" }).click();
    await expect(lineage).toContainText("2× scale · saved");
    await importEditor.getByRole("button", { name: /^Approve C-/u }).click();
    await correction
      .getByRole("button", { name: "Approve new Revision", exact: true })
      .press("Enter");
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
    await expect(correction.locator(".approval-receipt-asset")).toHaveAttribute(
      "title",
      assetId
    );
    const localId = await correction
      .locator(".approval-receipt-revision")
      .getAttribute("title");
    if (localId === null) {
      throw new Error("Offline Revision was not saved");
    }
    expect([currentId, revisionId]).not.toContain(localId);
    await correction
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: /^Asset test R3$/u }).press("Space");
    const localRevision = page.getByRole("article", {
      name: `Revision ${localId}`,
    });
    const offlineDelivery = await exportRevision(
      localRevision,
      test.info().outputPath("knight-2x.png")
    );
    expectDoubledPng(gridPng, offlineDelivery);
    expect(readFileSync(delivery)).toEqual(delivered);
    expect(readFileSync(originalPng)).toEqual(originalBytes);
    expect(readFileSync(originalSidecar)).toEqual(originalRecord);
    expect(readFileSync(correctionPng)).toEqual(corrected);
    expect(
      readFileSync(resolve(folder, "assets", attempt, "source.png"))
    ).toEqual(editedBytes);
    await exportWorkspace
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
    await expect(
      page
        .getByRole("navigation", { name: "Generation jobs" })
        .getByRole("button", { name: "All 1", exact: true })
    ).toBeVisible();
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("1");
  } finally {
    await app.close();
  }
});

test("prepares and reopens 4K HD delivery from the same generated and cleaned Source", async () => {
  test.setTimeout(90_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("bin");
  const folder = test.info().outputPath("project");
  mkdirSync(home, { recursive: true });
  mkdirSync(bin);
  mkdirSync(folder);
  const sourcePng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAFUlEQVR4nGNgYPjP8ExDpAGGGdAFAMO7C8t0G7T+AAAAAElFTkSuQmCC",
    "base64"
  );
  const providerPng = resolve(home, "fixture.png");
  writeFileSync(providerPng, sourcePng);
  writeFileSync(resolve(home, "release"), "yes");
  writeFileSync(resolve(bin, "codex"), providerFixture(home, providerPng), {
    mode: 0o755,
  });
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`,
  };
  Reflect.deleteProperty(env, "ELECTRON_RUN_AS_NODE");
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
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
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1155, 797);
    });
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [selected] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByLabel("Project name").fill("HD fixture");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("button", { name: "Create Project" }).click();
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createPalette(page, "Pixel palette", ["#000000", "#FFFFFF"]);
    const paletteId = onlyPaletteId(folder);

    const generateTab = page.getByRole("tab", {
      name: "Generate",
      exact: true,
    });
    await generateTab.click();
    const prompt = page.getByLabel("Prompt", { exact: true });
    const generate = page.getByRole("button", {
      name: "Generate 1 candidate",
      exact: true,
    });
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page
      .getByLabel("Independent Palette (optional)")
      .selectOption(paletteId);
    const lock = page.getByRole("switch", { name: "Independent Palette Lock" });
    await lock.click();
    await expect(lock).toHaveAttribute("aria-checked", "true");
    await prompt.fill("Pixel cape");
    await generate.click();
    await openJob(page, "Pixel cape");
    await expect(slotFacts(page)).toContainText("Checked · 4 × 2");

    await generateTab.click();
    await page.getByRole("button", { name: "Review candidates" }).click();
    await expect(
      page.getByRole("region", { name: "Job detail" })
    ).toBeVisible();
    await generateTab.click();
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await expect(page.getByLabel("Style Profile for this job")).toHaveValue("");
    await expect(lock).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "4K", exact: true }).click();
    await prompt.fill("HD character with a red cape");
    await generate.click();
    await generateTab.click();
    await expect(
      page.getByRole("button", { name: "Review candidates" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Review candidates" }).click();
    await expect(
      page.getByRole("region", { name: "Job detail" })
    ).toContainText("HD character with a red cape");
    await page.context().setOffline(true);
    // A 4K target cannot be approved from the unprepared 4 × 2 Source.
    await reviewSelected(page);
    await expect(approveButton(page)).toBeDisabled();
    await page.getByRole("button", { name: "Open in Editor" }).click();
    const job = page.getByRole("region", { name: "Image editor" });
    const tools = job.getByRole("toolbar", { name: "Editor tools" });
    const active = job.locator(".editor-tool-mount:not([hidden])");
    const approve = job.getByRole("button", { name: /^Approve C-/u });
    await expect(approve).toBeDisabled();
    await expect(
      tools.getByRole("button", { name: "Grid", exact: true })
    ).toHaveCount(0);
    await expect(
      tools.getByRole("button", { name: "Palette", exact: true })
    ).toHaveCount(0);

    await tools.getByRole("button", { name: "Alpha", exact: true }).click();
    await active.getByRole("button", { name: "Preserve native alpha" }).click();
    await expect(active.getByText("Gradated alpha preserved")).toBeVisible();
    await expect(
      active.getByRole("button", { name: "Set threshold" })
    ).toHaveCount(0);

    await tools.getByRole("button", { name: "Eraser", exact: true }).click();
    const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const bounds = await canvas.boundingBox();
    if (bounds === null) {
      throw new Error("Cleanup canvas unavailable");
    }
    await canvas.click({
      position: { x: (bounds.width * 7) / 8, y: bounds.height / 4 },
    });
    const beforeCleanup = await job.getAttribute("data-result-id");
    await active.getByRole("button", { name: "Save as new Candidate" }).click();
    await expect(job).not.toHaveAttribute(
      "data-result-id",
      beforeCleanup ?? ""
    );
    await tools.getByRole("button", { name: "HD size", exact: true }).click();
    const delivery = active.getByRole("region", { name: "HD size" });
    await expect(
      delivery.getByText("4 × 2 px", { exact: true }).first()
    ).toBeVisible();
    await expect(
      delivery.getByRole("button", { name: "4K", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await delivery.getByRole("button", { name: "Cover", exact: true }).click();
    const frames = await page.evaluateHandle(() => {
      let longest = 0;
      const observer = new PerformanceObserver((entries) => {
        for (const entry of entries.getEntries()) {
          longest = Math.max(longest, entry.duration);
        }
      });
      observer.observe({ type: "longtask" });
      return () => {
        observer.disconnect();
        return longest;
      };
    });
    const prepareStart = Date.now();
    await delivery.getByRole("button", { name: "Prepare HD delivery" }).click();
    await expect(delivery.getByText(/Local upscale/u)).toBeVisible();
    await expect(
      delivery.getByText(/Center crop: 3840 × 2160 px within 4320 × 2160 px/u)
    ).toBeVisible();
    await expect(active.getByRole("button", { name: "Fit" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await active.getByRole("button", { name: "1:1" }).press("Enter");
    const prepared = active.getByRole("img", { name: "Prepared HD preview" });
    await expect
      .poll(
        async () =>
          await prepared.evaluate((element: HTMLCanvasElement) => {
            const ctx = element.getContext("2d");
            const width =
              element.getBoundingClientRect().width * window.devicePixelRatio;
            return [
              element.width,
              element.height,
              width,
              ctx?.getImageData(1920, 100, 1, 1).data[3],
            ];
          })
      )
      .toEqual([3840, 2160, 3840, 128]);
    const previewMs = Date.now() - prepareStart;
    await expect(approve).toBeEnabled();
    await approve.press("Enter");
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const assetTile = page.getByRole("button", {
      name: "Asset test",
      exact: true,
    });
    await assetTile.click();

    const path = test.info().outputPath("delivered.png");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () =>
        await Promise.resolve({ canceled: false, filePath });
    }, path);
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    await selection.getByRole("button", { name: "Review export" }).click();
    const exportPanel = page.getByRole("region", { name: "PNG export" });
    await exportPanel
      .getByRole("button", { name: "Export PNG", exact: true })
      .click();
    await expect(
      exportPanel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(
      exportPanel
        .locator(".export-facts")
        .getByText("4 × 2 px", { exact: true })
    ).toBeVisible();
    await expect(
      exportPanel.getByText("3840 × 2160 px · decoded")
    ).toBeVisible();
    await expect(exportPanel.getByText("Doesn’t apply")).toHaveCount(2);
    await exportPanel.getByRole("button", { name: "Open PNG at 1:1" }).click();
    const opened = exportPanel.getByRole("img", {
      name: "Export file preview",
    });
    await expect(opened).toBeVisible();
    // The preview becomes visible before the first frame resizes its 1×1 canvas.
    await expect(opened).toHaveJSProperty("width", 3840);
    const alpha = await opened.evaluate((element: HTMLCanvasElement) => {
      const ctx = element.getContext("2d");
      const at = (x: number, y: number) =>
        ctx?.getImageData(x, y, 1, 1).data[3];
      return [
        element.width,
        element.height,
        at(0, 200),
        at(1920, 100),
        at(3839, 100),
        at(3839, 2050),
      ];
    });
    expect(alpha).toEqual([3840, 2160, 0, 128, 0, 128]);
    const longestTaskMs = await frames.evaluate((stop) => stop());

    await test.info().attach("4k-timing", {
      body: JSON.stringify({ previewMs, longestTaskMs }),
      contentType: "application/json",
    });

    expect(previewMs).toBeLessThan(5000);
    expect(longestTaskMs).toBeLessThan(600);
    const { data: exportedPixels } = PNG.sync.read(readFileSync(path));
    let clear = 0;
    let partial = 0;
    for (let index = 3; index < exportedPixels.length; index += 4) {
      const channel = exportedPixels[index];
      clear += Number(channel === 0);
      partial += Number(channel !== 0 && channel !== 255);
    }
    await expect(
      exportPanel.getByRole("row", { name: /^Alpha/u })
    ).toContainText(
      `${partial.toLocaleString("en-US")} partial · ${clear.toLocaleString("en-US")} clear`
    );
    const generated = resolve(
      home,
      "generated_images",
      "thread-2",
      "image.png"
    );
    const sha = createHash("sha256")
      .update(readFileSync(generated))
      .digest("hex");
    const sourceDir = readdirSync(resolve(folder, "assets")).find((dir) => {
      const metadata = resolve(folder, "assets", dir, "source.generation.json");
      return (
        existsSync(metadata) &&
        readFileSync(metadata, "utf-8").includes("HD character with a red cape")
      );
    });
    if (sourceDir === undefined) {
      throw new Error("Missing immutable HD Source");
    }
    const savedSource = resolve(folder, "assets", sourceDir, "source.png");
    expect(
      createHash("sha256").update(readFileSync(savedSource)).digest("hex")
    ).toBe(sha);
    expect(readFileSync(savedSource)).toEqual(sourcePng);
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("2");
  } finally {
    await app.close();
  }
});
