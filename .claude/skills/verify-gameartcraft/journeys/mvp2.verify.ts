import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";

import { goOffline } from "../../../../apps/desktop/tests/offline-codex-environment";
import { activate, launchApp, resize, scratchRoot, test } from "../harness";
import type { Session } from "../harness";
import { approveSliceReskin } from "./animation-reskin.steps";
import {
  clipEditor,
  editSavedClip,
  hashFolder,
  opaqueBounds,
  openProject,
  setClipPixel,
} from "./clip-editing.steps";
import { checkGodotWalk, godotClipFixture } from "./godot-clip.engine";
import { checkGodotEffect } from "./godot-effect.engine";
import {
  addState,
  button,
  correctWaiting,
  generateKit,
  godot,
  heading,
  keep,
  openKit,
  press,
  readManifest,
  recordOpened,
  redeliver,
} from "./godot-kit.steps";
import { buildThemeScene } from "./godot-theme.engine";
import {
  changedNames,
  chooseMitr,
  delivered,
  kitOf,
  panelMargins,
  setMargins,
  checkThemeScene,
} from "./godot-theme.steps";
import {
  check,
  compare,
  layScene,
  openFixture,
  paint,
  reimport,
  render,
} from "./godot-tileset.engine";
import type { Layer, Snapshot } from "./godot-tileset.engine";
import {
  approveTerrain,
  chooseGodot,
  deliverNew,
  rebuildFromDelivery,
  redeliverAtlas,
} from "./godot-tileset.steps";
import { requests, selectAsset } from "./mvp-journey-helpers";
import { createReferenceSet } from "./reference-sets.steps";
import {
  approvedRevision,
  approvedWalk,
  assertCells,
  sheetView,
} from "./sprite-sheet.steps";
import {
  approvePlatform,
  buildTerrain,
  expectReady,
  hash,
  makeTextures,
  openTilesets,
  redraw,
  terrainTextures,
  tilesetItem,
} from "./terrain.steps";
import {
  addPart,
  alphaLevels,
  drawnLevels,
  expectLevels,
  generateEffect,
  partColours,
  savedEffects,
  stained,
  status,
} from "./vfx.steps";

/** AI requests that make the sample project. Everything after is local. */
const sent = 12;
const walkName = "knight_knight_walk";
const walkScene = "walk.tscn";
const effectName = "forest_ward";

const evidence = (name: string) => test.info().outputPath(name);
const gameOf = (s: Session) => resolve(s.root, "game");

/** Every job in the app's journal, as saved. */
function journal(s: Session) {
  const database = new DatabaseSync(resolve(s.root, "user-data/jobs.sqlite3"), {
    readOnly: true,
  });
  try {
    return database
      .prepare("SELECT job_id, snapshot FROM jobs ORDER BY job_id")
      .all()
      .map((row) => ({ ...row }));
  } finally {
    database.close();
  }
}

/** Addresses outside this computer that the app talks to, checked on Windows. */
async function outsideConnections(s: Session) {
  if (process.platform !== "win32") {
    return [];
  }
  const pids = await s.app.evaluate(({ app }) =>
    app.getAppMetrics().map(({ pid }) => String(pid))
  );
  return ["TCP", "TCPv6"]
    .flatMap((protocol) =>
      execFileSync("netstat.exe", ["-ano", "-p", protocol], {
        encoding: "utf-8",
        windowsHide: true,
      }).split(/\r?\n/u)
    )
    .map((line) => line.trim().split(/\s+/u))
    .filter(
      (columns) =>
        pids.includes(columns[4] ?? "") &&
        !/^(?:127\.|0\.0\.0\.0|\[::1?\])/u.test(columns[2] ?? "")
    );
}

/** The sheet of the walk under the name this project gives it. */
function walkRevision(s: Session, number: number) {
  const revision = approvedRevision(s.projectFolder, number, "Knight walk");
  return {
    ...revision,
    sheet: resolve(dirname(revision.sheet), `${walkName}.png`),
  };
}

