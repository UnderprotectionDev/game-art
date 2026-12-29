import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, resolve } from "node:path";
import process from "node:process";

import { expect } from "@playwright/test";
import { z } from "zod";

import { importProblems } from "./godot-clip.engine";

const report = z.object({
  engine: z.string().startsWith("4.8"),
  errors: z.array(z.string()).max(0),
  pivot: z.tuple([z.number(), z.number()]),
  animations: z.record(
    z.string(),
    z.object({
      loop: z.boolean(),
      frames: z.array(
        z.looseObject({
          region: z.string(),
          ms: z.number(),
          pixels: z.string(),
          visible: z.literal(true),
        })
      ),
    })
  ),
  /** The pixels of each frame in a viewport; missing where nothing draws. */
  drawn: z.record(z.string(), z.array(z.string())),
  played: z.record(z.string(), z.array(z.unknown())),
  sameAfterSave: z.boolean().optional(),
});
export type GodotSetReport = z.infer<typeof report>;

export interface ExpectedSet {
  /** The SpriteFrames, as a path in the game's folder. */
  resource: string;
  loop: boolean;
  /** Milliseconds of every frame, by the animation's name. */
  ms: Record<string, number[]>;
  /** Lets Godot save the resource, as the editor does. */
  resave?: boolean;
}

/**
 * Godot with a real renderer and no window. On macOS it runs embedded, as the
 * editor runs a game in its own tab, which needs someone at the debug port.
 */
async function drawHidden(godot: string, args: readonly string[]) {
  const port = createServer((socket) => {
    socket.resume();
  });
  port.listen(0, "127.0.0.1");
  await once(port, "listening");
  const address = port.address();
  if (address === null || typeof address === "string") {
    throw new Error("The debug port did not open.");
  }
  const hidden =
    process.platform === "darwin"
      ? [
          "--embedded",
          "--remote-debug",
          `tcp://127.0.0.1:${address.port}`,
          "--wid",
          "1",
          "--editor-pid",
          `${process.pid}`,
        ]
      : ["--position=-10000,-10000"];
  const game = spawn(godot, [...hidden, ...args], {
    timeout: 90_000,
    windowsHide: true,
  });
  const output = { stdout: "", stderr: "" };
  for (const stream of ["stdout", "stderr"] as const) {
    game[stream].setEncoding("utf-8").on("data", (text: string) => {
      output[stream] += text;
    });
  }
  await once(game, "close");
  port.close();
  return output;
}

/** Imports the game's files, draws and plays every animation, and keeps what
 * Godot saw next to the journey's screenshots. */
export async function checkGodotSet(
  godot: string,
  game: string,
  { resource, loop, ms, resave = false }: ExpectedSet,
  evidencePath: string
) {
  const path = `res://${resource}`;
  const files = {
    "check.gd": readFileSync(
      resolve(
        import.meta.dirname,
        "../../../../apps/desktop/tests/fixtures/godot-clip-set/check.gd"
      )
    ),
    "expected.json": JSON.stringify({
      resource: path,
      resave,
      animations: Object.fromEntries(
        Object.entries(ms).map(([name, durations]) => [
          name,
          { loop, ms: durations },
        ])
      ),
    }),
    "proof.tscn": `[gd_scene format=3]

[ext_resource type="SpriteFrames" path="${path}" id="1"]

[node name="Hero" type="AnimatedSprite2D"]
sprite_frames = ExtResource("1")
`,
  };
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(resolve(game, name), content);
  }
  const imported = spawnSync(
    godot,
    ["--headless", "--path", game, "--import"],
    {
      encoding: "utf-8",
      timeout: 90_000,
      windowsHide: true,
    }
  );
  const picture = evidencePath.replace(/\.json$/u, ".png");
  const { stdout, stderr } = await drawHidden(godot, [
    "--path",
    game,
    "--fixed-fps",
    "240",
    "--script",
    "res://check.gd",
    "--",
    "res://expected.json",
    picture,
  ]);
  const line = stdout.split(/\r?\n/u).find((text) => text.startsWith("{"));
  writeFileSync(evidencePath, line ?? `${stdout}\n${stderr}`);
  copyFileSync(
    resolve(game, resource),
    evidencePath.replace(/\.json$/u, `-${basename(resource)}`)
  );
  expect(
    importProblems([imported.stdout, imported.stderr, stderr])
  ).toStrictEqual([]);
  return report.parse(JSON.parse(line ?? "null"));
}
