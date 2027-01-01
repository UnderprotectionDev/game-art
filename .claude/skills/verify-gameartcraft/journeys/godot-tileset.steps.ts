import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate } from "../harness";
import type { Session } from "../harness";
import { heading, press } from "./godot-kit.steps";
import type { openFixture } from "./godot-tileset.engine";
import { button } from "./terrain.steps";

type Project = ReturnType<typeof openFixture>;

export async function receipt(s: Session, label: string, files: 1 | 2) {
  await expect(heading(s, "Delivered to Godot")).toBeVisible();
  await expect(
    s.page.getByText(
      `${files} ${files === 1 ? "file" : "files"} written and read back`,
      { exact: false }
    )
  ).toBeVisible();
  await s.capture(label);
}

export async function chooseGodot(s: Session, project: Project) {
  await press(s, "Deliver to Godot…");
  await s.pickPath(project.dir);
  await press(s, "Choose folder…");
  await expect(button(s.page, "Use this project")).toBeVisible();
  await s.capture("godot-project");
  await press(s, "Use this project");
}

/** Delivers the open tileset for the first time, to the chosen project. */
export async function deliverNew(s: Session, project: Project, label: string) {
  await expect(s.page.getByText("2 new files", { exact: true })).toBeVisible();
  const folder = resolve(project.dir, "gameartcraft");
  const before = new Set(existsSync(folder) ? readdirSync(folder) : []);
  await s.capture(`${label}-preview`);
  await press(s, "Deliver 2 files");
  await receipt(s, `${label}-receipt`, 2);
  const files = readdirSync(folder).filter((file) => !before.has(file));
  expect(
    files.map((file) => file.slice(file.lastIndexOf("."))).toSorted()
  ).toEqual([".png", ".tres"]);
  const tileSet = files.find((file) => file.endsWith(".tres")) ?? "";
  return {
    tileSet,
    resource: resolve(folder, tileSet),
    atlas: resolve(folder, tileSet.replace(/\.tres$/u, ".png")),
    scene: resolve(project.dir, "proof.tscn"),
  };
}

export async function approveTerrain(s: Session) {
  await press(s, "Approve atlas");
  await press(s, "Approve new Asset");
  await expect(s.page.getByText("Approved atlas, up to date")).toBeVisible();
}

/** From the approved, outdated atlas on screen to its next Revision. */
export async function rebuildFromDelivery(s: Session) {
  await press(s, "Deliver to Godot…");
  await expect(heading(s, "This atlas is out of date")).toBeVisible();
  await expect(button(s.page, "Rebuild in Terrain")).toBeVisible();
  await s.capture("delivery-out-of-date");
  await press(s, "Rebuild in Terrain");
  await press(s, "Rebuild atlas");
  await expect(button(s.page, "Approve atlas")).toBeVisible({
    timeout: 30_000,
  });
  await s.capture("rebuilt-atlas");
  await press(s, "Approve atlas");
  await expect(s.page.getByText("Approved atlas, up to date")).toBeVisible();
  await expect(
    s.page.getByText("R2 is approved", { exact: true })
  ).toBeVisible();
  // The replaced picture must not make the whole project look broken.
  await expect(s.page.getByText("Writable", { exact: true })).toBeVisible();
  await s.capture("approved-r2");
}

export async function redeliverAtlas(s: Session, atlas: string) {
  await press(s, "Deliver to Godot…");
  const onlyAtlas = button(s.page, `Redeliver ${basename(atlas)}`);
  await expect(onlyAtlas).toBeVisible();
  await s.capture("redelivery-preview");
  await activate(onlyAtlas);
  await receipt(s, "redelivery-receipt", 1);
}

export function terrainName(resource: string) {
  const name = /terrain_set_0\/terrain_0\/name = "(?<name>[^"]+)"/u.exec(
    readFileSync(resource, "utf-8")
  )?.groups?.name;
  expect(name).toBeTruthy();
  return name ?? "";
}
