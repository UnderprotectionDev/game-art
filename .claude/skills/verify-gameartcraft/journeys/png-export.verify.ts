import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve, toNamespacedPath } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  denyFolder,
  importAtSourceSize,
  launchApp,
  test,
} from "../harness";
import type { Session } from "../harness";

const repo = resolve(import.meta.dirname, "../../../..");
const sword = resolve(
  repo,
  "crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);

/** Width and height from a PNG's IHDR chunk, or null if it is not a PNG. */
function pngSize(bytes: Buffer) {
  const signature = "89504e470d0a1a0a";
  if (bytes.subarray(0, 8).toString("hex") !== signature) {
    return null;
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function closeProject(page: Page) {
  await activate(page.getByRole("button", { name: "Project switcher" }));
  await activate(page.getByRole("menuitem", { name: "Close Project" }));
  await expect(
    page.getByRole("heading", { name: "Game Art Craft" })
  ).toBeVisible();
}

test("a user creates a project, imports a PNG, approves it and exports a 32 × 32 PNG", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const source = resolve(s.root, "knight-source.png");
    const output = resolve(s.root, "knight-32.png");
    copyFileSync(sword, source);

    // Project
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(
      page.getByRole("tab", { name: "Library", exact: true })
    ).toBeVisible();
    await s.capture("project-created");

    // Palette (the grid step needs one to lock colours)
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await page
      .getByRole("complementary", { name: "Art Direction records" })
      .getByRole("button", { name: "New palette", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Palette name" })
      .fill("Knight palette");
    await page.getByRole("textbox", { name: "Hex" }).fill("#132B5B #FFD447");
    await page.getByRole("button", { name: "Save palette" }).press("Enter");
    await expect(page.getByText("Saved to project")).toBeVisible();
    const palettes = readdirSync(resolve(s.projectFolder, "palettes"));
    expect(palettes).toHaveLength(1);
    const paletteId = palettes[0]?.replace(/\.json$/u, "") ?? "";
    s.note(`palette file written: palettes/${palettes[0]}`);
    await s.capture("palette-saved");

    // Import into the editor at 32 × 32
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const workspace = page.getByRole("region", { name: "Image editor" });
    await expect(workspace).toBeVisible();
    const panel = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    await panel.getByLabel("Grid palette").selectOption(paletteId);
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(
      workspace
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage")
    ).toContainText(/Grid 32×32 (?:· .*)?· saved/u);
    await s.capture("grid-applied");

    // Approve
    await activate(workspace.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Knight 32");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );

    // Export from the Library
    await activate(
      workspace
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: "Knight 32" }).press("Space");
    const revision = page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("article", { name: /^Revision /u });
    const receipts = page.getByRole("region", { name: "PNG export" });
    const notifications = page.getByRole("region", { name: /^Notifications/u });
    await s.capture("inspector-before-export");

    await activate(revision.getByRole("button", { name: "Review export" }));
    await expect(
      receipts.getByRole("heading", { name: "Will verify written PNG" })
    ).toBeVisible();
    await expect(receipts.getByRole("table")).toHaveCount(0);
    await expect(
      receipts.getByText(/^Grid 32×32 from \d+×\d+ source$/u)
    ).toBeVisible();
    await s.capture("review-before-export");
    await activate(
      receipts.getByRole("button", { name: "Library", exact: true })
    );

    expect(existsSync(output)).toBe(false);
    await s.saveTo(output);
    const exportPng = revision.getByRole("button", { name: "Export PNG…" });
    await activate(exportPng);
    const exported = notifications.getByText(/^Exported E-/u);
    await expect(exported).toBeVisible();
    await expect(
      notifications.getByText("knight-32.png · 32 × 32 px · verified")
    ).toBeVisible();
    await expect(receipts).toBeHidden();
    await expect(exportPng).toBeFocused();
    expect(pngSize(readFileSync(output))).toEqual({ width: 32, height: 32 });
    s.note("Export PNG… → Save wrote a 32 × 32 PNG without another action");
    await s.capture("quick-export-notification");
    const firstExport = (await exported.textContent()) ?? "";
    await s.app.evaluate(({ shell }) => {
      shell.showItemInFolder = (path) => {
        process.env.GAC_TEST_REVEALED = path;
      };
    });
    await activate(
      notifications.getByRole("button", {
        name: /^Show in (?:Finder|File Explorer)$/u,
      })
    );
    await expect
      .poll(
        async () => await s.app.evaluate(() => process.env.GAC_TEST_REVEALED)
      )
      .toContain("knight-32.png");
    await activate(notifications.getByRole("button", { name: "View receipt" }));
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(receipts.getByText("32 × 32 px · decoded")).toBeVisible();
    await s.capture("exported");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.capture("export-after-tab-return");
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    const topSearch = page.getByRole("textbox", {
      name: "Search assets",
      exact: true,
    });
    await topSearch.fill("Knight 32");
    await topSearch.press("Enter");
    await expect(receipts).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Knight 32", exact: true })
    ).toBeVisible();
    await s.capture("search-results-from-export");

    const writtenAt = statSync(output).mtimeMs;
    await page.getByRole("button", { name: "Knight 32", exact: true }).click();
    await s.capture("inspector-after-export");
    await activate(
      revision.getByRole("button", { name: "Export again to knight-32.png" })
    );
    await expect(exported).toBeVisible();
    await expect(exported).not.toHaveText(firstExport);
    expect(statSync(output).mtimeMs).toBeGreaterThan(writtenAt);
    expect(pngSize(readFileSync(output))).toEqual({ width: 32, height: 32 });
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await activate(notifications.getByRole("button", { name: "View receipt" }));
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await activate(
      receipts.getByRole("button", { name: "Library", exact: true })
    );

    await page.getByRole("button", { name: "Knight 32" }).press("Enter");
    const summary = page.getByRole("complementary", {
      name: "Result inspector",
    });
    await expect(
      summary.getByRole("button", { name: "Export again to knight-32.png" })
    ).toBeEnabled();
    await expect(
      summary.getByRole("button", { name: "Review export" })
    ).toBeEnabled();
    await s.capture("detail-export-summary");
    await activate(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("button", { name: "Library", exact: true })
    );

    const locked = resolve(s.root, "locked");
    mkdirSync(locked);
    denyFolder(locked, { mode: 0o500, denied: "(WD)" });
    const refused = resolve(locked, "knight-32.png");
    await s.saveTo(refused);
    await activate(exportPng);
    await expect(
      receipts.getByRole("heading", { name: "Export failed" })
    ).toBeVisible();
    await expect(
      receipts.getByText(
        "Choose a writable folder when the Save dialog reopens."
      )
    ).toBeVisible();
    expect(existsSync(refused)).toBe(false);
    await s.capture("export-failed");
    const renamed = "knight-32-guard-tower-night-watch-final-delivery.png";
    await s.saveTo(resolve(s.root, renamed));
    await activate(receipts.getByRole("button", { name: "Retry export" }));
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await activate(
      receipts.getByRole("button", { name: "Library", exact: true })
    );
    await expect(
      revision.getByRole("button", { name: `Export again to ${renamed}` })
    ).toHaveAttribute("title", new RegExp(`[\\\\/]${renamed}$`, "u"));
    await s.capture("inspector-long-file-name");
    await activate(
      page.getByRole("button", { name: "Inspect PNG", exact: true })
    );
    await s.pickPath(output);
    await activate(page.getByRole("button", { name: "Open exported PNG" }));
    await expect(
      page.getByText("Decoded Size: 32 × 32 px", { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/Verified delivery · E-/u)).toBeVisible();
    await s.capture("known-path-receipt");

    await page.getByRole("button", { name: /^All assets/u }).click();
    const knight = page.getByRole("button", { name: /^Knight 32/u }).first();
    await knight.click();
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Edit locally", exact: true })
    );
    await workspace
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    await panel
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "64", exact: true })
      .click();
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(
      workspace
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage")
    ).toContainText(/Grid 64×64 (?:· .*)?· saved/u);
    await activate(workspace.getByRole("button", { name: /^Keep C-/u }));
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await activate(
      correction.getByRole("button", { name: "Approve new Revision" })
    );
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
    await activate(
      correction.getByRole("button", { name: "Close", exact: true }).last()
    );
    await workspace
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await s.capture("after-correction-return");
    if (await detail.isVisible()) {
      await activate(detail.getByRole("button", { name: /^R2 · active/u }));
    } else {
      await page.getByRole("button", { name: /^All assets/u }).click();
      await knight.dblclick();
    }
    await activate(
      detail.getByRole("button", { name: "Compare last exported" })
    );
    const zoom = detail.getByLabel("Preview zoom");
    const cards = detail.locator(".library-compare-grid figure");
    await activate(zoom.getByRole("button", { name: "Fit", exact: true }));
    await s.capture("compare-fit");
    await expect(cards.nth(0).locator("small")).toHaveText(/32×32 · Fit .*×/u);
    await expect(cards.nth(1).locator("small")).toHaveText(/64×64 · Fit .*×/u);
    await activate(zoom.getByRole("button", { name: "1:1", exact: true }));
    await expect(cards.nth(0).locator("small")).toHaveText("32×32 · 1:1");
    await expect(cards.nth(1).locator("small")).toHaveText("64×64 · 1:1");
    const renderedWidths = async () =>
      await cards
        .locator("img")
        .evaluateAll((images) =>
          images.map((image) =>
            Math.round(image.getBoundingClientRect().width * devicePixelRatio)
          )
        );
    await expect.poll(renderedWidths).toEqual([32, 64]);
    await s.capture("compare-actual");
    await activate(zoom.getByRole("button", { name: "Zoom in" }));
    await expect(cards.nth(0).locator("small")).not.toContainText("1:1");
    const widths = await cards
      .locator("img")
      .evaluateAll((images) =>
        images.map((image) => image.getBoundingClientRect().width)
      );
    // Fractional display scaling can place the CSS edge between layout units.
    const dpr = await s.page.evaluate(() => window.devicePixelRatio);
    const next = Math.floor(dpr) + 1;
    expect(widths[0] * dpr).toBeCloseTo(32 * next, 0);
    expect(widths[1] * dpr).toBeCloseTo(64 * next, 0);
    await expect(cards.nth(0).locator("small")).toContainText(`${next}×`);
    await expect(cards.nth(1).locator("small")).toContainText(`${next}×`);
    await s.capture("compare-fixed-zoom");

    // Side effect: the file on disk is a real 32 × 32 PNG.
    const size = pngSize(readFileSync(output));
    expect(size).toEqual({ width: 32, height: 32 });
    // The scratch root is removed on close, so keep a copy with the evidence.
    copyFileSync(output, test.info().outputPath("knight-32.png"));
    s.note(
      `export written and decoded as a ${size?.width} × ${size?.height} PNG (copy: knight-32.png)`
    );
  } finally {
    await s.close();
  }
});

