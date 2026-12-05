import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { _electron as electron, expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

async function launchOwner(label: string, fixtures: string) {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path unavailable");
  }
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  // Never contact a real provider, including on a developer machine.
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userData = `--user-data-dir=${test.info().outputPath(label)}`;
  return await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userData],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userData] }
  );
}

async function prepareCreation(app: ElectronApplication, folder: string) {
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [path] });
  }, folder);
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await page.getByRole("button", { name: "Choose folder" }).click();
  await expect(page.getByText(folder, { exact: true })).toBeVisible();
  return page;
}

async function hasProject(page: Page) {
  await expect(
    page.getByText("Project created").or(
      page.getByRole("alert").filter({
        hasText: "Another process owns this project folder",
      })
    )
  ).toBeVisible();
  return await page.getByText("Project created").isVisible();
}

for (const release of ["application close", "worker crash"] as const) {
  test(`independent Electron owners race and recover after ${release}`, async () => {
    const fixtures = test.info().outputPath("codex-bin");
    mkdirSync(fixtures, { recursive: true });
    writeFileSync(
      resolve(fixtures, "codex"),
      '#!/bin/sh\nif [ "$1" = "--version" ]; then echo \'codex-cli 0.174.0\'; exit; fi\nexit 1\n',
      { mode: 0o755 }
    );
    const folder = test.info().outputPath("art");
    mkdirSync(folder);
    writeFileSync(resolve(folder, "existing.png"), "original image");
    writeFileSync(resolve(folder, "record.json"), '{"original":true}');
    const first = await launchOwner("first-user-data", fixtures);
    let second: ElectronApplication | undefined;
    let closed: ElectronApplication | undefined;
    try {
      second = await launchOwner("second-user-data", fixtures);
      const firstPage = await prepareCreation(first, folder);
      const secondPage = await prepareCreation(second, folder);
      // Independent app and utility processes exercise the real native addon.
      expect(first.process().pid).not.toBe(second.process().pid);
      await Promise.all([
        firstPage.getByRole("button", { name: "Create Project" }).click(),
        secondPage.getByRole("button", { name: "Create Project" }).click(),
      ]);
      const [firstWon, secondWon] = await Promise.all([
        hasProject(firstPage),
        hasProject(secondPage),
      ]);
      expect(firstWon).not.toBe(secondWon);
      const owner = firstWon ? first : second;
      const contender = firstWon ? secondPage : firstPage;
      const manifest = readFileSync(resolve(folder, "gameartcraft.json"));
      expect(JSON.parse(manifest.toString())).toMatchObject({
        schemaVersion: 1,
        name: "Ormancı Platformer",
      });
      const blocked = contender.getByRole("alert").filter({
        hasText: "Another process owns this project folder",
      });
      await expect(blocked).toContainText("Close it safely");
      await expect(contender.getByText(folder, { exact: true })).toBeVisible();
      await expect(
        contender.getByRole("button", { name: "Choose another folder" })
      ).toBeEnabled();
      const retry = contender.getByRole("button", { name: "Retry" });
      await retry.focus();
      await retry.press("Enter");
      await expect(blocked).toBeVisible();
      const accessibility = await new AxeBuilder({ page: contender })
        .setLegacyMode(true)
        .analyze();
      expect(accessibility.violations).toEqual([]);
      if (release === "application close") {
        await owner.close();
        closed = owner;
      } else {
        const oldPid = await owner.evaluate(({ app }) => {
          const worker = app
            .getAppMetrics()
            .find((metric) => metric.name === "GameArtCraft Core");
          if (!worker) {
            throw new Error("Core utility process unavailable");
          }
          process.kill(worker.pid, "SIGKILL");
          return worker.pid;
        });
        await expect
          .poll(
            async () =>
              await owner.evaluate(
                ({ app }) =>
                  app
                    .getAppMetrics()
                    .find((metric) => metric.name === "GameArtCraft Core")?.pid
              )
          )
          .not.toBe(oldPid);
      }
      // Create acquires ownership before it checks the existing manifest.
      // Retry may not overwrite it, even when the lock is available again.
      await retry.press("Enter");
      await expect(
        contender.getByRole("alert").filter({
          hasText: "A project already exists in this folder",
        })
      ).toBeVisible();
      expect(readFileSync(resolve(folder, "gameartcraft.json"))).toEqual(
        manifest
      );
      expect(readFileSync(resolve(folder, "existing.png"), "utf-8")).toBe(
        "original image"
      );
      expect(readFileSync(resolve(folder, "record.json"), "utf-8")).toBe(
        '{"original":true}'
      );
      expect(readdirSync(folder).toSorted()).toEqual([
        "existing.png",
        "gameartcraft.json",
        "record.json",
      ]);
    } finally {
      try {
        if (second && second !== closed) {
          await second.close();
        }
      } finally {
        if (first !== closed) {
          await first.close();
        }
      }
    }
  });
}
