import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";

import importExamples from "../../../packages/contracts/tests/fixtures/png-import.json" with { type: "json" };
import { closeApp, test } from "./close-app";
import {
  goOffline,
  offlineCodexEnvironment,
} from "./offline-codex-environment";

async function activate(control: Locator) {
  await expect(control).toBeVisible();
  await expect(control).toBeEnabled();
  await control.press("Enter");
}

async function checkInspectZoom(page: Page, editor: Locator) {
  await expect
    .poll(async () => await page.evaluate(() => window.devicePixelRatio))
    .toBeCloseTo(2, 5);
  await activate(editor.locator('[data-zoom="actual"]:visible'));
  await activate(editor.getByRole("button", { name: "16× enlarged" }));
  await expect(editor.locator(".editor-zoom-readout:visible")).toHaveText(
    "16×"
  );
  const widths = async () =>
    await editor
      .locator(".editor-pane:visible canvas")
      .evaluateAll((nodes) =>
        nodes.map((n) =>
          Math.round(n.getBoundingClientRect().width * window.devicePixelRatio)
        )
      );
  await expect.poll(widths).toEqual([512]);
  const compare = editor.locator(".editor-compare:visible");
  await activate(compare.getByText("Before", { exact: true }));
  await expect.poll(widths).toEqual([512]);
  await activate(compare.getByText("Split", { exact: true }));
  await expect.poll(widths).toEqual([512, 512]);
  await activate(compare.getByText("After", { exact: true }));
  await expect.poll(widths).toEqual([512]);
  await activate(editor.locator('[data-zoom="actual"]:visible'));
  await expect.poll(widths).toEqual([32]);
  await activate(compare.getByText("Before", { exact: true }));
  await expect.poll(widths).toEqual([32]);
  await activate(compare.getByText("Split", { exact: true }));
  await expect.poll(widths).toEqual([32, 32]);
  await activate(compare.getByText("After", { exact: true }));
  await expect.poll(widths).toEqual([32]);
}

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

async function launchOffline(fakeBin: string, flags: string[] = []) {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }

  const env = offlineCodexEnvironment(fakeBin);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  return await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg, ...flags],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : {
          env,
          executablePath: electronPath,
          args: [desktop, userDataArg, ...flags],
        }
  );
}
async function createOfflineProject(
  desktopApp: ElectronApplication,
  folder: string,
  fakeBin: string
) {
  const page = await desktopApp.firstWindow();
  await goOffline(page, fakeBin);
  expect(await page.evaluate(() => navigator.onLine)).toBeFalsy();
  await desktopApp.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, folder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Offline art");
  await page.getByRole("button", { name: "Choose folder" }).press("Enter");
  const create = page.getByRole("button", { name: "Create Project" });
  await expect(create).toBeEnabled();
  await create.press("Enter");
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
  const importButton = page.getByRole("button", { name: "Import PNG" }).first();

  return { page, importButton };
}

test("Inspect preserves 16× and 1:1 in Before, Split and After at DPR 2", async () => {
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  const fakeBin = test.info().outputPath("bin");
  const desktopApp = await launchOffline(fakeBin, [
    "--force-device-scale-factor=2",
  ]);
  try {
    const { page, importButton } = await createOfflineProject(
      desktopApp,
      folder,
      fakeBin
    );
    const editor = page.getByRole("region", { name: "Image editor" });
    const dock = editor.getByRole("toolbar", { name: "Editor tools" });
    await desktopApp.evaluate(
      ({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [filePath] });
      },
      resolve(
        import.meta.dirname,
        "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
      )
    );
    await activate(importButton);
    await activate(page.getByRole("button", { name: "HD", exact: true }));
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor).toBeVisible();
    await expect(
      dock.getByRole("button", { name: "Inspect", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      dock.getByRole("button", { name: "HD size", exact: true })
    ).toBeVisible();
    await expect(
      dock.getByRole("button", { name: "Grid", exact: true })
    ).toHaveCount(0);
    await expect(
      dock.getByRole("button", { name: "Palette", exact: true })
    ).toHaveCount(0);

    await checkInspectZoom(page, editor);
    expect(existsSync(test.info().outputPath("provider-called"))).toBeFalsy();
  } finally {
    await closeApp(desktopApp);
  }
});

