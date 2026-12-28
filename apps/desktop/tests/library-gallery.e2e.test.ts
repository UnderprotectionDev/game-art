import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication } from "@playwright/test";
import type { BrowserWindow } from "electron";
import { PNG } from "pngjs";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { captureApproval } from "./approval-evidence";
import { closeApp, test } from "./close-app";
import {
  allowStartupCheck,
  goOffline,
  offlineCodexEnvironment,
} from "./offline-codex-environment";

const desktop = resolve(import.meta.dirname, "..");
const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project"
);

async function selectFolderOrPng(app: ElectronApplication, filePath: string) {
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [path] });
  }, filePath);
}

async function whileCatalogWritesAreBlocked(
  catalog: string,
  action: () => Promise<void>
) {
  const path = catalog.replace(/\.sqlite3$/u, ".lock");
  let command: string;
  let args: string[];
  if (process.platform === "win32") {
    // Use the same OS lock as the Rust core and release it on stdin EOF.
    command = test.info().outputPath("catalog-lock.exe");
    execFileSync(
      "rustc",
      ["--crate-name", "catalog_lock", "-", "-o", command],
      {
        cwd: test.info().outputDir,
        windowsHide: true,
        input: `fn main() {
        let file = std::fs::OpenOptions::new().create(true).write(true).truncate(false)
            .open(std::env::args_os().nth(1).unwrap()).unwrap();
        file.try_lock().unwrap();
        println!("ready");
        std::io::stdin().read_line(&mut String::new()).unwrap();
      }`,
      }
    );
    args = [path];
  } else {
    command =
      process.platform === "linux" ? "/usr/bin/flock" : "/usr/bin/lockf";
    args = [
      ...(process.platform === "linux" ? [] : ["-k"]),
      path,
      "/bin/sh",
      "-c",
      "printf ready; /bin/cat >/dev/null",
    ];
  }
  const lock = spawn(command, args, {
    stdio: ["pipe", "pipe", "inherit"],
    windowsHide: true,
  });
  const released = once(lock, "close");
  try {
    await Promise.race([
      once(lock.stdout, "data"),
      released.then(() => {
        throw new Error("Catalog lock was not acquired");
      }),
    ]);
    await action();
  } finally {
    lock.stdin.end();
    await released;
  }
}

