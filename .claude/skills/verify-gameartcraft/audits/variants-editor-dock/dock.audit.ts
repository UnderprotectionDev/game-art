import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

import { inSequence } from "../../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../../harness";
import { hdName, seedProject, spriteName } from "./seed";

// Captures the Image Editor tool dock in every variant (`#__variant=<id>`)
// at small and wide windows, and checks names and keyboard reach.

const imgs =
  process.env.VD_IMGS ?? "/private/tmp/claude-501/variants-dock/imgs";
const out = resolve(process.env.UX_OUT ?? "");
const sprite = `${imgs}/px-3-128.png`;
const hdImage = `${imgs}/hd-0-1024x1024.png`;
const variants = ["current", "compact", "dock-row", "scroller"] as const;
const sizes: [number, number][] = [
  [760, 550],
  [901, 760],
  [1000, 760],
  [1001, 760],
  [1440, 900],
];
const log = resolve(out, "measure.jsonl");

async function settle(page: Page) {
  await page.evaluate(async () => {
    const { promise, resolve: painted } = Promise.withResolvers<null>();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        painted(null);
      });
    });
    await promise;
  });
  await page.waitForTimeout(250);
}

async function resize(
  app: ElectronApplication,
  page: Page,
  width: number,
  height: number
) {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height }
  );
  await expect
    .poll(async () => await page.evaluate(() => `${innerWidth}x${innerHeight}`))
    .toBe(`${width}x${height}`);
  await settle(page);
}

async function setVariant(page: Page, id: string, hide = true) {
  await page.evaluate(
    ([variant, hidden]) => {
      location.hash = `__variant=${variant}${hidden ? "&__hide" : ""}`;
    },
    [id, hide] as const
  );
  await settle(page);
  // A user who picked a tool sees it; a scrolled dock keeps it in view.
  await page.evaluate(() => {
    document
      .querySelector(
        ".editor-tool-mount:not([hidden]) .editor-dock [aria-pressed='true']"
      )
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  await settle(page);
}

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const toolbar = (page: Page) =>
  editor(page).getByRole("toolbar", { name: "Editor tools" });

async function measure(page: Page) {
  return await page.evaluate(() => {
    const dock = document.querySelector(
      ".editor-tool-mount:not([hidden]) .editor-dock"
    );
    const canvas = document.querySelector(
      ".editor-tool-mount:not([hidden]) .editor-canvas"
    );
    const side = document.querySelector(
      ".editor-tool-mount:not([hidden]) .editor-side"
    );
    if (dock === null || canvas === null || side === null) {
      return null;
    }
    const d = dock.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    const s = side.getBoundingClientRect();
    const tiles = [...dock.querySelectorAll(".editor-tile")].map((tile) =>
      tile.getBoundingClientRect()
    );
    const rows = new Set(tiles.map((tile) => Math.round(tile.top))).size;
    const hidden = tiles.filter(
      (tile) => tile.left < d.left - 0.5 || tile.right > d.right + 0.5
    ).length;
    const coversCanvas =
      d.left < c.right && d.right > c.left
        ? Math.max(0, Math.min(d.bottom, c.bottom) - Math.max(d.top, c.top))
        : 0;
    const coversSide =
      d.left < s.right && d.right > s.left
        ? Math.max(0, Math.min(d.bottom, s.bottom) - Math.max(d.top, s.top))
        : 0;
    return {
      dock: { w: Math.round(d.width), h: Math.round(d.height) },
      canvas: { w: Math.round(c.width), h: Math.round(c.height) },
      side: { h: Math.round(s.height) },
      tile: {
        w: Math.round(tiles[0]?.width ?? 0),
        h: Math.round(tiles[0]?.height ?? 0),
      },
      rows,
      tilesOutOfView: hidden,
      coversCanvasPx: Math.round(coversCanvas),
      coversSidePx: Math.round(coversSide),
      inWindow: d.right <= innerWidth && d.bottom <= innerHeight && d.left >= 0,
    };
  });
}

/** Arrow through the dock; every focused tile must be visible and on top. */
async function keyboardPass(page: Page) {
  const buttons = toolbar(page).getByRole("button");
  const count = await buttons.count();
  await buttons.first().focus();
  const variantBefore = await page.evaluate(
    () =>
      document.querySelector<HTMLElement>(
        ".editor-tool-mount:not([hidden]) .editor-dock"
      )?.dataset.variant ?? "current"
  );
  const misses: string[] = [];
  await inSequence(
    Array.from({ length: count }, (_, index) => index),
    async (index) => {
      if (index > 0) {
        await page.keyboard.press("ArrowRight");
      }
      await page.waitForTimeout(120);
      const seen = await page.evaluate(() => {
        const active = document.activeElement;
        const dock = document.querySelector(
          ".editor-tool-mount:not([hidden]) .editor-dock"
        );
        if (active === null || dock === null || !dock.contains(active)) {
          return { name: active?.textContent ?? "", ok: false, why: "focus" };
        }
        const r = active.getBoundingClientRect();
        const d = dock.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        const inside = r.left >= d.left - 1 && r.right <= d.right + 1;
        return {
          name: active.textContent ?? "",
          ok: inside && top !== null && active.contains(top),
          why: `inside=${inside} top=${top?.className ?? "none"} r=${Math.round(r.left)}-${Math.round(r.right)} d=${Math.round(d.left)}-${Math.round(d.right)}`,
        };
      });
      if (!seen.ok) {
        misses.push(`${seen.name}: ${seen.why}`);
      }
    }
  );
  const variantAfter = await page.evaluate(
    () =>
      document.querySelector<HTMLElement>(
        ".editor-tool-mount:not([hidden]) .editor-dock"
      )?.dataset.variant ?? "current"
  );
  return { count, misses, pickerUntouched: variantBefore === variantAfter };
}

async function openAsset(page: Page, name: string) {
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: /^All assets/u }).click();
  await page.getByRole("textbox", { name: "Filter library" }).fill(name);
  await page.getByRole("button", { name }).first().click();
  await page
    .getByRole("complementary", { name: "Selected result" })
    .getByRole("button", { name: "Edit locally" })
    .click();
  await expect(editor(page)).toBeVisible();
  await expect(toolbar(page)).toBeVisible();
  // The editor opens read-only; leave it the way a person starts editing.
  await editor(page).getByRole("button", { name: "Edit locally" }).click();
  await expect(
    toolbar(page).getByRole("button", { name: "Eraser", exact: true })
  ).toBeEnabled();
}

