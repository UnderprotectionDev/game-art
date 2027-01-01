import { createHash } from "node:crypto";
import { cpSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import {
  activate,
  denyFolder,
  launchApp,
  resize,
  scratchRoot,
} from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
export const sheet = resolve(fixtures, "animation-strategy/sheet.png");
const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
const cell = 64;
/** Row the lowest opaque pixel of a pose stands on before it is moved. */
const feetRow = 57;

/** How far each of the four poses is moved, in px of its 64 × 64 cell. */
export type Moves = readonly (readonly [x: number, y: number])[];

/** The box around every pixel whose alpha is at least `from`. */
export function opaqueBounds({ data, width, height }: PNG, from = 128) {
  const box = { left: width, right: -1, top: height, bottom: -1, count: 0 };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= from) {
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
        box.count += 1;
      }
    }
  }
  return box;
}

/**
 * The knight's walk sheet with every pose on one feet row, then moved. Writes a
 * 128 × 128 sheet, so one sheet px is one clip px.
 */
export function movedSheet(root: string, name: string, moves: Moves) {
  const source = PNG.sync.read(readFileSync(sheet));
  const side = source.width / 2;
  const target = new PNG({ width: cell * 2, height: cell * 2 });
  for (const [pose, [dx, dy]] of moves.entries()) {
    const column = pose % 2;
    const row = Math.floor(pose / 2);
    const small = new PNG({ width: cell, height: cell });
    for (let y = 0; y < cell; y += 1) {
      for (let x = 0; x < cell; x += 1) {
        const from =
          (Math.floor((row + (y + 0.5) / cell) * side) * source.width +
            Math.floor((column + (x + 0.5) / cell) * side)) *
          4;
        source.data.copy(small.data, (y * cell + x) * 4, from, from + 4);
      }
    }
    const box = opaqueBounds(small);
    const down = feetRow - box.bottom + dy;
    // The app refuses a sheet whose pose reaches the edge of its cell.
    expect(box.left + dx, "pose stays in its cell").toBeGreaterThan(0);
    expect(box.right + dx, "pose stays in its cell").toBeLessThan(cell - 1);
    expect(box.top + down, "pose stays in its cell").toBeGreaterThan(0);
    for (let y = box.top; y <= box.bottom; y += 1) {
      for (let x = box.left; x <= box.right; x += 1) {
        const from = (y * cell + x) * 4;
        const to =
          ((row * cell + y + down) * target.width + column * cell + x + dx) * 4;
        small.data.copy(target.data, to, from, from + 4);
      }
    }
  }
  const path = resolve(root, `${name}.png`);
  writeFileSync(path, PNG.sync.write(target));
  return path;
}

export async function openProject(s: Session) {
  // A missing control fails the test soon instead of after 30 seconds.
  s.page.setDefaultTimeout(8000);
  await s.pickPath(s.projectFolder);
  await activate(
    s.page.getByRole("button", { name: "Open project…", exact: true })
  );
  await expect(
    s.page.getByRole("tab", { name: "Jobs", exact: true })
  ).toBeVisible();
}

/** A clip is as large as its character, and these journeys measure 64 × 64
 * poses. So every pixel of the 32 × 32 fixture becomes 2 × 2. */
function doubleKnight(project: string) {
  const folder = resolve(project, "assets/knight");
  const image = resolve(folder, "revision.png");
  const source = PNG.sync.read(readFileSync(image));
  const target = new PNG({ width: cell, height: cell });
  for (let y = 0; y < cell; y += 1) {
    for (let x = 0; x < cell; x += 1) {
      const from = (Math.floor(y / 2) * source.width + Math.floor(x / 2)) * 4;
      source.data.copy(target.data, (y * cell + x) * 4, from, from + 4);
    }
  }
  const png = PNG.sync.write(target);
  const sha256 = createHash("sha256").update(png).digest("hex");
  writeFileSync(image, png);
  const record = resolve(folder, "revision.generation.json");
  const saved = z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(readFileSync(record, "utf-8")));
  writeFileSync(
    record,
    JSON.stringify({
      ...saved,
      width: cell,
      height: cell,
      targetSize: { width: cell, height: cell },
      sha256,
      sourceSha256: sha256,
    })
  );
}