/** Plays the delivered walk in a copy of the game that holds the same scene. */
function playWalk(
  s: Session,
  label: string,
  approved: ReturnType<typeof approvedWalk>
) {
  const copy = resolve(s.root, `walk-${label}`);
  mkdirSync(resolve(copy, "gameartcraft"), { recursive: true });
  const game = gameOf(s);
  copyFileSync(
    resolve(godotClipFixture, "project.godot"),
    resolve(copy, "project.godot")
  );
  copyFileSync(resolve(game, walkScene), resolve(copy, "proof.tscn"));
  writeFileSync(
    resolve(copy, "check.gd"),
    readFileSync(resolve(godotClipFixture, "check.gd"), "utf-8").replaceAll(
      "knight_walk",
      walkName
    )
  );
  for (const type of ["png", "tres"]) {
    const file = `gameartcraft/${walkName}.${type}`;
    copyFileSync(resolve(game, file), resolve(copy, file));
  }
  expect(readFileSync(resolve(game, `gameartcraft/${walkName}.png`))).toEqual(
    approved.verifiedPng
  );
  return checkGodotWalk(
    godot,
    copy,
    { ...approved.expected, animation: "knight_walk" },
    evidence(`walk-${label}-godot.json`)
  );
}

/** Plays the delivered effect over snow and cave, and reads what is drawn. */
function playEffect(s: Session) {
  const pictures = checkGodotEffect(godot, resolve(s.root, "effect"), {
    game: gameOf(s),
    name: effectName,
    report: evidence("effect-godot.json"),
  });
  for (const [ground, picture] of Object.entries(pictures)) {
    copyFileSync(picture, evidence(`effect-${ground}-godot.png`));
  }
}

/** Visible pixels that lean towards the magenta the sheet was drawn on. */
function pinkPixels(png: PNG) {
  let count = 0;
  for (let at = 0; at < png.data.length; at += 4) {
    const [r = 0, g = 0, b = 0, a = 0] = png.data.subarray(at, at + 4);
    if (a > 0 && Math.min(r, b) - g > 24) {
      count += 1;
    }
  }
  return count;
}

const near = (pixel: number[], colour: number[], reach: number) =>
  colour.every((value, at) => Math.abs(value - (pixel[at] ?? 0)) <= reach);

/** Visible pixels in the ring's own colour, and those in no part's colour. */
function partPixels(png: PNG) {
  const { ring, all } = partColours();
  const visible = Array.from({ length: png.data.length / 4 }, (_, index) => [
    ...png.data.subarray(index * 4, index * 4 + 4),
  ]).filter((pixel) => (pixel[3] ?? 0) > 0);
  return {
    visible: visible.length,
    ring: visible.filter((pixel) => near(pixel, ring, 6)).length,
    foreign: visible.filter(
      (pixel) => !all.some((colour) => near(pixel, colour, 24))
    ).length,
  };
}

const mapLayer = (tileSet: string): Layer => ({ name: "Map", tileSet });

function readMap(game: string, tileSet: string, label: string): Snapshot {
  const project = { dir: game, godot };
  const report = check(project, mapLayer(tileSet));
  expect(report, label).toMatchObject({
    empty: 0,
    missing: 0,
    mismatches: [],
  });
  return { check: report, render: render(project, evidence(`${label}.png`)) };
}

async function makeTerrain(s: Session) {
  const { page } = s;
  await openTilesets(page);
  const grass = await makeTextures(s, terrainTextures.slice(0, 2), 4);
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText("Platform", { exact: true })
    .click();
  await approvePlatform(s, 6);
  await press(s, "New tileset");
  await buildTerrain(page, "Grass", "Dirt");
  await press(s, "Build 32 tiles");
  await expectReady(page);
  await approveTerrain(s);
  const project = openFixture(gameOf(s), godot);
  await chooseGodot(s, project);
  const files = await deliverNew(s, project, "grass-dirt");
  const layer = mapLayer(files.tileSet);
  layScene(project, [layer]);
  paint({
    project,
    layer,
    terrain: "Dirt",
    strokes: [
      { from: [0, 0], to: [6, 5] },
      { from: [2, 2], to: [4, 3], terrain: "Grass" },
      { from: [3, 1], to: [3, 4], terrain: "Grass" },
    ],
  });
  return { grass, files, map: readMap(project.dir, files.tileSet, "map-r1") };
}

/** Library stays on a delivery until the user leaves it. */
async function leaveDelivery(s: Session) {
  const place = s.page.getByRole("navigation", { name: "Delivery location" });
  await activate(place.getByRole("button").first());
  await expect(place).toBeHidden();
}

