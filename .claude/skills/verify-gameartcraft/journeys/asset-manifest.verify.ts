import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { uiManifestSchema } from "../../../../packages/contracts/src/exports/godot-ui-kit";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  activeTool,
  approve,
  editor,
  selectAsset,
  selectTool,
  sha256,
} from "./mvp-journey-helpers";

const godot = process.env.GAC_VERIFY_GODOT ?? "";
const art = (name: string) =>
  resolve(import.meta.dirname, "fixtures/ui-kit", `${name}.png`);
const sample = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-delivery"
);
const piecePictures = {
  Panel: "panel",
  Frame: "frame",
  Ready: "ready",
  Waiting: "wait",
  Unavailable: "u1",
} as const;
type Piece = keyof typeof piecePictures;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const press = async (s: Session, name: string | RegExp) => {
  await activate(button(s.page, name));
};
const heading = (s: Session, name: string) =>
  s.page.getByRole("heading", { name, exact: true });
const ledger = (s: Session) =>
  s.page.getByRole("region", { name: "What the manifest lists" });

async function oneCandidate(s: Session) {
  const fewer = button(s.page, "Fewer candidates");
  await fewer.click();
  await fewer.click();
  await fewer.click();
}

async function createKit(s: Session, parts: readonly Piece[]) {
  const { page } = s;
  await resize(s.app, page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await press(s, "Create project");
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await press(s, "Choose folder");
  await press(s, "Create project");
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByText("UI kit", { exact: true }).click();
  await page.getByLabel("Describe the look").fill("Worn brass edges.");
  await page.getByLabel("Kit name").fill("Brass UI Kit");
  await press(s, "Compact");
  for (const part of ["Panel", "Frame"] as const) {
    if (!parts.includes(part)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One form.
      await press(s, part);
    }
  }
  await oneCandidate(s);
  for (const [index, part] of parts.entries()) {
    s.plan(index + 1, "ok", art(piecePictures[part]));
  }
  await press(s, /^Generate .*Ready$/u);
}

const approvedSchema = z.object({ revisionId: z.string(), sha256: z.string() });

function approvedHashes(s: Session) {
  const assets = resolve(s.projectFolder, "assets");
  return readdirSync(assets)
    .filter((name) => name.startsWith("revision-"))
    .map((name) => {
      const record: unknown = JSON.parse(
        readFileSync(resolve(assets, name, "result.generation.json"), "utf-8")
      );
      const { sha256: saved } = approvedSchema.parse(record);
      expect(sha256(readFileSync(resolve(assets, name, "result.png")))).toBe(
        saved
      );
      return saved;
    });
}

/** Keeps the only candidate of the piece on screen. */
async function keep(s: Session) {
  const keepButton = button(s.page, /^Keep C-/u);
  await expect(keepButton).toBeVisible({ timeout: 30_000 });
  const before = approvedHashes(s).length;
  await activate(keepButton);
  const dialog = s.page.getByRole("dialog", { name: "Approve new Asset" });
  await activate(
    dialog.getByRole("button", { name: "Approve new Asset", exact: true })
  );
  await expect
    .poll(() => approvedHashes(s).length, { timeout: 20_000 })
    .toBe(before + 1);
}

async function openKit(s: Session) {
  await s.page.getByRole("tab", { name: "Library", exact: true }).click();
  const pieces = s.page.getByRole("complementary", { name: "Kit pieces" });
  const link = s.page
    .getByRole("navigation", { name: "UI kits" })
    .getByRole("button", { name: /^Brass UI Kit/u });
  // Library comes back to the manifest when the user left from there.
  const manifest = heading(s, "Asset manifest");
  await expect(pieces.or(link).or(manifest)).toBeVisible();
  if (await manifest.isVisible()) {
    await press(s, "Brass UI Kit");
  } else if (await link.isVisible()) {
    await activate(link);
  }
  await expect(pieces).toBeVisible();
}

/** From the kit in Library to a candidate of one state. */
async function generateState(s: Session, piece: Piece, request: number) {
  s.plan(request, "ok", art(piecePictures[piece]));
  const row = s.page
    .getByRole("complementary", { name: "Kit pieces" })
    .getByRole("button", { name: new RegExp(`^${piece}`, "u") });
  // The manifest leads to the missing state itself.
  if (await row.isVisible()) {
    await activate(row);
  }
  await press(s, `Generate ${piece}`);
  await s.page.getByLabel("What changes").fill("Another face, same button.");
  await oneCandidate(s);
  await press(s, "Generate 1 candidate");
  await expect(button(s.page, /^Keep C-/u)).toBeVisible({ timeout: 30_000 });
}

async function addState(s: Session, piece: Piece, request: number) {
  await generateState(s, piece, request);
  await keep(s);
}

/** Approves a Waiting with a hole in its face, at its own size. */
async function correctWaiting(s: Session) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  const back = button(page, "‹ All Assets");
  if (await back.isVisible()) {
    await activate(back);
  }
  const revision = await selectAsset(page, "Brass UI Kit · Waiting");
  await activate(
    revision.getByRole("button", { name: "Edit locally", exact: true })
  );
  await selectTool(page, "Eraser");
  const eraser = activeTool(page);
  const canvas = eraser.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("Missing Eraser canvas");
  }
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, y, { steps: 12 });
  await page.mouse.up();
  await activate(eraser.getByRole("button", { name: "Save as new Candidate" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "1 stroke erased · saved"
  );
  return await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u })
  );
}

