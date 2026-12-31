import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { _electron as electron, expect } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";

import {
  closeApp,
  test,
  trackApp,
} from "../../../apps/desktop/tests/close-app";
import { fakeCodexProvider } from "../../../apps/desktop/tests/fake-codex";
import { offlineCodexEnvironment } from "../../../apps/desktop/tests/offline-codex-environment";

export { test, trackApp } from "../../../apps/desktop/tests/close-app";

const repo = resolve(import.meta.dirname, "../../..");
const desktop = resolve(repo, "apps/desktop");
const packagedBinary = resolve(
  desktop,
  process.platform === "win32"
    ? "dist/win-unpacked/GameArtCraft.exe"
    : "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
);

export interface LaunchOptions {
  /**
   * `offline` (default): a Codex CLI that always fails, so AI is unavailable.
   * `fake`: the e2e fake app-server; steer each generation with `plan()`.
   * Neither touches the user's real Codex account.
   */
  codex?: "offline" | "fake";
  /** Default PNG the fake returns when a request has no `plan()` image. */
  fakeImage?: string;
  /**
   * Scratch root to launch on instead of a new one: prepared app data, or the
   * root an earlier session kept. The app's data folder is `user-data` in it.
   */
  root?: string;
}

/** The native window that `app.browserWindow(page)` hands to `evaluate`. */
export type AppWindow = BrowserWindow;

export interface Session {
  app: ElectronApplication;
  page: Page;
  /** Scratch root for this run. Removed by `close()` unless it is kept. */
  root: string;
  /** Empty folder the journey can pick as a project location. */
  projectFolder: string;
  /** Next native open dialog returns `path`. */
  pickPath: (path: string) => Promise<void>;
  /** Next native save dialog returns `path`; a replace prompt answers `button`. */
  saveTo: (path: string, button?: number) => Promise<void>;
  /**
   * Save dialogs behave like the macOS panel: each opens in the folder of an
   * absolute `defaultPath`, otherwise in `lastUsedFolder`, and the user presses
   * Save on the proposed name. Earlier `picks` are files the user navigated
   * to instead, one per dialog. Message boxes are acknowledged.
   */
  saveFromDefault: (lastUsedFolder: string, picks?: string[]) => Promise<void>;
  /**
   * Native message boxes press these button indexes, in order. An unexpected
   * extra message fails. `dialogLog()` returns the messages shown.
   */
  answerMessages: (buttons: number[]) => Promise<void>;
  /** Folder each save dialog opened in and every message box text, in order. */
  dialogLog: () => Promise<{ opened: string[]; messages: string[] }>;
  /**
   * Screenshot of the whole window, kept as evidence. The pointer first moves
   * out of the way; `keepPointer` leaves it where it is, such as mid-drag.
   */
  capture: (
    label: string,
    options?: { keepPointer?: boolean; scale?: "css" | "device" }
  ) => Promise<string>;
  /** One line in `notes.md`, next to the screenshots. */
  note: (line: string) => void;
  /**
   * Fake Codex only: request `n` (1-based, in send order) ends with `mode`
   * (`ok`, `fail`, `missing`, `cutoff`, `hold`, `pending`, `quota`,
   * `image-limit`, `unknown`)
   * and returns `png`. `release(n)` ends a `hold` or `pending` request.
   */
  plan: (n: number, mode: string, png?: string) => void;
  release: (n: number) => void;
  /** Quits the app. `keepRoot` leaves the scratch root for the next launch. */
  close: (options?: { keepRoot?: boolean }) => Promise<void>;
}

/** Focus and press Enter, the way the app's keyboard path is exercised. */
export async function activate(button: Locator) {
  await expect(button).toBeEnabled();
  await button.focus();
  await button.press("Enter");
}

/**
 * Imports the image as it is. A PNG that is an enlarged sprite would start at
 * the sprite's own size and need Grid before approval.
 */
export async function importAtSourceSize(page: Page) {
  await page
    .getByRole("group", { name: "Sprite size" })
    .getByRole("button", { name: "Source size" })
    .click();
  await activate(page.getByRole("button", { name: "Import and edit" }));
}

