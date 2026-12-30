import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import { approve } from "./mvp-journey-helpers";
import {
  approveCurrent,
  approvedPngs,
  art,
  button,
  createKitProject,
  pngHash,
} from "./ui-kit.steps";

const fonts = resolve(
  import.meta.dirname,
  "../../../../packages/ui/src/styles/fonts"
);
const settings = z.object({
  schemaVersion: z.literal(1),
  revisionId: z.uuid(),
  settings: z.object({
    left: z.number(),
    top: z.number(),
    right: z.number(),
    bottom: z.number(),
    across: z.string(),
    down: z.string(),
    centre: z.string(),
  }),
});
const every = (value: number) => ({
  left: value,
  top: value,
  right: value,
  bottom: value,
});
const plain = { across: "stretch", down: "stretch", centre: "draw" };

const screen = (page: Page) =>
  page.getByRole("region", { name: "Nine-slice", exact: true });

function savedMargins(s: Session) {
  const folder = resolve(s.projectFolder, "nine-slice");
  return readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .map((name) =>
      settings.parse(JSON.parse(readFileSync(resolve(folder, name), "utf-8")))
    );
}

async function shownPng(image: Locator) {
  const src = (await image.getAttribute("src")) ?? "";
  return PNG.sync.read(Buffer.from(src.split(",")[1] ?? "", "base64"));
}

function corner(
  png: PNG,
  size: [number, number],
  right: boolean,
  low: boolean
) {
  const [w, h] = size;
  const x = right ? png.width - w : 0;
  const y = low ? png.height - h : 0;
  return Array.from({ length: h }, (_, row) =>
    png.data
      .subarray(
        ((y + row) * png.width + x) * 4,
        ((y + row) * png.width + x + w) * 4
      )
      .toString("hex")
  );
}

/** The picture on screen has this size and the approved PNG's four corners. */
async function expectCorners(
  image: Locator,
  approved: PNG,
  size: [number, number],
  margins: [number, number]
) {
  await expect
    .poll(async () => {
      const png = await shownPng(image);
      return [png.width, png.height];
    })
    .toEqual(size);
  const drawn = await shownPng(image);
  for (const right of [false, true]) {
    for (const low of [false, true]) {
      expect(corner(drawn, margins, right, low)).toEqual(
        corner(approved, margins, right, low)
      );
    }
  }
}

async function openKit(page: Page) {
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  const pieces = page.getByRole("complementary", { name: "Kit pieces" });
  if (!(await pieces.isVisible())) {
    await activate(
      page
        .getByRole("navigation", { name: "UI kits" })
        .getByRole("button", { name: /^Brass UI/u })
    );
  }
  await expect(pieces).toBeVisible();
}

async function approveKit(s: Session) {
  const { page } = s;
  await createKitProject(s);
  await activate(button(page, "Compact"));
  const fewer = button(page, "Fewer candidates");
  await fewer.click();
  await fewer.click();
  await fewer.click();
  for (const [index, name] of ["panel", "frame", "ready"].entries()) {
    s.plan(index + 1, "ok", art(name));
  }
  await activate(button(page, "Generate panel, frame, Ready"));
  await expect(
    page.getByRole("heading", { name: /^Any letters left/u })
  ).toBeVisible({ timeout: 30_000 });
  const panel = await approveCurrent(page, [48, 48]);
  await expect.poll(() => approvedPngs(s).length).toBe(1);
  const rail = page.getByRole("complementary", { name: "Kit pieces" });
  await activate(rail.getByRole("button", { name: /^Frame/u }));
  await approveCurrent(page, [48, 48]);
  await expect.poll(() => approvedPngs(s).length).toBe(2);
  await activate(rail.getByRole("button", { name: /^Ready/u }));
  const ready = await approveCurrent(page, [72, 24]);
  await expect.poll(() => approvedPngs(s).length).toBe(3);
  const states: string[] = [];
  // oxlint-disable eslint/no-await-in-loop -- Each state is asked for after the one before it is approved.
  for (const [index, [label, picture]] of (
    [
      ["Waiting", "wait"],
      ["Unavailable", "u1"],
    ] as const
  ).entries()) {
    await openKit(page);
    s.plan(index + 4, "ok", art(picture));
    await activate(button(page, `Generate ${label}`));
    await page.getByLabel("What changes").fill("Dull face, no glow.");
    await fewer.click();
    await fewer.click();
    await fewer.click();
    await activate(button(page, "Generate 1 candidate"));
    await expect(
      page.getByRole("heading", { name: "Is it still the same button?" })
    ).toBeVisible({ timeout: 30_000 });
    states.push(await approveCurrent(page, [72, 24]));
    await expect.poll(() => approvedPngs(s).length).toBe(index + 4);
  }
  // oxlint-enable eslint/no-await-in-loop
  return { panel, buttons: [ready, ...states] };
}

