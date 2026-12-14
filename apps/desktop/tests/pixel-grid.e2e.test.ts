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
import { test, expect, _electron as electron } from "@playwright/test";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

test("offline grid correction and integer scale preserve the Source and remount one canvas controller", async () => {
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
  writeFileSync(
    resolve(bin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.PROVIDER_MARKER = marker;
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
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Project name" })
    ).toBeVisible();
    await page.context().setOffline(true);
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
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Imported source preview" })
    ).toBeVisible();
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
    await page.getByRole("tab", { name: "Pixel grid", exact: true }).click();
    const open = page.getByRole("button", { name: "Correct pixel grid" });
    const canvas = page.getByRole("img", { name: "Source grid overlay" });
    await open.press("Enter");
    await expect(canvas).toHaveAttribute("data-draws", /^\d+$/u);
    await page
      .getByRole("button", { name: "Close grid editor" })
      .press("Enter");
    await expect(canvas).toHaveCount(0);
    await open.press("Enter");
    await expect(canvas).toHaveAttribute("data-draws", /^\d+$/u);
    const sourceView = page.getByRole("group", { name: "Source view" });
    // Fit legitimately redraws on layout changes. Use a fixed zoom with the
    // overlay visible and wait for that frame before counting grid edits.
    await sourceView.getByRole("button", { name: "8×" }).press("Enter");
    await expect(canvas).toHaveAttribute("width", "1024");
    const initiallyDrawn = Number(await canvas.getAttribute("data-draws"));
    // Deliver a resize in its own frame to reproduce the CI timing hazard.
    // At fixed zoom this must not add a draw to the grid interaction counts.
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("resize"));
      const frame = Promise.withResolvers<number>();
      requestAnimationFrame(() => {
        requestAnimationFrame(frame.resolve);
      });
      await frame.promise;
    });
    await page.getByRole("checkbox", { name: "Manual grid" }).press("Space");
    const phase = page.getByRole("spinbutton", { name: "Grid phase X" });
    await expect(phase).toBeVisible();
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 1)
    );
    await phase.press("ArrowUp");
    await expect(phase).toHaveValue("0.25");
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 2)
    );
    await page.getByRole("checkbox", { name: "Manual grid" }).press("Space");
    await expect(canvas).toHaveAttribute(
      "data-draws",
      String(initiallyDrawn + 3)
    );
    await expect(
      sourceView.getByText("Actual Size 128 × 128 px")
    ).toBeVisible();
    await sourceView.getByRole("button", { name: "4×" }).press("Enter");
    await expect
      .poll(
        async () =>
          await canvas.evaluate(
            (element) =>
              element.getBoundingClientRect().width * window.devicePixelRatio
          )
      )
      .toBeCloseTo(512, 0);
    await sourceView.getByRole("button", { name: "1:1" }).press("Enter");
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
    // Chromium emulation checks the display-scale observer without claiming
    // physical Retina or multi-monitor verification.
    const actualDpr = await page.evaluate(() => window.devicePixelRatio);
    const emulatedDpr = actualDpr === 2 ? 1 : 2;
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 0,
        height: 0,
        deviceScaleFactor: emulatedDpr,
        mobile: false,
      });
      await expect
        .poll(async () => await page.evaluate(() => window.devicePixelRatio))
        .toBe(emulatedDpr);
      await expect
        .poll(
          async () =>
            await canvas.evaluate(
              (element) => element.getBoundingClientRect().width
            )
        )
        .toBeCloseTo(128 / emulatedDpr, 1);
      await expect(
        sourceView.getByRole("button", { name: "1:1" })
      ).toHaveAttribute("aria-pressed", "true");
      await expect(canvas).toHaveAttribute("width", "128");
    } finally {
      await cdp.send("Emulation.clearDeviceMetricsOverride");
      await cdp.detach();
    }
    await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
    await page
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    await expect(page.getByText("Result 32 × 32 px")).toBeVisible();
    await expect(page.getByText("Target Size 32 × 32 px")).toBeVisible();
    const gridView = page.getByRole("group", { name: "Grid result view" });
    await expect(gridView.getByText("Actual Size 32 × 32 px")).toBeVisible();
    await gridView.getByRole("button", { name: "4×" }).press("Enter");
    await gridView.getByRole("button", { name: "1:1" }).press("Enter");
    await expect(
      sourceView.getByText("Actual Size 128 × 128 px")
    ).toBeVisible();
    await expect(page.getByText("Target Size 32 × 32 px")).toBeVisible();
    const gridCanvas = gridView.getByRole("img");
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
    const factor = page.getByRole("spinbutton", {
      name: "Integer scale factor",
    });
    await expect(factor).toHaveValue("2");
    await expect(page.getByText("Target 64 × 64 px")).toBeVisible();
    await page
      .getByRole("button", { name: "Apply integer scale" })
      .press("Enter");
    await expect(page.getByText("Scaled result 64 × 64 px")).toBeVisible();
    await expect(page.getByText("Verified 2 × 2 RGBA blocks")).toBeVisible();
    const scaledView = page.getByRole("group", { name: "Scaled result view" });
    await expect(scaledView.getByText("Actual Size 64 × 64 px")).toBeVisible();
    await scaledView.getByRole("button", { name: "1:1" }).press("Enter");
    await expect(scaledView.getByRole("img")).toHaveAttribute("width", "64");
    await expect(scaledView.getByRole("img")).toHaveAttribute("height", "64");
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
    await page.getByRole("button", { name: "Edit locally" }).click();
    await page.getByRole("tab", { name: "Pixel grid", exact: true }).click();
    await open.press("Enter");
    await expect(page.getByText("Result 32 × 32 px")).toBeVisible();
    await expect(page.getByText("Scaled result 64 × 64 px")).toBeVisible();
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
    await app.close();
  }
});
