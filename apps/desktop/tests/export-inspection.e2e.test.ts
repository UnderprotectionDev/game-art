import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";

async function activate(button: Locator) {
  await expect(button).toBeEnabled();
  await button.focus();
  await expect(button).toBeFocused();
  await button.press("Enter");
}

test("reopens current delivery PNG at actual size without creating an imported Candidate", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const delivery = resolve(root, "delivery.png");
  const fixtures = resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures/export-inspection"
  );
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const env = offlineCodexEnvironment(test.info().outputPath("codex"));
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
      : { env, args: [desktop, userDataArg], executablePath: electronPath }
  );
  try {
    const page = await desktopApp.firstWindow();
    await page.context().setOffline(true);
    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Export inspection");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await activate(page.getByRole("button", { name: "Inspect PNG" }));
    const open = page.getByRole("button", { name: "Open exported PNG" });
    const viewer = page.getByRole("group", {
      name: "Export file",
      exact: true,
    });
    const canvas = viewer.getByRole("img", { name: "Export file preview" });
    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, delivery);
    const manifest = readFileSync(resolve(folder, "gameartcraft.json"));
    const reopen = async (size: number) => {
      const original = readFileSync(resolve(fixtures, `${size}.png`));
      writeFileSync(delivery, original);
      await activate(open);
      await expect(
        viewer.getByText(`Actual Size ${size} × ${size} px`)
      ).toBeVisible();
      await expect(page.getByText("Source Size: Unknown")).toBeVisible();
      await expect(
        page.getByText("Revision Target Size: Unknown")
      ).toBeVisible();
      await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      const enlarged = viewer.getByRole("button", { name: "4×" });
      await activate(enlarged);
      await expect(enlarged).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(
          async () =>
            await canvas.evaluate(
              (element) =>
                element.getBoundingClientRect().width * window.devicePixelRatio
            )
        )
        .toBeCloseTo(size * 4, 0);
      const actualSize = viewer.getByRole("button", { name: "1:1" });
      await activate(actualSize);
      await expect(actualSize).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(
          async () =>
            await canvas.evaluate((element: HTMLCanvasElement) => ({
              width: element.width,
              height: element.height,
            }))
        )
        .toEqual({ width: size, height: size });
      const expected = Array.from({ length: size * size }, (_, i) =>
        (Math.floor(i / size) + (i % size)) % 2 === 0
          ? [19, 43, 91, 255]
          : [0, 0, 0, 0]
      ).flat();
      await expect
        .poll(
          async () =>
            await canvas.evaluate((element: HTMLCanvasElement) => {
              const context = element.getContext("2d");
              if (context === null) {
                return null;
              }
              return {
                width: element.width,
                height: element.height,
                deviceWidth:
                  element.getBoundingClientRect().width *
                  window.devicePixelRatio,
                deviceHeight:
                  element.getBoundingClientRect().height *
                  window.devicePixelRatio,
                rgba: [
                  ...context.getImageData(0, 0, element.width, element.height)
                    .data,
                ],
              };
            })
        )
        .toEqual({
          width: size,
          height: size,
          deviceWidth: expect.closeTo(size, 4),
          deviceHeight: expect.closeTo(size, 4),
          rgba: expected,
        });
      expect(readFileSync(delivery)).toEqual(original);
    };
    await reopen(32);
    await reopen(64);
    const axe = await new AxeBuilder({ page }).setLegacyMode(true).analyze();
    expect(axe.violations).toEqual([]);
    writeFileSync(delivery, "Invalid PNG");
    await activate(open);
    await expect(page.getByRole("alert")).toContainText("Choose a valid PNG");
    await expect(viewer).toHaveCount(0);
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await expect(
      page.getByRole("heading", { name: "Your Library starts here" })
    ).toBeVisible();
    expect(existsSync(resolve(folder, "assets"))).toBeFalsy();
    expect(readFileSync(resolve(folder, "gameartcraft.json"))).toEqual(
      manifest
    );
  } finally {
    await closeApp(desktopApp);
  }
});