/** The approved PNG with the bytes seen in the approval dialog. */
function approvedPng(s: Session, hash: string) {
  const assets = resolve(s.projectFolder, "assets");
  const png = readdirSync(assets)
    .filter((name) => name.startsWith("revision-"))
    .map((name) => readFileSync(resolve(assets, name, "result.png")))
    .find((bytes) => pngHash(bytes) === hash);
  if (!png) {
    throw new Error("The approved PNG is missing");
  }
  return PNG.sync.read(png);
}

const status = (page: Page) =>
  screen(page).getByRole("status", { name: "Margins status" });
const row = (page: Page, name: string) =>
  screen(page).getByRole("region", { name, exact: true });
const field = (scope: Locator, name: string) =>
  scope.getByRole("textbox", { name, exact: true });

async function type(input: Locator, value: string) {
  await input.fill(value);
  await input.press("Enter");
}

async function chooseMitr(page: Page) {
  await activate(screen(page).getByRole("button", { name: /^Font/u }));
  await activate(button(page, "Mitr"));
  await type(page.getByLabel("Font size"), "10");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Font size")).toBeHidden();
}

async function box(target: Locator) {
  const found = await target.boundingBox();
  if (!found) {
    throw new Error("Nothing is drawn");
  }
  return found;
}

/** The title starts at the left margin and ends before the right one. */
async function expectTitleInside(panel: Locator) {
  const picture = await box(panel.getByRole("img"));
  const title = await box(panel.locator(".nine-slice-title"));
  const pixels = await panel
    .getByRole("img")
    .evaluate((image: HTMLImageElement) => image.naturalWidth);
  const margin = (8 * picture.width) / pixels;
  expect(title.x).toBeGreaterThanOrEqual(picture.x + margin - 0.5);
  expect(title.x + title.width).toBeLessThanOrEqual(
    picture.x + picture.width - margin + 0.5
  );
}

async function correctPanel(s: Session) {
  const { page } = s;
  const before = readdirSync(resolve(s.projectFolder, "assets")).length;
  await activate(
    screen(page)
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Eraser", exact: true })
  );
  const editor = page.getByRole("region", { name: "Image editor" });
  const active = editor.locator(".editor-tool-mount:not([hidden])");
  const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  await canvas.click();
  await expect(active.getByText("1 stroke", { exact: true })).toBeVisible();
  await activate(editor.getByRole("button", { name: "Save as new Candidate" }));
  await expect(active.getByLabel("Lineage")).toContainText("saved");
  await approve(s, editor.getByRole("button", { name: /^Keep C-/u }));
  expect(
    readdirSync(resolve(s.projectFolder, "assets")).length
  ).toBeGreaterThan(before);
}

