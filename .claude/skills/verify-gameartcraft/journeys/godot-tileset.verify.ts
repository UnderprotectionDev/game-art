import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";

import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  addPhysicsLayer,
  check,
  compare,
  openFixture,
  paint,
  reimport,
  render,
} from "./godot-tileset.engine";
import type { Snapshot, Stroke } from "./godot-tileset.engine";
import {
  buildTerrain,
  button,
  createTilesetProject,
  expectReady,
  hash,
  makeTextures,
  openTilesets,
  redraw,
  terrainTextures,
} from "./terrain.steps";

const godot = process.env.GAC_VERIFY_GODOT ?? "";
const contentSize = [1440, 900] as const;
const platformArt = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/tileset-strategy/platform-guide-7x7.png"
);

type Project = ReturnType<typeof openFixture>;

test.describe.configure({ mode: "parallel" });

const press = async (s: Session, name: string | RegExp) => {
  await activate(button(s.page, name));
};
const terrainItem = (s: Session) =>
  s.page
    .getByRole("navigation", { name: "Tilesets" })
    .getByRole("button", { name: /^Grass Dirt/u });
const heading = (s: Session, name: string) =>
  s.page.getByRole("heading", { name, exact: true });

async function receipt(s: Session, label: string, files: 1 | 2) {
  await expect(heading(s, "Delivered to Godot")).toBeVisible();
  await expect(
    s.page.getByText(
      `${files} ${files === 1 ? "file" : "files"} written and read back`,
      { exact: false }
    )
  ).toBeVisible();
  await s.capture(label);
}

