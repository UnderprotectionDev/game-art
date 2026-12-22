import { appendFileSync, chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  jobRow,
  reviewSelected,
  slotCard,
} from "../../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../../harness";
import type { Session } from "../../harness";
import { sprite } from "../fix-layout-shift/fixture";
import { measure, resize } from "./measure";
import { seedProject } from "./seed";

const imgs = process.env.VA_IMGS;
const label = process.env.UX_LABEL ?? "run";
const out = resolve(process.env.UX_OUT ?? "", label);
const only = process.env.VA_ONLY?.split(",");
const quick = process.env.VA_QUICK === "1";

// Both sides of every width/height query in the renderer, plus common sizes.
const widths = [
  760, 850, 851, 900, 901, 1000, 1001, 1059, 1060, 1100, 1101, 1120, 1121, 1150,
  1151, 1180, 1181, 1250, 1251, 1279, 1280, 1440, 1920, 2560,
];
const custom = process.env.VA_SIZES?.split(",").map(
  (size): [number, number] => {
    const [w = 0, h = 0] = size.split("x").map(Number);
    return [w, h];
  }
);
const heightFor = (w: number) => {
  if (w === 2560) {
    return 1440;
  }
  return w === 1920 ? 1080 : 760;
};
const sizes: [number, number][] =
  custom ??
  (quick
    ? [
        [760, 550],
        [1100, 760],
        [1440, 900],
        [2560, 1440],
      ]
    : [
        ...widths.map((w): [number, number] => [w, heightFor(w)]),
        [760, 550],
        [1100, 550],
        [1280, 550],
        [1280, 700],
        [1280, 820],
        [1280, 821],
        [1280, 860],
        [1280, 861],
        [1280, 900],
        [1440, 900],
        [1440, 1080],
      ]);

const pixelSizes = [32, 48, 64, 128, 32, 64];
const hdSizes = [
  [1024, 1024],
  [2048, 1536],
  [4096, 4096],
] as const;

function hdFile(index: number, width: number, height: number) {
  const name = `hd-${index}-${width}x${height}.png`;
  return imgs === undefined
    ? test.info().outputPath("fixtures", name)
    : resolve(imgs, name);
}
const prompts = [
  "Yan profilden yürüyen, sırtında yosun tutmuş taş kalkan taşıyan yaşlı bir orman muhafızı",
  "Ember forge blacksmith hammering a glowing sword, idle loop frame",
  "Kristal mağara girişi, gece, mavi parıltılı sarkıtlar ve sis",
  "Goblin archer drawing a bow, three-quarter view, readable silhouette",
  "Büyülü mantar kümesi, mor varyant, hafif parlayan sporlar",
  "Sunken temple floor tile with cracked runes, seamless",
  "Frost wraith boss portrait, phase two, shattered crown",
  "Altın sikke yığını, dönen animasyon karesi, sıcak ışık",
  "Steam golem wind-up attack pose with venting pipes",
  "Haunted lantern pickup item with green ghost flame",
  "Su değirmeni çarkı, dönüş karesi 2/8, ahşap ve yosun",
];

const title = (n: number) => (prompts[n] ?? "").split(",")[0] ?? "";

type Step = (s: Session, page: Page) => Promise<void>;

const tab = async (page: Page, name: string) => {
  await page.getByRole("tab", { name, exact: true }).click();
};
const library = async (page: Page) => {
  await tab(page, "Library");
  await page.getByRole("button", { name: /^All assets/u }).click();
  const search = page.getByRole("button", { name: "Clear search" });
  if (await search.isVisible().catch(() => false)) {
    await search.click();
  }
  const clear = page.getByRole("button", { name: "Clear filters" });
  if (await clear.isVisible().catch(() => false)) {
    await clear.click();
  }
  const hide = page.getByRole("button", { name: "Hide files" });
  if (await hide.isVisible().catch(() => false)) {
    await hide.click();
  }
};
const firstAsset = (page: Page) =>
  page
    .getByRole("region", { name: /^Approved assets/u })
    .getByRole("button", { name: "Kristal Mağara Giriş Kapısı (Gece)" })
    .first();
const escape = async (page: Page) => {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
};
const editorTool = async (page: Page, name: string) => {
  await page
    .getByRole("region", { name: "Image editor" })
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};

async function openCandidateInEditor(page: Page) {
  await tab(page, "Jobs");
  await jobRow(page, title(0)).first().click();
  await slotCard(page, 1).click();
  await reviewSelected(page);
  await page.getByRole("button", { name: "Open in Editor" }).first().click();
  await expect(
    page.getByRole("region", { name: "Image editor" })
  ).toBeVisible();
}

