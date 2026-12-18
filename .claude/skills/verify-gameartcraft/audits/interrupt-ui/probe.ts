import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { _electron as electron, expect, test } from "@playwright/test";
import type { CDPSession, ElectronApplication, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";

import { fakeCodexProvider } from "../../../../../apps/desktop/tests/fake-codex";

const repo = resolve(import.meta.dirname, "../../../../..");
const desktop = resolve(repo, "apps/desktop");
const fakeImage = resolve(
  repo,
  "crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);

declare global {
  interface Window {
    __probe?: { on: boolean; samples: Sample[]; t0: number };
    __mark?: (m: string) => void;
  }
}

export interface Audit {
  app: ElectronApplication;
  page: Page;
  root: string;
  projectFolder: string;
  cdp: CDPSession;
  plan: (n: number, mode: string) => void;
  release: (n: number) => void;
  pickPath: (path: string) => Promise<void>;
  close: () => Promise<void>;
}

/** Same isolation as harness.launchApp (fake Codex, temp home), plus video. */
export async function launchAudit(): Promise<Audit> {
  const root = mkdtempSync(resolve(tmpdir(), "gac-interrupt-"));
  const projectFolder = resolve(root, "project");
  const bin = resolve(root, "bin");
  const home = resolve(root, "codex-home");
  mkdirSync(projectFolder);
  mkdirSync(bin);
  mkdirSync(home);
  writeFileSync(resolve(bin, "codex"), fakeCodexProvider(home, fakeImage), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.CODEX_HOME = home;
  env.GAC_BACKGROUND_TEST = "1";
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
    recordVideo: {
      dir: test.info().outputPath("video"),
      size: { width: 1280, height: 800 },
    },
  });
  const page = await app.firstWindow();
  await expect(
    page.getByRole("button", { name: "Create project", exact: true })
  ).toBeVisible();
  const window = await app.browserWindow(page);
  await window.evaluate((w: BrowserWindow) => {
    w.setContentSize(1280, 800);
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  return {
    app,
    page,
    root,
    projectFolder,
    cdp,
    plan: (n, mode) => {
      writeFileSync(resolve(home, `plan-${n}`), mode);
    },
    release: (n) => {
      writeFileSync(resolve(home, `release-${n}`), "yes");
    },
    pickPath: async (path) => {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [filePath] });
      }, path);
    },
    close: async () => {
      // Active jobs make the app ask before quitting; answer it.
      const closing = app.close().catch(() => null);
      const confirm = page
        .getByRole("alertdialog", { name: "Quit GameArtCraft?" })
        .getByRole("button", { name: "Stop jobs and quit" });
      await confirm.click({ timeout: 5000 }).catch(() => null);
      await closing;
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** DevTools Animations panel speed: 0.1 = ten times slower. */
export async function playbackRate(a: Audit, rate: number) {
  await a.cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
}

export interface Sample {
  t: number;
  mark?: string;
  o?: number | null;
  s?: number;
  st?: string;
  pe?: string;
}

/** Log computed opacity/scale of `selector` on every animation frame. */
export async function startProbe(page: Page, selector: string) {
  await page.evaluate((sel) => {
    const probe: { on: boolean; samples: Sample[]; t0: number } = {
      on: true,
      samples: [],
      t0: performance.now(),
    };
    window.__probe = probe;
    window.__mark = (label) => {
      probe.samples.push({ t: performance.now() - probe.t0, mark: label });
    };
    const tick = () => {
      const el = document.querySelector(sel);
      const t = performance.now() - probe.t0;
      if (el === null) {
        probe.samples.push({ t, o: null });
      } else {
        const cs = getComputedStyle(el);
        const m = /matrix\((?<x>[^,]+),/u.exec(cs.transform);
        // oxlint-disable-next-line unicorn/prefer-number-coercion -- computed scale may be "x y"; parseFloat keeps the first number
        const scale = cs.scale === "none" ? 1 : Number.parseFloat(cs.scale);
        const mx = m?.groups?.x;
        probe.samples.push({
          t,
          o: Number(cs.opacity),
          s: (mx === undefined ? 1 : Number(mx)) * scale,
          st: [
            "data-starting-style",
            "data-ending-style",
            "data-open",
            "data-closed",
          ]
            .filter((a) => el.hasAttribute(a))
            .map((a) => a.replace("data-", "").replace("-style", ""))
            .join(","),
          pe: cs.pointerEvents,
        });
      }
      if (probe.on) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }, selector);
}

export async function mark(page: Page, label: string) {
  await page.evaluate((m) => {
    const fn = window.__mark;
    if (fn === undefined) {
      throw new TypeError("probe is not running");
    }
    fn(m);
  }, label);
}

export async function stopProbe(page: Page): Promise<Sample[]> {
  return await page.evaluate(() => {
    const probe = window.__probe;
    if (probe === undefined) {
      throw new TypeError("probe is not running");
    }
    probe.on = false;
    return probe.samples;
  });
}

export interface Verdict {
  /** Opacity right before the interrupt mark. */
  at: number | null;
  /** Largest move against the requested direction after the mark. */
  wrongWay: number;
  /** Largest single-frame opacity change anywhere / median change. */
  maxStep: number;
  medianStep: number;
  jumped: boolean;
}

/**
 * A jump: after `markLabel`, opacity moves the wrong way (up when closing,
 * down when opening) by more than 0.1, i.e. the animation restarted from its
 * first keyframe instead of turning around where it was.
 */
export function judge(
  samples: Sample[],
  markLabel: string,
  direction: "closing" | "opening"
): Verdict {
  const index = samples.findIndex((s) => s.mark === markLabel);
  const before = samples.slice(0, index).findLast((s) => s.mark === undefined);
  const at = before?.o ?? null;
  const after = samples
    .slice(index + 1)
    .flatMap((s) =>
      s.mark === undefined && typeof s.o === "number" ? [s.o] : []
    )
    .slice(0, 20);
  let wrongWay = 0;
  if (at !== null) {
    for (const o of after) {
      wrongWay = Math.max(wrongWay, direction === "closing" ? o - at : at - o);
    }
  }
  const values = samples
    .filter((s) => s.mark === undefined)
    .map((s) => (typeof s.o === "number" ? s.o : 0));
  const steps = values.slice(1).map((v, i) => Math.abs(v - (values[i] ?? 0)));
  const moving = steps.filter((d) => d > 0.001).toSorted((a, b) => a - b);
  return {
    at,
    wrongWay: Number(wrongWay.toFixed(3)),
    maxStep: Number(Math.max(0, ...steps).toFixed(3)),
    medianStep: Number((moving[Math.floor(moving.length / 2)] ?? 0).toFixed(3)),
    jumped: wrongWay > 0.1,
  };
}

/** Keep the frame log and a one-line result next to the video. */
export function record(
  name: string,
  samples: Sample[],
  result: Record<string, unknown>
) {
  writeFileSync(
    test.info().outputPath(`${name}.frames.json`),
    JSON.stringify(samples, null, 1)
  );
  appendFileSync(
    test.info().outputPath("results.jsonl"),
    `${JSON.stringify({ name, ...result })}\n`
  );
}
