import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";

import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import { press } from "./godot-kit.steps";
import {
  addPhysicsLayer,
  check,
  compare,
  expectSameLinks,
  layScene,
  openFixture,
  paint,
  reimport,
  render,
} from "./godot-tileset.engine";
import type { Layer, Snapshot, Stroke } from "./godot-tileset.engine";
import {
  approveTerrain,
  chooseGodot,
  deliverNew,
  rebuildFromDelivery,
  receipt,
  redeliverAtlas,
  terrainName,
} from "./godot-tileset.steps";
import {
  approvePlatform,
  buildTerrain,
  button,
  createTilesetProject,
  expectReady,
  hash,
  makeTextures,
  openTilesets,
  redraw,
  terrainTextures,
  tilesetItem,
} from "./terrain.steps";

const godot = process.env.GAC_VERIFY_GODOT ?? "";
const contentSize = [1440, 900] as const;

type Project = ReturnType<typeof openFixture>;

test.describe.configure({ mode: "parallel" });

async function firstDelivery(s: Session, project: Project) {
  await chooseGodot(s, project);
  return await deliverNew(s, project, "first-delivery");
}

function evidence(name: string, value: unknown) {
  writeFileSync(
    test.info().outputPath(`${name}.json`),
    JSON.stringify(value, null, 2)
  );
}

function checkMap(s: Session, project: Project, layer: Layer, label: string) {
  const report = check(project, layer);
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
  expect.soft(report.empty, label).toBe(0);
  expect.soft(report.missing, label).toBe(0);
  expect.soft(report.mismatches, label).toEqual([]);
  return report;
}

function renderMap(project: Project, label: string) {
  const picture = render(project, test.info().outputPath(`${label}-map.png`));
  evidence(`${label}-render`, picture);
  copyFileSync(
    resolve(project.dir, "proof.tscn"),
    test.info().outputPath(`${label}-map.tscn`)
  );
  return picture;
}

const onlyLayer = (tileSet: string): Layer => ({ name: "Map", tileSet });

function saveMap(
  s: Session,
  project: Project,
  tileSet: string,
  label: string
): Snapshot {
  return {
    check: checkMap(s, project, onlyLayer(tileSet), label),
    render: renderMap(project, label),
  };
}

function brush(
  s: Session,
  project: Project,
  layer: Layer,
  terrain: string,
  strokes: Stroke[],
  label = "brush"
) {
  const painted = paint({ project, strokes, terrain, layer });
  evidence(label, { ...painted, plan: strokes, terrain, layer });
  s.note(
    `Godot's ${painted.brush} committed ${painted.strokes} strokes and saved ${painted.cells} cells on ${layer.name}.`
  );
}

function paintMap(
  s: Session,
  project: Project,
  tileSet: string,
  terrain: string,
  strokes: Stroke[]
) {
  layScene(project, [onlyLayer(tileSet)]);
  brush(s, project, onlyLayer(tileSet), terrain, strokes);
  return saveMap(s, project, tileSet, "r1");
}

/** Atlas tiles, each counted once. */
const pictures = (report: Snapshot["check"]) =>
  report.terrainTiles.filter(({ alternative }) => alternative === 0).length;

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

/** Pixels that differ, inside and outside an area of the scene. */
function changedPixels(
  { render: before }: Pick<Snapshot, "render">,
  { render: after }: Pick<Snapshot, "render">,
  area?: { at: readonly [number, number]; size: readonly [number, number] }
) {
  expect(after.size).toEqual(before.size);
  expect(after.origin).toEqual(before.origin);
  const first = PNG.sync.read(readFileSync(before.png));
  const second = PNG.sync.read(readFileSync(after.png)).data;
  const changed = { inside: 0, outside: 0 };
  for (let index = 0; index < first.data.length; index += 4) {
    if (first.data.readUInt32LE(index) !== second.readUInt32LE(index)) {
      const pixel = index / 4;
      const x = (pixel % first.width) + before.origin[0];
      const y = Math.floor(pixel / first.width) + before.origin[1];
      const inside =
        area === undefined ||
        (x >= area.at[0] &&
          y >= area.at[1] &&
          x < area.at[0] + area.size[0] &&
          y < area.at[1] + area.size[1]);
      changed[inside ? "inside" : "outside"] += 1;
    }
  }
  return changed;
}

