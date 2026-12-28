// Library inspector variants: the same four states and one search video for
// the shipped Library (`current`, no hash) and each `#__variant=` direction.
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";

import { _electron as electron, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { unixProviderPath } from "../../../../../apps/desktop/tests/offline-codex-environment";
import { closeAuditApp, test, trackApp } from "../../harness";
import { buildLibrary } from "./fixture";

declare global {
  interface Window {
    __variantLoading?: () => Promise<void>;
  }
}

const repo = resolve(import.meta.dirname, "../../../../..");
const desktop = resolve(repo, "apps/desktop");
const out = resolve(process.env.UX_OUT ?? "/tmp/ux-variants", "raw");
const fixtures = resolve(tmpdir(), "gac-variants-library-fixtures");

const sizes: [number, number][] = [
  [1440, 900],
  [1280, 800],
];
const variantIds = (process.env.UX_VARIANTS ?? "current,steady,anchored,sticky")
  .split(",")
  .filter(Boolean);

const SELECTED = "Bahar Festivali Fener Dizisi";
const HIDING_SEARCH = "Goblin";
const NO_RESULTS = "Zümrüt ejderha";
const TYPED = "Goblin Q";

test.beforeAll(() => {
  buildLibrary(fixtures);
});

async function hidePicker(page: Page, hidden: boolean) {
  await page.evaluate((on) => {
    let tag = document.querySelector<HTMLStyleElement>("#variant-capture");
    if (tag === null) {
      tag = document.createElement("style");
      tag.id = "variant-capture";
      document.head.append(tag);
    }
    tag.textContent = on ? ".variant-dock{display:none!important}" : "";
  }, hidden);
}

for (const [width, height] of sizes) {
  for (const variant of variantIds) {
    test(`${variant} ${width}`, async () => {
      const root = mkdtempSync(resolve(tmpdir(), "gac-variants-"));
      const videos = resolve(root, "video");
      const bin = resolve(root, "bin");
      mkdirSync(videos);
      mkdirSync(bin);
      writeFileSync(resolve(bin, "codex"), "#!/bin/sh\nexit 1\n", {
        mode: 0o755,
      });
      const folder = resolve(root, "library");
      cpSync(resolve(fixtures, "library"), folder, { recursive: true });
      const env = Object.fromEntries(
        Object.entries(process.env).flatMap(([k, v]) =>
          k !== "ELECTRON_RUN_AS_NODE" && v !== undefined ? [[k, v]] : []
        )
      );
      env.PATH = unixProviderPath(bin, env.PATH);
      env.CODEX_HOME = resolve(root, "codex-home");
      const electronPath: unknown = createRequire(
        resolve(desktop, "package.json")
      )("electron");
      if (typeof electronPath !== "string") {
        throw new TypeError("Electron binary path is unavailable");
      }
      const app = await electron.launch({
        env,
        args: [desktop, `--user-data-dir=${resolve(root, "user-data")}`],
        executablePath: electronPath,
        recordVideo: { dir: videos, size: { width, height } },
      });
      trackApp(app);
      const t0 = Date.now();
      const dir = resolve(out, String(width), variant);
      mkdirSync(dir, { recursive: true });
      const page = await app.firstWindow();
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") {
          errors.push(message.text());
        }
      });
      page.on("pageerror", (error) => {
        errors.push(String(error));
      });
      await page.context().setOffline(true);
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) => {
          BrowserWindow.getAllWindows()[0]?.setContentSize(w ?? 0, h ?? 0);
        },
        [width, height]
      );
      await expect(
        page.getByRole("button", { name: "Create project", exact: true })
      ).toBeVisible();
      if (variant !== "current") {
        await page.evaluate((id) => {
          location.hash = `__variant=${id}`;
        }, variant);
        await expect(page.locator(".variant-dock"))
          .toBeAttached({
            timeout: 1000,
          })
          .catch(() => null);
      }
      const shot = async (name: string) => {
        await page.mouse.move(0, 0);
        await page.screenshot({
          path: resolve(dir, `${name}.png`),
          animations: "disabled",
          caret: "hide",
        });
      };
      const currentCorePid = async () =>
        await app.evaluate(
          ({ app: a }) =>
            a.getAppMetrics().find((m) => m.name === "GameArtCraft Core")?.pid
        );
      const corePid = await currentCorePid();
      const segment = { start: 0, end: 0 };
      let loadingCaught = false;
      try {
        // 1. First load: the Library shell before the saved catalog arrives.
        await app.evaluate(({ dialog }, path) => {
          dialog.showOpenDialog = async () =>
            await Promise.resolve({ canceled: false, filePaths: [path] });
        }, folder);
        // The core is frozen the moment the Library mounts still loading,
        // so the catalog cannot land before the screenshot.
        let acceptingFreeze = true;
        let frozen = false;
        try {
          await page.exposeFunction("__variantLoading", async () => {
            const current = await currentCorePid();
            if (
              acceptingFreeze &&
              corePid !== undefined &&
              corePid === current &&
              !frozen
            ) {
              process.kill(corePid, "SIGSTOP");
              frozen = true;
            }
          });
          await page.evaluate(() => {
            const look = () => {
              if (
                document.querySelector('.library-workbench[data-ready="false"]')
              ) {
                observer.disconnect();
                void window.__variantLoading?.();
              }
            };
            const observer = new MutationObserver(look);
            observer.observe(document.body, {
              subtree: true,
              childList: true,
              attributes: true,
              attributeFilter: ["data-ready"],
            });
          });
          await page
            .getByRole("button", { name: /^Open project/u })
            .first()
            .click();
          await page.waitForSelector(".library-workbench", {
            state: "attached",
            timeout: 30_000,
          });
          await expect
            .poll(() => frozen, { timeout: 5000 })
            .toBe(true)
            .catch(() => null);
          await hidePicker(page, true);
          await page.waitForTimeout(300);
          await shot("1-first-load");
        } finally {
          acceptingFreeze = false;
          if (
            corePid !== undefined &&
            frozen &&
            (await currentCorePid()) === corePid
          ) {
            process.kill(corePid, "SIGCONT");
          }
        }
        loadingCaught = frozen;
        await expect(page.locator(".library-workbench")).toHaveAttribute(
          "data-ready",
          "true",
          { timeout: 30_000 }
        );
        await page.waitForTimeout(1500);
        await shot("1b-loaded");

        // 2. An Asset selected.
        await page
          .locator(".library-tile", { hasText: SELECTED })
          .first()
          .click();
        await page.waitForTimeout(1500);
        await shot("2-selected");

        // 3. A search that hides the selected Asset.
        const search = page.getByRole("textbox", { name: "Search assets" });
        await search.fill(HIDING_SEARCH);
        await page.waitForTimeout(1500);
        await shot("3-search-hides-selected");

        // 4. A search with no results.
        await search.fill(NO_RESULTS);
        await page.waitForTimeout(1500);
        await shot("4-no-results");

        // Video: type to zero results and back, starting from the selection.
        await search.fill("");
        await page
          .locator(".library-tile", { hasText: SELECTED })
          .first()
          .click();
        await hidePicker(page, false);
        await page.waitForTimeout(1200);
        segment.start = Date.now() - t0;
        await search.click();
        await search.pressSequentially(TYPED, { delay: 260 });
        await page.waitForTimeout(1400);
        for (const _ of TYPED) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Each recorded keystroke needs its own frame.
          await search.press("Backspace");
          // oxlint-disable-next-line eslint/no-await-in-loop -- Preserve the same cadence as typing.
          await page.waitForTimeout(260);
        }
        await page.waitForTimeout(1400);
        segment.end = Date.now() - t0;
        writeFileSync(
          resolve(dir, "notes.json"),
          JSON.stringify(
            { variant, width, height, segment, loadingCaught, errors },
            null,
            2
          )
        );
      } finally {
        const video = page.video();
        await closeAuditApp(app, page);
        const path = await video?.path().catch(() => null);
        if (path !== null && path !== undefined) {
          await sleep(500);
          try {
            copyFileSync(path, resolve(dir, "session.webm"));
          } catch {
            /* no video */
          }
        }
        rmSync(root, { recursive: true, force: true });
      }
    });
  }
}
