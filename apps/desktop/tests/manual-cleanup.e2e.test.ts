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
import { expect, test, _electron as electron } from "@playwright/test";

// 3×2 RGBA potion: shared red cork, three liquid shades, partial alpha,
// hidden RGB and a nonmatching neutral pixel.
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);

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
  writeFileSync(
    resolve(fakeBin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    {
      mode: 0o755,
    }
  );
  const external = resolve(root, "potion.png");
  writeFileSync(external, potion);
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = [fakeBin, env.PATH ?? "/usr/bin:/bin"].join(":");
  env.PROVIDER_MARKER = providerMarker;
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
    await page.context().setOffline(true);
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
    const importPng = page.getByRole("button", { name: "Import PNG" });
    await expect(importPng).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page.getByRole("button", { name: "Review original" }).press("Enter");
    const original = page.getByRole("dialog", { name: "Approve new Asset" });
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
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: "Edit locally" }).click();
    await page.getByRole("tab", { name: "Cleanup", exact: true }).click();
    const editor = page.getByRole("region", { name: "Manual cleanup" });
    await editor
      .getByRole("button", { name: "Manual cleanup", exact: true })
      .press("Enter");
    const canvas = editor.getByRole("img", { name: "Cleanup draft canvas" });
    await expect(canvas).toBeVisible();
    const pixels = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (!ctx) {
          throw new Error("No drawing surface");
        }
        return Array.from({ length: 6 }, (_, i) => [
          ...ctx.getImageData(
            Math.floor((((i % 3) + 0.5) * element.width) / 3),
            Math.floor(((Math.floor(i / 3) + 0.5) * element.height) / 2),
            1,
            1
          ).data,
        ]);
      });
    const originalPixels = await pixels();
    expect(originalPixels[0]?.[3]).toBe(255);
    expect(originalPixels[1]?.[3]).toBe(255);
    await editor.getByRole("button", { name: "Eraser (1 px)" }).press("Enter");
    const drag = async () => {
      await canvas.scrollIntoViewIfNeeded();
      const rect = await canvas.boundingBox();
      if (!rect) {
        throw new Error("Cleanup canvas hidden");
      }
      await page.mouse.move(rect.x + rect.width / 6, rect.y + rect.height / 4);
      await page.mouse.down();
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 4);
      await page.mouse.up();
      await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
      await expect
        .poll(pixels)
        .toEqual([[0, 0, 0, 0], [0, 0, 0, 0], ...originalPixels.slice(2)]);
    };
    await drag();
    await page.getByRole("tab", { name: "Pixel grid", exact: true }).click();
    await expect(canvas).toBeHidden();
    await page.getByRole("tab", { name: "Cleanup", exact: true }).click();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    const disclosure = editor.getByRole("button", {
      name: "Manual cleanup",
      exact: true,
    });
    await disclosure.click();
    await expect(canvas).toBeHidden();
    await disclosure.click();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect
      .poll(pixels)
      .toEqual([[0, 0, 0, 0], [0, 0, 0, 0], ...originalPixels.slice(2)]);
    const undo = editor.getByRole("button", { name: "Undo stroke" });
    await expect(undo).toBeEnabled();
    await undo.press("Enter");
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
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
    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) {
      throw new Error("Cleanup canvas hidden");
    }
    const left = bounds.x + bounds.width / 6;
    const right = bounds.x + (bounds.width * 5) / 6;
    const topPixel = bounds.y + bounds.height / 4;
    const outside = bounds.y - 8;
    await page.mouse.move(left, topPixel);
    await page.mouse.down();
    await page.mouse.move(left, outside);
    await page.mouse.move(right, outside);
    await page.mouse.move(right, topPixel);
    await page.mouse.up();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect
      .poll(pixels)
      .toEqual([
        [0, 0, 0, 0],
        originalPixels[1],
        [0, 0, 0, 0],
        ...originalPixels.slice(3),
      ]);
    await expect(undo).toBeEnabled();
    await undo.press("Enter");
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
    await expect.poll(pixels).toEqual(originalPixels);

    await drag();
    const apply = editor.getByRole("button", { name: "Apply cleanup" });
    await expect(apply).toBeEnabled();
    await apply.press("Enter");
    await expect(editor.getByText("Cleanup candidate saved.")).toBeVisible();
    await expect(
      editor.getByRole("img", { name: "Saved cleanup preview" })
    ).toBeVisible();
    const candidateDir = readdirSync(assetDir).find(
      (dir) => !previous.includes(dir)
    );
    if (candidateDir === undefined) {
      throw new Error("Missing saved cleanup");
    }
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
    await editor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const approve = page.getByRole("dialog", { name: "Approve new Revision" });
    await approve
      .getByRole("button", { name: "Approve new Revision" })
      .press("Enter");
    await expect(
      page.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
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
    await page.getByRole("button", { name: "View active Revision" }).click();
    await expect(
      page.getByText("Active Revision", { exact: true })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    expect(existsSync(providerMarker)).toBeFalsy();
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().every(
          (window) => !window.isVisible() && !window.isFocused()
        )
      )
    ).toBe(true);
  } finally {
    await app.close();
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
  writeFileSync(resolve(fakeBin, "codex"), "#!/bin/sh\nexit 1\n", {
    mode: 0o755,
  });
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = [fakeBin, env.PATH ?? "/usr/bin:/bin"].join(":");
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
      ctx.fillRect(600, 700, 30, 30);
      ctx.fillStyle = "#f80";
      ctx.fillRect(660, 700, 20, 30);
      ctx.fillStyle = "#f0f";
      ctx.fillRect(545, 640, 20, 20);
      ctx.fillStyle = "#1f5";
      ctx.fillRect(610, 600, 20, 20);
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
    const importPng = page.getByRole("button", { name: "Import PNG" });
    await expect(importPng).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page.getByRole("tab", { name: "Cleanup", exact: true }).click();
    const editor = page.getByRole("region", { name: "Manual cleanup" });
    await editor
      .getByRole("button", { name: "Manual cleanup", exact: true })
      .click();
    const canvas = editor.getByRole("img", { name: "Cleanup draft canvas" });
    await expect(canvas).toBeVisible();
    const size = editor.getByRole("spinbutton", { name: "Eraser size (px)" });
    await expect(size).toHaveValue("39");
    await size.fill("40");
    await editor.getByRole("button", { name: "Eraser (40 px)" }).click();
    await editor.getByRole("button", { name: "1:1", exact: true }).click();
    await expect
      .poll(
        async () =>
          await canvas.evaluate((element: HTMLCanvasElement) => element.width)
      )
      .toBe(1254);
    const viewport = editor.getByRole("region", {
      name: /Cleanup draft viewport/u,
    });
    await viewport.scrollIntoViewIfNeeded();
    await viewport.evaluate((element) => {
      element.scrollLeft = 180;
      element.scrollTop = 300;
    });
    const scrollBefore = await viewport.evaluate((element) => [
      element.scrollLeft,
      element.scrollTop,
    ]);
    expect(scrollBefore[1]).toBeGreaterThan(0);
    const pixels = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (ctx === null) {
          throw new Error("No drawing surface");
        }
        return [
          ...ctx
            .getImageData(600, 700, 30, 30)
            .data.filter((_, index) => index % 4 === 3),
          ctx.getImageData(665, 715, 1, 1).data[3],
        ];
      });
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    const rect = await canvas.boundingBox();
    if (rect === null) {
      throw new Error("Canvas unavailable");
    }
    await page.mouse.move(
      rect.x + (615.5 * rect.width) / 1254,
      rect.y + (715.5 * rect.height) / 1254
    );
    await page.mouse.down();
    // Visible erasure during the gesture, before any command can be committed.
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
    await page.mouse.up();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect(
      editor.getByRole("button", { name: "Apply cleanup" })
    ).toBeEnabled();
    await expect(canvas).toBeVisible();
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    await expect
      .poll(
        async () =>
          await viewport.evaluate((element) => [
            element.scrollLeft,
            element.scrollTop,
          ])
      )
      .toEqual(scrollBefore);
    await editor.getByRole("button", { name: "Undo stroke" }).press("Enter");
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    await expect
      .poll(
        async () =>
          await viewport.evaluate((element) => [
            element.scrollLeft,
            element.scrollTop,
          ])
      )
      .toEqual(scrollBefore);
    // Burst of three real gestures in different directions. Do not wait for
    // a Rust preview or decode between pointer ups.
    await viewport.scrollIntoViewIfNeeded();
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
    const rapidDrag = async (from: [number, number], to: [number, number]) => {
      await moveTo(...from);
      await page.mouse.down();
      await moveTo(...to);
      await page.mouse.up();
    };
    // Diagonal down-right, diagonal up-left, and vertical upwards.
    await rapidDrag([600, 700], [629, 729]);
    await rapidDrag([564, 659], [545, 640]);
    await rapidDrag([620, 619], [620, 600]);
    await expect(editor.getByText("3 strokes", { exact: true })).toBeVisible();
    const save = editor.getByRole("button", { name: "Apply cleanup" });
    await expect(save).toBeEnabled();
    const alphas = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext("2d");
        if (ctx === null) {
          throw new Error("No drawing surface");
        }
        return [
          [600, 700, 30, 30],
          [545, 640, 20, 20],
          [610, 600, 20, 20],
          [660, 700, 20, 30],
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
    await editor.getByRole("button", { name: "Undo stroke" }).press("Enter");
    await expect(editor.getByText("2 strokes", { exact: true })).toBeVisible();
    await expect(save).toBeEnabled();
    await expect.poll(alphas).toEqual([true, true, false, false]);
    // Roll back the two remaining strokes before the viewport-edge test.
    const undo = editor.getByRole("button", { name: "Undo stroke" });
    await expect(undo).toBeEnabled();
    await undo.press("Enter");
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect(undo).toBeEnabled();
    await undo.press("Enter");
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));

    // Drag beyond the left edge of the *visible* viewport, while the full
    // image extends underneath adjacent UI. The captured path and wide
    // brush footprint must both leave the hidden image pixels intact.
    await viewport.scrollIntoViewIfNeeded();
    await viewport.evaluate((element) => {
      element.scrollLeft = 180;
      element.scrollTop = 300;
    });
    const edge = await canvas.evaluate((element: HTMLCanvasElement) => {
      const parent = element.parentElement;
      if (parent === null) {
        throw new Error("No viewport");
      }
      const box = parent.getBoundingClientRect();
      const image = element.getBoundingClientRect();
      const left = box.left + parent.clientLeft;
      const top = Math.max(0, box.top + parent.clientTop);
      const bottom = Math.min(
        window.innerHeight,
        box.top + parent.clientTop + parent.clientHeight
      );
      const y = top + (bottom - top) / 4;
      return {
        left,
        y,
        reentryY: y + (bottom - top) / 3,
        hiddenX: Math.floor(((left - image.left) * 1254) / image.width) - 1,
        startY: Math.floor(((y - image.top) * 1254) / image.height),
      };
    });
    expect(edge.hiddenX).toBeGreaterThan(0);
    await page.mouse.move(edge.left + 3, edge.y);
    await page.mouse.down();
    await page.mouse.move(edge.left - 30, edge.y);
    await page.mouse.move(edge.left - 30, edge.reentryY);
    await page.mouse.move(edge.left + 3, edge.reentryY);
    await page.mouse.up();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect(save).toBeEnabled();
    const edgeAlphas = async () =>
      await canvas.evaluate(
        (element: HTMLCanvasElement, { hiddenX, startY }) => {
          const ctx = element.getContext("2d");
          if (ctx === null) {
            throw new Error("No drawing surface");
          }
          const hidden = ctx.getImageData(hiddenX, 0, 1, element.height).data;
          return [
            hidden
              .filter((_, index) => index % 4 === 3)
              .every((alpha) => alpha === 255),
            ctx.getImageData(hiddenX + 1, startY, 1, 1).data[3],
          ];
        },
        edge
      );
    await expect.poll(edgeAlphas).toEqual([true, 0]);
    await expect(undo).toBeEnabled();
    await undo.press("Enter");
    await expect(editor.getByText("0 strokes", { exact: true })).toBeVisible();
    await expect.poll(edgeAlphas).toEqual([true, 255]);

    // Simulate a browser decode failure of the next (off-DOM) Image, not
    // a Rust failure. The old displayed PNG must survive, with Apply locked.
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
    await viewport.scrollIntoViewIfNeeded();
    await moveTo(615, 715);
    await page.mouse.down();
    await page.mouse.up();
    await expect(editor.getByRole("alert")).toHaveText(
      "New image preview unavailable. The last verified preview is shown."
    );
    await expect(canvas).toBeVisible();
    await expect(save).toBeDisabled();
    await expect.poll(pixels).toEqual(Array.from({ length: 901 }, () => 255));
    await editor.getByRole("button", { name: "Retry image preview" }).click();
    await expect(save).toBeEnabled();
    await expect
      .poll(pixels)
      .toEqual([...Array.from({ length: 900 }, () => 0), 255]);
    expect(readFileSync(external)).toEqual(Buffer.from(png, "base64"));
  } finally {
    await app.close();
  }
});