test("damaged receipts and temporarily inaccessible destinations leave other PNG exports usable", async () => {
  const s = await launchApp();
  const delivery = resolve(s.root, "delivery");
  mkdirSync(delivery, { mode: 0o700 });
  let restore: (() => void) | undefined;
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Receipt recovery");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(sword);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Recovery knight");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await page.getByRole("button", { name: "Recovery knight" }).press("Space");

    const inspector = page.getByRole("complementary", {
      name: "Selected result",
    });
    const panel = page.getByRole("region", { name: "PNG export" });
    const back = panel.getByRole("button", { name: "Library", exact: true });
    const receiptButton = inspector.getByRole("button", {
      name: "Export receipts",
    });
    const notice = panel.getByRole("status", { name: "Export receipt issues" });
    const decoded = panel.getByRole("heading", { name: "Decoded from disk" });
    const exportPng = panel.getByRole("button", {
      name: "Export PNG",
      exact: true,
    });
    await activate(inspector.getByRole("button", { name: "Review export" }));
    const original = resolve(s.root, "original.png");
    await s.saveTo(original);
    await activate(exportPng);
    await expect(decoded).toBeVisible();
    await expect(notice).toHaveCount(0);
    const records = resolve(s.projectFolder, "png-exports");
    const [damagedName] = readdirSync(records);
    expect(damagedName).toMatch(/\.json$/u);
    const damaged = resolve(records, damagedName ?? "");
    await closeProject(page);
    writeFileSync(damaged, "");

    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await page.getByRole("button", { name: "Recovery knight" }).press("Space");
    await expect(
      inspector.getByText("May be unreadable", { exact: true })
    ).toBeVisible();
    await expect(receiptButton).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
    await s.capture("library-receipt-recovery");
    await activate(receiptButton);
    await expect(notice).toContainText(`png-exports/${damagedName}`);
    await expect(notice).toContainText(
      "Unreadable export records were left unchanged."
    );
    await s.capture("damaged-receipt");

    const later = resolve(delivery, "second-delivery.png");
    await s.saveTo(later);
    await activate(exportPng);
    await expect(decoded).toBeVisible();
    await expect(notice).toContainText(`png-exports/${damagedName}`);
    expect(readFileSync(later).equals(readFileSync(original))).toBe(true);
    expect(statSync(damaged).size).toBe(0);
    await s.capture("export-after-damaged-receipt");

    const secondName = readdirSync(records).find(
      (name) => name !== damagedName
    );
    expect(secondName).toMatch(/\.json$/u);
    const second = resolve(records, secondName ?? "");
    const pending = second.replace(/\.json$/u, ".deferred");
    const canonical = realpathSync(later);
    renameSync(second, pending);
    // RD is listing the folder and, inherited, reading its files.
    restore = denyFolder(delivery, { mode: 0o000, denied: "(OI)(CI)(RD)" });
    expect(() => readdirSync(delivery)).toThrow();
    await activate(back);
    await activate(receiptButton);
    await expect(notice).toContainText(canonical);
    await expect(notice).toContainText(
      "when its destination folder is accessible again"
    );
    expect(existsSync(pending)).toBe(true);
    expect(existsSync(second)).toBe(false);
    await s.capture("destination-waiting");

    restore();
    await activate(back);
    await activate(receiptButton);
    // Windows keeps no file identity, so nothing proves that the file at the
    // destination is this delivery: its record goes on waiting.
    const identified = process.platform !== "win32";
    if (identified) {
      await expect(decoded).toBeVisible();
      await expect(notice).not.toContainText(canonical);
    } else {
      await expect(notice).toContainText(canonical);
    }
    expect(existsSync(pending)).toBe(!identified);
    expect(existsSync(second)).toBe(identified);
    expect(readFileSync(later).equals(readFileSync(original))).toBe(true);
    expect(statSync(damaged).size).toBe(0);
    await s.capture("destination-recovered");
    copyFileSync(later, test.info().outputPath("second-delivery.png"));
    s.note(`Unreadable receipt stayed empty: png-exports/${damagedName}`);
    s.note(
      `Second delivery stayed intact and its receipt ${identified ? "was restored" : "kept waiting"}: png-exports/${secondName}`
    );
    await closeProject(page);
  } finally {
    restore?.();
    await s.close();
  }
});