const surfaces: [string, Step][] = [
  [
    "library-shelves",
    async (_s, page) => {
      await library(page);
    },
  ],
  [
    "library-damaged",
    async (_s, page) => {
      await library(page);
      await page.getByRole("button", { name: "Show files" }).click();
    },
  ],
  [
    "library-list",
    async (_s, page) => {
      await library(page);
      await page.getByRole("button", { name: "List", exact: true }).click();
    },
  ],
  [
    "library-shelf-all",
    async (_s, page) => {
      await library(page);
      await page.getByRole("button", { name: "Shelves", exact: true }).click();
      await page
        .getByRole("button", { name: /^All \d+ ›$/u })
        .first()
        .click();
    },
  ],
  [
    "library-candidates",
    async (_s, page) => {
      await tab(page, "Library");
      await page.getByRole("button", { name: /^Candidates \d+$/u }).click();
    },
  ],
  [
    "library-detail",
    async (_s, page) => {
      await library(page);
      await page.getByRole("button", { name: "Shelves", exact: true }).click();
      await firstAsset(page).dblclick();
      await expect(
        page.getByRole("region", { name: "Asset detail", exact: true })
      ).toBeVisible();
    },
  ],
  [
    "library-record",
    async (_s, page) => {
      await library(page);
      await firstAsset(page).dblclick();
      const detail = page.getByRole("region", {
        name: "Asset detail",
        exact: true,
      });
      await detail.getByRole("tab", { name: "Record", exact: true }).click();
    },
  ],
  [
    "library-tags-dialog",
    async (_s, page) => {
      await library(page);
      await firstAsset(page).click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: /Edit tags/u })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Edit Asset tags" })
      ).toBeVisible();
    },
  ],
  [
    "inspect-png",
    async (s, page) => {
      await tab(page, "Library");
      await s.pickPath(hdFile(1, ...hdSizes[1]));
      await page.getByRole("button", { name: "Inspect PNG" }).click();
    },
  ],
  [
    "import-confirmation",
    async (s, page) => {
      await library(page);
      await s.pickPath(hdFile(0, ...hdSizes[0]));
      await page.getByRole("button", { name: "Import PNG" }).first().click();
      await expect(
        page.getByRole("button", { name: "Import and edit" })
      ).toBeVisible();
    },
  ],
  [
    "project-switcher",
    async (_s, page) => {
      await page.getByRole("button", { name: /Project switcher/u }).click();
    },
  ],
  [
    "generate-text",
    async (_s, page) => {
      await tab(page, "Generate");
      await page
        .getByRole("group", { name: "Start from" })
        .getByRole("button", { name: "Text only" })
        .click();
      await page
        .getByRole("textbox", { name: "Prompt", exact: true })
        .fill(prompts.join(". "));
    },
  ],
  [
    "generate-reference",
    async (_s, page) => {
      await tab(page, "Generate");
      await page
        .getByRole("group", { name: "Start from" })
        .getByRole("button", { name: "From reference" })
        .click();
    },
  ],
  [
    "generate-ai-edit",
    async (_s, page) => {
      await tab(page, "Generate");
      await page
        .getByRole("group", { name: "Start from" })
        .getByRole("button", { name: "AI edit" })
        .click();
    },
  ],
  [
    "generate-hd",
    async (_s, page) => {
      await tab(page, "Generate");
      await page
        .getByRole("group", { name: "Start from" })
        .getByRole("button", { name: "Text only" })
        .click();
      await page.getByRole("button", { name: "HD", exact: true }).click();
    },
  ],
  [
    "generate-whats-sent",
    async (_s, page) => {
      await tab(page, "Generate");
      await page.getByRole("button", { name: "Capability details" }).click();
    },
  ],
  [
    "jobs-overview",
    async (_s, page) => {
      await tab(page, "Jobs");
      const overview = page.getByRole("button", { name: "Jobs overview" });
      if (await overview.isVisible()) {
        await overview.click();
      }
    },
  ],
  [
    "job-detail",
    async (_s, page) => {
      await tab(page, "Jobs");
      await jobRow(page, title(1)).first().click();
      await slotCard(page, 2).click();
    },
  ],
  [
    "review-single",
    async (_s, page) => {
      await tab(page, "Jobs");
      await jobRow(page, title(2)).first().click();
      await slotCard(page, 1).click();
      await reviewSelected(page);
    },
  ],
  [
    "review-compare",
    async (_s, page) => {
      await tab(page, "Jobs");
      await jobRow(page, title(3)).first().click();
      await slotCard(page, 1).click();
      await reviewSelected(page);
      await page.getByRole("button", { name: "Compare", exact: true }).click();
    },
  ],
  ...(
    [
      "Inspect",
      "Grid",
      "Scale",
      "Cutout",
      "Alpha",
      "Palette",
      "Eraser",
    ] as const
  ).map((tool): [string, Step] => [
    `editor-${tool.toLowerCase()}`,
    async (_s, page) => {
      await openCandidateInEditor(page);
      await editorTool(page, tool);
    },
  ]),
  [
    "editor-variant",
    async (_s, page) => {
      await library(page);
      await firstAsset(page).click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Edit locally" })
        .click();
      await editorTool(page, "Variant");
    },
  ],
  [
    "editor-approval",
    async (_s, page) => {
      await openCandidateInEditor(page);
      await editorTool(page, "Grid");
      const editor = page.getByRole("region", { name: "Image editor" });
      await editor
        .locator(".editor-tool-mount:not([hidden]) .editor-inspector")
        .getByRole("button", { name: "Apply grid" })
        .click();
      await expect(
        editor.getByRole("button", { name: /^Approve C-/u }).first()
      ).toBeEnabled({ timeout: 20_000 });
      await page
        .getByRole("region", { name: "Image editor" })
        .getByRole("button", { name: /^Approve C-/u })
        .first()
        .click();
      const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
      await expect(dialog).toBeVisible();
      await dialog
        .getByLabel("Asset name")
        .fill("Orman Muhafızı — Kalkanlı Şövalye, Sonbahar Varyantı");
    },
  ],
  [
    "editor-hd-size",
    async (_s, page) => {
      await library(page);
      await page
        .getByRole("textbox", { name: "Filter library" })
        .fill("Büyülü Mantar");
      await page
        .getByRole("button", { name: "Büyülü Mantar Kümesi — Mor Varyant" })
        .first()
        .click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Edit locally" })
        .click();
      await expect(
        page.getByRole("region", { name: "Image editor" })
      ).toBeVisible();
      await editorTool(page, "HD size");
    },
  ],
  [
    "export-prepare",
    async (_s, page) => {
      await library(page);
      await firstAsset(page).click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
        .click();
      await expect(
        page.getByRole("region", { name: "PNG export" })
      ).toBeVisible();
    },
  ],
  [
    "export-receipt",
    async (s, page) => {
      await library(page);
      await firstAsset(page).click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
        .click();
      const region = page.getByRole("region", { name: "PNG export" });
      await s.saveTo(resolve(s.root, "Kristal Mağara Giriş Kapısı (Gece).png"));
      await region
        .getByRole("button", { name: "Export PNG", exact: true })
        .click();
      await expect(
        region.getByRole("heading", { name: "Decoded from disk" })
      ).toBeVisible();
    },
  ],
  [
    "export-failed",
    async (s, page) => {
      await library(page);
      await page
        .getByRole("region", { name: /^Approved assets/u })
        .getByRole("button", { name: "Village Well With Bucket" })
        .first()
        .click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
        .click();
      const region = page.getByRole("region", { name: "PNG export" });
      const locked = resolve(s.root, "locked");
      mkdirSync(locked, { recursive: true });
      chmodSync(locked, 0o500);
      await s.saveTo(resolve(locked, "village-well.png"));
      await region
        .getByRole("button", { name: "Export PNG", exact: true })
        .click();
      await page.waitForTimeout(1500);
    },
  ],
  [
    "art-palettes",
    async (_s, page) => {
      await tab(page, "Art Direction");
      await page
        .getByRole("button", { name: /^Kış Gecesi — Soğuk Tonlar/u })
        .click();
    },
  ],
  [
    "art-new-palette",
    async (_s, page) => {
      await tab(page, "Art Direction");
      await page
        .getByRole("complementary", { name: "Art Direction records" })
        .getByRole("button", { name: "New palette", exact: true })
        .click();
    },
  ],
  [
    "art-style-profile",
    async (_s, page) => {
      await tab(page, "Art Direction");
      await page
        .getByRole("complementary", { name: "Art Direction records" })
        .getByRole("button", { name: /profile/u })
        .first()
        .click();
      const create = page.getByRole("button", { name: "Create profile" });
      if (await create.isVisible()) {
        await create.click();
      }
    },
  ],
  [
    "ai-connection",
    async (_s, page) => {
      await page
        .getByRole("button", { name: "AI Connection", exact: true })
        .click();
    },
  ],
];