async function deliverFirstWalk(s: Session) {
  const editor = await editSavedClip(s, /^Edit clip Knight walk, A-/u);
  await editor.press("Make sheet");
  await assertCells(sheetView(s), [1, 2, 3, 4, 5, 6]);
  await activate(
    sheetView(s).getByRole("button", { name: "Continue to Godot…" })
  );
  await press(s, "Deliver 2 files");
  await expect(heading(s, "Delivered to Godot")).toBeVisible();
  await s.capture("walk-first-delivery");
  // The user's own scene shows the clip by its path.
  writeFileSync(
    resolve(gameOf(s), walkScene),
    readFileSync(resolve(godotClipFixture, "proof.tscn"), "utf-8")
      .replace("gameartcraft/knight_walk.tres", `gameartcraft/${walkName}.tres`)
      .replace('&"walk"', '&"knight_walk"')
      .replace('autoplay = "walk"', 'autoplay = "knight_walk"')
  );
  await leaveDelivery(s);
}

async function makeKit(s: Session) {
  const { page } = s;
  // Generate still holds the reskin, which has no kit choice.
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page
    .getByRole("group", { name: "Start from" })
    .getByRole("button")
    .first()
    .click();
  await generateKit(s, ["Panel", "Frame", "Ready"], 7);
  await keep(s);
  const rail = page.getByRole("complementary", { name: "Kit pieces" });
  await activate(rail.getByRole("button", { name: /^Frame/u }));
  await keep(s);
  await activate(rail.getByRole("button", { name: /^Ready/u }));
  await keep(s);
  await openKit(s);
  await addState(s, "Waiting", 10);
  await openKit(s);
  await addState(s, "Unavailable", 11);
  await setMargins(s);
  await press(s, "Go to Godot export");
  await press(s, "Deliver 7 files");
  await expect(heading(s, "Asset manifest")).toBeVisible({ timeout: 20_000 });
  await s.capture("kit-first-delivery");
  buildThemeScene({ dir: gameOf(s), godot }, kitOf(panelMargins));
  const theme = checkThemeScene(s);
  copyFileSync(theme.png, evidence("theme-first.png"));
  return { files: delivered(gameOf(s)), manifest: readManifest(gameOf(s)) };
}

/** Everything that needs Codex, in one project and one Godot game. */
async function makeSampleProject(s: Session) {
  await approveSliceReskin(s);
  const terrain = await makeTerrain(s);
  await deliverFirstWalk(s);
  const kit = await makeKit(s);
  s.plan(sent, "ok", stained);
  await createReferenceSet(s, "Spell parts");
  await addPart(s, "part_glow", 1);
  await addPart(s, "part_ring", 2);
  await addPart(s, "part_sparks", 3);
  await generateEffect(s);
  await expect(
    s.page.getByRole("region", { name: "Effect review" })
  ).toContainText("pink rim left from the background");
  await s.capture("effect-with-a-rim");
  expect(requests(s)).toBe(String(sent));
  return { terrain, kit };
}

