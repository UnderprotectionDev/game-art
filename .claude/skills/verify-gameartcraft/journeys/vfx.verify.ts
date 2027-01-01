import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import { clipEditor, openProject } from "./clip-editing.steps";
import { createReferenceSet } from "./reference-sets.steps";
import { button } from "./ui-kit.steps";

const repo = resolve(import.meta.dirname, "../../../..");
const part = (name: string) =>
  resolve(
    repo,
    "apps/desktop/src/renderer/features/_states/images/vfx",
    `${name}.png`
  );
/** Eight frames whose soft edges the background stained past any mix. */
const stained = resolve(import.meta.dirname, "fixtures/vfx/stained-sheet.png");
/** The same spell on plain green, which comes off without a rim. */
const plain = resolve(repo, "crates/core/tests/fixtures/vfx/green-sheet.png");
const spell = "A protective forest ward. Gold sparks rise through it.";

const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
/** The partial alpha levels the spell was drawn with, before it was stained. */
const drawnLevels = [
  16, 48, 64, 80, 96, 112, 128, 143, 159, 175, 191, 207, 223, 239,
];
const requests = (s: Session) =>
  readFileSync(resolve(s.root, "codex-home/count"), "utf-8");

async function createProject(s: Session) {
  await resize(s.app, s.page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await button(s.page, "Create project").click();
  await s.page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(s.page, "Choose folder"));
  await activate(button(s.page, "Create project"));
}