test("native-selected PNG stays a pending candidate offline after moving the external file", async () => {
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const fakeBin = resolve(root, "bin");
  mkdirSync(fakeBin);
  const providerMarker = resolve(root, "provider-called");

  const original = readFileSync(fixture);
  const external = resolve(root, "fern.PNG");
  const invalid = resolve(root, "invalid.png");
  writeFileSync(external, original);
  writeFileSync(invalid, "Not a PNG.");

  const desktopApp = await launchOffline(fakeBin);
  try {
    const { page, importButton } = await createOfflineProject(
      desktopApp,
      folder,
      fakeBin
    );
    await desktopApp.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: true, filePaths: [] });
    });
    // Import stays disabled until the Library catalog is ready.
    await expect(importButton).toBeEnabled();
    await activate(importButton);
    await expect(importButton).toBeEnabled();
    await expect(
      page.getByRole("heading", { name: "Your Library starts here" })
    ).toBeVisible();

    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, invalid);
    await activate(importButton);
    await expect(page.getByRole("alert")).toContainText("Choose a valid PNG.");
    expect(existsSync(resolve(folder, "assets"))).toBeFalsy();
    await page
      .getByRole("button", { name: "Cancel", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("heading", { name: "Your Library starts here" })
    ).toBeVisible();

    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, external);
    await activate(importButton);
    await expect(
      page.getByRole("img", { name: "Selected PNG preview" })
    ).toBeVisible();
    expect(existsSync(resolve(folder, "assets"))).toBeFalsy();
    // Responsive composition is tested in the real hidden Electron window.
    const nativeWindow = await desktopApp.browserWindow(page);
    await nativeWindow.evaluate((window: BrowserWindow) => {
      window.setSize(800, 650);
    });
    await expect(
      page.getByRole("button", { name: "Import and edit" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    const confirmation = page.getByRole("button", { name: "Import and edit" });
    await confirmation.scrollIntoViewIfNeeded();
    await expect(confirmation).toBeInViewport();
    await nativeWindow.evaluate((window: BrowserWindow) => {
      window.setSize(1440, 900);
    });
    // A file replaced after preview must not publish the new bytes silently.
    writeFileSync(external, "changed after preview");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(page.getByRole("alert")).toContainText(
      "changed after preview"
    );
    expect(existsSync(resolve(folder, "assets"))).toBeFalsy();
    writeFileSync(external, original);
    await page.getByRole("button", { name: "Change…" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Selected PNG preview" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("16");
    // Copy failure is distinct from invalid PNG and retry uses the same preview.
    writeFileSync(resolve(folder, "assets"), "keep existing file");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(page.getByRole("alert")).toContainText(
      "Could not copy the PNG"
    );
    expect(readFileSync(resolve(folder, "assets"), "utf-8")).toBe(
      "keep existing file"
    );
    unlinkSync(resolve(folder, "assets"));
    await page.getByRole("button", { name: "Retry import" }).press("Enter");
    const editor = page.getByRole("region", { name: "Image editor" });
    const inspector = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    const dock = editor.getByRole("toolbar", { name: "Editor tools" });
    await expect(editor).toBeVisible();
    // Cleanup cannot bypass the selected target-size preparation: the editor
    // opens on the grid tool with that target and approval stays blocked.
    await expect(
      dock.getByRole("button", { name: "Grid", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(inspector.getByLabel("Target width")).toHaveValue("32");
    await expect(inspector.getByLabel("Target height")).toHaveValue("16");
    await editor.getByRole("button", { name: /^Keep C-/u }).press("Enter");
    // Grid already shows the image at that size, so Keep offers it first.
    const keepChoice = page.getByRole("dialog", {
      name: "This preview isn’t applied yet",
    });
    await expect(
      keepChoice.getByRole("button", { name: "Apply and keep" })
    ).toBeVisible();
    await keepChoice
      .getByRole("button", { name: /^Keep C-.* without it$/u })
      .press("Enter");
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(keepChoice).toBeHidden();
    await expect(approval.getByText("Prepare at 32×16 first")).toBeVisible();
    await expect(approval.getByLabel("Asset name")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(approval).toBeHidden();
    // The Library inspector keeps the pending Candidate's Source details.
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await expect(editor).toHaveCount(0);
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(selection.getByText("Needs a size")).toBeVisible();
    await expect(
      selection.getByRole("definition").filter({ hasText: /^2 × 2 · alpha$/u })
    ).toBeVisible();
    await expect(
      selection.getByRole("definition").filter({ hasText: /^Preserved$/u })
    ).toBeVisible();
    const preview = selection.getByRole("img", {
      name: "Saved Candidate preview",
    });
    await expect(preview).toBeVisible();
    const previewPixels = async () =>
      await preview.evaluate((image: HTMLImageElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context || canvas.width !== 2 || canvas.height !== 2) {
          return null;
        }
        context.drawImage(image, 0, 0);
        return [...context.getImageData(0, 0, 2, 2).data];
      });
    await expect.poll(previewPixels).toEqual(importExamples.preview.rgba);
    await activate(page.getByRole("tab", { name: "Jobs", exact: true }));
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    await activate(page.getByRole("tab", { name: "Library", exact: true }));
    expect(readFileSync(external)).toEqual(original);
    const entries = readdirSync(resolve(folder, "assets"));
    expect(entries).toHaveLength(1);
    const [id] = entries;
    if (id === undefined) {
      throw new Error("Imported Candidate directory not found");
    }
    const sourcePath = resolve(folder, "assets", id, "source.png");
    const recordPath = resolve(folder, "assets", id, "source.generation.json");
    const bytes = readFileSync(recordPath);
    expect(readFileSync(sourcePath)).toEqual(original);
    // The import keeps its file name through a reopen.
    const title = selection.getByRole("heading", {
      name: "fern",
      exact: true,
    });
    await expect(title).toBeVisible();

    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    renameSync(external, resolve(root, "moved.png"));
    // Reload the closed workspace before reopening: no list or preview cache
    // from the original renderer/QueryClient can satisfy this assertion.
    await page.reload();
    await page.context().setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBeFalsy();
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByTitle(/1 saved result recovered/u)).toBeVisible();
    await expect(selection.getByText("Needs a size")).toBeVisible();
    await expect(
      selection.getByRole("button", { name: "Prepare at 32×16" })
    ).toBeEnabled();
    await expect(title).toBeVisible();
    await expect(preview).toBeVisible();
    await expect.poll(previewPixels).toEqual(importExamples.preview.rgba);

    // A recovered tiny Source must fill its thumbnail well in Fit mode (the
    // Candidate card keeps a checker inset around the image).
    // Explicit zoom remains true scale; all labels remain readable at desktop widths.
    const tile = page.getByRole("button", {
      name: /^fern/u,
    });
    const thumbnail = tile.locator("img");
    const well = tile.locator(".library-tile-image");
    await expect(thumbnail).toBeVisible();
    const thumbnailWidth = async () =>
      await thumbnail.evaluate(
        (image) => image.getBoundingClientRect().width * window.devicePixelRatio
      );
    const libraryZoom = page.getByRole("group", { name: "Library zoom" });
    await activate(
      libraryZoom.getByRole("button", { name: "Fit", exact: true })
    );
    await expect
      .poll(async () => {
        const image = await thumbnail.boundingBox();
        const bounds = await well.boundingBox();
        return (
          !!image &&
          !!bounds &&
          image.width >= bounds.height * 0.8 &&
          image.height >= bounds.height * 0.8
        );
      })
      .toBe(true);
    await activate(
      libraryZoom.getByRole("button", { name: "2×", exact: true })
    );
    await expect.poll(thumbnailWidth).toBeCloseTo(4, 1);
    await activate(
      libraryZoom.getByRole("button", { name: "3×", exact: true })
    );
    await expect.poll(thumbnailWidth).toBeCloseTo(6, 1);
    const assertUnclippedLabels = async (width: number) => {
      await nativeWindow.evaluate((window: BrowserWindow, requestedWidth) => {
        window.setSize(requestedWidth, 900);
      }, width);
      await expect
        .poll(
          async () =>
            await page
              .locator(
                ".library-nav-row > span:first-of-type, .library-tile-label, .library-details dd"
              )
              .evaluateAll((labels) =>
                labels
                  .filter(
                    (el) =>
                      el.scrollWidth > el.clientWidth + 1 ||
                      el.scrollHeight > el.clientHeight + 1
                  )
                  .map((el) => ({
                    label: el.textContent,
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth,
                    scrollHeight: el.scrollHeight,
                    clientHeight: el.clientHeight,
                  }))
              ),
          { message: `Clipped labels at ${width}px` }
        )
        .toEqual([]);
    };
    await assertUnclippedLabels(1440);
    await assertUnclippedLabels(1100);
    await assertUnclippedLabels(800);
    await nativeWindow.evaluate((window: BrowserWindow) => {
      window.setSize(1440, 900);
    });
    // Candidates always show as cards: the List layout applies to Assets.
    await expect(
      page.getByRole("group", { name: "Library layout" })
    ).toHaveCount(0);
    await activate(
      libraryZoom.getByRole("button", { name: "Fit", exact: true })
    );
    await activate(page.getByRole("tab", { name: "Jobs", exact: true }));
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    await activate(page.getByRole("tab", { name: "Library", exact: true }));
    expect(readFileSync(sourcePath)).toEqual(original);
    expect(readFileSync(recordPath)).toEqual(bytes);
    expect(existsSync(providerMarker)).toBeFalsy();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);

    // Importing from another Library section enters only the new editor, and
    // HD keeps the original size without grid or palette tools.
    await activate(page.getByRole("button", { name: "Inspect PNG" }));
    await expect(
      page.getByRole("button", { name: "Open exported PNG" })
    ).toBeVisible();
    await desktopApp.evaluate(
      ({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [filePath] });
      },
      resolve(
        import.meta.dirname,
        "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
      )
    );
    await activate(importButton);
    await activate(page.getByRole("button", { name: "HD", exact: true }));
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor).toBeVisible();
    await expect(
      dock.getByRole("button", { name: "Inspect", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      dock.getByRole("button", { name: "HD size", exact: true })
    ).toBeVisible();
    await expect(
      dock.getByRole("button", { name: "Grid", exact: true })
    ).toHaveCount(0);
    await expect(
      dock.getByRole("button", { name: "Palette", exact: true })
    ).toHaveCount(0);
    await dock.getByRole("button", { name: "Eraser", exact: true }).click();
    await expect(
      editor.getByRole("img", { name: "Eraser draft canvas" })
    ).toBeVisible();
    await expect(
      editor.locator(".editor-tool-mount:not([hidden])").getByLabel("Lineage")
    ).toContainText("32×32");
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await expect(page.locator(".library-tile")).toHaveCount(2);
    expect(existsSync(providerMarker)).toBeFalsy();
    // Prove that the same app discovers the probe once diagnostics resume.
    await page.context().setOffline(false);
    await expect
      .poll(() =>
        existsSync(providerMarker) ? readFileSync(providerMarker, "utf-8") : ""
      )
      .toBe("app-server");
  } finally {
    await closeApp(desktopApp);
  }
});
