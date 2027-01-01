import { createHash, randomUUID } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";

const ember = [
  "1A1C2C",
  "3B2A1F",
  "6B3E26",
  "A9662E",
  "D9A066",
  "F2D5A2",
  "3E5B2A",
  "5E8C31",
  "98C53D",
  "2D4A68",
  "4F7CC4",
  "9ACAF0",
  "8C1F28",
  "E04A3C",
  "F2B33D",
  "F4F1E6",
].map((hex) => `#${hex}`);
const moss = [
  "#16211B",
  "#2E4A33",
  "#4F7A45",
  "#8FB35A",
  "#3A3326",
  "#7A6342",
  "#C2A774",
  "#EDE3C8",
];
const rules = [
  "One dark outline around the silhouette, never pure black.",
  "Light falls from the upper left; shadows step down in two tones.",
  "Reserve the warmest red for gear, fire and danger.",
  "Sprites read at 32 × 32; no dithering on skin.",
].join("\n");
const paper = process.env.GAC_PAPER_EVIDENCE_DIR;
const assetsDir = resolve(import.meta.dirname, "fixtures/art-direction");

test("Art Direction Paper states in a real offline 1440 × 900 Electron project", async () => {
  test.setTimeout(90_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron unavailable");
  }
  const root = test.info().outputPath("project");
  mkdirSync(resolve(root, "assets"), { recursive: true });
  writeFileSync(
    resolve(root, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer",
    })
  );
  const names = [
    "Knight - alt pose",
    "Knight",
    "Fox",
    "Chest",
    "Lantern",
    "Stump",
  ];
  const assets = ["knight-alt", "knight", "fox", "chest", "lantern", "stump"];
  for (const [index, asset] of assets.entries()) {
    const name = names[index] ?? asset;
    const collection = String(index + 1).padStart(2, "0");
    const folder = resolve(root, "assets", collection, name);
    mkdirSync(folder, { recursive: true });
    const file = readFileSync(resolve(assetsDir, `${asset}.asset.png`));
    const path = `assets/${collection}/${name}/revision.png`;
    const sha256 = createHash("sha256").update(file).digest("hex");
    const width = file.readUInt32BE(16);
    const height = file.readUInt32BE(20);
    writeFileSync(resolve(folder, "revision.png"), file);
    writeFileSync(
      resolve(folder, "revision.generation.json"),
      JSON.stringify({
        schemaVersion: 1,
        resultId: randomUUID(),
        sourceId: randomUUID(),
        sourcePath: path,
        sourceSha256: sha256,
        assetId: randomUUID(),
        revisionId: randomUUID(),
        linkedSources: [],
        lineage: [],
        imagePath: path,
        width,
        height,
        hasAlpha: true,
        sha256,
        targetSize: { width, height },
        kind: "import",
      })
    );
  }
  const paletteProject = test.info().outputPath("palette-project");
  cpSync(root, paletteProject, { recursive: true });
  writeFileSync(
    resolve(paletteProject, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer",
    })
  );
  const env = offlineCodexEnvironment(test.info().outputPath("codex"));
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
      : {
          env,
          executablePath: electronPath,
          args: [
            desktop,
            userDataArg,
            ...(process.platform === "win32"
              ? ["--force-device-scale-factor=1"]
              : []),
          ],
        }
  );
  try {
    const page = await app.firstWindow();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({
          canceled: false,
          filePaths: [path],
        });
    }, paletteProject);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    if (process.platform === "linux" || process.platform === "win32") {
      // Account for the native frame and menu outside the renderer.
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
      });
    }
    await expect
      .poll(
        async () =>
          await page.evaluate(() => ({
            width: window.innerWidth,
            height: window.innerHeight,
          }))
      )
      .toEqual({ width: 1440, height: 900 });
    expect(
      await app.evaluate(({ BrowserWindow }) => {
        const [window] = BrowserWindow.getAllWindows();
        return {
          visible: window?.isVisible(),
          bounds: window?.getContentBounds(),
        };
      })
    ).toMatchObject({
      visible: process.env.GAC_BACKGROUND_TEST !== "1",
      bounds: { width: 1440, height: 900 },
    });
    if (process.platform === "darwin") {
      expect(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.getWindowButtonPosition()
        )
      ).toEqual({ x: 16, y: 20 });
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const screenshot = async (name: string) => {
      if (paper !== undefined) {
        await page.screenshot({
          path: resolve(paper, `${name}.app.png`),
          animations: "disabled",
          caret: name === "profile-draft" ? "initial" : "hide",
          scale: "css",
        });
      }
      if (!name.endsWith("narrow")) {
        expect(await page.locator(".ad-sidebar").boundingBox()).toMatchObject({
          x: 0,
          y: 52,
          width: 220,
          height: 818,
        });
        const dock = page.locator(".ad-dock");
        if ((await dock.count()) > 0) {
          expect(await dock.boundingBox()).toMatchObject({
            x: 220,
            width: 1220,
            height: name === "palette-draft" ? 213 : 72,
          });
        }
      }
      const accessibility = await new AxeBuilder({ page })
        .setLegacyMode(true)
        .analyze();
      expect(
        accessibility.violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target),
        }))
      ).toEqual([]);
    };
    const sidebar = page.getByRole("complementary", {
      name: "Art Direction records",
    });
    const start = async (name: string, colors: string[]) => {
      await sidebar
        .getByRole("button", { name: "New palette", exact: true })
        .click();
      await page.getByRole("textbox", { name: "Palette name" }).fill(name);
      await page.getByRole("textbox", { name: "Hex" }).fill(colors.join(" "));
    };
    await expect(page.getByText("No palettes yet")).toBeVisible();
    await sidebar.getByRole("button", { name: /No profile/u }).click();
    await page.getByRole("button", { name: "Create profile" }).click();
    await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
    await page.getByRole("textbox", { name: "Style rules" }).fill(rules);
    await page
      .getByRole("button", { name: "Use Knight - alt pose as reference" })
      .click();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await sidebar.getByRole("button", { name: "Palettes 0" }).click();
    await screenshot("palette-empty");
    await start("Moss 8", moss);
    await page.getByRole("button", { name: "Save palette" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await start("Ember 16", ember);
    await page.getByRole("button", { name: "Color 14: #E04A3C" }).click();
    await expect(page.getByRole("textbox", { name: "Hex" })).toHaveValue(
      "E04A3C"
    );
    await screenshot("palette-draft");
    // The SDK RGB controls must describe the selected RGB colour, not HSV.
    await expect(page.getByLabel("red", { exact: true })).toHaveValue("224");
    await expect(page.getByLabel("green", { exact: true })).toHaveValue("74");
    await expect(page.getByLabel("blue", { exact: true })).toHaveValue("60");
    const hue = page.getByRole("slider", { name: "Hue" });
    await hue.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("textbox", { name: "Hex" })).not.toHaveValue(
      "E04A3C"
    );
    await page.getByRole("textbox", { name: "Hex" }).fill("E04A3C");
    await page.getByRole("button", { name: "Hide editor" }).click();
    await expect(page.getByRole("textbox", { name: "Hex" })).toHaveCount(0);
    await page.getByRole("button", { name: "Color 14: #E04A3C" }).click();
    await page.getByRole("button", { name: "Save palette" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, root);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await start("Moss 8", moss);
    await page.getByRole("button", { name: "Save palette" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await start("Ember 16", ember);
    await page.getByRole("button", { name: "Save palette" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await sidebar.getByRole("button", { name: /No profile/u }).click();
    await expect(page.getByText("No Style Profile")).toBeVisible();
    await screenshot("profile-empty");
    await page.getByRole("button", { name: "Create profile" }).click();
    await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
    await page
      .getByRole("textbox", { name: "Style rules" })
      .fill(`${rules}\nKeep the cape readable at 1×`);
    await page.getByRole("combobox", { name: "Profile palette" }).click();
    await page.getByRole("option", { name: "Ember 16" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await page.getByRole("switch", { name: "Profile Palette Lock" }).click();
    await page
      .getByRole("button", { name: "Use Knight - alt pose as reference" })
      .click();
    await expect(
      page.getByRole("img", { name: "Style Profile reference preview" })
    ).toBeVisible();
    await page.getByRole("textbox", { name: "Style rules" }).focus();
    await screenshot("profile-draft");
    await page.getByRole("textbox", { name: "Style rules" }).fill(rules);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Saved to project")).toBeVisible();
    await screenshot("profile-saved");
    await page.getByRole("combobox", { name: "Profile palette" }).click();
    await page.getByRole("option", { name: "Moss 8" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page.getByText("Ember 16 → Moss 8")).toBeVisible();
    await expect(
      page.getByText(
        "The palette guides generation and the app matches the new result to its colors."
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Use Knight - alt pose as reference" })
    ).toHaveAttribute("aria-pressed", "true");
    await screenshot("profile-palette-change");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const paragraphs = await page
      .getByRole("textbox", { name: "Style rules" })
      .locator(":scope > div")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const { y, height } = element.getBoundingClientRect();
          return { y, height };
        })
      );
    expect(paragraphs.map(({ height }) => height)).toEqual([44, 44, 44, 22]);
    expect(
      paragraphs.slice(1).map(({ y }, index) => {
        const preceding = paragraphs[index];
        return y - (preceding.y + preceding.height);
      })
    ).toEqual([8, 8, 8]);
    await sidebar
      .getByRole("button", { name: "Select palette Ember 16" })
      .click();
    await screenshot("palette-saved");
    await page.getByRole("textbox", { name: "Search assets" }).fill("asset");
    await page.getByRole("textbox", { name: "Search assets" }).press("Enter");
    await expect(
      page.getByRole("tab", { name: "Library", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("textbox", { name: "Search assets" })
    ).toHaveValue("asset");
    await page.getByRole("textbox", { name: "Search assets" }).fill("");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(760, 550);
    });
    await expect
      .poll(
        async () =>
          await page.evaluate(() => ({
            width: window.innerWidth,
            height: window.innerHeight,
          }))
      )
      .toEqual({ width: 760, height: 550 });
    await screenshot("palette-narrow");
    await sidebar.getByRole("button", { name: /Alevli/u }).click();
    await screenshot("profile-narrow");
    await expect
      .poll(
        async () =>
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          )
      )
      .toBe(true);
  } finally {
    await closeApp(app);
  }
});
