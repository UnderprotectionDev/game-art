import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, resize, test } from "../harness";
import {
  addState,
  art,
  button,
  chooseGame,
  correctWaiting,
  createGame,
  createKit,
  godot,
  heading,
  keep,
  openKit,
  press,
  redeliver,
} from "./godot-kit.steps";
import { buildThemeScene } from "./godot-theme.engine";
import type { ThemeSnapshot } from "./godot-theme.engine";
import {
  changedNames,
  delivered,
  kitOf,
  panelMargins,
  saveMargins,
  setMargins,
  checkThemeScene,
  typeMargin,
  unlinkSides,
} from "./godot-theme.steps";

function keepPicture(snapshot: ThemeSnapshot, name: string) {
  copyFileSync(snapshot.png, test.info().outputPath(name));
}

const pngs = (names: string[]) => names.filter((name) => name.endsWith(".png"));

test("delivers a kit as a Godot Theme and later only its Waiting", async () => {
  test.setTimeout(480_000);
  test.skip(godot === "", "GAC_VERIFY_GODOT is not set.");
  let s = await launchApp({ codex: "fake", fakeImage: art("panel") });
  const { root } = s;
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
    await press(s, "Deliver to Godot…");
    await chooseGame(s, game);
    await expect(button(s.page, "Set panel margins")).toBeVisible();
    await s.capture("01-no-margins");

    await setMargins(s);
    await press(s, "Deliver to Godot…");
    await expect(heading(s, "Deliver Brass UI Kit")).toBeVisible();
    await expect(
      s.page.getByText("Panel 8 px · Button 10, 8 px")
    ).toBeVisible();
    await s.capture("02-state-mapping");
    await s.page.getByRole("tab", { name: "Panel sizes" }).click();
    await expect(
      s.page.getByRole("img", { name: /^Panel, /u })
    ).not.toHaveCount(0);
    await s.capture("03-panel-sizes");
    await press(s, "Deliver 7 files");
    await expect(heading(s, "Asset manifest")).toBeVisible({ timeout: 20_000 });
    await expect(
      s.page.getByRole("region", { name: "In your scene" })
    ).toContainText("Set brass_ui_kit.tres as the Theme of your root Control.");
    await s.capture("04-delivered");
    const first = delivered(game);
    expect([...first.keys()]).toEqual([
      "brass_ui_kit.tres",
      "ui_frame.png",
      "ui_manifest.json",
      "ui_panel.png",
      "ui_ready.png",
      "ui_unavailable.png",
      "ui_waiting.png",
    ]);
    // Without an identity, Godot's Quick Load doesn't list the Theme.
    const identity =
      /^\[gd_resource type="Theme" format=3 uid="uid:\/\/[a-y0-8]+"\]/u;
    const theme = resolve(game, "gameartcraft/brass_ui_kit/brass_ui_kit.tres");
    expect(readFileSync(theme, "utf-8")).toMatch(identity);
    const scene = buildThemeScene({ dir: game, godot }, kitOf(panelMargins));
    const sceneBytes = readFileSync(scene);
    const before = checkThemeScene(s);
    keepPicture(before, "godot-first.png");
    s.note(
      `Godot ${before.engine} drew the delivered Theme. Both panels (${before.panels.narrow.size.join(" × ")} and ${before.panels.wide.size.join(" × ")}) kept the 8 px corners of the approved PNG and each held its own title. Button normal, hover and pressed show Ready, disabled shows Unavailable. The margins Godot read equal the ones saved in Nine-slice.`
    );

    await correctWaiting(s);
    await openKit(s);
    await press(s, "Deliver to Godot…");
    await redeliver(
      s,
      "Deliver Waiting",
      "Redeliver Waiting",
      "05-redeliver-waiting"
    );
    await expect(heading(s, "Waiting updated")).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      s.page.getByText("Waiting is not in the Theme", { exact: true })
    ).toBeVisible();
    await s.capture("06-waiting-updated");
    const second = delivered(game);
    expect(changedNames(first, second)).toEqual([
      "ui_manifest.json",
      "ui_waiting.png",
    ]);
    const after = checkThemeScene(s);
    keepPicture(after, "godot-waiting-updated.png");
    expect(after.waiting.visiblePixels).not.toBe(before.waiting.visiblePixels);
    expect({ ...after, waiting: null, png: null }).toEqual({
      ...before,
      waiting: null,
      png: null,
    });
    expect(readFileSync(scene)).toEqual(sceneBytes);
    s.note(
      "The Waiting redelivery changed ui_waiting.png and ui_manifest.json. The Theme and the other PNGs kept their bytes and modification times. After Godot imported again, the same scene showed the new Waiting; Panel and all Button states stayed the same."
    );

    const own = "Label/colors/font_color = Color(1, 0.85, 0.5, 1)\n";
    writeFileSync(theme, readFileSync(theme, "utf-8") + own);
    await openKit(s);
    await press(s, "Open Nine-slice");
    await unlinkSides(s);
    await typeMargin(s, "Top", "10");
    await typeMargin(s, "Bottom", "10");
    await saveMargins(s);
    await openKit(s);
    await press(s, "Deliver to Godot…");
    await s.capture("07-new-margins");
    await redeliver(
      s,
      "Deliver new margins",
      "Update the Theme",
      "08-update-the-theme"
    );
    await expect(s.page.getByText("Written and verified on disk")).toBeVisible({
      timeout: 20_000,
    });
    await s.capture("09-theme-updated");
    const third = delivered(game);
    expect(changedNames(second, third)).toContain("brass_ui_kit.tres");
    expect(pngs(changedNames(second, third))).toEqual([]);
    expect(readFileSync(theme, "utf-8")).toContain(own);
    const wider = checkThemeScene(s, { ...panelMargins, top: 10, bottom: 10 });
    expect(wider.panels.narrow.texture).toBe(before.panels.narrow.texture);
    keepPicture(wider, "godot-new-margins.png");
    expect(readFileSync(scene)).toEqual(sceneBytes);
    s.note(
      "Margins changed to 10 down in Nine-slice reached the open scene through the Theme alone. No PNG was written, and the title color that the user added to the Theme stayed."
    );

    await s.close({ keepRoot: true });
    const edited = readFileSync(theme, "utf-8").replace(
      /texture_margin_top = 10\.0/u,
      "texture_margin_top = 3.0"
    );
    expect(edited).not.toBe(readFileSync(theme, "utf-8"));
    writeFileSync(theme, edited);
    s = await launchApp({ codex: "offline", root });
    await resize(s.app, s.page, [1440, 900]);
    await s.pickPath(s.projectFolder);
    await activate(button(s.page, /Ormanc/u).first());
    await openKit(s);
    await press(s, "Deliver to Godot…");
    await expect(
      button(s.page, "Replace edited brass_ui_kit.tres")
    ).toBeVisible();
    expect(readFileSync(theme, "utf-8")).toBe(edited);
    await s.capture("10-theme-edited-outside");
    await redeliver(s, "Replace edited brass_ui_kit.tres");
    await expect
      .poll(() => delivered(game).get("brass_ui_kit.tres")?.hash)
      .toBe(third.get("brass_ui_kit.tres")?.hash);
    s.note(
      "A Theme edited outside the app was reported after a restart without a connection. Nothing was written until it was replaced on request."
    );
    const restored = readFileSync(theme, "utf-8");
    const withoutUid = restored.replace(/ uid="uid:\/\/[a-y0-8]+"/u, "");
    expect(withoutUid).not.toBe(restored);
    rmSync(theme);
    await openKit(s);
    await press(s, "Deliver to Godot…");
    await expect(
      s.page.getByText("Theme missing", { exact: true })
    ).toHaveCount(3);
    writeFileSync(theme, withoutUid);
    await openKit(s);
    await press(s, "Deliver to Godot…");
    await redeliver(s, "Replace edited brass_ui_kit.tres");
    await expect.poll(() => readFileSync(theme, "utf-8")).toBe(restored);
    s.note(
      "A deleted Theme was reported as missing. Removing only its UID then offering a repair restored its original identity and contents."
    );
  } finally {
    await s.close({ keepRoot: true });
    rmSync(root, { recursive: true, force: true });
  }
});
