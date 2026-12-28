import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { normalize, resolve, toNamespacedPath } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { BrowserWindow } from "electron";

import { closeApp, test } from "./close-app";
import { tabTo } from "./jobs-ui-helpers";
import { offlineCodexEnvironment } from "./offline-codex-environment";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project"
);

async function launchDesktop() {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("codex-bin");
  mkdirSync(fixtures, { recursive: true });
  // No real account or provider interaction.
  const env = offlineCodexEnvironment(fixtures);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  return await electron.launch(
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
}

test("close and reopen a populated project from a moved folder", async () => {
  const desktopApp = await launchDesktop();
  const folder = test.info().outputPath("art");
  cpSync(fixture, folder, { recursive: true });
  try {
    const page = await desktopApp.firstWindow();
    const open = page.getByRole("button", { name: "Open Project" });
    await desktopApp.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    // Existing projects open directly without entering the creation form.
    await expect(open).toBeEnabled();
    await tabTo(page, open);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await expect(page.getByTitle(/2 saved results recovered/u)).toBeVisible();
    await expect(
      page.getByText("Ormancı Platformer", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await expect(open).toBeEnabled();

    const moved = test.info().outputPath("moved-art");
    renameSync(folder, moved);
    await desktopApp.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, moved);
    // Open directly launches the native folder picker after closing.
    await expect(open).toBeEnabled();
    await open.click();
    await expect(page.getByTitle(/2 saved results recovered/u)).toBeVisible();
    await expect(
      page.getByTitle(realpathSync(moved), { exact: true }).first()
    ).toBeVisible();
    await page.reload();
    await expect(page.getByTitle(/2 saved results recovered/u)).toBeVisible();

    // The system action reveals the core-owned current folder, never a path
    // supplied by the renderer. Mock Finder to keep this run non-activating.
    const revealMarker = test.info().outputPath("revealed-folder.txt");
    await desktopApp.evaluate(({ shell }, markerPath) => {
      shell.openPath = async (currentFolder) => {
        const fs = process.getBuiltinModule("node:fs");
        if (fs === undefined) {
          throw new Error("Missing filesystem module");
        }
        fs.writeFileSync(markerPath, currentFolder);
        return await Promise.resolve("");
      };
    }, revealMarker);
    await page
      .getByRole("button", {
        name: /^Show project in (?:Finder|File Explorer)$/u,
      })
      .press("Enter");
    await expect.poll(() => existsSync(revealMarker)).toBe(true);
    expect(readFileSync(revealMarker, "utf-8")).toBe(
      toNamespacedPath(realpathSync(moved))
    );

    for (const path of [
      "gameartcraft.json",
      "assets/knight/source.png",
      "assets/knight/source.generation.json",
      "assets/knight/candidate.png",
      "assets/knight/candidate.generation.json",
    ]) {
      expect(readFileSync(resolve(moved, path))).toEqual(
        readFileSync(resolve(fixture, path))
      );
    }
    const source = "assets/knight/source.png";
    const candidate = "assets/knight/candidate.png";
    const hash = (path: string) =>
      createHash("sha256")
        .update(readFileSync(resolve(moved, path)))
        .digest("hex");
    const sourceHash = hash(source);
    expect(hash(candidate)).not.toBe(sourceHash);
    expect(
      JSON.parse(
        readFileSync(
          resolve(moved, "assets/knight/source.generation.json"),
          "utf-8"
        )
      )
    ).toMatchObject({
      schemaVersion: 1,
      kind: "ai",
      imagePath: source,
      sha256: sourceHash,
      sourceSha256: sourceHash,
      width: 2,
      height: 2,
      hasAlpha: true,
      targetSize: { width: 32, height: 32 },
      generation: {
        actualSettings: { quality: null, seed: null },
        usedReferences: null,
        pngStatus: "verified",
        turnStatus: "completed",
        approval: "pending",
      },
    });
    expect(
      JSON.parse(
        readFileSync(
          resolve(moved, "assets/knight/candidate.generation.json"),
          "utf-8"
        )
      )
    ).toMatchObject({
      schemaVersion: 1,
      kind: "local",
      imagePath: candidate,
      sha256: hash(candidate),
      sourcePath: source,
      sourceSha256: sourceHash,
      lineage: ["33333333-3333-4333-8333-333333333333"],
      local: { operation: "palette-map", algorithmVersion: "1" },
    });
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(desktopApp);
  }
});

test("open a project with a missing Source and show the recovery path in a narrow window", async () => {
  const desktopApp = await launchDesktop();
  const folder = test.info().outputPath("damaged-art");
  cpSync(fixture, folder, { recursive: true });
  rmSync(resolve(folder, "assets/knight/source.png"));
  const files = [
    "gameartcraft.json",
    "assets/knight/source.generation.json",
    "assets/knight/candidate.png",
    "assets/knight/candidate.generation.json",
  ];
  try {
    const page = await desktopApp.firstWindow();
    await desktopApp.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    const open = page.getByRole("button", { name: "Open Project" });
    await expect(open).toBeEnabled();
    await open.press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const window = await desktopApp.browserWindow(page);
    await window.evaluate((native: BrowserWindow) => {
      native.setContentSize(774, 820);
    });
    // Electron on Windows includes non-client frame pixels in this size.
    // Exercise the exact CSS width even when the native frame rounds it.
    if (process.platform === "win32") {
      await page.setViewportSize({ width: 774, height: 820 });
    }
    await expect
      .poll(async () => await page.evaluate(() => innerWidth))
      .toBe(774);
    const notice = page.getByRole("status").filter({
      hasText: "2 records couldn't be read",
    });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Show files" }).press("Enter");
    const list = page.getByRole("list", { name: "Damaged records" });
    await expect(
      list.getByRole("list", { name: "Built from a damaged record" })
    ).toHaveText(
      `Candidate · ${normalize("assets/knight/candidate.generation.json")}`
    );
    await expect(
      list.getByRole("list", { name: "Image file is missing" })
    ).toHaveText(
      `Source · ${normalize("assets/knight/source.png")} · Record ${normalize("assets/knight/source.generation.json")}`
    );
    await expect(
      page.getByRole("button", {
        name: /^Show project in (?:Finder|File Explorer)$/u,
      })
    ).toBeInViewport();
    for (const path of files) {
      expect(readFileSync(resolve(folder, path))).toEqual(
        readFileSync(resolve(fixture, path))
      );
    }
    expect(existsSync(resolve(folder, "assets/knight/source.png"))).toBe(false);
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(desktopApp);
  }
});
