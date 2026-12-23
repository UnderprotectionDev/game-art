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
import { expect, _electron as electron } from "@playwright/test";
import { z } from "zod";

import examples from "../../../packages/contracts/tests/fixtures/palettes.json" with { type: "json" };
import profileExamples from "../../../packages/contracts/tests/fixtures/style-profile.json" with { type: "json" };
import {
  createPalette,
  expectSelectedPalette,
  onlyPaletteId,
  createProfile,
  selectProfilePalette,
} from "./art-direction-helpers";
import { closeApp, test } from "./close-app";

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
      name: "Profile name",
    });
    await expect(libraryTab).toHaveAttribute("aria-selected", "true");
    await expect(profileName).toHaveCount(0);
    await libraryTab.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(artDirectionTab).toHaveAttribute("aria-selected", "true");
    await createProfile(page);
    await expect(profileName).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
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
    const revision = readFileSync(
      resolve(folder, "assets/knight/revision.png")
    );
    const record = readFileSync(
      resolve(folder, "assets/knight/revision.generation.json")
    );
    await page
      .getByRole("complementary", { name: "Art Direction records" })
      .getByRole("button", { name: /Unsaved draft/u })
      .click();
    await expect(profileName).toHaveValue("Unsaved draft");
    await profileName.fill("Alevli");
    await page
      .getByRole("textbox", { name: "Style rules" })
      .fill(profileExamples.styleProfile.rules);
    await selectProfilePalette(page, examples.palette.name);
    await page
      .getByRole("switch", { name: "Profile Palette Lock" })
      .press("Space");
    await page.getByRole("button", { name: "Use knight as reference" }).click();
    const preview = page.getByRole("img", {
      name: "Style Profile reference preview",
    });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute(
      "src",
      `data:image/png;base64,${revision.toString("base64")}`
    );
    const saveProfile = page.getByRole("button", {
      name: "Save profile",
    });
    await expect(saveProfile).toBeEnabled();
    await saveProfile.press("Enter");
    await expect(page.getByText("Saved to project")).toBeVisible();
    await expect(profileName).toHaveValue("Alevli");
    const profileBytes = readFileSync(resolve(folder, "style-profile.json"));
    const profile: unknown = JSON.parse(profileBytes.toString());
    const {
      styleProfile: { id: profileId },
    } = z
      .object({
        styleProfile: z.object({ id: z.uuid() }),
      })
      .parse(profile);
    expect(profile).toEqual({
      schemaVersion: 1,
      styleProfile: {
        ...profileExamples.styleProfile,
        id: profileId,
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
    await expect(page.getByText("Saved to project")).toBeVisible();
    await expect(profileName).toHaveValue("Alevli");
    await expect(
      page.getByRole("switch", { name: "Profile Palette Lock" })
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByRole("img", { name: "Profile palette colors" }).locator("span")
    ).toHaveCount(16);
    await expect(
      page.getByRole("button", { name: "Pixel art", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("textbox", { name: "Style rules" }).locator(":scope > div")
    ).toHaveText(profileExamples.styleProfile.rules.split("\n"));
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
    const saveEdits = page.getByRole("button", { name: "Save profile" });
    await expect(saveEdits).toBeDisabled();
    await page.getByRole("button", { name: "Replace…" }).click();
    await expect(
      page.getByRole("dialog", { name: "Choose a reference" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(preview).toHaveCount(0);
    await page.getByRole("button", { name: "HD", exact: true }).click();
    const hdLock = page.getByRole("switch", { name: "Profile Palette Lock" });
    await expect(hdLock).toHaveAttribute("aria-checked", "false");
    await hdLock.click();
    await expect(hdLock).toHaveAttribute("aria-checked", "true");
    await profileName.fill("Alevli HD");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(profileName).toHaveValue("Alevli");
    await expect(preview).toBeVisible();
    expect(readFileSync(resolve(moved, "style-profile.json"))).toEqual(
      profileBytes
    );

    await page.getByRole("button", { name: "Rename…" }).click();
    await page
      .getByRole("textbox", { name: "Reference name" })
      .fill("Woodland knight");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(
      page.getByRole("button", { name: "Use Woodland knight as reference" })
    ).toBeVisible();
    await profileName.fill("Alevli · revised");
    const rules = page.getByRole("textbox", { name: "Style rules" });
    await page
      .getByRole("button", { name: "Style rules", exact: true })
      .click();
    await expect(rules).toBeFocused();
    await rules.fill("x".repeat(2001));
    await expect(
      page.getByText("Use at most 2000 characters for the style rules.")
    ).toBeVisible();
    await expect(saveEdits).toBeDisabled();
    await rules.fill("Keep the outline readable.");
    await rules.press("ControlOrMeta+a");
    await rules.press("ControlOrMeta+b");
    await expect(rules.locator("b, strong")).toHaveCount(0);
    await expect(rules).toHaveText("Keep the outline readable.");
    await rules.press("ArrowRight");
    await rules.press("Enter");
    await rules.press("Enter");
    await page.keyboard.insertText("Keep the silhouette.");
    await saveEdits.press("Enter");
    await expect(page.getByText("Saved to project")).toBeVisible();
    expect(
      JSON.parse(readFileSync(resolve(moved, "style-profile.json"), "utf-8"))
    ).toEqual({
      schemaVersion: 1,
      styleProfile: {
        ...profileExamples.styleProfile,
        id: profileId,
        paletteId,
        name: "Alevli · revised",
        rules: "Keep the outline readable.\n\nKeep the silhouette.",
        referenceNames: {
          [profileExamples.styleProfile.reference.revisionId]:
            "Woodland knight",
        },
      },
    });
    expect(readFileSync(resolve(moved, "assets/knight/revision.png"))).toEqual(
      revision
    );
    expect(
      readFileSync(resolve(moved, "assets/knight/revision.generation.json"))
    ).toEqual(record);
    expect(existsSync(providerMarker)).toBeFalsy();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(app);
  }
});
