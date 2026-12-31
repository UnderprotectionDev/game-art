import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate } from "../harness";
import type { Session } from "../harness";
import { button, godot, openKit, press } from "./godot-kit.steps";
import { readThemeScene } from "./godot-theme.engine";
import type { ThemeKit, ThemeSnapshot } from "./godot-theme.engine";
import { sha256 } from "./mvp-journey-helpers";

const folder = "res://gameartcraft/brass_ui_kit";
export const panelMargins = { left: 8, top: 8, right: 8, bottom: 8 };
export const kitOf = (margins: ThemeKit["panelMargins"]): ThemeKit => ({
  theme: `${folder}/brass_ui_kit.tres`,
  panel: `${folder}/ui_panel.png`,
  ready: `${folder}/ui_ready.png`,
  unavailable: `${folder}/ui_unavailable.png`,
  waiting: `${folder}/ui_waiting.png`,
  panelMargins: margins,
});

/** What the kit's folder holds, without the files Godot makes there. */
export function delivered(game: string) {
  const dir = resolve(game, "gameartcraft/brass_ui_kit");
  return new Map(
    readdirSync(dir)
      .filter((name) => /\.(?:json|png|tres)$/u.test(name))
      .toSorted()
      .map((name) => {
        const file = resolve(dir, name);
        return [
          name,
          { hash: sha256(readFileSync(file)), mtime: statSync(file).mtimeMs },
        ];
      })
  );
}

export function changedNames(
  before: ReturnType<typeof delivered>,
  after: ReturnType<typeof delivered>
) {
  expect([...after.keys()]).toEqual([...before.keys()]);
  return [...after].flatMap(([name, now]) => {
    const old = before.get(name);
    return old?.hash === now.hash && old.mtime === now.mtime ? [] : [name];
  });
}

const nineSlice = (s: Session) =>
  s.page.getByRole("region", { name: "Nine-slice", exact: true });

export async function typeMargin(s: Session, side: string, value: string) {
  const input = nineSlice(s)
    .getByRole("complementary", { name: "Nine-slice settings" })
    .getByRole("textbox", { name: side, exact: true });
  await input.fill(value);
  await input.press("Enter");
}

export async function saveMargins(s: Session) {
  await activate(button(s.page, "Save margins"));
  await expect(
    nineSlice(s).getByRole("status", { name: "Margins status" })
  ).toHaveText("Margins saved");
}

export const unlinkSides = async (s: Session) => {
  await nineSlice(s)
    .getByRole("complementary", { name: "Nine-slice settings" })
    .getByRole("switch")
    .setChecked(false);
};

/** 8 px for the panel, 10 across and 8 down for the button. */
export async function setMargins(s: Session) {
  await openKit(s);
  await press(s, "Open Nine-slice");
  const piece = nineSlice(s).getByRole("group", { name: "Kit piece" });
  // The view opens on the piece that was open in the kit.
  await piece.getByRole("button", { name: "Panel" }).click();
  await saveMargins(s);
  await piece.getByRole("button", { name: "Button" }).click();
  await unlinkSides(s);
  await typeMargin(s, "Left", "10");
  await typeMargin(s, "Right", "10");
  await typeMargin(s, "Top", "8");
  await typeMargin(s, "Bottom", "8");
  await saveMargins(s);
  await openKit(s);
}

function expectTheme(shown: ThemeSnapshot, margins: ThemeKit["panelMargins"]) {
  for (const panel of [shown.panels.narrow, shown.panels.wide]) {
    expect(panel).toMatchObject({
      texture: `${folder}/ui_panel.png`,
      margins,
      corners: {
        topLeft: true,
        topRight: true,
        bottomLeft: true,
        bottomRight: true,
      },
      edges: { left: true, top: true, right: true, bottom: true },
      label: { fits: true },
    });
  }
  expect(shown.panels.narrow.size).not.toEqual(shown.panels.wide.size);
  expect(shown.panels.narrow.label.text).not.toBe(shown.panels.wide.label.text);
  for (const [state, file] of [
    ["normal", "ui_ready.png"],
    ["hover", "ui_ready.png"],
    ["pressed", "ui_ready.png"],
    ["disabled", "ui_unavailable.png"],
  ] as const) {
    expect(shown.buttons[state]).toMatchObject({
      texture: `${folder}/${file}`,
      pixelsMatch: true,
    });
  }
  expect(shown.waiting).toMatchObject({
    texture: `${folder}/ui_waiting.png`,
    pixelsMatch: true,
  });
}

/** The saved scene in Godot shows this Theme. */
export const checkThemeScene = (s: Session, margins = panelMargins) => {
  const game = resolve(s.root, "game");
  const kit = kitOf(margins);
  const snapshot = readThemeScene({ dir: game, godot }, kit);
  expectTheme(snapshot, margins);
  return snapshot;
};

/** The title font that fits both panels, at 10 px. */
export async function chooseMitr(page: Page) {
  await activate(
    page
      .getByRole("region", { name: "Nine-slice", exact: true })
      .getByRole("button", { name: /^Font/u })
  );
  await activate(button(page, "Mitr"));
  await page.getByLabel("Font size").fill("10");
  await page.getByLabel("Font size").press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Font size")).toBeHidden();
}