const reopen = new Set([
  "generate-whats-sent",
  "project-switcher",
  "library-tags-dialog",
  "ai-connection",
]);

async function sweep(s: Session, name: string, step: Step) {
  const { app, page } = s;
  const dir = resolve(out, "shots", name);
  mkdirSync(dir, { recursive: true });
  const log = resolve(out, "measure.jsonl");
  await resize(app, page, 1440, 900);
  try {
    await step(s, page);
  } catch (error) {
    appendFileSync(
      log,
      `${JSON.stringify({ surface: name, error: String(error).slice(0, 400) })}\n`
    );
    await page.screenshot({ path: resolve(dir, "open-failed.png") });
    writeFileSync(
      resolve(dir, "open-failed.yml"),
      await page.locator("body").ariaSnapshot()
    );
    return;
  }
  await page.waitForTimeout(400);
  await page.mouse.move(0, 0);
  for (const [w, h] of sizes) {
    if (reopen.has(name)) {
      // Popovers and dialogs are opened at the size a person would use.
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await escape(page);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await escape(page);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await resize(app, page, w, h);
      page.setDefaultTimeout(4000);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await step(s, page).catch(() => null);
      page.setDefaultTimeout(30_000);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await page.waitForTimeout(300);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await page.mouse.move(0, 0);
    } else {
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await resize(app, page, w, h);
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    const m = await measure(page);
    appendFileSync(log, `${JSON.stringify({ surface: name, ...m })}\n`);
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await page.screenshot({
      path: resolve(dir, `${w}x${h}.png`),
      animations: "disabled",
      caret: "hide",
    });
  }
}

async function resetView(page: Page) {
  await escape(page);
  await escape(page);
  const crumb = page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("button", { name: "Library" });
  if (await crumb.isVisible().catch(() => false)) {
    await crumb.click();
  }
  const importCancel = page
    .getByRole("region", { name: "Import PNG" })
    .getByRole("button", { name: "Cancel", exact: true });
  if (await importCancel.isVisible().catch(() => false)) {
    await importCancel.click();
  }
  const back = page
    .getByRole("navigation", { name: "Editor location" })
    .getByRole("button")
    .first();
  if (await back.isVisible().catch(() => false)) {
    await back.click();
    const discard = page.getByRole("button", { name: /Discard|Leave/u });
    if (
      await discard
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await discard.first().click();
    }
  }
}

test("viewport sweep", async () => {
  const fixtureDir = imgs ?? test.info().outputPath("fixtures");
  const pixel = pixelSizes.map((size, index) =>
    resolve(fixtureDir, `px-${index}-${size}.png`)
  );
  const hd = hdSizes.map(([width, height], index) =>
    hdFile(index, width, height)
  );
  if (imgs === undefined) {
    mkdirSync(fixtureDir, { recursive: true });
    for (const [index, size] of pixelSizes.entries()) {
      writeFileSync(pixel[index] ?? "", sprite(size, size, index + 11));
    }
    for (const [index, [width, height]] of hdSizes.entries()) {
      writeFileSync(hd[index] ?? "", sprite(width, height, index + 31));
    }
  }
  const s = await launchApp({ codex: "fake", fakeImage: pixel[2] });
  try {
    mkdirSync(out, { recursive: true });
    const { page, app } = s;
    seedProject(s.projectFolder, { pixelImages: pixel, hdImages: hd });

    const want = (name: string) =>
      only === undefined || only.some((o) => name.startsWith(o));
    // Start screen and create project form, before any project is open.
    if (want("start")) {
      await sweep(s, "start", async () => {
        await Promise.resolve();
      });
    }
    if (want("create-project")) {
      await sweep(s, "create-project", async (_s, p) => {
        await p
          .getByRole("button", { name: "Create project", exact: true })
          .click();
        await p
          .getByRole("textbox", { name: "Project name" })
          .fill("Ormancı Platformer — Sonbahar Güncellemesi Sanat Seti");
      });
    }
    await escape(page);
    await resize(app, page, 1440, 900);
    const cancel = page.getByRole("button", { name: "Cancel", exact: true });
    if (await cancel.isVisible().catch(() => false)) {
      await cancel.click();
    }

    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: /^Open project…$/u }).first()
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();

    const needJobs = surfaces.some(
      ([name]) => want(name) && /^(?:jobs|job|review|editor-(?!hd))/u.test(name)
    );
    if (needJobs) {
      await tab(page, "Generate");
      const jobs = Number(process.env.VA_JOBS ?? 11);
      for (const prompt of prompts.slice(0, jobs)) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page
          .getByRole("textbox", { name: "Prompt", exact: true })
          .fill(prompt);
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.getByLabel("Candidate count (1–4)").fill("4");
        const submit = page.getByRole("button", {
          name: "Generate 4 candidates",
        });
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await expect(submit).toBeEnabled({ timeout: 20_000 });
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await submit.click();
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.waitForTimeout(300);
      }
      await tab(page, "Jobs");
      await expect(
        jobRow(page, title(0)).locator(".jobs-rail-status")
      ).toHaveText("4/4 done", { timeout: 120_000 });
      await expect(
        jobRow(page, title(jobs - 1)).locator(".jobs-rail-status")
      ).toHaveText("4/4 done", { timeout: 240_000 });
    }

    for (const [name, step] of surfaces) {
      if (!want(name)) {
        continue;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await resetView(page);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await sweep(s, name, step);
    }
  } finally {
    await s.close();
  }
});