function createGame(s: Session) {
  const game = resolve(s.root, "game");
  cpSync(sample, game, { recursive: true });
  return game;
}

async function chooseGame(s: Session, game: string) {
  await s.pickPath(game);
  await press(s, "Choose folder…");
  await press(s, "Use this project");
}

/** The manifest from disk, with every path followed to its PNG. */
function readManifest(game: string) {
  const folder = resolve(game, "gameartcraft/brass_ui_kit");
  const path = resolve(folder, "ui_manifest.json");
  const text = readFileSync(path, "utf-8");
  const manifest = uiManifestSchema.parse(JSON.parse(text));
  const files = Object.entries(manifest.pictures).map(([piece, listed]) => {
    const file = resolve(game, listed.path.replace("res://", ""));
    const bytes = readFileSync(file);
    const png = PNG.sync.read(bytes);
    expect([png.width, png.height]).toEqual([listed.width, listed.height]);
    expect(sha256(bytes)).toBe(listed.sha256);
    return {
      piece,
      ...listed,
      file,
      mtime: statSync(file).mtimeMs,
    };
  });
  return { path, text, files, names: readdirSync(folder).toSorted() };
}

/** Records what the app asks the system to open, and opens nothing. */
async function recordOpened(s: Session) {
  const marker = resolve(s.root, "opened.txt");
  writeFileSync(marker, "");
  await s.app.evaluate(({ shell }, markerPath) => {
    shell.openPath = async (path) => {
      process
        .getBuiltinModule("node:fs")
        .appendFileSync(markerPath, `${path}\n`);
      return await Promise.resolve("");
    };
  }, marker);
  return () =>
    readFileSync(marker, "utf-8")
      .split("\n")
      .filter((line) => line !== "");
}

const engineSchema = z.record(z.string(), z.string());

/** A scene of the user that shows every picture by its path. */
function laySceneOnce(game: string) {
  const scene = resolve(game, "states.tscn");
  if (existsSync(scene)) {
    return scene;
  }
  const { files } = readManifest(game);
  writeFileSync(
    scene,
    [
      "[gd_scene format=3]",
      ...files.map(
        ({ path, piece }) =>
          `[ext_resource type="Texture2D" path="${path}" id="${piece}"]`
      ),
      '[node name="States" type="Node2D"]',
      ...files.map(
        ({ piece }) =>
          `[node name="${piece}" type="Sprite2D" parent="."]\ntexture = ExtResource("${piece}")`
      ),
      "",
    ].join("\n\n")
  );
  return scene;
}

/** Godot's import gives clear pixels the colour of their neighbours, so only
 * what a player can see is compared. */
function visiblePixels(file: string) {
  const { data } = PNG.sync.read(readFileSync(file));
  for (let at = 0; at < data.length; at += 4) {
    if (data[at + 3] === 0) {
      data.fill(0, at, at + 3);
    }
  }
  return data;
}

/** Godot reads the manifest itself. Its paths and the scene's links lead to
 * the pixels of the delivered PNGs. */