test("files left by an interrupted export and import are gone after reopening, and similar user files stay", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page.getByRole("textbox", { name: "Project name" }).fill("Leftovers");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(sword);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Leftover knight");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    const manifest = readFileSync(
      resolve(s.projectFolder, "gameartcraft.json"),
      "utf-8"
    );
    const projectId = /"id": "(?<id>[^"]+)"/u.exec(manifest)?.groups?.id;
    await closeProject(page);

    // The states a killed import and a killed export leave behind.
    const delivery = resolve(realpathSync(s.root), "delivery");
    mkdirSync(delivery);
    const png = readFileSync(sword);
    const stage = resolve(s.projectFolder, `.gameartcraft-${randomUUID()}.tmp`);
    mkdirSync(stage);
    writeFileSync(resolve(stage, "source.png"), png.subarray(0, 40));
    const revision = readdirSync(resolve(s.projectFolder, "assets")).find(
      (name) => name.startsWith("revision-")
    );
    const exportId = randomUUID();
    const records = resolve(s.projectFolder, "png-exports");
    mkdirSync(records);
    const trace = resolve(records, `${exportId}.staging`);
    writeFileSync(
      trace,
      JSON.stringify({
        schemaVersion: 1,
        projectId,
        exportId,
        // The core writes the canonical path, on Windows with its prefix.
        destinationFolder: toNamespacedPath(delivery),
        revisionImagePath: `assets/${revision}/result.png`,
      })
    );
    const approved = readFileSync(
      resolve(s.projectFolder, "assets", revision ?? "", "result.png")
    );
    const temp = resolve(delivery, `.gac-export-${exportId}.tmp`);
    writeFileSync(temp, approved.subarray(0, 60));
    const userFiles = [
      resolve(s.projectFolder, ".gameartcraft-notes.tmp"),
      resolve(delivery, `.gac-export-${randomUUID()}.tmp`),
    ];
    for (const file of userFiles) {
      writeFileSync(file, png);
    }

    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(page.getByRole("button", { name: /^All assets/u }));
    expect(existsSync(stage)).toBe(false);
    await page.getByRole("button", { name: "Leftover knight" }).press("Space");
    await expect.poll(() => existsSync(temp)).toBe(false);
    await expect.poll(() => existsSync(trace)).toBe(false);
    for (const file of userFiles) {
      expect(readFileSync(file).equals(png)).toBe(true);
    }
    await s.capture("reopened-without-leftovers");
    s.note(
      "Staging folder removed at open; export temp and trace removed when the Asset was selected."
    );
    s.note("Similarly named user files kept byte for byte.");
    await closeProject(page);
  } finally {
    await s.close();
  }
});

