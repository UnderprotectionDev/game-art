import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";

import {
  inSequence,
  jobRow,
  reviewSelected,
  slotCard,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../harness";

// Guards the viewport-audit fixes: at the smallest window (760 × 550), just
// past the old 900px title-bar breakpoint and on a wide desktop, each checked
// element stays inside its box and clear of its neighbours.
const repo = resolve(import.meta.dirname, "../../../..");
const pngs = [
  "crates/core/tests/fixtures/export-inspection/64.png",
  "crates/core/tests/fixtures/pixel-grid-soft.png",
  "apps/desktop/tests/fixtures/editor/red-potion.png",
  "apps/desktop/tests/fixtures/editor/forest-guardian-hd.png",
].map((path) => resolve(repo, path));
const names = [
  "Kristal Mağara Giriş Kapısı (Gece)",
  "Orman Muhafızı — Kalkanlı Şövalye",
  "Ember Forge Blacksmith Idle Frame 03",
  "Büyülü Mantar Kümesi — Mor Varyant",
  "Frost Wraith Boss Phase Two Portrait",
  "Altın Sikke Yığını Animasyon Karesi",
];
const tags = ["Envanter İkonları", "Karakterler", "Environment"];
const sizes: (readonly [number, number])[] = [
  [760, 550],
  [901, 760],
  [2560, 1440],
];
const prompts = [
  "Haunted lantern pickup item with green ghost flame and a long readable title",
  "Steam golem wind-up attack pose with venting pipes and brass plating",
];

type Check = readonly [child: string, box: string, avoid?: string[]];

/** Approved Assets with long names and tags, written the way approval does. */
function seed(folder: string) {
  writeFileSync(
    resolve(folder, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer — Sonbahar Güncellemesi Sanat Seti",
    })
  );
  mkdirSync(resolve(folder, "asset-tags"), { recursive: true });
  for (const [index, name] of names.entries()) {
    const image = pngs[index % pngs.length] ?? "";
    const bytes = readFileSync(image);
    const sha = createHash("sha256").update(bytes).digest("hex");
    const dir = `assets/asset-${index}`;
    const assetId = randomUUID();
    const size = {
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
    mkdirSync(resolve(folder, dir), { recursive: true });
    copyFileSync(image, resolve(folder, dir, "revision.png"));
    writeFileSync(
      resolve(folder, dir, "revision.generation.json"),
      JSON.stringify({
        schemaVersion: 1,
        resultId: randomUUID(),
        sourceId: randomUUID(),
        sourcePath: `${dir}/revision.png`,
        sourceSha256: sha,
        assetId,
        revisionId: randomUUID(),
        assetName: name,
        linkedSources: [],
        lineage: [],
        imagePath: `${dir}/revision.png`,
        ...size,
        hasAlpha: true,
        sha256: sha,
        targetSize: size,
        kind: "import",
      })
    );
    writeFileSync(
      resolve(folder, "asset-tags", `${assetId}.json`),
      JSON.stringify({ schemaVersion: 1, assetId, tags })
    );
  }
}

async function resize(
  app: ElectronApplication,
  page: Page,
  [width, height]: readonly [number, number]
) {
  const window = await app.browserWindow(page);
  await window.evaluate(
    (native: BrowserWindow, size) => {
      native.setContentSize(size.width, size.height);
    },
    { width, height }
  );
  await expect
    .poll(async () => await page.evaluate(() => [innerWidth, innerHeight]))
    .toEqual([width, height]);
  // Layout for the new size is read after fonts settle.
  await page.evaluate(async () => await document.fonts.ready);
}

/** Each match of a check's child must sit inside its box and clear of `avoid`. */
async function problemsAt(page: Page, checks: Check[]) {
  return await page.evaluate((list) => {
    const found: string[] = [];
    for (const [child, box, avoid = []] of list) {
      let visible = 0;
      for (const el of document.querySelectorAll(child)) {
        const r = el.getBoundingClientRect();
        if (
          r.width === 0 ||
          r.height === 0 ||
          !el.checkVisibility({ visibilityProperty: true })
        ) {
          continue;
        }
        visible += 1;
        const outer = el.closest(box);
        if (outer === null) {
          found.push(`${child} has no ${box} container`);
          continue;
        }
        const o = outer.getBoundingClientRect();
        if (
          r.left < o.left - 1 ||
          r.top < o.top - 1 ||
          r.right > o.right + 1 ||
          r.bottom > o.bottom + 1
        ) {
          found.push(`${child} leaves ${box}`);
        }
        for (const other of avoid.flatMap((s) => [
          ...document.querySelectorAll(s),
        ])) {
          const a = other.getBoundingClientRect();
          const w = Math.min(r.right, a.right) - Math.max(r.left, a.left);
          const h = Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top);
          if (w > 1 && h > 1 && !el.contains(other) && !other.contains(el)) {
            found.push(`${child} overlaps ${other.className}`);
          }
        }
      }
      if (visible === 0) {
        found.push(`${child} has no visible matches`);
      }
    }
    return found;
  }, checks);
}

