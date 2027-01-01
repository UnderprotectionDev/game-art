import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

import { captureApproval } from "./approval-evidence";
import { closeApp, test } from "./close-app";
import {
  goOffline,
  offlineCodexEnvironment,
} from "./offline-codex-environment";

// 3×2 RGBA potion: shared red cork, three liquid shades, partial alpha,
// hidden RGB and a nonmatching neutral pixel.
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const tool = async (page: Page, name: string) => {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};
/** The visible tool; tools stay mounted (hidden) after a switch. */
const active = (page: Page) => page.locator(".editor-tool-mount:not([hidden])");
const inspector = (page: Page) => active(page).locator(".editor-inspector");
const back = async (page: Page) => {
  await editor(page)
    .getByRole("navigation", { name: "Editor location" })
    .getByRole("button", { name: "Library" })
    .click();
};

test("offline eraser groups a drag into one undo and saves a correction without changing the input", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  const fakeBin = resolve(root, "bin");
  const providerMarker = resolve(root, "provider-called");
  mkdirSync(folder, { recursive: true });
  mkdirSync(fakeBin);

  const external = resolve(root, "potion.png");
  writeFileSync(external, potion);
  const env = offlineCodexEnvironment(fakeBin);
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
    await goOffline(page, fakeBin);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Cleanup");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Create Project" }).click();
    const importPng = page.getByRole("button", { name: "Import PNG" }).first();
    // Import stays disabled until the Library catalog is ready.
    await expect(importPng).toBeEnabled();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const original = page.getByRole("dialog", { name: "Approve new Asset" });
    await original.getByLabel("Asset name").fill("Asset test");
    await original
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(original.getByText("Approved", { exact: true })).toBeVisible();
    await original
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await expect(page.getByRole("dialog", { includeHidden: true })).toHaveCount(
      0
    );
    const assetDir = resolve(folder, "assets");
    const previous = readdirSync(assetDir);
    const redDir = previous.find((dir) => dir.startsWith("revision-"));
    if (redDir === undefined) {
      throw new Error("Missing red Revision");
    }
    const redPng = readFileSync(resolve(assetDir, redDir, "result.png"));
    const redRecord = readFileSync(
      resolve(assetDir, redDir, "result.generation.json")
    );
    expect(redPng).toEqual(potion);
    await back(page);
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: "Edit locally" }).click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Eraser");
    const canvas = active(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toBeVisible();
    const pixels = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (!ctx) {
          throw new Error("No drawing surface");
        }
        if (ctx.isContextLost()) {
          return null;
        }
        const { width, height } = element;
        const { data } = ctx.getImageData(0, 0, width, height);
        return Array.from({ length: 6 }, (_, i) => {
          const x = Math.floor((((i % 3) + 0.5) * width) / 3);
          const y = Math.floor(((Math.floor(i / 3) + 0.5) * height) / 2);
          const offset = (y * width + x) * 4;
          return [...data.subarray(offset, offset + 4)];
        });
      });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const samples: { original?: number[][] } = {};
    await expect
      .poll(async () => {
        const sample = await pixels();
        samples.original = sample ?? undefined;
        return [sample?.[0]?.[3], sample?.[1]?.[3]];
      })
      .toEqual([255, 255]);
    const originalPixels = samples.original;
    if (originalPixels === undefined) {
      throw new Error("Eraser canvas did not provide its original pixels");
    }
    await inspector(page).getByRole("button", { name: "1 px" }).click();
    await expect(
      inspector(page).getByRole("button", { name: "1 px" })
    ).toHaveAttribute("aria-pressed", "true");
    const strokes = (count: string) =>
      inspector(page).getByText(count, { exact: true });
    const drag = async () => {
      // Undo can restore pixels before the canvas accepts the next stroke.
      await expect(canvas).toHaveAttribute("data-interactive", "true");
      const rect = await canvas.boundingBox();
      if (!rect) {
        throw new Error("Cleanup canvas hidden");
      }
      await canvas.hover({
        position: { x: rect.width / 6, y: rect.height / 4 },
      });
      await page.mouse.down();
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 4, {
        steps: 4,
      });
      await page.mouse.up();
      await expect(strokes("1 stroke")).toBeVisible();
      await expect
        .poll(pixels)
        .toEqual([[0, 0, 0, 0], [0, 0, 0, 0], ...originalPixels.slice(2)]);
    };
    await drag();
    const leave = page.getByRole("alertdialog", {
      name: /^(?:Leave without saving|Save before switching tools)\?$/u,
    });
    await back(page);
    await expect(
      leave.getByRole("button", { name: "Keep editing" })
    ).toBeFocused();
    await captureApproval(page, "10.3-leave-unsaved");
    await page.keyboard.press("Escape");
    await expect(leave).toBeHidden();
    await expect(strokes("1 stroke")).toBeVisible();
    // Keep editing cancels the tool switch before another tool can save over the stroke.
    await tool(page, "Grid");
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "Keep editing" }).press("Enter");
    await expect(canvas).toBeVisible();
    await expect
      .poll(pixels)
      .toEqual([[0, 0, 0, 0], [0, 0, 0, 0], ...originalPixels.slice(2)]);
    await expect(strokes("1 stroke")).toBeVisible();
    await back(page);
    await leave.getByRole("button", { name: "Discard draft" }).press("Enter");
    await expect(leave).toBeHidden();
    await expect(editor(page)).toBeHidden();
    expect(readdirSync(assetDir)).toEqual(previous);
    await page.getByRole("button", { name: "Edit locally" }).click();
    await tool(page, "Eraser");
    await drag();
    const undo = active(page).getByRole("button", { name: "Undo stroke" });
    const apply = editor(page).getByRole("button", {
      name: "Save as new Candidate",
    });
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(pixels).toEqual(originalPixels);
    await expect(undo).toBeDisabled();
    expect(readdirSync(assetDir)).toEqual(previous);
    expect(readFileSync(resolve(assetDir, redDir, "result.png"))).toEqual(
      redPng
    );
    expect(
      readFileSync(resolve(assetDir, redDir, "result.generation.json"))
    ).toEqual(redRecord);

    // Pointer capture sees the entire excursion above the canvas. Do not
    // erase the middle pixel on the top edge merely because the pointer
    // travelled outside it.
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const bounds = await canvas.boundingBox();
    if (!bounds) {
      throw new Error("Cleanup canvas hidden");
    }
    const left = bounds.x + bounds.width / 6;
    const right = bounds.x + (bounds.width * 5) / 6;
    const topPixel = bounds.y + bounds.height / 4;
    const outside = bounds.y - 8;
    const pointer = await canvas.evaluateHandle(
      (element: HTMLCanvasElement) => {
        const position = { x: -1, y: -1, endedBy: "pending" };
        const finish = (event: Event) => {
          position.endedBy = event.type;
          element.removeEventListener("pointerup", finish, true);
          element.removeEventListener("pointercancel", finish, true);
          element.removeEventListener("lostpointercapture", finish, true);
        };
        element.addEventListener("pointerup", finish, true);
        element.addEventListener("pointercancel", finish, true);
        element.addEventListener("lostpointercapture", finish, true);
        const move = (event: PointerEvent) => {
          if (element.hasPointerCapture(event.pointerId)) {
            position.x = event.clientX;
            position.y = event.clientY;
          }
        };
        element.addEventListener("pointermove", move);
        element.addEventListener(
          "lostpointercapture",
          () => {
            element.removeEventListener("pointermove", move);
          },
          { once: true }
        );
        return position;
      }
    );
    const moveCapturedPointer = async (x: number, y: number) => {
      await page.mouse.move(x, y);
      await expect
        .poll(async () => {
          const position = await pointer.jsonValue();
          return Math.hypot(position.x - x, position.y - y);
        })
        .toBeLessThan(1);
    };
    await page.mouse.move(left, topPixel);
    await page.mouse.down();
    await moveCapturedPointer(left, outside);
    await moveCapturedPointer(right, outside);
    await moveCapturedPointer(right, topPixel);
    await page.mouse.up();
    await expect
      .poll(async () => {
        const position = await pointer.jsonValue();
        return position.endedBy;
      })
      .toBe("pointerup");
    await pointer.dispose();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(
      inspector(page).getByRole("list", { name: "Draft strokes" })
    ).toContainText("1 px");
    await expect(apply).toBeEnabled();
    await expect
      .poll(pixels)
      .toEqual([
        [0, 0, 0, 0],
        originalPixels[1],
        [0, 0, 0, 0],
        ...originalPixels.slice(3),
      ]);
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(pixels).toEqual(originalPixels);

    await drag();
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(active(page).locator(".editor-lineage")).toContainText(
      "1 stroke erased · saved"
    );
    const candidateDir = readdirSync(assetDir).find(
      (dir) => !previous.includes(dir)
    );
    if (candidateDir === undefined) {
      throw new Error("Missing saved cleanup");
    }
    // The editor continues from the saved Candidate.
    await expect(editor(page)).toHaveAttribute("data-result-id", candidateDir);
    await expect(canvas).toBeVisible();
    const candidatePng = readFileSync(
      resolve(assetDir, candidateDir, "result.png")
    );
    const candidateRecord: unknown = JSON.parse(
      readFileSync(
        resolve(assetDir, candidateDir, "result.generation.json"),
        "utf-8"
      )
    );
    expect(candidateRecord).toMatchObject({
      generation: null,
      local: {
        operation: "manualCleanup",
        algorithmVersion: "2",
        parameters: {
          strokes: [
            {
              size: 1,
              paths: [
                [
                  { x: 0, y: 0 },
                  { x: 1, y: 0 },
                ],
              ],
            },
          ],
        },
      },
    });
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode()
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const approve = page.getByRole("dialog", { name: "Approve new Revision" });
    await approve
      .getByRole("button", { name: "Approve new Revision" })
      .press("Enter");
    await expect(approve.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    // The opened Revision is now the previous one.
    await expect(active(page).getByText(/^Previous Revision ·/u)).toBeVisible();
    const newRevision = readdirSync(assetDir).find(
      (dir) => dir.startsWith("revision-") && dir !== redDir
    );
    if (newRevision === undefined) {
      throw new Error("Missing new Revision");
    }
    expect(readFileSync(resolve(assetDir, newRevision, "result.png"))).toEqual(
      candidatePng
    );
    expect(readFileSync(resolve(assetDir, redDir, "result.png"))).toEqual(
      redPng
    );
    expect(
      readFileSync(resolve(assetDir, redDir, "result.generation.json"))
    ).toEqual(redRecord);
    const sourceDir = previous.find((dir) => !dir.startsWith("revision-"));
    if (sourceDir === undefined) {
      throw new Error("Missing Source");
    }
    expect(readFileSync(resolve(assetDir, sourceDir, "source.png"))).toEqual(
      potion
    );
    expect(readFileSync(external)).toEqual(potion);
    await back(page);
    await page.getByRole("button", { name: /^All assets/u }).click();
    await expect(
      page.getByText("Active Revision", { exact: true })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    expect(existsSync(providerMarker)).toBeFalsy();
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      expect(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().every(
            (window) => !window.isVisible() && !window.isFocused()
          )
        )
      ).toBe(true);
    }
  } finally {
    await closeApp(app);
  }
});