function checkInGodot(s: Session, game: string) {
  if (godot === "") {
    s.note("Godot NOT run: GAC_VERIFY_GODOT is not set.");
    return;
  }
  const scene = laySceneOnce(game);
  const before = readFileSync(scene);
  writeFileSync(
    resolve(game, "read_manifest.gd"),
    `extends SceneTree
func pixels(texture: Texture2D) -> String:
	var image := texture.get_image()
	image.convert(Image.FORMAT_RGBA8)
	image.clear_mipmaps()
	for y in image.get_height():
		for x in image.get_width():
			if image.get_pixel(x, y).a == 0.0:
				image.set_pixel(x, y, Color(0, 0, 0, 0))
	var hashing := HashingContext.new()
	hashing.start(HashingContext.HASH_SHA256)
	hashing.update(image.get_data())
	return hashing.finish().hex_encode()

func _init() -> void:
	var text := FileAccess.get_file_as_string("res://gameartcraft/brass_ui_kit/ui_manifest.json")
	var manifest: Dictionary = JSON.parse_string(text)
	var scene: Node = load("res://states.tscn").instantiate()
	var found := {}
	for piece in manifest.pictures:
		found["manifest " + piece] = pixels(load(manifest.pictures[piece].path))
		found["scene " + piece] = pixels(scene.get_node(piece).texture)
	scene.free()
	print("MANIFEST " + JSON.stringify(found))
	quit()
`
  );
  const run = (...args: string[]) =>
    execFileSync(godot, ["--headless", "--path", game, ...args], {
      encoding: "utf-8",
      timeout: 90_000,
      windowsHide: true,
    });
  run("--import");
  const line = run("--script", "res://read_manifest.gd")
    .split(/\r?\n/u)
    .find((each) => each.startsWith("MANIFEST "));
  const read = engineSchema.parse(
    JSON.parse(line?.slice("MANIFEST ".length) ?? "null")
  );
  expect(read).toEqual(
    Object.fromEntries(
      readManifest(game).files.flatMap(({ piece, file }) => {
        const shown = sha256(visiblePixels(file));
        return [
          [`manifest ${piece}`, shown],
          [`scene ${piece}`, shown],
        ];
      })
    )
  );
  expect(readFileSync(scene)).toEqual(before);
  s.note(
    `Godot showed the delivered visible pixels at ${Object.keys(read).join(", ")}. The scene file did not change.`
  );
}

