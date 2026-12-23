import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";

import examples from "../../../packages/contracts/tests/fixtures/palettes.json" with { type: "json" };
import {
  createPalette,
  expectSelectedPalette,
  onlyPaletteId,
} from "./art-direction-helpers";
import { closeApp, test } from "./close-app";

test("a named sixteen-color palette is saved and selectable after moving and reopening an offline project", async () => {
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
  const providerMarker = resolve(root, "provider-called");
  writeFileSync(
    resolve(bin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    {
      mode: 0o755,
    }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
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
    expect(await page.evaluate(() => navigator.onLine)).toBeFalsy();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline art");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await expect(page.getByText("No palettes yet")).toBeVisible();
    await createPalette(page, examples.palette.name, examples.palette.colors);
    await expectSelectedPalette(page, examples.palette.colors);
    const paletteId = onlyPaletteId(folder);
    const manifest = readFileSync(resolve(folder, "gameartcraft.json"));
    const files = readdirSync(resolve(folder, "palettes"));
    expect(files).toEqual([`${paletteId}.json`]);
    const bytes = readFileSync(
      resolve(folder, "palettes", `${paletteId}.json`)
    );
    expect(JSON.parse(bytes.toString())).toEqual({
      schemaVersion: 1,
      palette: { ...examples.palette, id: paletteId },
    });
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    const moved = resolve(root, "moved-art");
    renameSync(folder, moved);
    await page.reload();
    await page.context().setOffline(true);
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, moved);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await page.getByRole("button", { name: "Select palette Ember 16" }).click();
    await expectSelectedPalette(page, examples.palette.colors);
    expect(readFileSync(resolve(moved, "gameartcraft.json"))).toEqual(manifest);
    expect(
      readFileSync(resolve(moved, "palettes", `${paletteId}.json`))
    ).toEqual(bytes);
    await page
      .getByRole("button", { name: "Colour 1: #1A1010" })
      .press("Enter");
    await expect(
      page.getByRole("textbox", { name: "Palette name" })
    ).toHaveValue("Ember 16");
    await expect(
      page.getByRole("button", { name: "Save palette" })
    ).toBeDisabled();
    await page.getByRole("textbox", { name: "Hex" }).fill("DEADBE");
    const sidebar = page.getByRole("complementary", {
      name: "Art Direction records",
    });
    await sidebar
      .getByRole("button", { name: "New palette", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Palette name" })
    ).toHaveValue("");
    await page.getByRole("textbox", { name: "Palette name" }).fill("Moss");
    await page.getByRole("textbox", { name: "Hex" }).fill("3E5B2A");
    await page.getByRole("button", { name: "Save palette" }).click();
    await expectSelectedPalette(page, ["#3E5B2A"]);
    expect(
      readFileSync(resolve(moved, "palettes", `${paletteId}.json`))
    ).toEqual(bytes);

    await sidebar
      .getByRole("button", { name: "Select palette Ember 16" })
      .click();
    await expect(page.getByRole("textbox", { name: "Hex" })).toHaveValue(
      "DEADBE"
    );
    await page.getByRole("button", { name: "Save palette" }).press("Enter");
    await expect(page.getByText("Saved to project")).toBeVisible();
    const updatedColors = ["#DEADBE", ...examples.palette.colors.slice(1)];
    await expectSelectedPalette(page, updatedColors);
    const savedFiles = readdirSync(resolve(moved, "palettes"));
    expect(savedFiles).toHaveLength(2);
    expect(savedFiles).toContain(`${paletteId}.json`);
    expect(
      JSON.parse(
        readFileSync(resolve(moved, "palettes", `${paletteId}.json`), "utf-8")
      )
    ).toEqual({
      schemaVersion: 1,
      palette: { ...examples.palette, id: paletteId, colors: updatedColors },
    });
    expect(readFileSync(resolve(moved, "gameartcraft.json"))).toEqual(manifest);
    expect(existsSync(providerMarker)).toBeFalsy();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(app);
  }
});