/** The approved knight project with the fake Codex, at the design's size. */
export async function openKnight(): Promise<Session> {
  const root = scratchRoot();
  cpSync(resolve(fixtures, "approved-knight"), resolve(root, "project"), {
    recursive: true,
  });
  doubleKnight(resolve(root, "project"));
  const s = await launchApp({ root, codex: "fake", fakeImage: sheet });
  await resize(s.app, s.page, [1440, 900]);
  await openProject(s);
  return s;
}

/** Quits and starts the app again on the same data and project. */
export async function restart(
  s: Session,
  codex: "fake" | "offline" = "fake"
): Promise<Session> {
  await s.close({ keepRoot: true });
  const next = await launchApp({
    root: s.root,
    codex,
    fakeImage: sheet,
  });
  await resize(next.app, next.page, [1440, 900]);
  await openProject(next);
  return next;
}

export interface NewClip {
  /** Fake request number, 1 for the project's first clip. */
  request: number;
  /** A name makes it a custom motion, whose poses are never re-aligned. */
  name?: string;
  /** One of the ready motions. Walk if left out. */
  preset?: string;
  frames?: 4 | 6 | 8;
  png?: string;
  /** Approved Revision the clip is drawn from. The fixture's knight if left out. */
  reference?: string;
}

/** Generate → Motion → one finished clip, open in clip review. */
export async function generateClip(
  s: Session,
  {
    request,
    name,
    preset,
    frames = 8,
    png = sheet,
    reference = revisionId,
  }: NewClip
) {
  const { page } = s;
  s.plan(request, "ok", png);
  await activate(page.getByRole("tab", { name: "Generate", exact: true }));
  await activate(
    page
      .getByRole("group", { name: "Generation type" })
      .getByRole("button", { name: "Animation", exact: true })
  );
  const another = page
    .getByRole("region", { name: "Animations", exact: true })
    .getByRole("button", { name: "New animation" });
  if (request > 1) {
    await activate(another);
  }
  await page
    .getByRole("combobox", { name: "Choose Reference" })
    .selectOption(reference);
  if (preset !== undefined) {
    await activate(page.getByRole("button", { name: preset, exact: true }));
  }
  if (name !== undefined) {
    await activate(page.getByRole("button", { name: "Custom motion" }));
    await page.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await page
      .getByRole("textbox", { name: "Motion description" })
      .fill(`${name} of the knight, version ${request}`);
  }
  await activate(
    page.getByRole("button", { name: String(frames), exact: true })
  );
  await activate(page.getByRole("button", { name: /^Generate .+ · 1 AI/u }));
  const review = page.getByRole("region", {
    name: "Clip candidate review",
    exact: true,
  });
  await expect(
    review.getByText(`4 source poses · ${frames} playback cells`)
  ).toBeVisible({ timeout: 20_000 });
  return review;
}

/** Waits until opening dialogs and other short transitions are painted. */
export async function settled(s: Session) {
  await s.page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter(
          ({ effect }) => effect?.getComputedTiming().endTime !== Infinity
        )
        .map(async (animation) => {
          try {
            await animation.finished;
          } catch {
            // A cancelled transition has nothing left to paint.
          }
        })
    );
    const frame = Promise.withResolvers<number>();
    requestAnimationFrame(() => {
      requestAnimationFrame(frame.resolve);
    });
    await frame.promise;
  });
}