test("large image eraser has a useful visible size, live feedback and stable zoom", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary unavailable");
  }
  const root = test.info().outputPath("large-fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const external = resolve(root, "large.png");
  const fakeBin = resolve(root, "bin");
  mkdirSync(fakeBin);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const env = offlineCodexEnvironment(fakeBin);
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
    await page.context().setOffline(true);
    // The editor stage has no scrolling viewport, so the shapes sit where
    // the 1:1 stage shows them (the old test scrolled by 180 × 300 instead).
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1254;
      canvas.height = 1254;
      const ctx = canvas.getContext("2d");
      if (ctx === null) {
        throw new Error("No drawing surface");
      }
      ctx.fillStyle = "#172033";
      ctx.fillRect(0, 0, 1254, 1254);
      ctx.fillStyle = "#00ffff";
      ctx.fillRect(600, 400, 30, 30);
      ctx.fillStyle = "#f80";
      ctx.fillRect(660, 400, 20, 30);
      ctx.fillStyle = "#f0f";
      ctx.fillRect(545, 340, 20, 20);
      ctx.fillStyle = "#1f5";
      ctx.fillRect(610, 500, 20, 20);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    if (png === undefined) {
      throw new Error("Fixture unavailable");
    }
    writeFileSync(external, Buffer.from(png, "base64"));
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Large cleanup");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Create Project" }).click();
    const importPng = page.getByRole("button", { name: "Import PNG" }).first();
    // Import stays disabled until the Library catalog is ready.
    await expect(importPng).toBeEnabled();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    await tool(page, "Eraser");
    const canvas = active(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toBeVisible();
    // Proportional brushes: 1254 / 256 ≈ 5 px is the finest, 40 px the start.
    await expect(
      inspector(page).getByRole("button", { name: "5 px", exact: true })
    ).toBeVisible();
    await expect(
      inspector(page).getByRole("button", { name: "40 px" })
    ).toHaveAttribute("aria-pressed", "true");
    await editor(page)
      .getByRole("button", { name: "1:1", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          await canvas.evaluate((element: HTMLCanvasElement) => element.width)
      )
      .toBe(1254);
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const strokes = (count: string) =>
      inspector(page).getByText(count, { exact: true });
    const undo = active(page).getByRole("button", { name: "Undo stroke" });
    const save = editor(page).getByRole("button", {
      name: "Save as new Candidate",
    });
    const placement = async () => await canvas.boundingBox();
    const placed = await placement();
    const pixels = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (ctx === null) {
          throw new Error("No drawing surface");
        }
        if (ctx.isContextLost()) {
          return null;
        }
        return [
          ...ctx
            .getImageData(600, 400, 30, 30)
            .data.filter((_, index) => index % 4 === 3),
          ctx.getImageData(665, 415, 1, 1).data[3],
        ];
      });
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    const moveTo = async (x: number, y: number) => {
      const hit = await canvas.evaluate(
        (element: HTMLCanvasElement, point) => {
          const bounds = element.getBoundingClientRect();
          const clientX = bounds.left + ((point.x + 0.5) * bounds.width) / 1254;
          const clientY = bounds.top + ((point.y + 0.5) * bounds.height) / 1254;
          return {
            clientX,
            clientY,
            onCanvas: document.elementFromPoint(clientX, clientY) === element,
          };
        },
        { x, y }
      );
      expect(
        hit.onCanvas,
        `Image coordinate ${x},${y} is visible at ${hit.clientX},${hit.clientY}`
      ).toBeTruthy();
      await page.mouse.move(hit.clientX, hit.clientY);
    };
    await moveTo(615, 415);
    await page.mouse.down();
    // Visible erasure during the gesture, before any command can be committed.
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    await expect(strokes("0 strokes")).toBeVisible();
    await page.mouse.up();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(save).toBeEnabled();
    await expect(canvas).toBeVisible();
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    // The stage keeps its zoom and placement across the stroke and undo.
    await expect.poll(placement).toEqual(placed);
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    await expect.poll(placement).toEqual(placed);
    // The restored pixels can be painted before the Undo mutation unlocks input.
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    // Burst of three real gestures in different directions. Do not wait for
    // a Rust preview or decode between pointer ups.
    const rapidDrag = async (from: [number, number], to: [number, number]) => {
      await moveTo(...from);
      await page.mouse.down();
      await moveTo(...to);
      await page.mouse.up();
    };
    // Diagonal down-right, diagonal up-left, and vertical upwards.
    await rapidDrag([600, 400], [629, 429]);
    await rapidDrag([564, 359], [545, 340]);
    await rapidDrag([620, 519], [620, 500]);
    await expect(strokes("3 strokes")).toBeVisible();
    await expect(save).toBeEnabled();
    const alphas = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (ctx === null) {
          throw new Error("No drawing surface");
        }
        if (ctx.isContextLost()) {
          return null;
        }
        return [
          [600, 400, 30, 30],
          [545, 340, 20, 20],
          [610, 500, 20, 20],
          [660, 400, 20, 30],
        ].map(([x, y, w, h]) => {
          if (
            x === undefined ||
            y === undefined ||
            w === undefined ||
            h === undefined
          ) {
            throw new Error("Invalid pixel sample");
          }
          return ctx
            .getImageData(x, y, w, h)
            .data.filter((_, i) => i % 4 === 3)
            .every((alpha) => alpha === 0);
        });
      });
    await expect.poll(alphas).toEqual([true, true, true, false]);
    await undo.click();
    await expect(strokes("2 strokes")).toBeVisible();
    await expect(save).toBeEnabled();
    await expect.poll(alphas).toEqual([true, true, false, false]);
    // Roll back the two remaining strokes before the viewport-edge test.
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));

    // Drag beyond the bottom edge of the *visible* stage pane, while the
    // full image extends underneath the tool dock. The captured path and
    // wide brush footprint must both leave the hidden image pixels intact.
    const edge = await canvas.evaluate((element: HTMLCanvasElement) => {
      const pane = element.closest(".editor-pane");
      if (pane === null) {
        throw new Error("No stage pane");
      }
      const box = pane.getBoundingClientRect();
      const image = element.getBoundingClientRect();
      const bottom = Math.min(window.innerHeight, box.bottom);
      const x = image.left + (image.right - image.left) / 2;
      return {
        bottom,
        x,
        reentryX: x + 60,
        // The first fully hidden row. At 1x scale the pane edge can cross a
        // row, and a partly visible row is erasable.
        hiddenY: Math.ceil(((bottom - image.top) * 1254) / image.height),
        startX: Math.floor(((x - image.left) * 1254) / image.width),
      };
    });
    expect(edge.hiddenY).toBeLessThan(1254);
    await page.mouse.move(edge.x, edge.bottom - 3);
    await page.mouse.down();
    await page.mouse.move(edge.x, edge.bottom + 30);
    await page.mouse.move(edge.reentryX, edge.bottom + 30);
    await page.mouse.move(edge.reentryX, edge.bottom - 3);
    await page.mouse.up();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(save).toBeEnabled();
    const edgeAlphas = async () =>
      await canvas.evaluate(
        (element: HTMLCanvasElement, { hiddenY, startX }) => {
          const ctx = element.getContext("2d");
          if (ctx === null) {
            throw new Error("No drawing surface");
          }
          if (ctx.isContextLost()) {
            return null;
          }
          const hidden = ctx.getImageData(0, hiddenY, element.width, 1).data;
          return [
            hidden
              .filter((_, index) => index % 4 === 3)
              .every((alpha) => alpha === 255),
            ctx.getImageData(startX, hiddenY - 1, 1, 1).data[3],
          ];
        },
        edge
      );
    await expect.poll(edgeAlphas).toEqual([true, 0]);
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(edgeAlphas).toEqual([true, 255]);

    // Simulate a browser decode failure of the next (off-DOM) Image, not
    // a Rust failure. Saving stays locked until a verified frame is shown.
    await page.evaluate(() => {
      const { prototype } = HTMLImageElement;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, "src");
      if (!descriptor?.set) {
        throw new Error("Image decoder setter unavailable");
      }
      Object.defineProperty(prototype, "src", {
        ...descriptor,
        get(this: HTMLImageElement) {
          const value: unknown = descriptor.get?.call(this);
          if (typeof value !== "string") {
            throw new TypeError("Image source getter unavailable");
          }
          return value;
        },
        set(this: HTMLImageElement, value: string) {
          if (!this.isConnected && value.startsWith("data:image/png;base64,")) {
            Object.defineProperty(prototype, "src", descriptor);
            this.dispatchEvent(new Event("error"));
          } else {
            descriptor.set?.call(this, value);
          }
        },
      });
    });
    await moveTo(615, 415);
    await page.mouse.down();
    await page.mouse.up();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(active(page).getByRole("alert")).toHaveText(
      "Image preview unavailable or dimensions do not match the saved image."
    );
    await expect(canvas).toBeVisible();
    await expect(save).toBeDisabled();
    // The editor has no decode retry; undo and redo reload the verified frame.
    await undo.click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    await active(page).getByRole("button", { name: "Redo stroke" }).click();
    await expect(strokes("1 stroke")).toBeVisible();
    await expect(save).toBeEnabled();
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    const savedBefore = readdirSync(resolve(folder, "assets"));
    await back(page);
    const leave = page.getByRole("alertdialog", {
      name: "Leave without saving?",
    });
    await leave
      .getByRole("button", { name: "Save as new Candidate" })
      .press("Enter");
    await expect(leave).toBeHidden();
    await expect(editor(page)).toBeHidden();
    await expect
      .poll(() => readdirSync(resolve(folder, "assets")).length)
      .toBe(savedBefore.length + 1);
    expect(readFileSync(external)).toEqual(Buffer.from(png, "base64"));
  } finally {
    await closeApp(app);
  }
});
