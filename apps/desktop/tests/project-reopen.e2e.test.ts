import {
  cpSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, _electron as electron } from "@playwright/test";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project"
);

test("close and reopen a populated project from a moved folder", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("codex-bin");
  mkdirSync(fixtures, { recursive: true });
  // No real account or provider interaction.
  writeFileSync(resolve(fixtures, "codex"), "#!/bin/sh\nexit 1\n", {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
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
  const folder = test.info().outputPath("art");
  cpSync(fixture, folder, { recursive: true });
  try {
    const page = await desktopApp.firstWindow();
    const choose = page.getByRole("button", { name: "Choose folder" });
    const open = page.getByRole("button", { name: "Open Project" });
    await desktopApp.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await expect(choose).toBeVisible();
    await choose.focus();
    await choose.press("Enter");
    await expect(page.getByText(folder, { exact: true })).toBeVisible();
    // Open does not require a new project name.
    await expect(
      page.getByRole("button", { name: "Create Project" })
    ).toBeDisabled();
    await expect(open).toBeEnabled();
    await open.focus();
    await open.press("Enter");
    await expect(page.getByText("Project open")).toBeVisible();
    await expect(page.getByText("2 saved results recovered")).toBeVisible();
    await expect(page.getByText("Ormancı Platformer")).toBeVisible();
    const close = page.getByRole("button", { name: "Close Project" });
    await close.focus();
    await close.press("Enter");
    await expect(page.getByText("No folder selected")).toBeVisible();
    await expect(open).toBeDisabled();

    const moved = test.info().outputPath("moved-art");
    renameSync(folder, moved);
    await desktopApp.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, moved);
    await choose.focus();
    await choose.press("Enter");
    await expect(page.getByText(moved, { exact: true })).toBeVisible();
    await expect(open).toBeEnabled();
    await open.focus();
    await open.press("Enter");
    await expect(page.getByText("2 saved results recovered")).toBeVisible();
    await expect(
      page.getByText(realpathSync(moved), { exact: true })
    ).toBeVisible();
    await page.reload();
    await expect(page.getByText("2 saved results recovered")).toBeVisible();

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
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await desktopApp.close();
  }
});
