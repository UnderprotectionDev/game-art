import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

const fixture = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-tileset"
);

const point = z.tuple([z.int(), z.int()]);
const tile = z.object({
  alternative: z.int(),
  atlas: point,
  sourceId: z.int(),
});
const report = z.object({
  cells: z.array(tile.extend({ cell: point })).min(1),
  empty: z.int(),
  engine: z.string().regex(/^4\.8-stable\b/u),
  joins: z.int(),
  mismatched: z.int(),
  mismatches: z.array(z.tuple([point, point])),
  missing: z.int(),
  physicsLayers: z.array(z.object({ layer: z.int(), mask: z.int() })),
  requested: z.int(),
  sourceIds: z.array(z.int()).min(1),
  terrainTiles: z.array(
    tile.extend({
      bits: z.record(z.string(), z.int()),
      terrain: z.int(),
      terrainSet: z.int(),
    })
  ),
  /** Null until Godot itself has saved the TileSet once. */
  uid: z.string().startsWith("uid://").nullable(),
});
const image = z.object({
  /** Scene coordinates of the picture's top left pixel. */
  origin: point,
  pixels: z.string().regex(/^[a-f0-9]{64}$/u),
  png: z.string(),
  size: point,
});
const paintReport = z.object({
  brush: z.literal("Paint terrain"),
  cells: z.int().positive(),
  strokes: z.int().positive(),
});

type Point = z.infer<typeof point>;

interface Project {
  dir: string;
  godot: string;
}

export interface Stroke {
  /** Inclusive corners of the area covered by a serpentine brush stroke. */
  from: Point;
  to: Point;
  terrain?: string;
}

export interface Layer {
  /** Name of its TileMapLayer in the scene. */
  name: string;
  /** File name including .tres, inside res://gameartcraft. */
  tileSet: string;
  /** Where the painted layer lies in the scene, in pixels. */
  at?: Point;
}

interface PaintPlan {
  project: Project;
  layer: Layer;
  strokes: Stroke[];
  terrain: string;
}

const snapshot = z.object({ check: report, render: image });
export type Snapshot = z.infer<typeof snapshot>;

export function openFixture(dir: string, godot: string): Project {
  mkdirSync(dirname(resolve(dir)), { recursive: true });
  cpSync(fixture, dir, { errorOnExist: true, force: false, recursive: true });
  return { dir: resolve(dir), godot };
}

function readReport(log: string) {
  const json = log.split(/\r?\n/u).find((line) => line.startsWith("{"));
  const result: unknown = json === undefined ? null : JSON.parse(json);
  return result;
}

function run(project: Project, args: string[]) {
  const process = spawnSync(
    project.godot,
    ["--path", project.dir, "--language", "en", ...args],
    {
      encoding: "utf-8",
      timeout: 90_000,
      windowsHide: true,
    }
  );
  if (
    process.error ||
    process.status !== 0 ||
    /(?:SCRIPT ERROR|^ERROR):/mu.test(process.stderr ?? "")
  ) {
    throw new Error(
      `Godot failed (${process.status}) ${args.join(" ")}\n${process.error ?? ""}\n${process.stdout ?? ""}\n${process.stderr ?? ""}`
    );
  }
  return readReport(process.stdout);
}

export function reimport(project: Project) {
  run(project, ["--headless", "--import"]);
}

/** Starts the map over, with an empty layer for each TileSet. */
export function layScene(project: Project, layers: Layer[]) {
  if (
    !layers.every(
      ({ name, tileSet }) =>
        /^\w+$/u.test(name) && /^[\w.-]+\.tres$/u.test(tileSet)
    )
  ) {
    throw new Error("Expected layer names and TileSet files in gameartcraft.");
  }
  const resources = layers.map(
    ({ tileSet }, index) =>
      `[ext_resource type="TileSet" path="res://gameartcraft/${tileSet}" id="${index + 1}"]`
  );
  const nodes = layers.map(
    ({ name }, index) =>
      `[node name="${name}" type="TileMapLayer" parent="."]\ntexture_filter = 1\ntile_set = ExtResource("${index + 1}")\n`
  );
  writeFileSync(
    resolve(project.dir, "proof.tscn"),
    `[gd_scene format=3]\n\n${resources.join("\n")}\n\n[node name="Proof" type="Node2D"]\n\n${nodes.join("\n")}`
  );
  reimport(project);
}

export function paint({ project, layer, terrain, strokes }: PaintPlan) {
  if (
    !strokes.length ||
    !strokes.every(
      ({ from, to }) =>
        point.safeParse(from).success && point.safeParse(to).success
    )
  ) {
    throw new Error("Expected at least one stroke with integer coordinates.");
  }
  writeFileSync(
    resolve(project.dir, `paint-${layer.name}.json`),
    JSON.stringify({ at: layer.at ?? [0, 0], terrain, strokes })
  );
  return paintReport.parse(
    run(project, [
      "--headless",
      "--resolution",
      "1600x1000",
      "--editor",
      "--",
      "paint",
      layer.name,
    ])
  );
}

export function check(project: Project, layer: Layer) {
  return report.parse(
    run(project, [
      "--headless",
      "--script",
      "res://proof.gd",
      "--",
      "check",
      layer.name,
    ])
  );
}

export function addPhysicsLayer(project: Project, layer: Layer) {
  run(project, [
    "--headless",
    "--script",
    "res://proof.gd",
    "--",
    "add-physics",
    layer.name,
  ]);
}

export function runIsolatedGodot(godot: string, log: string, args: string[]) {
  rmSync(log, { force: true });
  const launcher = resolve(fixture, "render-isolated.ps1");
  const child = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      launcher,
    ],
    {
      encoding: "utf-8",
      env: {
        ...process.env,
        GAC_TILESET_RENDER_ARGS: JSON.stringify(["--log-file", log, ...args]),
        GAC_TILESET_RENDER_EXE: resolve(godot),
      },
      timeout: 90_000,
      windowsHide: true,
    }
  );
  const output = existsSync(log) ? readFileSync(log, "utf-8") : "";
  if (
    child.error ||
    child.status !== 0 ||
    /(?:SCRIPT ERROR|^ERROR):/mu.test(output)
  ) {
    throw new Error(
      `Godot's isolated render failed (${child.status})\n${child.error ?? ""}\n${child.stderr ?? ""}\n${output}`
    );
  }
  return output;
}

export function render(project: Project, png: string) {
  const log = resolve(project.dir, ".godot/tileset-proof-render.log");
  return image.parse(
    readReport(
      runIsolatedGodot(project.godot, log, [
        "--path",
        project.dir,
        "--script",
        "res://proof.gd",
        "--",
        "render",
        resolve(png),
      ])
    )
  );
}

/** A redelivery changed nothing that a painted cell is tied to. */
export function expectSameLinks(
  before: Snapshot["check"],
  after: Snapshot["check"]
) {
  for (const key of ["uid", "sourceIds", "cells", "terrainTiles"] as const) {
    if (!isDeepStrictEqual(before[key], after[key])) {
      throw new Error(`TileSet redelivery changed ${key}.`);
    }
  }
}

export function compare(before: Snapshot, after: Snapshot) {
  expectSameLinks(before.check, after.check);
  if (!isDeepStrictEqual(before.render.size, after.render.size)) {
    throw new Error("TileSet redelivery changed render dimensions.");
  }
  if (before.render.pixels === after.render.pixels) {
    throw new Error("TileSet redelivery did not change the rendered pixels.");
  }
}