async function sweep(app: ElectronApplication, page: Page, checks: Check[]) {
  const found: string[] = [];
  await inSequence(sizes, async (size) => {
    await resize(app, page, size);
    const problems = await problemsAt(page, checks);
    found.push(...problems.map((problem) => `${size.join("x")}: ${problem}`));
  });
  return found;
}

test("surfaces fit from the minimum window to a wide desktop", async () => {
  test.setTimeout(240_000);
  const s = await launchApp({ codex: "fake", fakeImage: pngs[0] });
  try {
    const { app, page } = s;
    seed(s.projectFolder);
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await inSequence(prompts, async (prompt) => {
      await page
        .getByRole("textbox", { name: "Prompt", exact: true })
        .fill(prompt);
      await page.getByLabel("Candidate count (1–4)").fill("4");
      await activate(
        page.getByRole("button", { name: "Generate 4 candidates" })
      );
    });
    // Title bar with a job pill: the tabs never slide under the project name.
    // Composer options stay inside the 300px panel.
    const problems = await sweep(app, page, [
      [
        ".workbench-navigation [data-slot='tabs-list']",
        ".workbench-titlebar",
        [".project-switcher", ".workbench-activity"],
      ],
      ['.composer-segments[aria-label="Target Size"] button', ".composer-row"],
    ]);

    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const title: Check = [
      ".library-toolbar h1",
      ".library-toolbar",
      [".library-filter"],
    ];
    problems.push(...(await sweep(app, page, [title])));
    await page.getByRole("button", { name: "List", exact: true }).click();
    problems.push(
      ...(await sweep(app, page, [
        title,
        [".library-sidebar", ".library-workbench", [".library-gallery"]],
      ]))
    );
    await page.getByRole("button", { name: "Shelves", exact: true }).click();

    await page
      .getByRole("textbox", { name: "Filter library" })
      .fill("Kristal Mağara");
    await page
      .getByRole("button", { name: names[0] ?? "" })
      .first()
      .dblclick();
    problems.push(
      ...(await sweep(app, page, [
        [".library-detail-title .library-tag-chip", ".library-detail-heading"],
        [".library-detail-title h1", ".library-detail-heading"],
      ]))
    );
    await page.getByRole("button", { name: "Export PNG…" }).first().click();
    await expect(
      page.getByRole("region", { name: "PNG export" })
    ).toBeVisible();
    problems.push(
      ...(await sweep(app, page, [
        [".export-view-controls", ".export-preview"],
      ]))
    );

    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Ready to review" })
    ).toContainText("8", {
      timeout: 60_000,
    });
    problems.push(
      ...(await sweep(app, page, [
        [".jobs-ready-image", ".jobs-ready-card"],
        [".jobs-ready-title", ".jobs-ready-card"],
      ]))
    );

    await jobRow(page, "Haunted lantern").first().click();
    await slotCard(page, 1).click();
    await reviewSelected(page);
    problems.push(
      ...(await sweep(app, page, [
        [".jobs-grid-frame", ".jobs-stage"],
        [".jobs-stage-chip", ".jobs-stage", [".jobs-stage-zoom"]],
      ]))
    );

    await page.getByRole("button", { name: "Open in Editor" }).first().click();
    await expect(
      page.getByRole("region", { name: "Image editor" })
    ).toBeVisible();
    problems.push(
      ...(await sweep(app, page, [
        [".editor-dock", ".editor-stage", [".editor-side"]],
        [".editor-zoom", ".editor-viewbar"],
      ]))
    );
    await resize(app, page, [760, 550]);
    await s.capture("editor-760x550");
    s.note(`Viewport problems: ${JSON.stringify(problems)}`);
    expect(problems).toEqual([]);
  } finally {
    // The last fake turn can still be settling once all eight PNGs are ready.
    // Accept the regular quit prompt if the session has an active turn.
    await Promise.all([
      s.close(),
      s.page
        .getByRole("button", { name: "Stop jobs and quit", exact: true })
        .click({ timeout: 10_000 })
        .catch(() => null),
    ]);
  }
});