async function editWalkOffline(s: Session) {
  const editor = await editSavedClip(s, /^Edit clip Knight walk, A-/u);
  await editor.mode("Timeline");
  await editor.select(3);
  const onion = editor.stage.getByRole("button", { name: "Onion skin" });
  await expect(onion).toHaveAttribute("aria-pressed", "true");
  await expect(editor.stage.getByText("F2 before")).toBeVisible();
  await expect(editor.stage.getByText("F4 after")).toBeVisible();
  await s.capture("offline-onion-skin");
  await editor.select(5);
  await editor.press("Hidden");
  await editor.select(1);
  await editor.press("2× 160");
  await expect(editor.frame(1)).toHaveAccessibleName("F1, 160 ms");
  await s.capture("offline-timeline");

  await editor.mode("Align");
  const r1 = walkRevision(s, 1);
  for (const { id, pose, hidden } of r1.state.frames) {
    if (id !== 5 && !hidden) {
      const picture = PNG.sync.read(
        readFileSync(resolve(r1.pictures, `pose-${pose + 1}.png`))
      );
      // oxlint-disable-next-line eslint/no-await-in-loop -- The inspector follows the selected frame.
      await editor.frame(id).click();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Apply each pivot before selecting the next frame.
      await setClipPixel(
        editor.surface.getByRole("spinbutton", { name: `F${id} pivot y` }),
        opaqueBounds(picture).bottom + 1
      );
    }
  }
  await s.capture("offline-align");
  await editor.press(/^Approve as R2/u);
  await editor.press("Approve new Revision");
  await expect(editor.bar).toContainText("R2 is saved");
  await editor.press("Make sheet");
  const visibleIds = [1, 2, 3, 4, 6];
  await assertCells(sheetView(s), visibleIds);
  await s.capture("offline-sprite-sheet");
  const approved = approvedWalk(walkRevision(s, 2), {
    visibleIds,
    hiddenIds: [5],
    durationMs: [160, 80, 80, 80, 80],
  });

  const scene = resolve(gameOf(s), walkScene);
  const sceneBytes = readFileSync(scene);
  await activate(
    sheetView(s).getByRole("button", { name: "Continue to Godot…" })
  );
  await expect(s.page.getByText(walkScene, { exact: true })).toBeVisible();
  await press(s, /^Redeliver /u);
  await expect(heading(s, "Delivered to Godot")).toBeVisible();
  await s.capture("offline-walk-redelivered");
  expect(readFileSync(scene)).toEqual(sceneBytes);
  const foot = playWalk(s, "r2", approved);
  s.note(
    `Offline: Knight walk R2 hides F5 and holds F1 for 160 ms. Godot played five frames from the same scene, with the foot at ${foot?.join(", ")}.`
  );
  await leaveDelivery(s);
}

async function rebuildTerrainOffline(
  s: Session,
  { files, map }: Awaited<ReturnType<typeof makeTerrain>>
) {
  const { page } = s;
  await openTilesets(page);
  await expect(tilesetItem(s, "Grass Dirt")).toContainText("Out of date");
  await expect(
    page.getByRole("navigation", { name: "Tilesets" }).getByText("Out of date")
  ).toHaveCount(1);
  await s.capture("offline-old-atlas");
  await page
    .getByRole("navigation", { name: "Tilesets" })
    .getByRole("button", { name: /23 tiles/u })
    .first()
    .click();
  await expect(page.getByText("144 of 144")).toBeVisible();
  await expect(page.locator(".tilesets-stage-ground canvas")).toBeVisible();
  await s.capture("offline-platform-seams");

  const old = [files.resource, files.scene, files.atlas].map(hash);
  await activate(tilesetItem(s, "Grass Dirt"));
  await expect(button(page, "Rebuild atlas")).toBeVisible();
  await s.capture("offline-old-and-new-source");
  await rebuildFromDelivery(s);
  await redeliverAtlas(s, files.atlas);
  const next = [files.resource, files.scene, files.atlas].map(hash);
  expect(next.slice(0, 2)).toEqual(old.slice(0, 2));
  expect(next[2]).not.toBe(old[2]);
  reimport({ dir: gameOf(s), godot });
  const after = readMap(gameOf(s), files.tileSet, "map-r2");
  compare(map, after);
  s.note(
    `Offline: only the grass atlas was old. Its rebuild changed the PNG; the TileSet, the scene and all ${after.check.cells.length} painted cells stayed.`
  );
}

