import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { z } from "zod";

export interface ThemeProject {
  dir: string;
  godot: string;
}

const resourcePath = z.string().startsWith("res://");
const margins = z.object({
  left: z.int().nonnegative(),
  top: z.int().nonnegative(),
  right: z.int().nonnegative(),
  bottom: z.int().nonnegative(),
});
const kitSchema = z.object({
  theme: resourcePath,
  panel: resourcePath,
  ready: resourcePath,
  unavailable: resourcePath,
  waiting: resourcePath,
  panelMargins: margins,
});

export type ThemeKit = z.infer<typeof kitSchema>;

const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const sides = z.object({
  left: z.boolean(),
  top: z.boolean(),
  right: z.boolean(),
  bottom: z.boolean(),
});
const panel = z.object({
  size: z.tuple([z.int().positive(), z.int().positive()]),
  texture: resourcePath.nullable(),
  margins: z
    .object({
      left: z.number(),
      top: z.number(),
      right: z.number(),
      bottom: z.number(),
    })
    .nullable(),
  stretch: z.object({ horizontal: z.int(), vertical: z.int() }).nullable(),
  drawCenter: z.boolean().nullable(),
  corners: z.object({
    topLeft: z.boolean(),
    topRight: z.boolean(),
    bottomLeft: z.boolean(),
    bottomRight: z.boolean(),
  }),
  edges: sides,
  label: z.object({ text: z.string(), fits: z.boolean() }),
});
const button = z.object({
  texture: resourcePath.nullable(),
  drawMode: z.int(),
  pixelsMatch: z.boolean(),
});
const report = z.object({
  engine: z.string().regex(/^4\.8-stable\b/u),
  theme: resourcePath,
  panels: z.object({ narrow: panel, wide: panel }),
  buttons: z.object({
    normal: button,
    hover: button,
    pressed: button,
    disabled: button,
  }),
  waiting: z.object({
    texture: resourcePath,
    visiblePixels: sha256,
    pixelsMatch: z.boolean(),
  }),
  png: z.string(),
});
const snapshot = report.extend({ sceneSha256: sha256 });

export type ThemeSnapshot = z.infer<typeof snapshot>;

const script = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-theme/proof.gd"
);
const scene = "theme_proof.tscn";

function run(project: ThemeProject, args: string[]) {
  const child = spawnSync(
    project.godot,
    ["--path", project.dir, "--language", "en", ...args],
    { encoding: "utf-8", timeout: 90_000, windowsHide: true }
  );
  const log = `${child.stdout ?? ""}\n${child.stderr ?? ""}`;
  if (
    child.error ||
    child.status !== 0 ||
    /^(?:SCRIPT ERROR|ERROR):/mu.test(log)
  ) {
    throw new Error(
      `Godot Theme proof failed (${child.status})\n${child.error ?? ""}\n${log}`
    );
  }
  const json = log.split(/\r?\n/u).find((line) => line.startsWith("{"));
  const result: unknown = JSON.parse(json ?? "null");
  return result;
}

function reimport(project: ThemeProject) {
  run(project, ["--headless", "--import"]);
}

/** Imports the resources and saves the proof scene with external Theme and Waiting links. */
export function buildThemeScene(project: ThemeProject, kit: ThemeKit): string {
  const input = JSON.stringify(kitSchema.parse(kit));
  reimport(project);
  run(project, ["--headless", "--script", script, "--", "build", input]);
  return resolve(project.dir, scene);
}

function renderOffscreen(project: ThemeProject, input: string) {
  const override = resolve(project.dir, "override.cfg");
  const original = existsSync(override) ? readFileSync(override) : null;
  // The real renderer needs a window on macOS. Set NO_FOCUS before Godot
  // creates it, and keep its initial bounds outside the visible desktop.
  writeFileSync(
    override,
    `${original?.toString("utf-8") ?? ""}\n[display]\nwindow/size/no_focus=true\n`
  );
  try {
    return run(project, [
      "--windowed",
      "--position=-10000,-10000",
      "--resolution",
      "64x64",
      "--rendering-method",
      "gl_compatibility",
      "--fixed-fps",
      "60",
      "--script",
      script,
      "--",
      "read",
      input,
    ]);
  } finally {
    if (original === null) {
      rmSync(override);
    } else {
      writeFileSync(override, original);
    }
  }
}

/** Reloads the saved scene in a fresh Godot process and captures its rendered pixels. */
export function readThemeScene(
  project: ThemeProject,
  kit: ThemeKit
): ThemeSnapshot {
  const input = JSON.stringify(kitSchema.parse(kit));
  reimport(project);
  const scenePath = resolve(project.dir, scene);
  const sceneSha256 = createHash("sha256")
    .update(readFileSync(scenePath))
    .digest("hex");
  const rendered = report.parse(renderOffscreen(project, input));
  return snapshot.parse({ ...rendered, sceneSha256 });
}