function partialKnight(s: Session) {
  const archive = process.env.GAC_VERIFY_ALPHA_PNG;
  if (archive !== undefined && archive !== "") {
    s.note("Archived 32 × 32 Forest Knight R2");
    return { source: archive, partial: 496 };
  }
  const input = resolve(
    repo,
    "crates/core/tests/fixtures/approved-knight/assets/knight/revision.png"
  );
  const png = PNG.sync.read(readFileSync(input));
  // Exercise both ends of the partial-alpha range without changing the silhouette.
  let visible = 0;
  for (let i = 3; i < png.data.length; i += 4) {
    if (png.data[i] !== 0) {
      png.data[i] = 1 + (visible % 254);
      visible += 1;
    }
  }
  expect(visible).toBe(499);
  const source = resolve(s.root, "partial-knight.png");
  writeFileSync(source, PNG.sync.write(png));
  s.note("Local approved-knight fixture with alpha levels 1 through 254");
  return { source, partial: visible };
}

test("a knight with no fully opaque pixels retains every alpha value at approval and export", async () => {
  const s = await launchApp();
  try {
    const { source, partial } = partialKnight(s);
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Knight alpha");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await editor
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Alpha", exact: true })
      .click();
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const unapplied = page.getByRole("dialog", {
      name: "This preview isn’t applied yet",
    });
    await expect(unapplied).toContainText("alpha cutoff");
    await activate(
      unapplied.getByRole("button", { name: /^Keep C-.* without it$/u })
    );
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(
      approval.getByText(/^No fully opaque pixels/u).first()
    ).toBeVisible();
    await s.capture("partial-alpha-in-approval");
    await approval.getByLabel("Asset name").fill("Forest Knight alpha");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library", exact: true })
    );
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await page
      .getByRole("button", { name: "Forest Knight alpha" })
      .press("Space");
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
    );
    const panel = page.getByRole("region", { name: "PNG export" });
    const output = resolve(s.root, "knight-alpha.png");
    await s.saveTo(output);
    await activate(
      panel.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      panel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(
      panel.getByText(`${partial} partial-alpha pixels`, { exact: true })
    ).toBeVisible();
    await expect(
      panel.getByText(
        "No fully opaque pixels. Compare the image on light and dark backgrounds.",
        { exact: true }
      )
    ).toBeVisible();
    await s.capture("partial-alpha-in-decoded-export");
    const alphas = async (path: string) =>
      await page.evaluate(async (encoded) => {
        const image = new Image();
        image.src = `data:image/png;base64,${encoded}`;
        await image.decode();
        const canvas = new OffscreenCanvas(
          image.naturalWidth,
          image.naturalHeight
        );
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Missing canvas context for alpha readback");
        }
        context.drawImage(image, 0, 0);
        return [
          ...context.getImageData(0, 0, canvas.width, canvas.height).data,
        ].filter((_, i) => i % 4 === 3);
      }, readFileSync(path).toString("base64"));
    expect(await alphas(output)).toEqual(await alphas(source));
    copyFileSync(output, test.info().outputPath("knight-alpha.png"));
  } finally {
    await s.close();
  }
});