async function redeliverWaitingOffline(
  s: Session,
  first: Awaited<ReturnType<typeof makeKit>>
) {
  const { page } = s;
  await openKit(s);
  await press(s, "Open Nine-slice");
  await chooseMitr(page);
  const slices = page.getByRole("region", { name: "Nine-slice", exact: true });
  for (const [name, width, title] of [
    ["Narrow panel", 64, "Eşyalar"],
    ["Wide panel", 112, "Görev eşyaları"],
  ] as const) {
    const panel = slices.getByRole("region", { name, exact: true });
    // oxlint-disable-next-line eslint/no-await-in-loop -- Two panels on one page.
    await expect(
      panel.getByRole("img", { name: `${name}, ${width} × 64 px` })
    ).toBeVisible();
    // oxlint-disable-next-line eslint/no-await-in-loop -- See above.
    await expect(panel.locator(".nine-slice-title")).toHaveText(title);
    // oxlint-disable-next-line eslint/no-await-in-loop -- See above.
    await expect(panel.getByText(/^Fits, \d+ px free$/u)).toBeVisible();
  }
  await s.capture("offline-nine-slice");

  const game = gameOf(s);
  const scene = resolve(game, "theme_proof.tscn");
  const sceneBytes = readFileSync(scene);
  const correction = await correctWaiting(s);
  await openKit(s);
  await press(s, "Go to Godot export");
  await redeliver(
    s,
    "Deliver Waiting",
    "Redeliver Waiting",
    "offline-redeliver-waiting"
  );
  await expect(heading(s, "Waiting updated")).toBeVisible({ timeout: 20_000 });
  await s.capture("offline-waiting-updated");
  expect(changedNames(first.files, delivered(game))).toEqual([
    "ui_manifest.json",
    "ui_waiting.png",
  ]);
  const now = readManifest(game);
  for (const before of first.manifest.files) {
    const after = now.files.find(({ piece }) => piece === before.piece);
    if (before.piece === "waiting") {
      expect(after?.path).toBe(before.path);
      expect(readFileSync(before.file)).toEqual(correction.bytes);
    } else {
      expect(after).toEqual(before);
    }
  }
  await leaveDelivery(s);
  await openKit(s);
  await press(s, "‹ All Assets");
  const ready = await selectAsset(page, "Brass UI Kit · Ready");
  await activate(ready.getByRole("button", { name: "Review export" }));
  await press(s, "Open asset manifest");
  await expect(heading(s, "Asset manifest")).toBeVisible();
  const opened = await recordOpened(s);
  const states = ["ui_ready.png", "ui_unavailable.png", "ui_waiting.png"];
  for (const [index, file] of states.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- One at a time, in order.
    await press(s, `Open file ${file}`);
    // oxlint-disable-next-line eslint/no-await-in-loop -- See above.
    await expect.poll(() => opened().length).toBe(index + 1);
  }
  expect(opened().map((path) => resolve(path))).toEqual(
    states.map((file) => resolve(dirname(now.path), file))
  );
  const theme = checkThemeScene(s);
  copyFileSync(theme.png, evidence("theme-waiting-updated.png"));
  expect(readFileSync(scene)).toEqual(sceneBytes);
  copyFileSync(now.path, evidence("ui_manifest.json"));
  s.note(
    "Offline: only ui_waiting.png and ui_manifest.json changed. Every manifest path led to its PNG, and the same Godot scene showed the new Waiting."
  );
}

