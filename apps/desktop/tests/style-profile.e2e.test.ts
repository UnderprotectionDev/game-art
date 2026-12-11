import {
  cpSync,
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
import { test, expect, _electron as electron } from "@playwright/test";

import examples from "../../../packages/contracts/tests/fixtures/palettes.json" with { type: "json" };
import profileExamples from "../../../packages/contracts/tests/fixtures/style-profile.json" with { type: "json" };

test("Alevli with a locked sixteen-color palette and immutable Revision is available after moving and reopening offline", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  cpSync(
    resolve(
      import.meta.dirname,
      "../../../crates/core/tests/fixtures/approved-knight"
    ),
    folder,
    { recursive: true }
  );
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
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    const libraryTab = page.getByRole("tab", { name: "Library", exact: true });
    const artDirectionTab = page.getByRole("tab", {
      name: "Art Direction",
      exact: true,
    });
    const profileName = page.getByRole("textbox", {
      name: "Style Profile name",
    });
    await expect(libraryTab).toHaveAttribute("aria-selected", "true");
    await expect(profileName).toHaveCount(0);
    await libraryTab.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(artDirectionTab).toHaveAttribute("aria-selected", "true");
    await expect(profileName).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Create a Style Profile" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate candidates" })
    ).toHaveCount(0);
    await profileName.fill("Unsaved draft");
    await libraryTab.click();
    await artDirectionTab.click();
    await expect(profileName).toHaveValue("Unsaved draft");
    await page.setViewportSize({ width: 700, height: 660 });
    await expect(profileName).toBeVisible();
    await expect
      .poll(
        async () =>
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          )
      )
      .toBe(true);
    await expect(page.getByText("No saved palettes yet.")).toBeVisible();
    await page
      .getByRole("textbox", { name: "Palette name" })
      .fill(examples.palette.name);
    const colors = page.getByRole("textbox", { name: "Palette colors" });
    await colors.fill(examples.palette.colors.join("\n"));
    await colors.press("Tab");
    await expect(
      page.getByRole("button", { name: "Save palette" })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Palette saved.")).toBeVisible();
    const selected = page.getByRole("combobox", { name: "Saved palette" });
    const swatches = page
      .getByRole("list", { name: "Selected palette colors" })
      .getByRole("listitem");
    await expect(swatches).toHaveText(examples.palette.colors);
    const paletteId = await selected.inputValue();
    expect(paletteId).not.toBe("");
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
    const revision = readFileSync(
      resolve(folder, "assets/knight/revision.png")
    );
    const record = readFileSync(
      resolve(folder, "assets/knight/revision.generation.json")
    );
    await page
      .getByRole("textbox", { name: "Style Profile name" })
      .fill("Alevli");
    await page
      .getByRole("textbox", { name: "Written rules" })
      .fill(profileExamples.styleProfile.rules);
    await page
      .getByRole("combobox", { name: "Profile art type" })
      .selectOption("pixelArt");
    await page
      .getByRole("combobox", { name: "Profile palette" })
      .selectOption(paletteId);
    await page
      .getByRole("checkbox", { name: "Profile Palette Lock" })
      .press("Space");
    await page
      .getByRole("combobox", { name: "Profile reference" })
      .selectOption(profileExamples.styleProfile.reference.revisionId);
    const preview = page.getByRole("img", {
      name: "Style Profile reference preview",
    });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute(
      "src",
      `data:image/png;base64,${revision.toString("base64")}`
    );
    const saveProfile = page.getByRole("button", {
      name: "Save Style Profile",
    });
    await expect(saveProfile).toBeEnabled();
    await saveProfile.press("Enter");
    await expect(
      page
        .getByRole("region", { name: "Style Profile" })
        .getByText("Alevli", { exact: true })
    ).toBeVisible();
    const profileBytes = readFileSync(resolve(folder, "style-profile.json"));
    const profile: unknown = JSON.parse(profileBytes.toString());
    expect(profile).toEqual({
      schemaVersion: 1,
      styleProfile: {
        ...profileExamples.styleProfile,
        id: expect.any(String),
        paletteId,
      },
    });
    expect(readFileSync(resolve(folder, "assets/knight/revision.png"))).toEqual(
      revision
    );
    expect(
      readFileSync(resolve(folder, "assets/knight/revision.generation.json"))
    ).toEqual(record);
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
    await expect(
      page
        .getByRole("region", { name: "Style Profile" })
        .getByText("Alevli", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Palette Lock on", { exact: true })
    ).toBeVisible();
    const profileSwatches = page
      .getByRole("list", { name: "Profile palette colors" })
      .getByRole("listitem");
    await expect(profileSwatches).toHaveText(examples.palette.colors);
    const profileRegion = page.getByRole("region", { name: "Style Profile" });
    await expect(
      profileRegion.getByText("Pixel art", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Warm outlines Strong silhouettes")
    ).toBeVisible();
    await expect(preview).toHaveAttribute(
      "src",
      `data:image/png;base64,${revision.toString("base64")}`
    );
    expect(readFileSync(resolve(moved, "style-profile.json"))).toEqual(
      profileBytes
    );
    expect(readFileSync(resolve(moved, "assets/knight/revision.png"))).toEqual(
      revision
    );
    expect(
      readFileSync(resolve(moved, "assets/knight/revision.generation.json"))
    ).toEqual(record);
    expect(readFileSync(resolve(moved, "gameartcraft.json"))).toEqual(manifest);
    expect(
      readFileSync(resolve(moved, "palettes", `${paletteId}.json`))
    ).toEqual(bytes);
    expect(existsSync(providerMarker)).toBeFalsy();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await app.close();
  }
});
