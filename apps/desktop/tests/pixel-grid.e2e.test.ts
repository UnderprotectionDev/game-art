import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { closeApp, test } from "./close-app";
import {
  goOffline,
  offlineCodexEnvironment,
} from "./offline-codex-environment";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

test("offline grid correction and integer scale preserve the Source and remount one canvas controller", async () => {
  test.setTimeout(45_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  const bin = test.info().outputPath("bin");
  mkdirSync(bin);
  const marker = test.info().outputPath("provider-called");

  const env = offlineCodexEnvironment(bin);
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
    // Count oRPC requests at the renderer-to-worker boundary. Each of these
    // routes delegates once to the native addon.
    const routes = {
      "/jobs/list": "jobsList",
      "/jobs/usageLimit": "usageLimit",
      "/codex/currentDiagnosis": "currentDiagnosis",
      "/editing/previewPixelGrid": "previewPixelGrid",
    };
    await page.evaluate((routeNames) => {
      const names = new Map(Object.entries(routeNames));
      // oxlint-disable-next-line typescript/unbound-method -- Preserve the port receiver below.
      const original = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = new Proxy(original, {
        apply(target, receiver: MessagePort, args: unknown[]) {
          const [message] = args;
          if (typeof message === "string") {
            const path = /"u":"(?<path>\/[^"]+)"/u.exec(message)?.groups?.path;
            const name = path === undefined ? undefined : names.get(path);
            if (name !== undefined) {
              const { dataset } = document.documentElement;
              dataset[name] = String(Number(dataset[name] ?? 0) + 1);
            }
          }
          Reflect.apply(target, receiver, args);
        },
      });
    }, routes);
    const resetCounts = async () => {
      await page.evaluate((names) => {
        for (const name of names) {
          document.documentElement.dataset[name] = "0";
        }
      }, Object.values(routes));
    };
    const readCounts = async () =>
      await page.evaluate(
        (names) =>
          Object.fromEntries(
            names.map((name) => [
              name,
              Number(document.documentElement.dataset[name] ?? 0),
            ])
          ),
        Object.values(routes)
      );
    await page.evaluate(() => {
      // CDP can override devicePixelRatio without notifying resolution queries.
      // Simulate the browser's notification for the queries the canvas armed.
      const matchMedia = window.matchMedia.bind(window);
      const resolutions = new Map<
        MediaQueryList,
        { dpr: number; matches: boolean }
      >();
      window.matchMedia = (query) => {
        const media = matchMedia(query);
        const dpr = Number(
          /^\(resolution: (?<dpr>[\d.]+)dppx\)$/u.exec(query)?.groups?.dpr
        );
        if (Number.isFinite(dpr)) {
          resolutions.set(media, {
            dpr,
            matches: dpr === window.devicePixelRatio,
          });
        }
        return media;
      };
      window.addEventListener("test:resolution-change", () => {
        for (const [media, previous] of resolutions) {
          const matches = previous.dpr === window.devicePixelRatio;
          if (matches !== previous.matches) {
            previous.matches = matches;
            media.dispatchEvent(new Event("change"));
          }
        }
      });
    });
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Project name" })
    ).toBeVisible();
    await goOffline(page, bin);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline grid");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(page.getByText("No jobs yet", { exact: true })).toBeVisible();
    await expect
      .poll(async () => {
        const counts = await readCounts();
        return counts.jobsList;
      })
      .toBeGreaterThan(0);
    // Let the first job, usage, and connection observations finish mounting.
    await setTimeout(1000);
    await resetCounts();
    await setTimeout(10_000);
    const idleCounts = await readCounts();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    // This enlarged sprite is offered at its own size; keep its Source pixels.
    await page.getByRole("button", { name: "Source size" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    const editor = page.getByRole("region", { name: "Image editor" });
    const tool = async (name: string) => {
      await editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name, exact: true })
        .click();
    };
    const inspector = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    await expect(editor).toBeVisible();
    const [sourceDirectory] = readdirSync(resolve(folder, "assets"));
    if (sourceDirectory === undefined) {
      throw new Error("No imported Source");
    }
    const sourcePath = resolve(folder, "assets", sourceDirectory, "source.png");
    const recordPath = resolve(
      folder,
      "assets",
      sourceDirectory,
      "source.generation.json"
    );
    const original = readFileSync(sourcePath);
    const originalRecord = readFileSync(recordPath);
    await page.evaluate(() => {
      // oxlint-disable-next-line typescript/unbound-method -- Instrument this method while preserving its receiver below.
      const originalDraw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = new Proxy(originalDraw, {
        apply(target, receiver: CanvasRenderingContext2D, args: unknown[]) {
          if (
            receiver.canvas.getAttribute("aria-label") === "Source grid overlay"
          ) {
            const count = Number(receiver.canvas.dataset.draws ?? 0);
            receiver.canvas.dataset.draws = String(count + 1);
          }
          Reflect.apply(target, receiver, args);
        },
      });
    });
    await tool("Grid");
    const canvas = editor.getByRole("img", { name: "Source grid overlay" });
    await expect(canvas).toHaveAttribute("data-draws", /^\d+$/u);
    // Leaving the tool hides its mount; returning shows the same controller
    // instead of a second canvas.
    await tool("Inspect");
    await expect(canvas).toBeHidden();
    await tool("Grid");
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute("data-draws", /^\d+$/u);
    const sourceView = editor.getByRole("region", { name: "Before image" });
    // Fit legitimately redraws on layout changes. Use the fixed 1:1 zoom and
    // wait for that frame before counting grid edits.
    await editor.getByRole("button", { name: "1:1" }).click();
    await expect(canvas).toHaveAttribute("width", "128");
    // Deliver a resize in its own frame to reproduce the CI timing hazard,
    // then count only draws caused by grid edits.
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("resize"));
      const frame = Promise.withResolvers<number>();
      requestAnimationFrame(() => {
        requestAnimationFrame(frame.resolve);
      });
      await frame.promise;
    });
    const initiallyDrawn = Number(await canvas.getAttribute("data-draws"));
    const phase = inspector.getByLabel("Grid phase X");
    await phase.fill("0.25");
    await expect(phase).toHaveValue("0.25");
    await expect(inspector.getByText("manual", { exact: true })).toBeVisible();
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 1)
    );
    await inspector.getByLabel("Grid phase Y").fill("0.25");
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 2)
    );
    await inspector.getByRole("button", { name: "Reset" }).click();
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 3)
    );
    await expect(sourceView).toContainText("128×128");
    await expect(canvas).toHaveAttribute("width", "128");
    await expect(canvas).toHaveAttribute("height", "128");
    await expect
      .poll(
        async () =>
          await canvas.evaluate(
            (element) =>
              element.getBoundingClientRect().width * window.devicePixelRatio
          )
      )
      .toBeCloseTo(128, 0);
    const imageMatches = await canvas.evaluate(
      async (element, png) => {
        if (!(element instanceof HTMLCanvasElement)) {
          throw new TypeError("Expected an image canvas");
        }
        const image = await createImageBitmap(
          new Blob([new Uint8Array(png)], { type: "image/png" })
        );
        const reference = new OffscreenCanvas(
          image.width,
          image.height
        ).getContext("2d");
        const context = element.getContext("2d");
        if (reference === null || context === null) {
          throw new Error("Canvas unavailable");
        }
        reference.drawImage(image, 0, 0);
        image.close();
        const expected = reference.getImageData(
          0,
          0,
          element.width,
          element.height
        ).data;
        const actual = context.getImageData(
          0,
          0,
          element.width,
          element.height
        ).data;
        return actual.every((value, index) => value === expected[index]);
      },
      [...original]
    );
    expect(imageMatches).toBe(true);
    await phase.fill("0.25");
    const applyPreview = inspector.getByRole("button", {
      name: /^Apply (?:grid|[\d.]+)$/u,
    });
    await expect(applyPreview).toBeEnabled();
    const rect = await canvas.boundingBox();
    if (rect === null) {
      throw new Error("Source grid overlay unavailable");
    }
    await canvas.evaluate((element) => {
      element.addEventListener(
        "pointerdown",
        (event) => {
          if (
            element instanceof HTMLCanvasElement &&
            event instanceof PointerEvent
          ) {
            element.dataset.dragPointer = String(event.pointerId);
          }
        },
        { once: true }
      );
    });
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await resetCounts();
    await canvas.evaluate(async (element) => {
      if (!(element instanceof HTMLCanvasElement)) {
        throw new TypeError("Expected an image canvas");
      }
      const bounds = element.getBoundingClientRect();
      const complete = Promise.withResolvers<boolean>();
      let step = 0;
      const timer = window.setInterval(() => {
        step += 1;
        element.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: Number(element.dataset.dragPointer),
            clientX: bounds.x + bounds.width / 2 + (step * bounds.width) / 512,
            clientY: bounds.y + bounds.height / 2,
          })
        );
        if (step === 60) {
          window.clearInterval(timer);
          complete.resolve(true);
        }
      }, 1000 / 60);
      await complete.promise;
    });
    await expect(phase).not.toHaveValue("0.25");
    await page.mouse.up();
    await expect(applyPreview).toBeEnabled();
    const dragCounts = await readCounts();

    await test.info().attach("worker-requests", {
      body: JSON.stringify({ idleCounts, dragCounts }, null, 2),
      contentType: "application/json",
    });

    expect(idleCounts).toMatchObject({
      jobsList: 0,
      usageLimit: 0,
      currentDiagnosis: 0,
    });
    expect(dragCounts.previewPixelGrid).toBe(1);

    await inspector.getByRole("button", { name: "Reset" }).click();
    // Chromium emulation checks the display-scale observer without claiming
    // physical Retina or multi-monitor verification.
    const cdp = await page.context().newCDPSession(page);
    const emulateDpr = async (deviceScaleFactor: number) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 0,
        height: 0,
        deviceScaleFactor,
        mobile: false,
      });
      await expect
        .poll(async () => await page.evaluate(() => window.devicePixelRatio))
        .toBeCloseTo(deviceScaleFactor, 6);
      await page.evaluate(() => {
        window.dispatchEvent(new Event("test:resolution-change"));
      });
    };
    try {
      await emulateDpr(2);
      await expect
        .poll(
          async () =>
            await canvas.evaluate((node) => node.getBoundingClientRect().width)
        )
        .toBeCloseTo(64, 1);
      await page.evaluate(() => {
        // Moving between displays can change DPR without changing window geometry.
        const blocker = new AbortController();
        window.addEventListener(
          "resize",
          (event) => {
            event.stopImmediatePropagation();
          },
          { capture: true, signal: blocker.signal }
        );
        window.addEventListener(
          "test:restore-resize",
          () => {
            blocker.abort();
          },
          { once: true }
        );
      });
      await emulateDpr(1.5);
      await expect
        .poll(
          async () =>
            await canvas.evaluate(
              (element) => element.getBoundingClientRect().width
            )
        )
        .toBeCloseTo(128 / 1.5, 1);
      await emulateDpr(1.25);
      await expect
        .poll(
          async () =>
            await canvas.evaluate((node) => node.getBoundingClientRect().width)
        )
        .toBeCloseTo(128 / 1.25, 1);
      await expect(editor.getByRole("button", { name: "1:1" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expect(canvas).toHaveAttribute("width", "128");
      // A chosen magnification stays whole on another display.
      await activate(editor.getByRole("button", { name: "Zoom in" }));
      await emulateDpr(2);
      await expect(
        editor.getByRole("status", { name: "Zoom level" })
      ).toHaveText("2×");
      await expect(canvas).toHaveAttribute("width", "256");
    } finally {
      await page.evaluate(() =>
        window.dispatchEvent(new Event("test:restore-resize"))
      );
      await cdp.send("Emulation.clearDeviceMetricsOverride");
      await cdp.detach();
    }
    const preset32 = inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true });
    await preset32.click();
    await expect(preset32).toHaveAttribute("aria-pressed", "true");
    await inspector.getByRole("button", { name: "Apply grid" }).click();
    const lineage = editor
      .locator(".editor-tool-mount:not([hidden])")
      .getByLabel("Lineage");
    await expect(lineage).toContainText(/Grid 32×32 (?:· .*)?· saved/u);
    await tool("Inspect");
    await editor.getByRole("button", { name: "Split", exact: true }).click();
    await editor.getByRole("button", { name: "1:1" }).click();
    await expect(
      editor.getByRole("img", { name: "Original Source" })
    ).toHaveAttribute("width", "128");
    const gridCanvas = editor.getByRole("img", { name: /^C-\w{4} result$/u });
    await expect(gridCanvas).toHaveAttribute("width", "32");
    await expect(gridCanvas).toHaveAttribute("height", "32");
    const resultDirectory = readdirSync(resolve(folder, "assets")).find(
      (id) => id !== sourceDirectory
    );
    if (resultDirectory === undefined) {
      throw new Error("No local grid result");
    }
    const bytes = readFileSync(
      resolve(folder, "assets", resultDirectory, "result.png")
    );
    const output = await page.evaluate(
      async (png) => {
        const image = await createImageBitmap(
          new Blob([new Uint8Array(png)], { type: "image/png" })
        );
        const decodedCanvas = document.createElement("canvas");
        decodedCanvas.width = image.width;
        decodedCanvas.height = image.height;
        const context = decodedCanvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
          0,
          0,
          image.width,
          image.height
        ).data;
        return {
          width: image.width,
          height: image.height,
          first: [pixels[0], pixels[1], pixels[2], pixels[3]],
        };
      },
      [...bytes]
    );
    expect(output).toEqual({
      width: 32,
      height: 32,
      first: [230, 40, 30, 255],
    });
    const gridRecordPath = resolve(
      folder,
      "assets",
      resultDirectory,
      "result.generation.json"
    );
    const gridRecord = readFileSync(gridRecordPath);
    await tool("Scale");
    await expect(
      inspector.getByRole("group", { name: "Scale factor" }).locator("output")
    ).toHaveText("2×");
    await expect(inspector.getByLabel("Size")).toContainText("64×64");
    await expect(
      inspector.getByText("Every pixel becomes an identical 2×2 block.")
    ).toBeVisible();
    await inspector.getByRole("button", { name: "Apply 2×" }).click();
    await expect(lineage).toContainText("Scale 2× · saved");
    await tool("Inspect");
    await editor.getByRole("button", { name: "1:1" }).click();
    const scaledCanvas = editor.getByRole("img", {
      name: /^C-\w{4} result$/u,
    });
    await expect(scaledCanvas).toHaveAttribute("width", "64");
    await expect(scaledCanvas).toHaveAttribute("height", "64");
    const scaledDirectory = readdirSync(resolve(folder, "assets")).find(
      (id) => id !== sourceDirectory && id !== resultDirectory
    );
    if (scaledDirectory === undefined) {
      throw new Error("No scaled Candidate");
    }
    const scaled = readFileSync(
      resolve(folder, "assets", scaledDirectory, "result.png")
    );
    const blocks = await page.evaluate(
      async ([before, after]) => {
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- This helper must execute inside the browser evaluation.
        const decode = async (png: number[]) => {
          const image = await createImageBitmap(
            new Blob([new Uint8Array(png)], { type: "image/png" })
          );
          const decodedCanvas = new OffscreenCanvas(image.width, image.height);
          const context = decodedCanvas.getContext("2d");
          if (!context) {
            throw new Error("Canvas unavailable");
          }
          context.drawImage(image, 0, 0);
          image.close();
          return context.getImageData(
            0,
            0,
            decodedCanvas.width,
            decodedCanvas.height
          );
        };
        const input = await decode(before);
        const result = await decode(after);
        // Browser Canvas premultiplies RGBA. The Rust seam independently
        // compares every raw channel of the re-decoded PNG without conversion.
        let matching = 0;
        for (let y = 0; y < result.height; y += 1) {
          for (let x = 0; x < result.width; x += 1) {
            const expected =
              (Math.floor(y / 2) * input.width + Math.floor(x / 2)) * 4;
            const actual = (y * result.width + x) * 4;
            if (
              result.data
                .slice(actual, actual + 4)
                .every(
                  (value, channel) => value === input.data[expected + channel]
                )
            ) {
              matching += 1;
            }
          }
        }
        return { width: result.width, height: result.height, matching };
      },
      [[...bytes], [...scaled]]
    );
    expect(blocks).toEqual({ width: 64, height: 64, matching: 4096 });
    expect(
      readFileSync(resolve(folder, "assets", resultDirectory, "result.png"))
    ).toEqual(bytes);
    expect(readFileSync(gridRecordPath)).toEqual(gridRecord);
    expect(readFileSync(sourcePath)).toEqual(original);
    expect(readFileSync(recordPath)).toEqual(originalRecord);
    expect(readFileSync(fixture)).toEqual(original);
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    // Every result survives the reopen; the newest one stands for the chain.
    await expect(page.getByTitle(/3 saved results recovered/u)).toBeVisible();
    const candidates = page.getByRole("region", {
      name: "Awaiting approval 1",
    });
    await candidates.getByRole("button", { name: / · 64×64 scaled/u }).click();
    const selected = page.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(selected).toContainText("64 × 64 px");
    const steps = selected.getByRole("region", { name: "Earlier steps" });
    await expect(steps.getByRole("button")).toHaveText([
      /32×32 grid/u,
      /import/u,
    ]);
    await steps.getByRole("button", { name: /32×32 grid/u }).click();
    await expect(
      page.getByRole("region", { name: "Candidate detail" })
    ).toContainText("actual · 32×32");
    await page.keyboard.press("Escape");
    await selected.getByRole("button", { name: "Open in Editor" }).click();
    await expect(editor).toBeVisible();
    await expect(
      editor.getByRole("img", { name: /^C-\w{4} result$/u })
    ).toHaveAttribute("width", /^\d+$/u);
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
    expect(existsSync(marker)).toBe(false);
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
  } finally {
    await closeApp(app);
  }
});