async function firstDelivery(s: Session, project: Project) {
  await press(s, "Send to Godot");
  await s.pickPath(project.dir);
  await press(s, "Choose folder…");
  await expect(button(s.page, "Use this project")).toBeVisible();
  await s.capture("godot-project");
  await press(s, "Use this project");
  await expect(heading(s, "Deliver to Godot")).toBeVisible();
  await expect(s.page.getByText("2 new files", { exact: true })).toBeVisible();
  const folder = resolve(project.dir, "gameartcraft");
  expect(existsSync(folder) ? readdirSync(folder) : []).toEqual([]);
  await s.capture("first-delivery-preview");
  await press(s, "Deliver 2 files");
  await receipt(s, "first-delivery-receipt", 2);
  const files = readdirSync(folder);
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

function evidence(name: string, value: unknown) {
  writeFileSync(
    test.info().outputPath(`${name}.json`),
    JSON.stringify(value, null, 2)
  );
}

function saveMap(s: Session, project: Project, label: string): Snapshot {
  const report = check(project);
  evidence(`${label}-check`, report);
  s.note(
    `${label} in Godot ${report.engine}: ${report.cells.length} painted cells, ${report.requested} requested, ${report.empty} empty, ${report.missing} missing, ${report.mismatched} of ${report.joins} joins mismatched, ${report.terrainTiles.length} tile alternatives, UID ${report.uid ?? "unassigned"}.`
  );
  if (report.mismatches.length > 0) {
    const locations = report.mismatches
      .map(([from, to]) => `(${from.join(", ")}) to (${to.join(", ")})`)
      .join("; ");
    s.note(`${label} mismatched joins: ${locations}`);
    console.log(`${label} mismatched joins: ${locations}`);
  }
  const picture = render(project, test.info().outputPath(`${label}-map.png`));
  evidence(`${label}-render`, picture);
  copyFileSync(
    resolve(project.dir, "proof.tscn"),
    test.info().outputPath(`${label}-map.tscn`)
  );
  expect.soft(report.empty, label).toBe(0);
  expect.soft(report.missing, label).toBe(0);
  expect.soft(report.mismatches, label).toEqual([]);
  return { check: report, render: picture };
}

function paintMap(
  s: Session,
  project: Project,
  tileSet: string,
  terrain: string,
  strokes: Stroke[]
) {
  const painted = paint({ project, strokes, terrain, tileSet });
  evidence("brush", { ...painted, plan: strokes, terrain, tileSet });
  s.note(
    `Godot's ${painted.brush} committed ${painted.strokes} strokes and saved ${painted.cells} cells.`
  );
  return saveMap(s, project, "r1");
}

function hashes(files: { resource: string; atlas: string; scene: string }) {
  return {
    resource: hash(files.resource),
    atlas: hash(files.atlas),
    scene: hash(files.scene),
  };
}

function keepTileSet(label: string, resource: string) {
  copyFileSync(resource, test.info().outputPath(`${label}-tileset.tres`));
}

function changedPixels(before: Snapshot, after: Snapshot) {
  expect(after.render.size).toEqual(before.render.size);
  const first = PNG.sync.read(readFileSync(before.render.png)).data;
  const second = PNG.sync.read(readFileSync(after.render.png)).data;
  let changed = 0;
  for (let index = 0; index < first.length; index += 4) {
    if (first.readUInt32LE(index) !== second.readUInt32LE(index)) {
      changed += 1;
    }
  }
  return changed;
}

test("paint grass and dirt in Godot and redeliver the rebuilt grass", async () => {
  test.skip(godot === "", "Set GAC_VERIFY_GODOT to the Godot 4.8 executable.");
  test.setTimeout(240_000);
  let s = await launchApp({ codex: "fake" });
  const { root } = s;
  try {
    await resize(s.app, s.page, contentSize);
    await createTilesetProject(s);
    const grass = await makeTextures(s, terrainTextures.slice(0, 2));
    await buildTerrain(s.page, "Grass", "Dirt");
    await press(s, "Build 32 tiles");
    await expectReady(s.page);
    await s.capture("terrain-review");
    await press(s, "Approve atlas");
    await press(s, "Approve new Asset");
    await expect(s.page.getByText("Approved atlas, up to date")).toBeVisible();
    await s.capture("approved-terrain");

    const project = openFixture(resolve(root, "godot"), godot);
    const files = await firstDelivery(s, project);
    const before = paintMap(s, project, files.tileSet, "Dirt", [
      { from: [1, 1], to: [11, 7] },
      { from: [3, 3], to: [8, 5], terrain: "Grass" },
      { from: [5, 2], to: [5, 5] },
      { from: [8, 4], to: [10, 4], terrain: "Grass" },
    ]);
    const used = before.check.terrainTiles.filter((tile) =>
      before.check.cells.some(
        (cell) =>
          cell.sourceId === tile.sourceId &&
          cell.atlas[0] === tile.atlas[0] &&
          cell.atlas[1] === tile.atlas[1] &&
          cell.alternative === tile.alternative
      )
    );
    expect(used.some(({ bits }) => new Set(Object.values(bits)).size > 1)).toBe(
      true
    );
    expect(
      [...new Set(used.map(({ terrain }) => terrain))].toSorted((a, b) => a - b)
    ).toEqual([0, 1]);
    expect(before.check.uid).not.toBeNull();
    keepTileSet("r1", files.resource);
    const old = hashes(files);
    const changed = await redraw(s.page, grass, { hue: 40 });
    await s.close({ keepRoot: true });
    writeFileSync(grass, changed);
    s = await launchApp({ codex: "offline", root });
    await resize(s.app, s.page, contentSize);
    await s.pickPath(s.projectFolder);
    await activate(button(s.page, /Ormanci/u).first());
    await openTilesets(s.page);
    await expect(terrainItem(s)).toContainText("Out of date");
    await activate(terrainItem(s));
    await expect(button(s.page, "Rebuild atlas")).toBeVisible();
    if (await button(s.page, "Send to Godot").isVisible()) {
      await press(s, "Send to Godot");
      await expect(heading(s, "This atlas is out of date")).toBeVisible();
      await s.capture("delivery-out-of-date");
      await press(s, "Rebuild in Terrain");
    } else {
      await s.capture("out-of-date-rebuild-only");
      s.note(
        "The stale atlas hides Send to Godot after reopening. Rebuild atlas opens the rebuild directly."
      );
    }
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
    await s.capture("approved-r2");

    await press(s, "Send to Godot");
    await expect(heading(s, "Deliver to Godot")).toBeVisible();
    await s.capture("redelivery-preview");
    const onlyAtlas = button(s.page, `Redeliver ${basename(files.atlas)}`);
    await expect(onlyAtlas).toBeVisible();
    await activate(onlyAtlas);
    await receipt(s, "redelivery-receipt", 1);
    const next = hashes(files);
    evidence("file-hashes", { before: old, after: next });
    keepTileSet("r2", files.resource);
    expect(next.resource).toBe(old.resource);
    expect(next.scene).toBe(old.scene);
    expect(next.atlas).not.toBe(old.atlas);

    reimport(project);
    const after = saveMap(s, project, "r2");
    compare(before, after);
    s.note(
      `The same map changed ${changedPixels(before, after)} rendered pixels. The atlas SHA-256 changed and the TileSet and scene SHA-256 matched R1.`
    );
  } finally {
    await s.close({ keepRoot: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("extend a platform TileSet and keep the painted map and Godot physics layer", async () => {
  test.skip(godot === "", "Set GAC_VERIFY_GODOT to the Godot 4.8 executable.");
  test.setTimeout(240_000);
  const s = await launchApp({ codex: "fake" });
  try {
    await resize(s.app, s.page, contentSize);
    await createTilesetProject(s);
    s.plan(1, "complete", platformArt);
    await s.page.getByLabel("Surface").fill("Short mossy grass, hanging roots");
    await s.page.getByLabel("Inside").fill("Brown soil with small stones");
    await s.page
      .getByRole("group", { name: "Candidates" })
      .getByText("1", { exact: true })
      .click();
    await press(s, /^Generate 1/u);
    await press(s, /^Review C-/u);
    await expect(s.page.getByText("144 of 144")).toBeVisible();
    await press(s, /^Approve C-/u);
    await press(s, "Approve new Asset");
    await expect(s.page.getByText("Approved set")).toBeVisible();
    await s.capture("approved-23-tiles");

    const project = openFixture(resolve(s.root, "godot"), godot);
    const files = await firstDelivery(s, project);
    const terrain =
      /terrain_set_0\/terrain_0\/name = "(?<name>[^"]+)"/u.exec(
        readFileSync(files.resource, "utf-8")
      )?.groups?.name ?? "";
    expect(terrain).not.toBe("");
    const first = paintMap(s, project, files.tileSet, terrain, [
      { from: [1, 2], to: [8, 5] },
      { from: [3, 2], to: [6, 3] },
      { from: [4, 1], to: [7, 2] },
    ]);
    expect(first.check.terrainTiles).toHaveLength(23);
    keepTileSet("r1", files.resource);
    addPhysicsLayer(project);
    const edited = check(project);
    expect(edited.physicsLayers).toEqual([{ layer: 8, mask: 1 }]);
    expect(edited.uid).toBe(first.check.uid);
    evidence("godot-edited-check", edited);
    keepTileSet("godot-edited", files.resource);
    const old = hashes(files);

    await inSequence(
      [
        {
          action: "Add extra tiles",
          review: "23 + 6 extra",
          tiles: 29,
          revision: 2,
        },
        {
          action: "Add thin pieces",
          review: "47 + 6 extra",
          tiles: 53,
          revision: 3,
        },
      ],
      async ({ action, review, tiles, revision }) => {
        await press(s, /^Back to /u);
        await press(s, action);
        await expect(s.page.getByText(review, { exact: true })).toBeVisible();
        await s.capture(`r${revision}-review`);
        await press(s, /^Approve C-/u);
        await expect(
          s.page.getByText(new RegExp(`^R${revision} · from`, "u"))
        ).toBeVisible();
        await s.capture(`r${revision}-approved`);
        await press(s, "Send to Godot");
        await expect(heading(s, "Deliver to Godot")).toBeVisible();
        await s.capture(`r${revision}-redelivery-preview`);
        await press(s, "Redeliver 2 files");
        await receipt(s, `r${revision}-redelivery-receipt`, 2);

        const next = hashes(files);
        evidence(`r${revision}-file-hashes`, { before: old, after: next });
        keepTileSet(`r${revision}`, files.resource);
        expect(next.scene).toBe(old.scene);
        reimport(project);
        const after = saveMap(s, project, `r${revision}`);
        expect(after.check.terrainTiles).toHaveLength(tiles);
        expect(after.check.cells).toEqual(first.check.cells);
        expect(after.check.sourceIds).toEqual(first.check.sourceIds);
        expect(after.check.uid).toBe(edited.uid);
        expect(after.check.physicsLayers).toEqual(edited.physicsLayers);
        const different = changedPixels(first, after);
        expect(different).toBe(0);
        expect(after.render.pixels).toBe(first.render.pixels);
        s.note(
          `R${revision} kept every coordinate and alternative for ${first.check.cells.length} painted cells, changed ${different} rendered pixels, and kept Godot physics layer ${JSON.stringify(after.check.physicsLayers)}.`
        );
      }
    );
  } finally {
    await s.close();
  }
});