async function capture(
  app: ElectronApplication,
  page: Page,
  scene: string,
  names: Map<string, string>
) {
  await inSequence(sizes, async ([w, h]) => {
    await resize(app, page, w, h);
    await inSequence(variants, async (variant) => {
      await setVariant(page, variant);
      const dir = resolve(out, "shots", scene, variant);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({
        path: resolve(dir, `${w}x${h}.png`),
        animations: "allow",
        caret: "hide",
      });
      const m = await measure(page);
      const snapshot = await toolbar(page).ariaSnapshot();
      const key = scene;
      const sameNames = !names.has(key) || names.get(key) === snapshot;
      if (!names.has(key)) {
        names.set(key, snapshot);
      }
      appendFileSync(
        log,
        `${JSON.stringify({ scene, variant, size: `${w}x${h}`, sameNames, ...m })}\n`
      );
    });
  });
  await setVariant(page, "current");
}

test("editor dock variants", async () => {
  mkdirSync(out, { recursive: true });
  writeFileSync(log, "");
  const s = await launchApp({ codex: "fake", fakeImage: sprite });
  const { page, app } = s;
  try {
    seedProject(s.projectFolder, sprite, hdImage);
    await resize(app, page, 1440, 900);
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: /^Open project…$/u }).first()
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();

    const names = new Map<string, string>();
    await openAsset(page, spriteName);
    await capture(app, page, "pixel-inspect", names);
    await inSequence(["Grid", "Eraser"], async (tool) => {
      await toolbar(page)
        .getByRole("button", { name: tool, exact: true })
        .click();
      await capture(app, page, `pixel-${tool.toLowerCase()}`, names);
      await toolbar(page)
        .getByRole("button", { name: "Inspect", exact: true })
        .click();
    });

    // Keyboard reach and the picker itself, at the smallest window.
    await resize(app, page, 760, 550);
    const keyboard: Record<string, unknown> = {};
    await inSequence(variants, async (variant) => {
      await setVariant(page, variant);
      keyboard[variant] = await keyboardPass(page);
    });
    appendFileSync(log, `${JSON.stringify({ keyboard })}\n`);
    await inSequence(
      [
        [760, 550],
        [1440, 900],
      ],
      async ([w, h]) => {
        await resize(app, page, w, h);
        await setVariant(page, "compact", false);
        mkdirSync(resolve(out, "picker"), { recursive: true });
        await page.screenshot({
          path: resolve(out, "picker", `${w}x${h}.png`),
        });
      }
    );
    await setVariant(page, "current");

    await page
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button")
      .first()
      .click();
    await resize(app, page, 1440, 900);
    await openAsset(page, hdName);
    await capture(app, page, "hd-inspect", names);
  } finally {
    await page
      .evaluate(() => {
        history.replaceState(null, "", location.pathname + location.search);
        dispatchEvent(new HashChangeEvent("hashchange"));
      })
      .catch(() => null);
    await s.close();
  }
});