test("rebuilds a corrupt offline Project catalog from portable records after a move", async () => {
  test.setTimeout(60_000);

  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const userData = test.info().outputPath("user-data");
  const folder = test.info().outputPath("project");
  const moved = test.info().outputPath("moved");
  const fakeBin = test.info().outputPath("bin");
  const providerMarker = test.info().outputPath("provider-called");
  cpSync(fixture, folder, { recursive: true });
  mkdirSync(fakeBin, { recursive: true });

  const env = offlineCodexEnvironment(fakeBin);
  const userDataArg = `--user-data-dir=${userData}`;
  const launch = async () => {
    allowStartupCheck(fakeBin);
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
  };

  const catalog = resolve(
    userData,
    "catalog",
    "11111111-1111-4111-8111-111111111111.sqlite3"
  );
  const first = await launch();
  try {
    const page = await first.firstWindow();
    await goOffline(page, fakeBin);
    await selectFolderOrPng(first, folder);
    const openProject = page.getByRole("button", { name: "Open Project" });
    const candidates = page.getByRole("button", { name: /^Candidates 2$/u });
    await openProject.press("Enter");
    await expect(candidates).toBeVisible();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(openProject).toBeEnabled();

    await whileCatalogWritesAreBlocked(catalog, async () => {
      await openProject.press("Enter");
      await expect(
        page.getByRole("heading", { name: "Opening your Library" })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Import PNG" }).first()
      ).toBeDisabled();
      await captureApproval(page, "10.1-loading");
    });
    await expect(candidates).toBeVisible();

    await selectFolderOrPng(
      first,
      resolve(fixture, "assets/knight/source.png")
    );
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("button", { name: "Candidates 3" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Imported PNGs 0" })
    ).toBeVisible();
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    const openEditor = selection.getByRole("button", {
      name: "Open in Editor",
    });
    // The inspector enables the editor once the saved image has loaded.
    await expect(openEditor).toBeEnabled();
    await openEditor.press("Enter");
    // The imported original is the editor's input; approve it unedited.
    const editor = page.getByRole("region", { name: "Image editor" });
    await editor.getByRole("button", { name: /^Keep C-/u }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
    await dialog.getByLabel("Asset name").fill("Asset test");
    await dialog
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
    await dialog
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await expect(dialog).toBeHidden();
    await expect(
      editor.getByRole("button", { name: "Approved", exact: true })
    ).toBeFocused();
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("button", { name: /^All assets 1$/u })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Candidates 2$/u })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Imported PNGs 1" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Open Project" })
    ).toBeEnabled();
  } finally {
    await closeApp(first);
  }

  const revisionDirectory = readdirSync(resolve(folder, "assets")).find(
    (entry) => entry.startsWith("revision-")
  );
  if (revisionDirectory === undefined) {
    throw new Error("Approval did not publish a Revision");
  }
  const retained = [
    "assets/knight/source.png",
    "assets/knight/source.generation.json",
    "assets/knight/candidate.png",
    "assets/knight/candidate.generation.json",
    `assets/${revisionDirectory}/result.png`,
    `assets/${revisionDirectory}/result.generation.json`,
  ].map((path) => ({ path, bytes: readFileSync(resolve(folder, path)) }));
  writeFileSync(catalog, "not a SQLite database");
  renameSync(folder, moved);

  const reopened = await launch();
  try {
    const page = await reopened.firstWindow();
    await goOffline(page, fakeBin);
    await selectFolderOrPng(reopened, moved);
    const window = await reopened.browserWindow(page);
    await window.evaluate((appWindow: BrowserWindow) => {
      appWindow.setContentSize(1440, 900);
    });
    await whileCatalogWritesAreBlocked(catalog, async () => {
      await page.getByRole("button", { name: "Open Project" }).press("Enter");
      await expect(
        page.getByRole("heading", { name: "Rebuilding the catalog" })
      ).toBeVisible();
      await expect(
        page.getByText("Reading records from disk", { exact: true })
      ).toBeVisible();
      await expect(page.getByText("reconciled", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Import PNG" }).first()
      ).toBeDisabled();
      await captureApproval(page, "10.4-catalog-rebuilding");
    });
    const approved = page.getByRole("region", { name: /^Approved assets/u });
    await expect(
      approved.getByRole("button", { name: /^Asset /u })
    ).toHaveCount(1);
    const thumbnail = approved.locator("img");
    await expect(thumbnail).toBeVisible();
    await expect
      .poll(
        async () =>
          await thumbnail.evaluate(
            (image: HTMLImageElement) => image.naturalWidth
          )
      )
      .toBe(2);
    await captureApproval(page, "10.4-library-after-rebuild");
    await expect(
      page.getByRole("button", { name: /^Candidates 2$/u })
    ).toBeVisible();

    const browser = await reopened.browserWindow(page);
    await browser.evaluate((appWindow: BrowserWindow) => {
      appWindow.setContentSize(1100, 900);
    });
    await page
      .getByRole("button", { name: "List", exact: true })
      .press("Enter");
    const listed = page.getByRole("toolbar", { name: "Library results" });
    const asset = listed.getByRole("button", {
      name: /^Asset test/u,
    });
    await expect(asset).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Selected result" })
    ).toBeHidden();
    await asset.focus();
    await page.keyboard.press("Enter");
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await expect(
      detail.getByRole("img", { name: "Approved Revision preview" }).first()
    ).toBeVisible();
    await detail
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(asset).toBeFocused();
    await browser.evaluate((appWindow: BrowserWindow) => {
      appWindow.setContentSize(1440, 900);
    });
    await page
      .getByRole("button", { name: "Shelves", exact: true })
      .press("Enter");

    const selectedAsset = page.getByRole("complementary", {
      name: "Selected result",
    });
    const tile = approved.getByRole("button", { name: /^Asset test/u });
    await tile.dblclick();
    await detail.getByRole("button", { name: "Edit tags" }).click();
    const tags = page.getByRole("dialog", { name: "Edit Asset tags" });
    await tags.getByRole("textbox", { name: "New tag" }).fill("Characters");
    await tags.getByRole("button", { name: "Save tags" }).click();
    await expect(
      detail.getByRole("region", { name: "Asset tags" }).getByText("Characters")
    ).toBeVisible();
    await detail
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: "Characters 1" })
      .click();
    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("dragon");
    await expect(
      page.getByRole("heading", { name: "No matching Assets" })
    ).toBeVisible();
    await captureApproval(page, "10.1-no-results");
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(search).toHaveValue("");
    await search.fill("dragon");
    await expect(
      page.getByRole("heading", { name: "No matching Assets" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(
      selectedAsset.getByRole("img", { name: "Approved Revision preview" })
    ).toBeVisible();
    const revisionPng = resolve(
      moved,
      `assets/${revisionDirectory}/result.png`
    );
    const revisionBytes = readFileSync(revisionPng);
    await tile.dblclick();
    await expect(
      detail.getByRole("button", { name: /AI Connection/u })
    ).toBeVisible();
    await captureApproval(page, "10.5-ai-unavailable");
    await detail
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    rmSync(revisionPng);
    await tile.dblclick();
    await expect(detail.getByText("MEDIA_MISSING")).toBeVisible();
    await detail
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(selectedAsset.getByText("MEDIA_MISSING")).toBeVisible();
    await captureApproval(page, "10.1-media-missing");
    writeFileSync(revisionPng, "not a PNG");
    // Returning from detail restores card focus on the next frame.
    await selectedAsset.getByRole("button", { name: "Retry image" }).click();
    await expect(selectedAsset.getByText("MEDIA_DECODE_FAILED")).toBeVisible();
    await captureApproval(page, "10.1-media-invalid");
    writeFileSync(revisionPng, revisionBytes);
    await selectedAsset
      .getByRole("button", { name: "Retry image" })
      .press("Enter");
    await expect(
      selectedAsset.getByRole("img", { name: "Approved Revision preview" })
    ).toBeVisible();

    // Remove a local result after a strictly valid open. Other rows and
    // previews still work and the invalid PNG is never shown as a success.
    rmSync(resolve(moved, "assets/knight/candidate.png"));
    await page.getByRole("button", { name: /^Candidates 2$/u }).press("Enter");
    const pending = page.getByRole("region", {
      name: /^Awaiting approval 2$/u,
    });
    const ai = pending.getByRole("button", { name: "AI Candidate 33333333" });
    await expect(ai.locator("img")).toBeVisible();
    await expect(
      pending.getByRole("button", {
        name: /Local Candidate 77777777.*Preview unavailable/u,
      })
    ).toBeVisible();
    await ai.press("Space");
    const inspector = page.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(
      inspector.getByRole("img", { name: "Saved Candidate preview" })
    ).toBeVisible();
    // The rebuilt catalog still reads the portable Record's lineage.
    await expect(
      inspector.getByRole("button", { name: /^SRC-2222 › C-3333\s*Record$/u })
    ).toBeVisible();
    expect(readFileSync(catalog).subarray(0, 15).toString()).toBe(
      "SQLite format 3"
    );
    await search.fill("does not exist");
    await expect(
      page.getByRole("heading", { name: "No matching Candidates" })
    ).toBeVisible();
    await search.fill("tiny knight icon");
    await expect(pending.getByRole("button")).toHaveCount(2);
    expect(existsSync(resolve(userData, "jobs.sqlite3"))).toBe(true);
    for (const { path, bytes } of retained.filter(
      ({ path: relative }) => relative !== "assets/knight/candidate.png"
    )) {
      expect(readFileSync(resolve(moved, path))).toEqual(bytes);
    }
    expect(existsSync(providerMarker)).toBe(false);
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      expect(
        await window.evaluate((appWindow: BrowserWindow) => ({
          visible: appWindow.isVisible(),
          focused: appWindow.isFocused(),
        }))
      ).toEqual({ visible: false, focused: false });
    }
  } finally {
    await closeApp(reopened);
  }
});

