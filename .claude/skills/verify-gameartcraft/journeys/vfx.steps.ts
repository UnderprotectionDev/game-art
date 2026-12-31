import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, resize } from "../harness";
import type { Session } from "../harness";
import { button } from "./ui-kit.steps";

const repo = resolve(import.meta.dirname, "../../../..");
const part = (name: string) =>
  resolve(
    repo,
    "apps/desktop/src/renderer/features/_states/images/vfx",
    `${name}.png`
  );
/** Eight frames whose soft edges the background stained past any mix. */
export const stained = resolve(
  import.meta.dirname,
  "fixtures/vfx/stained-sheet.png"
);
/** The same spell on plain green, which comes off without a rim. */
export const plain = resolve(
  repo,
  "crates/core/tests/fixtures/vfx/green-sheet.png"
);
export const spell = "A protective forest ward. Gold sparks rise through it.";

/** The partial alpha levels the spell was drawn with, before it was stained. */
export const drawnLevels = [
  16, 48, 64, 80, 96, 112, 128, 143, 159, 175, 191, 207, 223, 239,
];

export async function createProject(s: Session) {
  await resize(s.app, s.page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await button(s.page, "Create project").click();
  await s.page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(s.page, "Choose folder"));
  await activate(button(s.page, "Create project"));
}

export async function addPart(s: Session, name: string, count: number) {
  await s.pickPath(part(name));
  await activate(button(s.page, "Add image").first());
  await activate(
    s.page.getByRole("dialog").getByRole("button", { name: "PNG from disk…" })
  );
  await activate(button(s.page, "Import and add"));
  await expect(
    s.page
      .getByRole("list", { name: "Images in Spell parts" })
      .getByRole("listitem")
  ).toHaveCount(count);
}

/** Generate → Effect with the saved parts → one Candidate, playing in Jobs. */
export async function generateEffect(s: Session) {
  const { page } = s;
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await button(page, "Effect").click();
  await page.getByRole("textbox", { name: "Describe it" }).fill(spell);
  const shelf = page.getByRole("region", { name: "Reference Set" });
  const stage = page.getByRole("region", { name: "Parts for Codex" });
  // The form opens on the project's first set.
  const set = shelf.getByRole("button", { name: /^Reference Set /u });
  if (!/Spell parts/u.test((await set.textContent()) ?? "")) {
    await activate(set);
    await page
      .getByRole("menuitemradio", { name: /^Spell parts/u })
      .press("Enter");
  }
  await expect(set).toHaveAccessibleName("Reference Set Spell parts");
  const add = async (count: number) => {
    await activate(shelf.getByRole("button", { name: /^Add /u }).first());
    await expect(stage.getByRole("button", { name: /: role of/u })).toHaveCount(
      count
    );
  };
  await add(1);
  await add(2);
  await add(3);
  await activate(
    page
      .getByRole("group", { name: "Candidates" })
      .getByRole("button", { name: "1", exact: true })
  );
  await s.capture("generate");
  await activate(button(page, "Generate 1 candidate"));
  await expect(
    page.getByRole("complementary", { name: /^C-.+, your choice$/u })
  ).toContainText("MEASURED", { timeout: 30_000 });
}

/** The colours of the saved parts, and the ring's main one. */
export function partColours() {
  const colours = ["part_ring", "part_glow", "part_sparks"].map((name) => {
    const { data } = PNG.sync.read(readFileSync(part(name)));
    const counts = new Map<string, number>();
    for (let at = 0; at < data.length; at += 4) {
      if ((data[at + 3] ?? 0) > 0) {
        const colour = data.subarray(at, at + 3).join(",");
        counts.set(colour, (counts.get(colour) ?? 0) + 1);
      }
    }
    return [...counts]
      .toSorted(([, left], [, right]) => right - left)
      .map(([colour]) => colour.split(",").map(Number));
  });
  const ring = colours[0]?.[0];
  if (ring === undefined) {
    throw new Error("The ring part has no visible pixel");
  }
  return { ring, all: colours.flat() };
}

export const status = (page: Page) => page.getByLabel("Editor status");
export const slide = async (page: Page, name: string, value: number) => {
  await page.getByRole("slider", { name }).fill(String(value));
};

/** The labels under the frames and tools are readable to their end. */
export async function expectWholeLabels(page: Page) {
  const cut = await page
    .locator(".vfx-cell-text small, .editor-tile-hint")
    .evaluateAll((labels) =>
      labels
        .filter(
          (label) =>
            label.checkVisibility() && label.scrollWidth > label.clientWidth
        )
        .map((label) => label.textContent)
    );
  expect(cut).toEqual([]);
}

const savedEffect = z.object({
  resultId: z.string(),
  parentResultId: z.string(),
  sourceResultId: z.string(),
  aiRequests: z.number(),
  recipe: z.object({
    edgeColour: z.number().nullable(),
    opacity: z.number(),
    scale: z.number(),
  }),
  pictures: z.array(z.object({ sha256: z.string() })),
});

/** The local copies in the project folder, the clean one before its variant. */
export function savedEffects(s: Session) {
  const root = resolve(s.projectFolder, "vfx-candidates");
  return readdirSync(root)
    .map((name) => {
      const folder = resolve(root, name);
      const record = savedEffect.parse(
        JSON.parse(readFileSync(resolve(folder, "effect.json"), "utf-8"))
      );
      const frames = record.pictures.map((_, index) =>
        resolve(folder, `pose-${index + 1}.png`)
      );
      return { record, frames };
    })
    .toSorted((a, b) => b.record.recipe.opacity - a.record.recipe.opacity);
}

/** Every alpha level the frames hold, decoded from their PNG files. */
export function alphaLevels(frames: readonly string[]) {
  const levels = new Set<number>();
  for (const frame of frames) {
    const { data, width, height } = PNG.sync.read(readFileSync(frame));
    expect([width, height]).toEqual([96, 96]);
    for (let at = 3; at < data.length; at += 4) {
      levels.add(data[at] ?? 0);
    }
  }
  return levels;
}

/** Taking the background off rounds a level by one step at most. */
export function expectLevels(
  held: ReadonlySet<number>,
  wanted: readonly number[]
) {
  const lost = wanted.filter(
    (level) => ![level - 1, level, level + 1].some((near) => held.has(near))
  );
  expect(lost).toEqual([]);
}