test("lists three approved states and updates one at the same path", async () => {
  test.setTimeout(240_000);
  let s = await launchApp({ codex: "fake", fakeImage: art("ready") });
  const { root } = s;
  try {
    const game = createGame(s);
    await createKit(s, ["Ready"]);
    await keep(s);
    await openKit(s);
    await s.capture("kit-with-missing-states");
    await press(s, "Asset manifest");
    await chooseGame(s, game);
    await expect(heading(s, "Manifest is not complete")).toBeVisible();
    await s.capture("nothing-delivered");
    await press(s, "Deliver Ready");
    await expect(
      ledger(s).getByText("1 of 3 states listed", { exact: true })
    ).toBeVisible({ timeout: 20_000 });
    await openKit(s);
    await addState(s, "Unavailable", 2);
    await openKit(s);
    await generateState(s, "Waiting", 3);
    await openKit(s);
    await press(s, "Asset manifest");
    await expect(
      s.page.getByText("1 of 3 states has a file · 2 are missing")
    ).toBeVisible();
    await expect(button(s.page, "Review Waiting")).toBeVisible();
    await expect(ledger(s).getByText("No file yet")).toHaveCount(2);
    await s.capture("missing-states");
    await press(s, "Deliver Unavailable");
    await expect(
      ledger(s).getByText("2 of 3 states listed", { exact: true })
    ).toBeVisible({ timeout: 20_000 });
    const partial = readManifest(game);
    expect(partial.names).toEqual([
      "ui_manifest.json",
      "ui_ready.png",
      "ui_unavailable.png",
    ]);
    expect(partial.files.map(({ piece }) => piece)).toEqual([
      "ready",
      "unavailable",
    ]);

    await press(s, "Review Waiting");
    await keep(s);
    await openKit(s);
    await expect(heading(s, "Brass UI Kit is complete")).toBeVisible();
    await s.capture("kit-complete");
    await press(s, "Go to Godot export");
    await expect(
      s.page.getByText(/Waiting is approved but has no file yet/u)
    ).toBeVisible();
    await s.capture("approved-not-delivered");
    await press(s, "Deliver Waiting");
    await expect(
      s.page.getByText("3 approved states · every path leads to a real file")
    ).toBeVisible({ timeout: 20_000 });
    await s.capture("three-approved-states");
    const first = readManifest(game);
    expect(first.files.map((file) => file.sha256).toSorted()).toEqual(
      approvedHashes(s).toSorted()
    );
    for (const kept of partial.files) {
      expect(first.files).toContainEqual(kept);
    }

    const opened = await recordOpened(s);
    for (const [index, { file }] of first.files.entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One at a time, in order.
      await press(s, `Open file ${file.split(/[/\\]/u).at(-1)}`);
      // oxlint-disable-next-line eslint/no-await-in-loop -- See above.
      await expect.poll(() => opened().length).toBe(index + 1);
    }
    expect(
      opened()
        .map((path) => sha256(readFileSync(path)))
        .toSorted()
    ).toEqual(first.files.map((file) => file.sha256).toSorted());
    s.note(`The app opened ${opened().length} delivered PNGs.`);
    await s.page.getByRole("tab", { name: "Manifest file" }).click();
    await expect(s.page.getByLabel("ui_manifest.json")).toHaveText(first.text);
    await s.capture("manifest-file");
    checkInGodot(s, game);

    await openKit(s);
    await press(s, "‹ All Assets");
    const ready = await selectAsset(s.page, "Brass UI Kit · Ready");
    await activate(ready.getByRole("button", { name: "Review export" }));
    await expect(button(s.page, "Open asset manifest")).toBeVisible();
    await s.capture("ordinary-export-names-the-manifest");
    await press(s, "Open asset manifest");
    await expect(heading(s, "Asset manifest")).toBeVisible();

    await openKit(s);
    const correction = await correctWaiting(s);
    await openKit(s);
    await press(s, "Go to Godot export");
    await expect(s.page.getByText("1 changed", { exact: false })).toBeVisible();
    await s.capture("newer-waiting-approved");
    await press(s, "Deliver Waiting");
    await expect(heading(s, "Waiting updated")).toBeVisible({
      timeout: 20_000,
    });
    await expect(ledger(s).getByText("1 updated · 2 same")).toBeVisible();
    await s.capture("waiting-updated");
    const second = readManifest(game);
    expect(second.names).toEqual(
      expect.arrayContaining(
        first.names.filter((name) => !name.endsWith(".import"))
      )
    );
    expect(second.text.match(/"waiting"/gu)).toHaveLength(1);
    expect(second.files).toHaveLength(3);
    for (const before of first.files) {
      const after = second.files.find(({ piece }) => piece === before.piece);
      if (before.piece === "waiting") {
        expect(after?.path).toBe(before.path);
        expect(after?.sha256).toBe(
          correction.revisionId && sha256(correction.bytes)
        );
        expect(after?.sha256).not.toBe(before.sha256);
      } else {
        expect(after).toEqual(before);
      }
    }
    s.note(
      "The manifest has one waiting record with the new SHA-256. Ready and Unavailable kept their records, bytes and modification times."
    );
    checkInGodot(s, game);
    copyFileSync(second.path, test.info().outputPath("ui_manifest.json"));

    await s.close({ keepRoot: true });
    const waiting = second.files.find(({ piece }) => piece === "waiting");
    writeFileSync(waiting?.file ?? "", readFileSync(art("ready")));
    s = await launchApp({ codex: "offline", root });
    await resize(s.app, s.page, [1440, 900]);
    await s.pickPath(s.projectFolder);
    await activate(button(s.page, /Ormanc/u).first());
    await openKit(s);
    await press(s, "Go to Godot export");
    await expect(button(s.page, "Replace edited Waiting")).toBeVisible();
    await s.capture("edited-outside");
  } finally {
    await s.close({ keepRoot: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("delivers a whole kit of five pictures at once", async () => {
  test.setTimeout(180_000);
  const s = await launchApp({ codex: "fake", fakeImage: art("panel") });
  try {
    const game = createGame(s);
    await createKit(s, ["Panel", "Frame", "Ready"]);
    await keep(s);
    const rail = s.page.getByRole("complementary", { name: "Kit pieces" });
    await activate(rail.getByRole("button", { name: /^Frame/u }));
    await keep(s);
    await activate(rail.getByRole("button", { name: /^Ready/u }));
    await keep(s);
    await openKit(s);
    await addState(s, "Waiting", 4);
    await openKit(s);
    await addState(s, "Unavailable", 5);
    await openKit(s);
    await press(s, "Go to Godot export");
    await chooseGame(s, game);
    await s.capture("five-pictures-to-deliver");
    await press(s, "Deliver 5 pictures");
    await expect(
      ledger(s).getByText("5 pictures · 5 files found", { exact: true })
    ).toBeVisible({ timeout: 20_000 });
    await s.capture("five-pictures-delivered");
    const { files } = readManifest(game);
    expect(files.map(({ sha256: hash }) => hash).toSorted()).toEqual(
      approvedHashes(s).toSorted()
    );
    checkInGodot(s, game);
  } finally {
    await s.close();
  }
});