const defaultFakeImage = resolve(
  repo,
  "crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);

export const scratchRoot = () => mkdtempSync(resolve(tmpdir(), "gac-verify-"));

export async function launchApp(options: LaunchOptions = {}): Promise<Session> {
  const codex = options.codex ?? "offline";
  const root = options.root ?? scratchRoot();
  const projectFolder = resolve(root, "project");
  const bin = resolve(root, "bin");
  const home = resolve(root, "codex-home");
  for (const folder of [projectFolder, bin, home]) {
    mkdirSync(folder, { recursive: true });
  }
  const env = offlineCodexEnvironment(bin);
  if (codex === "fake") {
    const windows = process.platform === "win32";
    const script = resolve(bin, windows ? "codex.mjs" : "codex");
    writeFileSync(
      script,
      fakeCodexProvider(home, options.fakeImage ?? defaultFakeImage),
      { mode: 0o755 }
    );
    if (windows) {
      // Windows finds only codex.exe, so the fake replaces the offline probe.
      const compile = () => {
        execFileSync(
          "bun",
          [
            "build",
            "--compile",
            script,
            "--outfile",
            resolve(bin, "codex.exe"),
          ],
          { windowsHide: true, timeout: 30_000 }
        );
      };
      try {
        compile();
      } catch (error) {
        // Side by side, bun now and then can't size the file it just made.
        if (!String(error).includes("ftruncate")) {
          throw error;
        }
        compile();
      }
    }
  }
  env.CODEX_HOME = home;
  const userData = `--user-data-dir=${resolve(root, "user-data")}`;

  // Pixel comparisons need sRGB values, not those of the display in use.
  const switches =
    process.env.GAC_SRGB_CAPTURE === "1"
      ? [
          userData,
          "--force-color-profile=srgb",
          // A hidden window on Windows loses GPU canvases in a capture.
          "--disable-accelerated-2d-canvas",
        ]
      : [userData];

  const electronPath: unknown = createRequire(resolve(desktop, "package.json"))(
    "electron"
  );
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const app = await electron.launch(
    process.env.GAC_VERIFY_PACKAGED === "1" ||
      process.env.PACKAGED_SMOKE === "1"
      ? { env, args: switches, executablePath: packagedBinary }
      : { env, args: [desktop, ...switches], executablePath: electronPath }
  );
  trackApp(app);
  const page = await app.firstWindow();
  if (codex === "offline") {
    await page.context().setOffline(true);
  }

  // Ready means the start screen is usable, not only that a window exists.
  await expect(
    page.getByRole("button", { name: "Create project", exact: true })
  ).toBeVisible();
  if (process.env.GAC_BACKGROUND_TEST === "1") {
    const window = await app.browserWindow(page);
    const hidden = await window.evaluate(
      (native: BrowserWindow) => !native.isVisible() && !native.isFocused()
    );
    expect(hidden, "background test mode must keep the window hidden").toBe(
      true
    );
  }

  const notes = test.info().outputPath("notes.md");
  let step = 0;
  return {
    app,
    page,
    root,
    projectFolder,
    pickPath: async (path) => {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [filePath] });
      }, path);
    },
    saveTo: async (path, button = 1) => {
      await app.evaluate(
        ({ dialog }, { filePath, response }) => {
          dialog.showSaveDialog = async () =>
            await Promise.resolve({ canceled: false, filePath });
          dialog.showMessageBox = async () =>
            await Promise.resolve({ response, checkboxChecked: false });
        },
        { filePath: path, response: button }
      );
    },
    saveFromDefault: async (lastUsedFolder, picks = []) => {
      await app.evaluate(
        ({ dialog }, { last, queue }) => {
          const path = process.getBuiltinModule("node:path");
          const fs = process.getBuiltinModule("node:fs");
          const opened: string[] = [];
          const messages: string[] = [];
          Reflect.set(globalThis, "gacDialogLog", { opened, messages });
          const pending = [...queue];
          // The options object is the last argument, after an optional window.
          // oxlint-disable-next-line unicorn/consistent-function-scoping -- app.evaluate serializes this callback, so it cannot reach module scope.
          const text = (args: unknown[], key: string) => {
            const settings = args.at(-1);
            const value: unknown =
              typeof settings === "object" && settings !== null
                ? Reflect.get(settings, key)
                : undefined;
            return typeof value === "string" ? value : "";
          };
          const save = async (...args: unknown[]) => {
            const proposed = text(args, "defaultPath") || "untitled.png";
            const folder =
              path.isAbsolute(proposed) && fs.existsSync(path.dirname(proposed))
                ? path.dirname(proposed)
                : last;
            opened.push(folder);
            const filePath =
              pending.shift() ?? path.join(folder, path.basename(proposed));
            return await Promise.resolve({ canceled: false, filePath });
          };
          const message = async (...args: unknown[]) => {
            messages.push(`${text(args, "message")} ${text(args, "detail")}`);
            return await Promise.resolve({
              response: 0,
              checkboxChecked: false,
            });
          };
          dialog.showSaveDialog = save;
          dialog.showMessageBox = message;
        },
        { last: lastUsedFolder, queue: picks }
      );
    },
    answerMessages: async (buttons) => {
      await app.evaluate(({ dialog }, pending) => {
        const messages: string[] = [];
        Reflect.set(globalThis, "gacDialogLog", { opened: [], messages });
        dialog.showMessageBox = async (...args: unknown[]) => {
          const settings = args.at(-1);
          messages.push(
            typeof settings === "object" && settings !== null
              ? String(Reflect.get(settings, "message"))
              : ""
          );
          const response = pending.shift();
          if (response === undefined) {
            throw new Error(`Unexpected message box: ${messages.at(-1)}`);
          }
          return await Promise.resolve({ response, checkboxChecked: false });
        };
      }, buttons);
    },
    dialogLog: async () =>
      await app.evaluate(() => {
        const log: unknown = Reflect.get(globalThis, "gacDialogLog");
        const list = (key: string) => {
          const value: unknown =
            typeof log === "object" && log !== null
              ? Reflect.get(log, key)
              : undefined;
          return Array.isArray(value) ? value.map(String) : [];
        };
        return { opened: list("opened"), messages: list("messages") };
      }),
    capture: async (label, { keepPointer = false, scale } = {}) => {
      step += 1;
      const path = test
        .info()
        .outputPath(`${String(step).padStart(2, "0")}-${label}.png`);
      if (!keepPointer) {
        await page.mouse.move(0, 0);
      }
      if (
        process.platform === "win32" &&
        process.env.GAC_BACKGROUND_TEST === "1"
      ) {
        // Playwright can wait indefinitely for a hidden Windows compositor.
        const window = await app.browserWindow(page);
        const png = await window.evaluate(async (native: BrowserWindow) => {
          const image = await native.webContents.capturePage(undefined, {
            stayHidden: true,
          });
          return image.toPNG().toString("base64");
        });
        expect(png.length).toBeGreaterThan(0);
        writeFileSync(path, Buffer.from(png, "base64"));
      } else {
        await page.screenshot({
          path,
          animations: "disabled",
          caret: "hide",
          scale,
        });
      }
      return path;
    },
    note: (line) => {
      appendFileSync(notes, `- ${line}\n`);
    },
    plan: (n, mode, png) => {
      writeFileSync(resolve(home, `plan-${n}`), mode);
      if (png !== undefined) {
        writeFileSync(resolve(home, `png-${n}`), png);
      }
    },
    release: (n) => {
      writeFileSync(resolve(home, `release-${n}`), "yes");
    },
    close: async ({ keepRoot = false } = {}) => {
      try {
        await closeApp(app);
      } finally {
        if (!keepRoot) {
          rmSync(root, { recursive: true, force: true });
        }
      }
    },
  };
}

