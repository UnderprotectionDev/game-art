import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  addState,
  approvedHashes,
  art,
  button,
  chooseGame,
  correctWaiting,
  createGame,
  createKit,
  generateState,
  godot,
  heading,
  keep,
  ledger,
  openKit,
  press,
  readManifest,
  redeliver,
} from "./godot-kit.steps";
import { selectAsset, sha256 } from "./mvp-journey-helpers";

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
	var theme: Theme = load("res://gameartcraft/brass_ui_kit/brass_ui_kit.tres")
	var button_slots := {"ready": "normal", "unavailable": "disabled"}
	for piece in button_slots:
		if not manifest.pictures.has(piece) or theme == null:
			continue
		var style := theme.get_stylebox(button_slots[piece], "Button") as StyleBoxTexture
		if style != null and style.texture != null:
			found["theme " + piece] = pixels(style.texture)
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
          ...(piece === "ready" || piece === "unavailable"
            ? [[`theme ${piece}`, shown]]
            : []),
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
    await expect(heading(s, "Deliver to Godot")).toBeVisible();
    await s.capture("nothing-delivered");
    await press(s, "Deliver 3 files");
    await expect(
      ledger(s).getByText("1 of 3 states listed", { exact: true })
    ).toBeVisible({
      timeout: 20_000,
    });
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
    await redeliver(s, "Deliver Unavailable");
    await expect(
      ledger(s).getByText("2 of 3 states listed", { exact: true })
    ).toBeVisible({
      timeout: 20_000,
    });
    const partial = readManifest(game);
    expect(partial.names).toEqual([
      "brass_ui_kit.tres",
      "ui_manifest.json",
      "ui_ready.png",
      "ui_unavailable.png",
    ]);
    const theme = readFileSync(
      resolve(game, "gameartcraft/brass_ui_kit/brass_ui_kit.tres"),
      "utf-8"
    );
    expect(theme).toContain("Button/styles/normal");
    expect(theme).toContain("Button/styles/disabled");
    expect(theme.match(/texture_margin_left = 0\.0/gu)).toHaveLength(2);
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
    await redeliver(s, "Deliver Waiting");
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
    await redeliver(s, "Deliver Waiting", "Redeliver Waiting", "before-update");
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
    await press(s, "Deliver 7 files");
    await expect(
      ledger(s).getByText("5 pictures · 5 files found", { exact: true })
    ).toBeVisible({
      timeout: 20_000,
    });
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