async function addPart(s: Session, name: string, count: number) {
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
async function generateEffect(s: Session) {
  const { page } = s;
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await button(page, "Effect").click();
  await page.getByRole("textbox", { name: "Describe it" }).fill(spell);
  const shelf = page.getByRole("region", { name: "Reference Set" });
  const stage = page.getByRole("region", { name: "Parts for Codex" });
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

const status = (page: Page) => page.getByLabel("Editor status");
const slide = async (page: Page, name: string, value: number) => {
  await page.getByRole("slider", { name }).fill(String(value));
};

/** The labels under the frames and tools are readable to their end. */
async function expectWholeLabels(page: Page) {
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
function savedEffects(s: Session) {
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
function alphaLevels(frames: readonly string[]) {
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
function expectLevels(held: ReadonlySet<number>, wanted: readonly number[]) {
  const lost = wanted.filter(
    (level) => ![level - 1, level, level + 1].some((near) => held.has(near))
  );
  expect(lost).toEqual([]);
}

/** Hashes of the AI sheet and the parts, which no edit may touch. */
const sources = (s: Session) => {
  const root = resolve(s.projectFolder, "assets");
  return readdirSync(root)
    .map((name) => hash(resolve(root, name, "source.png")))
    .toSorted();
};

test("reviews, cleans, varies and approves one generated effect", async () => {
  test.setTimeout(240_000);
  let s = await launchApp({ codex: "fake", fakeImage: stained });
  try {
    let { page } = s;
    page.setDefaultTimeout(8000);
    await createProject(s);
    await createReferenceSet(s, "Spell parts");
    await addPart(s, "part_glow", 1);
    await addPart(s, "part_ring", 2);
    await addPart(s, "part_sparks", 3);
    await s.capture("saved-parts");
    await generateEffect(s);

    const review = page.getByRole("region", { name: "Effect review" });
    const position = review.getByLabel("Position");
    const before = await position.textContent();
    await expect(position).not.toHaveText(before ?? "");
    await expect(
      review.getByRole("img", { name: / on snow, /u })
    ).toBeVisible();
    await expect(
      review.getByRole("img", { name: / on cave, /u })
    ).toBeVisible();
    await expect(review).toContainText("pink rim left from the background");
    await expectWholeLabels(page);
    await s.capture("review-playing");
    await resize(s.app, page, [760, 550]);
    await s.capture("review-smallest-window");
    await resize(s.app, page, [1440, 900]);
    const unchanged = sources(s);
    expect(unchanged).toHaveLength(4);
    expect(unchanged).toContain(hash(stained));
    s.note("The effect plays on snow and cave. A pink rim is left on it.");

    await activate(button(page, "Clean the edges"));
    const editor = page.getByRole("region", { name: "Effect editor" });
    const dock = page.getByRole("toolbar", { name: "Editor tools" });
    await expect(status(page)).toContainText("frames have a pink rim");
    await expect(
      editor.getByRole("img", { name: /^C-.+ on snow, F5$/u })
    ).toBeVisible();
    await expect(
      editor.getByRole("img", { name: /^C-.+ on cave, F5$/u })
    ).toBeVisible();
    await expectWholeLabels(page);
    await s.capture("editor-snow-and-cave");

    await activate(dock.getByRole("button", { name: "Inspect" }));
    await expect(editor).toContainText("#FF00FF");
    await s.capture("source");
    await activate(button(page, "See it on snow and cave"));

    await activate(button(page, /^Cutoff/u));
    await expect(status(page)).toContainText("Cutoff is off for this spell");
    await expect(editor).toContainText("Soft pixels erased");
    await expectWholeLabels(page);
    await s.capture("cutoff");
    const eraser = dock.getByRole("button", { name: "Eraser" });
    await expect(eraser).toHaveAttribute("aria-disabled", "true");
    await eraser.hover();
    await expect(
      page.getByText("Erasing in one frame would break the motion.").last()
    ).toBeVisible();
    await s.capture("locked-tool", { keepPointer: true });

    await activate(button(page, "Clean the rim with Edge colour"));
    await expect(status(page)).toContainText("The rim is gone in all 8 frames");
    await expect(status(page)).toContainText("0 px erased");
    await expect(page.getByRole("slider", { name: "Clean up to" })).toHaveValue(
      "100"
    );
    await s.capture("edges-cleaned");
    await activate(button(page, "Save as new Candidate"));
    await expect(status(page)).toContainText("Nothing left to fix");
    await s.capture("clean-saved");

    await activate(dock.getByRole("button", { name: "Variant" }));
    await slide(page, "Opacity", 70);
    await expect(status(page)).toContainText("Previewing opacity 70");
    await s.capture("variant-opacity");
    await slide(page, "Scale", 80);
    await expect(status(page)).toContainText("0.8×");
    await expectWholeLabels(page);
    await s.capture("variant-scale");
    await resize(s.app, page, [760, 550]);
    await s.capture("variant-smallest-window");
    await resize(s.app, page, [1440, 900]);
    await activate(button(page, "Save as new Candidate"));
    await expect(status(page)).toContainText("Made on this device");
    await s.capture("variant-saved");

    const [clean, variant] = savedEffects(s);
    if (clean === undefined || variant === undefined) {
      throw new Error("Both copies should be in the project folder");
    }
    expect(clean.record).toMatchObject({
      recipe: { edgeColour: 100, opacity: 100, scale: 100 },
      parentResultId: clean.record.sourceResultId,
      aiRequests: 0,
    });
    expect(variant.record).toMatchObject({
      recipe: { edgeColour: null, opacity: 70, scale: 80 },
      parentResultId: clean.record.resultId,
      sourceResultId: clean.record.sourceResultId,
      aiRequests: 0,
    });
    for (const { record, frames } of [clean, variant]) {
      expect(frames).toHaveLength(8);
      expect(frames.map(hash)).toEqual(
        record.pictures.map(({ sha256 }) => sha256)
      );
    }
    expectLevels(alphaLevels(clean.frames), drawnLevels);
    expectLevels(
      alphaLevels(variant.frames),
      drawnLevels.map((level) => Math.round(level * 0.7))
    );
    expect(Math.max(...alphaLevels(variant.frames))).toBe(
      Math.round(255 * 0.7)
    );
    s.note("Both copies hold every partial alpha level and name their parent.");

    await activate(button(page, /^Approve C-/u));
    const clip = clipEditor(s);
    const panel = clip.surface.getByRole("region", { name: "Approve as R1" });
    await panel.getByRole("textbox").fill("Forest Ward");
    await s.capture("approve-in-clip-editor");
    await clip.press("Approve new Asset", panel);
    await expect(clip.bar).toContainText("R1 is saved");
    await s.capture("approved");
    const [approved = ""] = readdirSync(resolve(s.projectFolder, "clips"));
    const saved = resolve(s.projectFolder, "clips", approved);
    expect(
      JSON.parse(readFileSync(resolve(saved, "clip.json"), "utf-8"))
    ).toMatchObject({
      name: "Forest Ward",
      origin: { resultId: variant.record.resultId },
    });
    expect(
      variant.frames.map((_, index) =>
        hash(resolve(saved, `pose-${index + 1}.png`))
      )
    ).toEqual(variant.frames.map(hash));
    await expect(button(page, "No active jobs · Open Jobs")).toBeVisible();

    await s.close({ keepRoot: true });
    s = await launchApp({ root: s.root, codex: "fake", fakeImage: stained });
    ({ page } = s);
    await resize(s.app, page, [1440, 900]);
    await openProject(s);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    const effects = page.getByRole("navigation", { name: "Effects" });
    await expect(effects).toContainText("Forest Ward");
    await s.capture("restarted-library");
    await activate(effects.getByRole("button", { name: /^Forest Ward/u }));
    await expect(clipEditor(s).surface).toContainText("Forest Ward");
    await s.capture("restarted-clip");

    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await activate(button(page, "Show all jobs"));
    await activate(
      page
        .getByRole("navigation", { name: "Generation jobs" })
        .getByRole("button", { name: /protective forest ward/u })
    );
    const again = page.getByRole("region", { name: "Effect review" });
    // The selected candidate's frame picker also starts with its ID.
    const cards = again.getByRole("group", { name: /^C-[A-F0-9]{4}$/u });
    await expect(cards).toHaveCount(3);
    const last = `C-${variant.record.resultId.slice(0, 4).toUpperCase()}`;
    await activate(again.getByRole("button", { name: last, exact: true }));
    await expect(
      page.getByRole("complementary", { name: `${last}, your choice` })
    ).toContainText("approved");
    // Read each pair in one renderer tick so playback cannot advance between panes.
    await expect
      .poll(
        async () =>
          await cards.evaluateAll(
            (items) =>
              items.filter((item) => {
                const images = [...item.querySelectorAll("img")];
                const snow = images.find((image) =>
                  image.alt.includes(" on snow, ")
                );
                const cave = images.find((image) =>
                  image.alt.includes(" on cave, ")
                );
                return (
                  snow !== undefined &&
                  cave !== undefined &&
                  snow.naturalWidth > 0 &&
                  cave.naturalWidth > 0 &&
                  snow.currentSrc === cave.currentSrc &&
                  snow.alt.replace(" on snow, ", " on cave, ") === cave.alt
                );
              }).length
          )
      )
      .toBe(3);
    await s.capture("restarted-review");

    expect(sources(s)).toEqual(unchanged);
    expect(requests(s)).toBe("1");
    s.note(
      "One AI request in total. The AI sheet and the parts are unchanged."
    );
  } finally {
    await s.close();
  }
});

test("has nothing to clean when the background came off without a rim", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: plain });
  try {
    const { page } = s;
    page.setDefaultTimeout(8000);
    await createProject(s);
    await createReferenceSet(s, "Spell parts");
    await addPart(s, "part_glow", 1);
    await addPart(s, "part_ring", 2);
    await addPart(s, "part_sparks", 3);
    await generateEffect(s);
    await expect(button(page, "Clean the edges")).toHaveCount(0);
    await s.capture("review-without-a-rim");
    await activate(button(page, "Edit the effect"));
    await expect(
      page.getByText("The green background came off without a rim.")
    ).toBeVisible();
    await s.capture("source-without-a-rim");
    await activate(button(page, "See it on snow and cave"));
    await expect(button(page, /^Clean the .+ rim$/u)).toHaveCount(0);
    await s.capture("editor-without-a-rim");
    expect(requests(s)).toBe("1");
  } finally {
    await s.close();
  }
});

test("cleans a baked-in matte without changing the transparent sheet's alpha", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    const levels = [25, 50, 75, 100, 125, 150];
    const colour = [20, 220, 90];
    const matte = [255, 0, 255];
    const sheet = new PNG({ width: 768, height: 96 });
    for (let pose = 0; pose < 8; pose += 1) {
      const at = 4 * (sheet.width * 48 + pose * 96 + 40);
      sheet.data.set([...colour, 255], at);
      for (const [index, alpha] of levels.entries()) {
        const blended = colour.map((channel, i) =>
          Math.round((channel * alpha + (matte[i] ?? 0) * (255 - alpha)) / 255)
        );
        sheet.data.set([...blended, alpha], at + 4 * (index + 1));
      }
    }
    const file = resolve(s.root, "transparent-matte.png");
    writeFileSync(file, PNG.sync.write(sheet));
    s.plan(1, "ok", file);
    await createProject(s);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await button(page, "Effect").click();
    await page.getByRole("textbox", { name: "Describe it" }).fill(spell);
    await activate(
      page.getByRole("group", { name: "Candidates" }).getByRole("button", {
        name: "1",
        exact: true,
      })
    );
    await activate(button(page, "Generate 1 candidate"));
    await expect(
      page.getByText("Pink rim in the transparent sheet")
    ).toBeVisible();
    await activate(button(page, "Clean the edges"));
    await activate(button(page, "Clean the pink rim"));
    await expect(status(page)).toContainText("The rim is gone");
    await s.capture("cleaned-transparent-matte");
    await activate(button(page, "Save as new Candidate"));
    await expect(
      page.getByLabel("Lineage").getByText("saved Candidate")
    ).toBeVisible();
    const saved = savedEffects(s);
    expect(saved).toHaveLength(1);
    const frames = saved.flatMap((candidate) => candidate.frames);
    expect([...alphaLevels(frames)].toSorted((a, b) => a - b)).toEqual([
      0,
      ...levels,
      255,
    ]);
    for (const frame of frames) {
      const { data } = PNG.sync.read(readFileSync(frame));
      for (let at = 0; at < data.length; at += 4) {
        if ((data[at + 3] ?? 0) > 0) {
          expect([...data.subarray(at, at + 3)]).toEqual(colour);
        }
      }
    }
    expect(requests(s)).toBe("1");
  } finally {
    await s.close();
  }
});