/** Close the disposable audit session, including an active job or draft. */
export async function closeAuditApp(app: ElectronApplication, page: Page) {
  const closing = closeApp(app);
  const confirm = page
    .getByRole("alertdialog", { name: "Quit GameArtCraft?" })
    .getByRole("button", {
      name: /^(?:Stop jobs and quit|Discard and quit)$/u,
    });
  try {
    await confirm.click({ timeout: 9000 });
  } catch (error) {
    if (!page.isClosed() && (await confirm.isVisible().catch(() => false))) {
      expect.soft(String(error), "Audit quit confirmation failed").toBe("");
    }
  }
  await closing;
}

/**
 * Takes rights on a folder away, as on a read-only or removed disk. chmod
 * cannot do that on Windows, where `denied` names the icacls rights instead.
 * Returns the way back.
 */
export function denyFolder(
  folder: string,
  { mode, denied }: { mode: number; denied: string }
) {
  if (process.platform !== "win32") {
    const before = statSync(folder).mode;
    chmodSync(folder, mode);
    return () => {
      chmodSync(folder, before);
    };
  }
  const everyone = "*S-1-1-0";
  const icacls = (...change: string[]) => {
    execFileSync("icacls.exe", [folder, ...change], { windowsHide: true });
  };
  icacls("/deny", `${everyone}:${denied}`);
  return () => {
    icacls("/remove:d", everyone);
  };
}

export async function resize(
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
  if (process.platform === "win32") {
    // Native frame rounding can add a CSS pixel on scaled displays.
    await page.setViewportSize({ width, height });
  }
  await expect
    .poll(async () => await page.evaluate(() => [innerWidth, innerHeight]))
    .toEqual([width, height]);
  // Layout for the new size is read after fonts settle.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const frame = Promise.withResolvers<number>();
    requestAnimationFrame(() => {
      requestAnimationFrame(frame.resolve);
    });
    await frame.promise;
  });
}
