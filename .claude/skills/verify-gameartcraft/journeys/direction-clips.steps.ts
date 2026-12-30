import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, importAtSourceSize, resize } from "../harness";
import type { Session } from "../harness";
import { approve, editor, selectAsset } from "./mvp-journey-helpers";

export const picture = (name: string) =>
  resolve(
    import.meta.dirname,
    `../../../../crates/core/tests/fixtures/direction-views/${name}.png`
  );
export const ring = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export const names = [
  "North",
  "North-east",
  "East",
  "South-east",
  "South",
  "South-west",
  "West",
  "North-west",
];
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
export const compass = (page: Page) =>
  page.getByRole("group", { name: "Directions", exact: true });

const cell = 64;
const scale = 8;
const hip = 46;

/** Where a pose draws a pixel of the view: the legs swing apart or lift, and
 * the body sinks onto them by `dip` rows in the wide steps. */
const poses: readonly ((
  x: number,
  y: number,
  left: boolean,
  dip: number
) => readonly [number, number])[] = [
  (x, y, left, dip) => (y < hip ? [x, y + dip] : [x + (left ? -2 : 2), y]),
  (x, y, left) => (y < hip || !left ? [x, y] : [x, y - 3]),
  (x, y, left, dip) => (y < hip ? [x, y + dip] : [x + (left ? 2 : -1), y]),
  (x, y, left) => (y < hip || left ? [x, y] : [x, y - 3]),
];

/** The four-pose sheet Codex would return for the character in one view, so
 * every direction and every pose has its own pixels. */
export function clipSheet(view: string, path: string, dip = 1) {
  const { data, width } = PNG.sync.read(readFileSync(view));
  const side = cell * 2 * scale;
  const sheet = new PNG({ width: side, height: side });
  const draw = (from: number, left: number, top: number) => {
    for (let y = top * scale; y < (top + 1) * scale; y += 1) {
      for (let x = left * scale; x < (left + 1) * scale; x += 1) {
        data.copy(sheet.data, (y * side + x) * 4, from, from + 4);
      }
    }
  };
  for (const [index, pose] of poses.entries()) {
    // Legs first, so that the body stays in front of them.
    for (let row = cell - 1; row >= 0; row -= 1) {
      for (let column = 0; column < cell; column += 1) {
        const from = (row * width + column) * 4;
        const [x, y] = pose(column, row, column < cell / 2, dip);
        if ((data[from + 3] ?? 0) > 0 && x >= 0 && x < cell) {
          draw(from, (index % 2) * cell + x, Math.floor(index / 2) * cell + y);
        }
      }
    }
  }
  writeFileSync(path, PNG.sync.write(sheet));
  return path;
}

export const pick = async (page: Page, name: string) => {
  await compass(page)
    .getByRole("button", { name: `${name}, in review`, exact: true })
    .click();
};

/** The shelf draws only the cards in sight, and the Knight comes first by name. */
export async function sortByName(page: Page) {
  await page.getByRole("tab", { name: "Library" }).click();
  await page.getByRole("button", { name: /^All assets \d+$/u }).click();
  await page.getByRole("combobox", { name: "Sort Library" }).click();
  await page.getByRole("option", { name: "Name" }).click();
}

export async function openAnimations(s: Session) {
  const { page } = s;
  await selectAsset(page, "Knight");
  await activate(button(page, "Character card").first());
  await activate(
    page
      .getByRole("navigation", { name: "Character sections" })
      .getByRole("button", { name: /^Animations/u })
  );
}

const questions = ["1/3", "2/3", "3/3"] as const;
type Question = (typeof questions)[number];

export interface Review {
  heading: string;
  subject: string;
  /** Looks at the review while this question is open. */
  look?: { asked: Question; at: () => Promise<unknown> };
  /** Answers No here. Every question gets a Yes without it. */
  rejection?: {
    asked: Question;
    note: string;
    /** The reason the review shows. */
    reason: string;
    /** Looks at the filled form before it is sent. */
    look?: () => Promise<unknown>;
  };
}

/** Decides the open review; views and clips ask the same way. */
export async function decide(
  page: Page,
  { heading, subject, look, rejection }: Review
) {
  const inspector = page.getByRole("complementary", {
    name: /^(?:View|Clip) review$/u,
  });
  await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  /* oxlint-disable no-await-in-loop -- the questions open one after another */
  for (const asked of questions) {
    await expect(inspector.getByText(asked)).toBeVisible({ timeout: 15_000 });
    if (look?.asked === asked) {
      await look.at();
    }
    if (rejection?.asked === asked) {
      break;
    }
    await page.keyboard.press("y");
  }
  /* oxlint-enable no-await-in-loop */
  if (rejection === undefined) {
    await activate(button(page, `Approve ${subject}`));
    await expect(
      inspector.getByText("Approved", { exact: true })
    ).toBeVisible();
    return;
  }
  await page.keyboard.press("n");
  await page
    .getByRole("textbox", { name: /What should change/u })
    .fill(rejection.note);
  await rejection.look?.();
  await activate(button(page, `Reject ${subject}`));
  await expect(inspector.getByText(rejection.reason)).toBeVisible();
}

/** A new project with the Knight as its only approved Asset. */
export async function importCharacter(s: Session) {
  const { page } = s;
  await resize(s.app, page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await activate(button(page, "Create project"));
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(page, "Choose folder"));
  await activate(button(page, "Create project"));
  await s.pickPath(picture("character"));
  await activate(button(page, "Import PNG").first());
  await importAtSourceSize(page);
  await approve(
    s,
    editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .first(),
    "Knight"
  );
}

/** Makes and approves the eight views from the open Views page. */
export async function approveEightViews(s: Session, first = 1) {
  const { page } = s;
  await page
    .getByRole("group", { name: "Camera angle" })
    .getByRole("button", { name: "Low top-down" })
    .click();
  await activate(button(page, "Add item"));
  await page.getByRole("textbox", { name: "Item 1 name" }).fill("Sword");
  await button(page, "8 directions").click();
  for (const [index, facing] of ring.entries()) {
    s.plan(first + index, "ok", picture(facing));
  }
  await activate(button(page, "Make 8 views in Generate"));
  await activate(page.getByRole("button", { name: /^Make 8 views/u }));
  await expect(page.getByText("8 views sent")).toBeVisible();
  await activate(button(page, "Back to views").last());
  await expect(
    compass(page).getByRole("button", { name: /in review$/u })
  ).toHaveCount(8, {
    timeout: 60_000,
  });
  for (const name of names) {
    // oxlint-disable-next-line no-await-in-loop -- one review at a time
    await pick(page, name);
    // oxlint-disable-next-line no-await-in-loop -- one review at a time
    await activate(button(page, `Review ${name.toLowerCase()} in Jobs`));
    // oxlint-disable-next-line no-await-in-loop -- one review at a time
    await decide(page, {
      heading: `Knight, ${name.toLowerCase()} view`,
      subject: `${name.toLowerCase()} view`,
    });
    // oxlint-disable-next-line no-await-in-loop -- one review at a time
    await activate(button(page, "Open all views"));
  }
}

/** The view at five eighths of its size, so a jump has room above it. */
export function smallView(view: string, path: string) {
  const { data, width } = PNG.sync.read(readFileSync(view));
  const target = new PNG({ width: cell, height: cell });
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const from = (Math.floor(y * 1.6) * width + Math.floor(x * 1.6)) * 4;
      data.copy(target.data, ((y + 18) * cell + x + 12) * 4, from, from + 4);
    }
  }
  writeFileSync(path, PNG.sync.write(target));
  return path;
}