/** Drives the open clip editor by the names a user sees. */
export function clipEditor(s: Session) {
  const { page } = s;
  const surface = page.getByRole("region", { name: /^Clip editor, /u });
  const frames = surface.getByRole("listbox", { name: "Frames" });
  const bar = surface.getByRole("region", { name: "Clip changes" });
  const frame = (id: number) =>
    frames.getByRole("option", { name: new RegExp(`^F${id}, `, "u") });
  const press = async (name: string | RegExp, within: Locator = surface) => {
    await activate(
      within.getByRole("button", { name, exact: typeof name === "string" })
    );
  };
  return {
    surface,
    frames,
    bar,
    frame,
    press,
    stage: surface.getByRole("region", { name: "Clip stage" }),
    mode: async (name: "Timeline" | "Loop" | "Align") => {
      await press(
        name,
        surface.getByRole("group", { name: "Clip editor mode" })
      );
    },
    /** Selects a frame the way a click on its cell does. */
    select: async (id: number) => {
      await frame(id).click({ position: { x: 20, y: 40 } });
      await expect(frame(id)).toHaveAttribute("aria-selected", "true");
    },
    setDuration: async (id: number, ms: number) => {
      const field = surface.getByRole("textbox", {
        name: `F${id} duration in ms`,
      });
      await field.fill(String(ms));
      await field.press("Enter");
      await expect(frame(id)).toHaveAccessibleName(`F${id}, ${ms} ms`);
    },
    /** Clip order as the timeline lists it, hidden frames in brackets. */
    order: async () =>
      await frames.getByRole("option").evaluateAll((options) =>
        options
          .map((option) => {
            const { frame: id, hidden } =
              option instanceof HTMLElement ? option.dataset : {};
            return hidden === undefined ? `F${id}` : `(F${id})`;
          })
          .join(" ")
      ),
  };
}
export type ClipEditorPage = ReturnType<typeof clipEditor>;

export async function setClipPixel(field: Locator, value: number) {
  await field.fill(String(value));
  await field.press("Enter");
  await expect(field).toHaveValue(String(value));
}

/** Selects the fixture's single reference Asset in the Library. */
export async function selectKnightInLibrary(s: Session) {
  await activate(s.page.getByRole("tab", { name: "Library", exact: true }));
  const tile = s.page
    .getByRole("region", { name: /^Approved assets/u })
    .getByRole("button", { name: /^(?:Asset |Knight)/u });
  // A press on the selected tile would close its details again.
  if ((await tile.getAttribute("aria-pressed")) !== "true") {
    await activate(tile);
  }
  return tile;
}

export async function continueToEdit(s: Session, review: Locator) {
  await activate(
    review.getByRole("button", { name: "Continue to clip edit" }).first()
  );
  const editor = clipEditor(s);
  await expect(editor.surface).toBeVisible();
  return editor;
}

/** Approves the open clip for the first time, which names its Asset. */
export async function approveFirst(s: Session, name: string) {
  const editor = clipEditor(s);
  await editor.press(/^Approve as R1/u);
  const panel = editor.surface.getByRole("region", { name: "Approve as R1" });
  await panel.getByRole("textbox").fill(name);
  await s.capture("approve-first");
  await editor.press("Approve new Asset", panel);
  await expect(editor.bar).toContainText("R1 is saved");
}

/** Saved clips in the Jobs overview. */
export async function savedClips(s: Session) {
  await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
  const overview = s.page
    .getByRole("navigation", { name: "Generation jobs" })
    .getByRole("button", { name: "Jobs overview" });
  const saved = s.page.getByRole("region", { name: "Saved clips" });
  // Jobs returns to the clip review that was open last.
  const back = s.page.getByRole("button", { name: "‹ Jobs", exact: true });
  await expect(overview.or(saved).or(back).first()).toBeVisible();
  if (await back.isVisible()) {
    await activate(back);
  } else if (await overview.isVisible()) {
    await activate(overview);
  }
  return saved;
}

/** Saved clips in Jobs, then the approved clip's own editor. */
export async function editSavedClip(s: Session, name: RegExp) {
  const saved = await savedClips(s);
  await activate(saved.getByRole("button", { name }));
  const editor = clipEditor(s);
  await expect(editor.surface).toBeVisible();
  return editor;
}