test("a user whose Save dialog defaults to the project folder still writes a verified PNG", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const source = resolve(s.root, "knight-source.png");
    const desktop = resolve(s.root, "Desktop");
    mkdirSync(desktop);
    copyFileSync(sword, source);
    // Keep Desktop inside the scratch root so the run never writes to the
    // user's real Desktop.
    await s.app.evaluate(({ app }, folder) => {
      app.setPath("desktop", folder);
    }, desktop);

    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Default folder");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Knight default");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library", exact: true })
    );
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await page.getByRole("button", { name: "Knight default" }).press("Space");
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
    );
    const panel = page.getByRole("region", { name: "PNG export" });

    // The project folder is the panel's last-used folder. The user first
    // navigates into the project on purpose, then accepts the reopened panel.
    const insideProject = resolve(s.projectFolder, "knight-default.png");
    await s.saveFromDefault(s.projectFolder, [insideProject]);
    await activate(
      panel.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      panel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await s.capture("exported-outside-project");

    const log = await s.dialogLog();
    s.note(`save dialogs opened in: ${log.opened.join(" | ")}`);
    s.note(`messages: ${log.messages.join(" | ")}`);
    expect(log.opened).toHaveLength(2);
    for (const folder of log.opened) {
      expect(folder.startsWith(s.projectFolder)).toBe(false);
    }
    expect(log.messages).toHaveLength(1);
    expect(log.messages[0]).toContain("“project” is the project folder.");
    expect(existsSync(insideProject)).toBe(false);
    const written = readdirSync(desktop).filter((name) =>
      name.endsWith(".png")
    );
    expect(written).toHaveLength(1);
    const output = resolve(desktop, written[0] ?? "");
    expect(pngSize(readFileSync(output))).not.toBeNull();
    copyFileSync(output, test.info().outputPath("knight-default.png"));
    s.note(`PNG written outside the project: Desktop/${written[0]}`);
  } finally {
    await s.close();
  }
});