/** Leaves a delivery for the list. */
async function allTilesets(s: Session) {
  await activate(s.page.getByRole("button", { name: "Tilesets", exact: true }));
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
    await approveTerrain(s);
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
    await expect(tilesetItem(s, "Grass on dirt")).toContainText("Out of date");
    await activate(tilesetItem(s, "Grass on dirt"));
    await expect(button(s.page, "Rebuild atlas")).toBeVisible();
    await s.capture("out-of-date");
    await rebuildFromDelivery(s);
    await redeliverAtlas(s, files.atlas);
    const next = hashes(files);
    evidence("file-hashes", { before: old, after: next });
    keepTileSet("r2", files.resource);
    expect(next.resource).toBe(old.resource);
    expect(next.scene).toBe(old.scene);
    expect(next.atlas).not.toBe(old.atlas);

    reimport(project);
    const after = saveMap(s, project, files.tileSet, "r2");
    compare(before, after);
    s.note(
      `The same map changed ${changedPixels(before, after).inside} rendered pixels. The atlas SHA-256 changed and the TileSet and scene SHA-256 matched R1.`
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
    await approvePlatform(s, 1);

    const project = openFixture(resolve(s.root, "godot"), godot);
    const files = await firstDelivery(s, project);
    const terrain = terrainName(files.resource);
    const first = paintMap(s, project, files.tileSet, terrain, [
      { from: [1, 2], to: [8, 5] },
      { from: [4, 1], to: [7, 2] },
    ]);
    expect(pictures(first.check)).toBe(23);
    keepTileSet("r1", files.resource);
    addPhysicsLayer(project, onlyLayer(files.tileSet));
    const edited = check(project, onlyLayer(files.tileSet));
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
        await press(s, "Deliver to Godot…");
        await expect(button(s.page, "Redeliver 2 files")).toBeVisible();
        await s.capture(`r${revision}-redelivery-preview`);
        await press(s, "Redeliver 2 files");
        await receipt(s, `r${revision}-redelivery-receipt`, 2);

        const next = hashes(files);
        evidence(`r${revision}-file-hashes`, { before: old, after: next });
        keepTileSet(`r${revision}`, files.resource);
        expect(next.scene).toBe(old.scene);
        reimport(project);
        const after = saveMap(s, project, files.tileSet, `r${revision}`);
        expect(pictures(after.check)).toBe(tiles);
        expect(after.check.cells).toEqual(first.check.cells);
        expect(after.check.sourceIds).toEqual(first.check.sourceIds);
        expect(after.check.uid).toBe(edited.uid);
        expect(after.check.physicsLayers).toEqual(edited.physicsLayers);
        const different = changedPixels(first, after).inside;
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

/** A ground of the lower texture with a cross of the upper one. */
const patch = (upper: string): Stroke[] => [
  { from: [0, 0], to: [6, 5] },
  { from: [2, 2], to: [4, 3], terrain: upper },
  { from: [3, 1], to: [3, 4], terrain: upper },
];

test("accept the terrain delivery slice in one project", async () => {
  test.skip(godot === "", "Set GAC_VERIFY_GODOT to the Godot 4.8 executable.");
  test.setTimeout(300_000);
  const s = await launchApp({ codex: "fake" });
  try {
    await resize(s.app, s.page, contentSize);
    await createTilesetProject(s);
    const grass = await makeTextures(s, terrainTextures.slice(0, 3));
    await buildTerrain(s.page, "Grass", "Dirt");
    await press(s, "Build 32 tiles");
    await expectReady(s.page);
    await approveTerrain(s);
    const project = openFixture(resolve(s.root, "godot"), godot);
    await chooseGodot(s, project);
    const grassFiles = await deliverNew(s, project, "grass-dirt");

    await allTilesets(s);
    await buildTerrain(s.page, "Stone", "Dirt");
    await press(s, "Build 32 tiles");
    await expectReady(s.page);
    await approveTerrain(s);
    await press(s, "Deliver to Godot…");
    const stoneFiles = await deliverNew(s, project, "stone-dirt");
    const [dirtInGrass, dirtInStone] = [grassFiles, stoneFiles].map(
      ({ atlas }) => {
        const picture = PNG.sync.read(readFileSync(atlas));
        const tile = new PNG({ width: 64, height: 64 });
        PNG.bitblt(picture, tile, 0, 0, 64, 64, 0, 0);
        return tile.data;
      }
    );
    expect(dirtInGrass.equals(dirtInStone)).toBe(true);
    s.note("Both atlases hold the same dirt tile, pixel for pixel.");

    await allTilesets(s);
    await s.page
      .getByRole("group", { name: "Kind of tileset" })
      .getByText("Platform", { exact: true })
      .click();
    await approvePlatform(s, 4);
    await press(s, "Deliver to Godot…");
    const platformFiles = await deliverNew(s, project, "platform");

    const grassSize = [7 * 64, 6 * 64] as const;
    const ground: Layer = { name: "Ground", tileSet: grassFiles.tileSet };
    const rocks: Layer = {
      name: "Rocks",
      tileSet: stoneFiles.tileSet,
      at: [grassSize[0], 0],
    };
    const platform: Layer = {
      name: "Platform",
      tileSet: platformFiles.tileSet,
      at: [2 * 64, -5 * 64],
    };
    const layers = [ground, rocks, platform];
    layScene(project, layers);
    brush(s, project, ground, "Dirt", patch("Grass"), "ground-brush");
    brush(s, project, rocks, "Dirt", patch("Stone"), "rocks-brush");
    brush(
      s,
      project,
      platform,
      terrainName(platformFiles.resource),
      [
        { from: [0, 1], to: [8, 3] },
        { from: [3, 0], to: [6, 1] },
      ],
      "platform-brush"
    );
    const checkAll = (label: string) =>
      layers.map((layer) =>
        checkMap(s, project, layer, `${label}-${layer.name.toLowerCase()}`)
      );
    const before = checkAll("r1");
    const beforeRender = renderMap(project, "r1");
    const old = hashes(grassFiles);
    const others = [stoneFiles, platformFiles].map(hashes);

    writeFileSync(grass, await redraw(s.page, grass, { hue: 40 }));
    await allTilesets(s);
    await expect(tilesetItem(s, "Grass on dirt")).toContainText("Out of date");
    await expect(tilesetItem(s, "Stone on dirt")).not.toContainText(
      "Out of date"
    );
    await activate(tilesetItem(s, "Grass on dirt"));
    await expect(button(s.page, "Rebuild atlas")).toBeVisible();
    await s.capture("out-of-date");
    await rebuildFromDelivery(s);
    await redeliverAtlas(s, grassFiles.atlas);

    const next = hashes(grassFiles);
    evidence("file-hashes", { before: old, after: next });
    expect(next.resource).toBe(old.resource);
    expect(next.scene).toBe(old.scene);
    expect(next.atlas).not.toBe(old.atlas);
    expect([stoneFiles, platformFiles].map(hashes)).toEqual(others);
    reimport(project);
    const after = checkAll("r2");
    for (const [index, report] of before.entries()) {
      expectSameLinks(report, after[index]);
    }
    const changed = changedPixels(
      { render: beforeRender },
      { render: renderMap(project, "r2") },
      { at: [0, 0], size: grassSize }
    );
    expect(changed.inside).toBeGreaterThan(0);
    expect(changed.outside).toBe(0);
    s.note(
      `The new grass changed ${changed.inside} rendered pixels of the grass map and none of the stone or platform map. The scene and every TileSet kept their SHA-256.`
    );
  } finally {
    await s.close();
  }
});
