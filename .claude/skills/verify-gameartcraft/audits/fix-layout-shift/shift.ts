// Layout-shift recorder for the compiled Electron app.
// Slow condition: CDP CPU throttling, a stalled core worker (SIGSTOP) around
// IPC-heavy actions, realistic data, held fake Codex jobs. Video via Playwright.
import {
  copyFileSync,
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
import type { ElectronApplication, Page } from "@playwright/test";

import { fakeCodexProvider } from "../../../../../apps/desktop/tests/fake-codex";
import { unixProviderPath } from "../../../../../apps/desktop/tests/offline-codex-environment";
import { closeAuditApp, test, trackApp } from "../../harness";

const repo = resolve(import.meta.dirname, "../../../../..");
const desktop = resolve(repo, "apps/desktop");
const out = resolve(
  process.env.UX_OUT ?? "/tmp/ux",
  process.env.UX_LABEL ?? "run"
);
export const fixtures = resolve(
  process.env.UX_FIXTURES ?? resolve(tmpdir(), "gac-shift-fixtures")
);
const cpuRate = Number(process.env.UX_CPU ?? "4");

declare global {
  interface Window {
    __shifts: unknown[];
    __step: string;
    __lastInput: number;
    __shiftObserver?: boolean;
  }
}

/** Installed before (init script) and right after launch (buffered entries). */
function observer() {
  if (window.__shiftObserver === true) {
    return;
  }
  window.__shiftObserver = true;
  window.__shifts = [];
  window.__step = "load";
  window.__lastInput = -1;
  for (const type of ["pointerdown", "keydown"]) {
    addEventListener(
      type,
      () => {
        window.__lastInput = performance.now();
      },
      true
    );
  }
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- observer() is serialized into the page, so helpers must stay inside it
  const part = (el: Element | null) => {
    if (!el) {
      return "";
    }
    let s = el.tagName.toLowerCase();
    if (el.id) {
      s += `#${el.id}`;
    }
    const cls = [...el.classList].slice(0, 3);
    if (cls.length) {
      s += `.${cls.join(".")}`;
    }
    const t =
      el instanceof HTMLElement || el instanceof SVGElement
        ? el.dataset.testid
        : undefined;
    if (t !== undefined && t !== "") {
      s += `[data-testid=${t}]`;
    }
    return s;
  };
  const path = (node: Node | null) => {
    const el = node instanceof Element ? node : (node?.parentElement ?? null);
    return [
      el?.parentElement?.parentElement ?? null,
      el?.parentElement ?? null,
      el,
    ]
      .map(part)
      .filter(Boolean)
      .join(" > ");
  };
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- observer() is serialized into the page, so helpers must stay inside it
  const flash = (r: DOMRectReadOnly) => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;outline:3px solid red;pointer-events:none;z-index:2147483647;transition:opacity 1s`;
    document.documentElement.append(d);
    setTimeout(() => {
      d.style.opacity = "0";
    }, 50);
    setTimeout(() => {
      d.remove();
    }, 1100);
  };
  interface Src {
    node: Node | null;
    previousRect: DOMRectReadOnly;
    currentRect: DOMRectReadOnly;
  }
  interface Entry extends PerformanceEntry {
    value: number;
    hadRecentInput: boolean;
    sources: Src[];
  }
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- observer() is serialized into the page, so helpers must stay inside it
  const isShift = (e: PerformanceEntry): e is Entry =>
    e.entryType === "layout-shift";
  new PerformanceObserver((list) => {
    for (const e of list.getEntries().filter(isShift)) {
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- observer() is serialized into the page, so helpers must stay inside it
      const r = (x: DOMRectReadOnly) => [
        Math.round(x.x),
        Math.round(x.y),
        Math.round(x.width),
        Math.round(x.height),
      ];
      window.__shifts.push({
        t: Math.round(e.startTime),
        step: window.__step,
        value: Number(e.value.toFixed(5)),
        afterInput:
          e.hadRecentInput ||
          (window.__lastInput >= 0 && e.startTime - window.__lastInput < 500),
        sources: e.sources.map((s) => ({
          node: path(s.node),
          interactive: !!(
            s.node instanceof Element ? s.node : s.node?.parentElement
          )?.closest(
            "a, button, input, select, textarea, [role=button], [role=tab], [role=radio], [role=menuitem]"
          ),
          from: r(s.previousRect),
          to: r(s.currentRect),
        })),
      });
      for (const s of e.sources) {
        flash(s.currentRect);
      }
    }
  }).observe({ type: "layout-shift", buffered: true });
  // Step label for the video; fixed, so it never shifts anything.
  const label = document.createElement("div");
  label.id = "__shift-step";
  label.style.cssText =
    "position:fixed;left:240px;bottom:4px;width:220px;height:16px;overflow:hidden;padding:0 6px;font:11px monospace;color:#fff;background:#c00a;pointer-events:none;z-index:2147483647";
  document.documentElement.append(label);
  setInterval(() => {
    label.textContent = window.__step;
  }, 100);
}

export interface Shift {
  app: ElectronApplication;
  page: Page;
  root: string;
  projectFolder: string;
  home: string;
  /** Mark the current step; shifts are attributed to it. */
  step: (name: string) => Promise<void>;
  /** Wait for the UI to settle (shifts after the action land here). */
  settle: (ms?: number) => Promise<void>;
  /** Freeze the core worker for `ms`, so IPC responses arrive late. */
  stall: (ms: number) => void;
  pickPath: (path: string) => Promise<void>;
  saveTo: (path: string) => Promise<void>;
  plan: (n: number, mode: string, png?: string) => void;
  release: (n: number) => void;
  size: (w: number, h: number) => Promise<void>;
  finish: () => Promise<void>;
}

export async function launch(
  name: string,
  width: number,
  height: number,
  opts: { codex?: "fake" | "offline"; fakeImage?: string } = {}
): Promise<Shift> {
  const codex = opts.codex ?? "offline";
  const root = mkdtempSync(resolve(tmpdir(), "gac-shift-"));
  const projectFolder = resolve(root, "project");
  const bin = resolve(root, "bin");
  const home = resolve(root, "codex-home");
  const videos = resolve(root, "video");
  for (const d of [projectFolder, bin, home, videos]) {
    mkdirSync(d);
  }
  writeFileSync(
    resolve(bin, "codex"),
    codex === "fake"
      ? fakeCodexProvider(
          home,
          opts.fakeImage ?? resolve(fixtures, "sprite-1024.png")
        )
      : "#!/bin/sh\nexit 1\n",
    { mode: 0o755 }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([k, v]) =>
      k !== "ELECTRON_RUN_AS_NODE" && v !== undefined ? [[k, v]] : []
    )
  );
  env.PATH = unixProviderPath(bin, env.PATH);
  env.CODEX_HOME = home;
  const electronPath: unknown = createRequire(resolve(desktop, "package.json"))(
    "electron"
  );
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
  const page = await app.firstWindow();
  await page.addInitScript(observer);
  await page.evaluate(observer);
  if (codex === "offline") {
    await page.context().setOffline(true);
  }
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(w, h);
    },
    [width, height]
  );
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
  await expect(
    page.getByRole("button", { name: "Create project", exact: true })
  ).toBeVisible();

  const label = `${name}-${width}`;
  const settle = async (ms = 2500) => {
    await page.waitForTimeout(ms);
  };
  const workerPid = async () =>
    await app.evaluate(
      ({ app: a }) =>
        a.getAppMetrics().find((m) => m.name === "GameArtCraft Core")?.pid
    );
  let finishing = false;
  let pid: number | undefined;
  const resume = async (stalled: number) => {
    if (pid !== stalled || (await workerPid().catch(() => null)) !== stalled) {
      return;
    }
    pid = undefined;
    try {
      process.kill(stalled, "SIGCONT");
    } catch {
      // The worker has exited.
    }
  };
  return {
    app,
    page,
    root,
    projectFolder,
    home,
    step: async (s) => {
      await page.evaluate((v) => (window.__step = v), s);
    },
    settle,
    stall: (ms) => {
      void (async () => {
        const current = await workerPid().catch(() => null);
        if (finishing || current === null || current === undefined) {
          return;
        }
        pid = current;
        const p = current;
        try {
          process.kill(p, "SIGSTOP");
        } catch {
          return;
        }
        setTimeout(() => {
          void resume(p);
        }, ms);
      })();
    },
    pickPath: async (path) => {
      await app.evaluate(({ dialog }, p) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [p] });
      }, path);
    },
    saveTo: async (path) => {
      await app.evaluate(({ dialog }, p) => {
        dialog.showSaveDialog = async () =>
          await Promise.resolve({ canceled: false, filePath: p });
        dialog.showMessageBox = async () =>
          await Promise.resolve({ response: 1, checkboxChecked: false });
      }, path);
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
    size: async (w, h) => {
      await app.evaluate(
        ({ BrowserWindow }, [a, b]) => {
          BrowserWindow.getAllWindows()[0]?.setContentSize(a, b);
        },
        [w, h]
      );
      await page.waitForTimeout(300);
    },
    finish: async () => {
      finishing = true;
      const video = page.video();
      try {
        mkdirSync(out, { recursive: true });
        const shifts = await page
          .evaluate(() => window.__shifts)
          .catch(() => []);
        writeFileSync(
          resolve(out, `${label}.json`),
          JSON.stringify({ label, width, height, shifts }, null, 1)
        );
        test.info().annotations.push({
          type: "shifts",
          description: String(shifts.length),
        });
      } finally {
        if (pid !== undefined) {
          await resume(pid);
        }
        await closeAuditApp(app, page);
      }
      if (video) {
        const path = await video.path().catch(() => null);
        if (path !== null) {
          await sleep(500);
          try {
            copyFileSync(path, resolve(out, `${label}.webm`));
          } catch {
            /* no video */
          }
        }
      }
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** Run a step; a failure is recorded, not fatal, so later flows still run. */
export async function run(x: Shift, name: string, fn: () => Promise<void>) {
  await x.step(name);
  try {
    await fn();
  } catch (error) {
    await x.step(`${name}:FAILED`);
    mkdirSync(out, { recursive: true });
    writeFileSync(
      resolve(out, `failed-${name}-${Date.now()}.txt`),
      String(error).slice(0, 2000)
    );
  }
}