test("keeps large Shelves and List viewport-sized and restores keyboard focus", async () => {
  test.setTimeout(60_000);

  const approvedFixture = resolve(fixture, "../approved-knight");
  const folder = test.info().outputPath("large-project");
  const recordTemplate = readFileSync(
    resolve(approvedFixture, "assets/knight/revision.generation.json"),
    "utf-8"
  );
  mkdirSync(folder, { recursive: true });
  cpSync(
    resolve(approvedFixture, "gameartcraft.json"),
    resolve(folder, "gameartcraft.json")
  );
  const tag = "pixel FX";
  const tagDirectory = resolve(folder, "asset-tags");
  mkdirSync(tagDirectory);
  const large = new PNG({ width: 64, height: 64 });
  for (let offset = 0; offset < large.data.length; offset += 4) {
    const value = (offset / 4) % 2 === 0 ? 0 : 255;
    large.data.set([value, value, value, 255], offset);
  }
  const largePng = PNG.sync.write(large);
  const largeHash = createHash("sha256").update(largePng).digest("hex");
  for (let index = 0; index < 120; index += 1) {
    const relative = `assets/knight-${String(index).padStart(3, "0")}`;
    const directory = resolve(folder, relative);
    const record = recordTemplate
      .replaceAll("assets/knight/", `${relative}/`)
      .replaceAll(/"[a-f\d-]{36}"/gu, () => `"${randomUUID()}"`);
    const assetId = `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const taggedRecord = record.replace(
      /"assetId": "[^"]+"/u,
      `"assetId": "${assetId}"`
    );
    mkdirSync(directory, { recursive: true });
    if (index % 2 === 0) {
      writeFileSync(resolve(directory, "revision.png"), largePng);
      writeFileSync(
        resolve(directory, "revision.generation.json"),
        taggedRecord
          .replaceAll(
            /"(?<dimension>width|height)": 32/gu,
            '"$<dimension>": 64'
          )
          .replaceAll(/[a-f\d]{64}/gu, largeHash)
      );
    } else {
      cpSync(
        resolve(approvedFixture, "assets/knight/revision.png"),
        resolve(directory, "revision.png")
      );
      writeFileSync(
        resolve(directory, "revision.generation.json"),
        taggedRecord
      );
    }
    if (index < 119) {
      writeFileSync(
        resolve(tagDirectory, `${assetId}.json`),
        JSON.stringify({
          schemaVersion: 1,
          assetId,
          tags: [index === 0 ? tag : "Pixel fx"],
        })
      );
    }
  }

  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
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
    await selectFolderOrPng(app, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    const approved = page.getByRole("region", { name: "Approved assets 120" });
    const tiles = approved.getByRole("button", { name: /^Asset /u });
    const all = approved.getByRole("button", { name: "All 119 ›" });
    await expect(all).toBeVisible();
    await expect(approved.getByRole("button", { name: "All 1 ›" })).toHaveCount(
      0
    );
    expect(await tiles.count()).toBeLessThan(20);

    const shelf = approved.locator(".library-shelf-row").first();
    const small = shelf
      .getByRole("button", { description: "32 × 32 px" })
      .first();
    const big = shelf
      .getByRole("button", { description: "64 × 64 px" })
      .first();
    await expect(small.locator("img")).toHaveCSS("width", "96px");
    await expect(big.locator("img")).toHaveCSS("width", "96px");
    const pixels = PNG.sync.read(await big.locator("img").screenshot()).data;
    const reds = new Set(pixels.filter((_, index) => index % 4 === 0));
    expect(reds).toEqual(new Set([0, 255]));
    await small.click();
    await expect(small).toBeFocused();
    await expect(small).toHaveAttribute("aria-pressed", "true");
    const ledge = await shelf.locator(".library-shelf-ledge").boundingBox();
    const first = await shelf.getByRole("button").first().boundingBox();
    const lastTile = await shelf.getByRole("button").last().boundingBox();
    expect(ledge).not.toBeNull();
    expect(first).not.toBeNull();
    expect(lastTile).not.toBeNull();
    if (ledge && first && lastTile) {
      expect(ledge.x).toBeCloseTo(first.x);
      expect(ledge.x + ledge.width).toBeCloseTo(lastTile.x + lastTile.width);
      expect(ledge.y).toBeGreaterThan(lastTile.y + lastTile.height);
    }

    await all.press("Enter");
    const heading = page.getByRole("heading", {
      name: tag,
      exact: true,
      level: 1,
    });
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(heading).toBeFocused();
    await expect(breadcrumb.getByText(tag, { exact: true })).toBeVisible();
    await expect(all).toBeHidden();
    const group = page.getByRole("region", { name: `${tag} 119` });
    expect(
      await group.getByRole("button", { name: /^Asset /u }).count()
    ).toBeLessThan(119);

    await breadcrumb
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(all).toBeVisible();
    // The title takes the focus a frame later, and would take the key too.
    await expect(
      page.getByRole("heading", { name: "All assets", exact: true, level: 1 })
    ).toBeFocused();
    await small.press("Enter");
    const taggedDetail = page.getByRole("region", { name: "Asset detail" });
    await expect(
      taggedDetail
        .getByRole("region", { name: "Asset tags" })
        .getByText(tag, { exact: true })
    ).toBeVisible();
    await taggedDetail
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("button", { name: tag, exact: true })
      .press("Enter");
    await expect(heading).toBeFocused();
    const tagFilter = page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: `${tag} 119`, exact: true });
    await tagFilter.press("Enter");
    await expect(
      page.getByRole("button", { name: `Remove tag filter ${tag}` })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: `${tag} 119`, exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: `Remove tag filter ${tag}` })
      .press("Enter");
    await all.press("Enter");

    await page
      .getByRole("button", { name: "List", exact: true })
      .press("Enter");
    const list = page.getByRole("toolbar", { name: "Library results" });
    const rows = list.getByRole("button", { name: /^Asset /u });
    await rows.first().press("End");
    const last = list.getByRole("button", { pressed: true });
    await expect(last).toBeFocused();
    const lastId = await last.getAttribute("title");
    expect(await rows.count()).toBeLessThan(30);
    await last.press("ArrowUp");
    await expect(last).toBeFocused();
    await expect(last).not.toHaveAttribute("title", lastId ?? "");
    await last.press("ArrowDown");
    await expect(last).toHaveAttribute("title", lastId ?? "");
    await last.press("Enter");
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await expect(detail).toBeVisible();
    await detail
      .getByRole("button", { name: "Library", exact: true })
      .press("Enter");
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    await last.press("Home");
    await expect(last).toBeFocused();
    await expect(last).not.toHaveAttribute("title", lastId ?? "");
  } finally {
    await closeApp(app);
  }
});
