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

import examples from "../../../packages/contracts/tests/fixtures/palette-lock.json" with { type: "json" };

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/palette-lock.png"
);

test("an offline imported PNG uses a reopened named palette and publishes locked and unchanged results", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const bin = resolve(root, "bin");
  mkdirSync(bin);
  const marker = resolve(root, "provider-called");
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
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline lock");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await expect(page.getByText("No saved palettes yet.")).toBeVisible();
    await page
      .getByRole("textbox", { name: "Palette name" })
      .fill(examples.result.palette.name);
    await page
      .getByRole("textbox", { name: "Palette colors" })
      .fill(examples.result.palette.colors.join("\n"));
    await page.getByRole("button", { name: "Save palette" }).press("Enter");
    await expect(page.getByText("Palette saved.")).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Imported source preview" })
    ).toBeVisible();
    const [sourceId] = readdirSync(resolve(folder, "assets"));
    if (sourceId === undefined) {
      throw new Error("Source directory is missing");
    }
    const original = readFileSync(fixture);
    const source = resolve(folder, "assets", sourceId, "source.png");
    const sourceRecord = readFileSync(
      resolve(folder, "assets", sourceId, "source.generation.json")
    );
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await page.reload();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("button", { name: "Edit locally" }).click();
    await page
      .getByRole("tab", { name: "Palette & color", exact: true })
      .click();
    const select = page.getByRole("combobox", { name: "Palette for lock" });
    const checkbox = page.getByRole("checkbox", {
      name: "Palette Lock",
      exact: true,
    });
    const apply = page.getByRole("button", { name: "Apply palette settings" });
    await expect(select).toBeVisible();
    await checkbox.press("Space");
    await expect(apply).toBeDisabled();
    await select.selectOption({ label: examples.result.palette.name });
    const swatches = page
      .getByRole("list", { name: "Lock palette colors" })
      .getByRole("listitem");
    await expect(swatches).toHaveText(examples.result.palette.colors);
    await apply.press("Enter");
    await expect(page.getByText("Palette Lock verified")).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Palette lock result preview" })
    ).toBeVisible();
    const lockedId = readdirSync(resolve(folder, "assets")).find(
      (id) => id !== sourceId
    );
    if (lockedId === undefined) {
      throw new Error("Locked result directory is missing");
    }
    const locked = readFileSync(
      resolve(folder, "assets", lockedId, "result.png")
    );
    const rgba = await page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: "image/png" })
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return [
          ...context.getImageData(0, 0, canvas.width, canvas.height).data,
        ];
      },
      [...locked]
    );
    // Canvas premultiplication zeros hidden RGB. Core integration verifies exact
    // hidden RGB and alpha by re-decoding the PNG itself.
    expect(rgba).toEqual([
      0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 0, 0,
    ]);
    await checkbox.press("Space");
    await apply.press("Enter");
    await expect(
      page.getByText("Palette Lock off — colors unchanged")
    ).toBeVisible();
    const unlockedId = readdirSync(resolve(folder, "assets")).find(
      (id) => id !== sourceId && id !== lockedId
    );
    if (unlockedId === undefined) {
      throw new Error("Unlocked result directory is missing");
    }
    expect(
      readFileSync(resolve(folder, "assets", unlockedId, "result.png"))
    ).toEqual(original);
    expect(readFileSync(source)).toEqual(original);
    expect(
      readFileSync(
        resolve(folder, "assets", sourceId, "source.generation.json")
      )
    ).toEqual(sourceRecord);
    expect(existsSync(marker)).toBeFalsy();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByTitle(/3 saved results recovered/u)).toBeVisible();
    await page.getByRole("button", { name: "Edit locally" }).click();
    await page
      .getByRole("tab", { name: "Palette & color", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "Palette lock result preview" })
    ).toHaveCount(2);
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await app.close();
  }
});