test("slices the approved panel and button without changing their PNGs", async () => {
  test.setTimeout(240_000);
  let s = await launchApp({ codex: "fake", fakeImage: art("panel") });
  try {
    const hashes = await approveKit(s);
    const kept = approvedPngs(s).toSorted();
    const panel = approvedPng(s, hashes.panel);
    await openKit(s.page);
    await s.capture("01-library-before-margins");
    await activate(button(s.page, "Open Nine-slice"));
    await expect(status(s.page)).toHaveText("Suggested margins, not saved");
    await expect(
      s.page.getByRole("img", { name: /^Wide panel, /u })
    ).toBeVisible();
    await s.capture("02-default-font");
    await activate(screen(s.page).getByRole("button", { name: /^Font/u }));
    await s.page
      .getByLabel("Choose a font file…")
      .setInputFiles(resolve(fonts, "Mitr-Bold.ttf"));
    await expect(
      screen(s.page).getByRole("button", { name: "Font Mitr-Bold.ttf, 16 px" })
    ).toBeVisible();
    await s.capture("02-own-font-file");
    await s.page.keyboard.press("Escape");
    await chooseMitr(s.page);
    const narrow = row(s.page, "Narrow panel");
    const wide = row(s.page, "Wide panel");
    await expect(narrow.getByText("Fits, 11 px free")).toBeVisible();
    await expect(wide.getByText("Fits, 22 px free")).toBeVisible();
    await s.capture("03-suggested");
    await expectCorners(narrow.getByRole("img"), panel, [64, 64], [8, 8]);
    await expectCorners(wide.getByRole("img"), panel, [112, 64], [8, 8]);
    await expectTitleInside(narrow);
    await expectTitleInside(wide);
    s.note(
      "Eşyalar at 64 px and Görev eşyaları at 112 px both ended before the right margin. The four 8 px corners of both pictures equal the approved PNG byte for byte."
    );

    await activate(button(s.page, "Save margins"));
    await expect(status(s.page)).toHaveText("Margins saved");
    expect(savedMargins(s).map((note) => note.settings)).toEqual([
      { ...every(8), ...plain },
    ]);
    await s.capture("04-saved");

    await type(field(wide, "Panel width"), "80");
    await expect(wide.getByText("10 px too long")).toBeVisible();
    await expect(status(s.page)).toHaveText(
      "Margins are fine, one title is too long"
    );
    await expect(
      wide.getByRole("img", { name: "Wide panel, 80 × 64 px" })
    ).toBeVisible();
    await s.capture("05-title-too-long");
    await activate(wide.getByRole("button", { name: "Widen to 90 px" }));
    await expect(wide.getByText("Fits, 0 px free")).toBeVisible();
    await expectCorners(wide.getByRole("img"), panel, [90, 64], [8, 8]);

    const sides = screen(s.page).getByRole("complementary", {
      name: "Nine-slice settings",
    });
    await sides.getByRole("switch").setChecked(false);
    await type(field(sides, "Left"), "30");
    await type(field(sides, "Right"), "24");
    await expect(status(s.page)).toHaveText("Margins do not fit the PNG");
    await expect(button(s.page, "Save margins")).toHaveAttribute(
      "aria-disabled",
      "true"
    );
    // The picture on hold is the last one that fitted.
    await expect(
      narrow.getByRole("img", { name: "Narrow panel, 75 × 64 px" })
    ).toBeVisible();
    await s.capture("06-margins-clash");
    await activate(sides.getByRole("button", { name: /^Go back to/u }));
    await expect(status(s.page)).not.toHaveText("Margins do not fit the PNG");
    await type(field(sides, "Left"), "8");
    await type(field(sides, "Right"), "8");
    await expect(status(s.page)).toHaveText("Margins saved");

    await screen(s.page)
      .getByRole("group", { name: "Kit piece" })
      .getByRole("button", { name: "Button" })
      .click();
    await expect(status(s.page)).toHaveText("Suggested margins, not saved");
    await sides.getByRole("switch").setChecked(false);
    for (const [side, value] of [
      ["Left", "10"],
      ["Right", "10"],
      ["Top", "8"],
      ["Bottom", "8"],
    ] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One field is typed at a time.
      await type(field(sides, side), value);
    }
    for (const [index, name] of ["Ready", "Waiting", "Unavailable"].entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The three states share one page.
      await expectCorners(
        row(s.page, name).getByRole("img"),
        approvedPng(s, hashes.buttons[index] ?? ""),
        [96, 24],
        [10, 8]
      );
    }
    await s.capture("07-button-states");
    await activate(button(s.page, "Save margins"));
    await expect(status(s.page)).toHaveText("Margins saved");
    expect(
      savedMargins(s).filter(({ settings: { left } }) => left === 10)
    ).toHaveLength(3);
    expect(savedMargins(s)).toHaveLength(4);
    expect(approvedPngs(s).toSorted()).toEqual(kept);
    s.note(
      "One set of 10 across and 8 down was written for the three button states. Every approved PNG kept its bytes."
    );

    await activate(button(s.page, "Back to Brass UI"));
    await expect(s.page.getByText("8 on every side")).toBeVisible();
    await expect(s.page.getByText("10 across, 8 down")).toBeVisible();
    await s.capture("08-library-sliced");

    await activate(button(s.page, "Open Nine-slice"));
    await correctPanel(s);
    await s.close({ keepRoot: true });
    s = await launchApp({ codex: "offline", root: s.root });
    await resize(s.app, s.page, [1440, 900]);
    await s.pickPath(s.projectFolder);
    await activate(button(s.page, "Open project…"));
    await openKit(s.page);
    await activate(button(s.page, "Open Nine-slice"));
    await expect(status(s.page)).toHaveText(
      /^Margins from R-[0-9A-F]{4}, not saved for R-[0-9A-F]{4}$/u
    );
    await expect(
      s.page.getByText(
        "Slicing works offline. It uses the PNG already in your project."
      )
    ).toBeVisible();
    await chooseMitr(s.page);
    await expect(
      s.page.getByRole("img", { name: "Wide panel, 112 × 64 px" })
    ).toBeVisible();
    await s.capture("09-new-revision-offline");
    expect(savedMargins(s)).toHaveLength(4);
    await activate(button(s.page, "Save margins"));
    await expect(status(s.page)).toHaveText("Margins saved");
    expect(savedMargins(s)).toHaveLength(5);
    expect(approvedPngs(s)).toEqual(expect.arrayContaining(kept));
    s.note(
      "After a restart without a connection, R2 was offered the margins of R1. They were written for R2 only once Save was pressed, and R1 kept its own file."
    );
  } finally {
    await s.close();
  }
});
