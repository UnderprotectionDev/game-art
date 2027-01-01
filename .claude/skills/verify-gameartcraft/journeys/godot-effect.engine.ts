import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { godotClipFixture } from "./godot-clip.engine";
import { runIsolatedGodot } from "./godot-tileset.engine";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);

/**
 * Plays a delivered eight frame effect over snow and cave in a small project of
 * its own, and compares what Godot draws with the delivered PNG. Returns the
 * picture Godot drew on each ground.
 */
export function checkGodotEffect(
  godot: string,
  copy: string,
  delivery: { game: string; name: string; report: string }
) {
  const { game, name, report } = delivery;
  mkdirSync(resolve(copy, "gameartcraft"), { recursive: true });
  // This project has no scene, the check script draws the effect itself.
  writeFileSync(
    resolve(copy, "project.godot"),
    readFileSync(resolve(godotClipFixture, "project.godot"), "utf-8").replace(
      /^run\/main_scene=.*\r?\n/mu,
      ""
    )
  );
  copyFileSync(
    resolve(fixtures, "godot-effect/check.gd"),
    resolve(copy, "check.gd")
  );
  for (const ground of ["snow", "cave"]) {
    copyFileSync(
      resolve(fixtures, `vfx/${ground}.png`),
      resolve(copy, `${ground}.png`)
    );
  }
  for (const type of ["png", "tres"]) {
    const file = `gameartcraft/${name}.${type}`;
    copyFileSync(resolve(game, file), resolve(copy, file));
  }
  writeFileSync(
    resolve(copy, "expected.json"),
    JSON.stringify({
      animation: `res://gameartcraft/${name}.tres`,
      picture: `res://gameartcraft/${name}.png`,
      grounds: ["res://snow.png", "res://cave.png"],
      frames: 8,
      durationMs: 80,
    })
  );
  execFileSync(godot, ["--headless", "--path", copy, "--import"], {
    timeout: 90_000,
    windowsHide: true,
  });
  const args = [
    "--path",
    copy,
    "--fixed-fps",
    "240",
    "--script",
    "res://check.gd",
  ];
  const output =
    process.platform === "win32"
      ? runIsolatedGodot(godot, resolve(copy, ".godot/effect.log"), args)
      : execFileSync(godot, ["--position", "-10000,-10000", ...args], {
          encoding: "utf-8",
          timeout: 90_000,
        });
  const line = output.split(/\r?\n/u).find((text) => text.startsWith("{"));
  writeFileSync(report, line ?? output);
  expect(JSON.parse(line ?? "null")).toMatchObject({ ok: true, errors: [] });
  return {
    snow: resolve(copy, ".godot/snow-proof.png"),
    cave: resolve(copy, ".godot/cave-proof.png"),
  };
}