/** SHA-256 of every file below a folder, by relative path. */
export function hashFolder(folder: string): Record<string, string> {
  const hashes = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry): [string, string] => {
      const path = resolve(entry.parentPath, entry.name);
      return [
        relative(folder, path).replaceAll("\\", "/"),
        createHash("sha256").update(readFileSync(path)).digest("hex"),
      ];
    });
  return Object.fromEntries(hashes);
}

/**
 * Makes writes to a project folder fail while its files stay readable, as on a
 * read-only disk. Returns the way back.
 */
export function blockFolder(s: Session, name: "clips" | "clip-edits") {
  // WD and AD are new files and new folders.
  return denyFolder(resolve(s.projectFolder, name), {
    mode: 0o555,
    denied: "(WD,AD)",
  });
}

export interface ShownFrame {
  frame: string;
  at: number;
  /** Row under the lowest opaque pixel drawn, in clip px. */
  feet: number;
}

/**
 * How long a stage shows each frame. A frame callback reads the stage's image
 * label or its current sheet cell. The timings are between presentation
 * changes to within one display frame, excluding display delay.
 */
export async function measurePlayback(stage: Locator, forMs: number) {
  const shown = await stage.evaluate(async (element, limit) => {
    const runs: { frame: string; at: number; feet: number }[] = [];
    const done = Promise.withResolvers<number>();
    const start = performance.now();
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- evaluate serializes this callback, so it cannot reach module scope.
    const feetOf = (canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const data = canvas.getContext("2d")?.getImageData(0, 0, width, height);
      const last = data?.data.findLastIndex(
        (value, index) => index % 4 === 3 && value >= 128
      );
      return Math.floor((last ?? 0) / 4 / width) + 1;
    };
    const tick = () => {
      const now = performance.now();
      const currentCell = element.querySelector(
        '[aria-label^="Cell "]:is([aria-pressed="true"], [aria-current="true"], [aria-current="step"], [aria-selected="true"])'
      );
      const canvas = element.querySelector("canvas");
      const label = (currentCell ?? canvas)?.getAttribute("aria-label") ?? "";
      const frame = /\bF\d+\b/u.exec(label)?.[0];
      if (frame !== undefined && runs.at(-1)?.frame !== frame) {
        runs.push({ frame, at: now, feet: canvas ? feetOf(canvas) : 0 });
      }
      if (now - start < limit) {
        requestAnimationFrame(tick);
      } else {
        done.resolve(now);
      }
    };
    requestAnimationFrame(tick);
    await done.promise;
    return runs;
  }, forMs);
  const times = new Map<string, number[]>();
  // The first and last runs were cut by the measurement itself.
  for (const [index, { frame, at }] of shown.entries()) {
    const next = shown[index + 1];
    if (index > 0 && next !== undefined) {
      times.set(frame, [...(times.get(frame) ?? []), next.at - at]);
    }
  }
  const median = Object.fromEntries(
    [...times].map(([frame, all]) => [
      frame,
      all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0,
    ])
  );
  return {
    sequence: shown.map(({ frame }) => frame).join(" "),
    median,
    feet: Object.fromEntries(shown.map(({ frame, feet }) => [frame, feet])),
    text: Object.entries(median)
      .map(([frame, ms]) => `${frame} ${ms.toFixed(1)} ms`)
      .join(", "),
  };
}

/** Opaque box of the first canvas in an element, in clip px. */
export async function drawn(element: Locator) {
  const { width, height, data } = await element
    .locator("canvas")
    .first()
    .evaluate((canvas) => {
      if (!(canvas instanceof HTMLCanvasElement)) {
        throw new TypeError("Not a canvas");
      }
      const image = canvas
        .getContext("2d")
        ?.getImageData(0, 0, canvas.width, canvas.height);
      return {
        width: canvas.width,
        height: canvas.height,
        data: [...(image?.data ?? [])],
      };
    });
  const png = new PNG({ width, height });
  png.data = Buffer.from(data);
  return { width, height, ...opaqueBounds(png) };
}