async function finishEffectOffline(s: Session) {
  const { page } = s;
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  const back = button(page, "‹ Jobs");
  const all = button(page, "Show all jobs");
  const jobs = page.getByRole("navigation", { name: "Generation jobs" });
  await expect(back.or(all).or(jobs).first()).toBeVisible();
  if (await back.isVisible()) {
    await activate(back);
  }
  if (await all.isVisible()) {
    await activate(all);
  }
  await activate(jobs.getByRole("button", { name: /protective forest ward/u }));
  const review = page.getByRole("region", { name: "Effect review" });
  for (const ground of ["snow", "cave"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Two pictures of one frame.
    await expect(
      review.getByRole("img", { name: new RegExp(` on ${ground}, `, "u") })
    ).toBeVisible();
  }
  const position = review.getByLabel("Position");
  await expect(position).not.toHaveText((await position.textContent()) ?? "");
  await s.capture("offline-effect-with-a-rim");
  await activate(button(page, "Clean the edges"));
  await activate(button(page, /^Clean the .+ rim$/u));
  await expect(status(page)).toContainText("The rim is gone in all 8 frames");
  await expect(status(page)).toContainText("0 px erased");
  await s.capture("offline-effect-cleaned");
  await activate(button(page, "Save as new Candidate"));
  await expect(status(page)).toContainText(/C-\w+ saved · SRC-\w+ unchanged/u);
  const [clean] = savedEffects(s);
  if (clean === undefined) {
    throw new Error("The clean copy is not in the project folder");
  }
  expect(clean.record.aiRequests).toBe(0);
  expectLevels(alphaLevels(clean.frames), drawnLevels);

  // Library still has the kit's manifest open. The approval has to replace it.
  await activate(button(page, /^Approve C-/u));
  const editor = clipEditor(s);
  const panel = editor.surface.getByRole("region", { name: "Approve as R1" });
  await panel.getByRole("textbox").fill("Forest Ward");
  await editor.press("Approve new Asset", panel);
  await expect(editor.bar).toContainText("R1 is saved");
  await editor.press("Make sheet");
  await assertCells(sheetView(s), [1, 2, 3, 4, 5, 6, 7, 8]);
  await s.capture("offline-effect-sheet");
  await activate(
    sheetView(s).getByRole("button", { name: "Continue to Godot…" })
  );
  await press(s, "Deliver 2 files");
  await expect(heading(s, "Delivered to Godot")).toBeVisible();
  await s.capture("offline-effect-delivered");

  const file = resolve(gameOf(s), `gameartcraft/${effectName}.png`);
  const sheet = PNG.sync.read(readFileSync(file));
  copyFileSync(file, evidence(`${effectName}.png`));
  for (const [index, frame] of clean.frames.entries()) {
    const cell = new PNG({ width: 96, height: 96 });
    PNG.bitblt(sheet, cell, index * 96, 0, 96, 96, 0, 0);
    expect(cell.data.equals(PNG.sync.read(readFileSync(frame)).data)).toBe(
      true
    );
  }
  const pink = [
    pinkPixels(PNG.sync.read(readFileSync(stained))),
    pinkPixels(sheet),
  ];
  expect(pink[1]).toBe(0);
  // Where ring and sparks meet, a few pixels hold a mix of both colours.
  const colours = partPixels(sheet);
  expect(colours.ring).toBeGreaterThan(8000);
  expect(colours.foreign / colours.visible).toBeLessThan(0.005);
  playEffect(s);
  s.note(
    `Offline: the rim was cleaned without erasing a pixel. The one transparent sheet kept all ${drawnLevels.length} partial alpha levels, and Godot drew it over snow and cave. Pink pixels in the AI sheet, background included, and in the delivery: ${pink.join(", ")}. ${colours.ring} of ${colours.visible} visible pixels have the ring's own colour and ${colours.foreign} are in no part's colour.`
  );
}

test("accepts MVP 2 in one project and repeats its local work offline", async () => {
  test.skip(godot === "", "Set GAC_VERIFY_GODOT to the Godot 4.8 executable.");
  test.setTimeout(900_000);
  const root = scratchRoot();
  let s = await launchApp({ codex: "fake", fakeImage: stained, root });
  let jobs: ReturnType<typeof journal> = [];
  try {
    s.page.setDefaultTimeout(15_000);
    const { terrain, kit } = await makeSampleProject(s);
    const grass = await redraw(s.page, terrain.grass, { hue: 40 });
    await s.close({ keepRoot: true });
    // Another program saves a different grass while the app is closed.
    writeFileSync(terrain.grass, grass);
    jobs = journal(s);
    expect(jobs.length).toBeGreaterThan(0);

    s = await launchApp({ codex: "offline", root });
    await goOffline(s.page, resolve(root, "bin"));
    await resize(s.app, s.page, [1440, 900]);
    const packaged = await s.app.evaluate(({ app }) => app.isPackaged);
    s.note(`The app is ${packaged ? "the packaged" : "a development"} build.`);
    await openProject(s);
    s.page.setDefaultTimeout(15_000);
    await editWalkOffline(s);
    expect(await outsideConnections(s)).toEqual([]);
    await rebuildTerrainOffline(s, terrain);
    await redeliverWaitingOffline(s, kit);
    await finishEffectOffline(s);
    expect(await outsideConnections(s)).toEqual([]);

    await s.page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(
      s.page
        .getByText("Offline. Generation and AI Edit require a connection.")
        .filter({ visible: true })
        .first()
    ).toBeVisible();
    await s.capture("offline-generate-is-off");
    expect(requests(s)).toBe(String(sent));
    expect(existsSync(resolve(root, "provider-called"))).toBe(false);
  } finally {
    await s.close({ keepRoot: true });
  }
  try {
    expect(journal(s)).toEqual(jobs);
    s.note(
      `Offline: the journal kept its ${jobs.length} jobs unchanged, Codex was never started and the request count stayed ${sent}.${process.platform === "win32" ? " The app's processes had no connection outside this computer." : ""}`
    );
    writeFileSync(
      evidence("project-files.json"),
      JSON.stringify(hashFolder(s.projectFolder), null, 2)
    );
    cpSync(resolve(gameOf(s), "gameartcraft"), evidence("game"), {
      recursive: true,
      filter: (path) => !path.endsWith(".import"),
    });
    expect(readdirSync(evidence("game"))).toContain("brass_ui_kit");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
