import {
  cpSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";

const strategy = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/tileset-strategy"
);
const godotSample = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-delivery"
);
const sheet = (name: string) => resolve(strategy, `${name}.png`);

async function openTilesets(s: Session) {
  const { page } = s;
  // The size of the design; a Windows frame would take some of its height.
  await resize(s.app, page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Ormanci");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
}

const recordSchema = z.object({
  local: z.object({ parameters: z.record(z.string(), z.unknown()) }).nullish(),
});
interface Saved {
  id: string;
  size: number[];
  record: z.infer<typeof recordSchema>;
}

/** Every result in the project folder: its PNG size and its record. */
function savedResults({ projectFolder }: Session): Saved[] {
  const assets = resolve(projectFolder, "assets");
  return readdirSync(assets).flatMap((id) => {
    const folder = resolve(assets, id);
    if (!readdirSync(folder).includes("result.generation.json")) {
      return [];
    }
    const png = readFileSync(resolve(folder, "result.png"));
    const record = recordSchema.parse(
      JSON.parse(
        readFileSync(resolve(folder, "result.generation.json"), "utf-8")
      )
    );
    return [{ id, size: [png.readUInt32BE(16), png.readUInt32BE(20)], record }];
  });
}
const approved = (s: Session) =>
  savedResults(s).filter(({ id }) => id.startsWith("revision-"));
const approvedSizes = (s: Session) =>
  approved(s)
    .map(({ size }) => size.join(" × "))
    .toSorted();

/** Tile numbers of the 7 × 7 guide; 0 is air. */
const guide = [
  [1, 2, 0, 0, 0, 1, 2],
  [16, 22, 0, 1, 3, 7, 12],
  [0, 23, 20, 21, 9, 15, 0],
  [0, 14, 15, 0, 16, 17, 2],
  [1, 18, 19, 2, 0, 4, 12],
  [14, 10, 11, 5, 6, 13, 0],
  [16, 8, 12, 0, 16, 12, 0],
];

/** The even answer with boxes painted over it, measured in guide cells. */
async function paintedSheet(
  s: Session,
  name: string,
  colour: string,
  boxes: { x: number; y: number; width: number; height: number }[]
) {
  const png = await s.page.evaluate(
    async ({ source, fill, cells }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("No canvas to draw the sheet on");
      }
      context.drawImage(image, 0, 0);
      context.fillStyle = fill;
      const cell = canvas.width / 7;
      for (const { x, y, width, height } of cells) {
        context.fillRect(
          Math.round(x * cell),
          Math.round(y * cell),
          Math.ceil(width * cell),
          Math.ceil(height * cell)
        );
      }
      return canvas.toDataURL("image/png").split(",")[1] ?? "";
    },
    {
      source: readFileSync(sheet("platform-snow-even")).toString("base64"),
      fill: colour,
      cells: boxes,
    }
  );
  const path = resolve(s.root, `${name}.png`);
  writeFileSync(path, Buffer.from(png, "base64"));
  return path;
}

const cellsOf = (wanted: number) =>
  guide.flatMap((row, y) =>
    row.flatMap((tile, x) => (tile === wanted ? [{ x, y }] : []))
  );
/** An answer that forgot a tile: background wherever it should be. */
const sheetWithout = async (s: Session, missing: number) =>
  await paintedSheet(
    s,
    `without-${missing}`,
    "#ff00ff",
    cellsOf(missing).map((cell) => ({ ...cell, width: 1, height: 1 }))
  );

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });

async function describeHills(page: Page, candidates: 1 | 2) {
  await page.getByLabel("Surface").fill("Short mossy grass, hanging roots");
  await page.getByLabel("Inside").fill("Brown soil with small stones");
  await page
    .getByRole("group", { name: "Candidates" })
    .getByText(String(candidates), { exact: true })
    .click();
}

/** Makes one platform candidate and opens its review. */
async function reviewHills(s: Session) {
  s.plan(1, "complete", sheet("platform-guide-7x7"));
  await describeHills(s.page, 1);
  await activate(button(s.page, /^Generate 1/u));
  await activate(button(s.page, /^Review C-/u));
  await expect(s.page.getByText("144 of 144")).toBeVisible();
}

/** The approved set with its picture, not the line while it is read. */
async function expectApprovedSet(page: Page) {
  await expect(page.getByText("Approved set")).toBeVisible();
  await expect(page.locator(".tilesets-stage-ground canvas")).toBeVisible();
}

async function nameAndApprove(page: Page) {
  await activate(button(page, "Approve new Asset"));
  await expectApprovedSet(page);
}

/** The current mark covers exactly the selected tile on the ground. */
async function expectMarkOnTile(page: Page, tile: number, place = 1) {
  const spot = await page
    .getByRole("button", { name: `Tile ${tile}, place ${place}`, exact: true })
    .boundingBox();
  const mark = await page
    .locator('.tilesets-sample-mark[data-current="true"]')
    .boundingBox();
  expect(mark).toEqual(
    spot && {
      x: spot.x - 2,
      y: spot.y - 2,
      width: spot.width + 4,
      height: spot.height + 4,
    }
  );
}

/** The review never scrolls sideways, and at this size not down either. */
async function expectNoOverflow(page: Page) {
  const review = page.locator(".tilesets-review").last();
  const { width, height } = await review.evaluate((element) => ({
    width: element.scrollWidth - element.clientWidth,
    height: element.scrollHeight - element.clientHeight,
  }));
  expect({ width, height }).toEqual({ width: 0, height: 0 });
}

/** Rubs out a short upright line at each of the given atlas pixels. */
async function eraseEdges(
  page: Page,
  edges: { x: number; y: number }[],
  { brush = "1 px", width = 768 } = {}
) {
  await page
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name: "Eraser", exact: true })
    .click();
  const canvas = page.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  await page.getByRole("button", { name: brush, exact: true }).click();
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("The Eraser shows no canvas");
  }
  const scale = box.width / width;
  await inSequence(edges, async ({ x, y }) => {
    await page.mouse.move(box.x + (x + 0.5) * scale, box.y + (y + 0.5) * scale);
    await page.mouse.down();
    await page.mouse.move(
      box.x + (x + 0.5) * scale,
      box.y + (y + 12.5) * scale,
      { steps: 12 }
    );
    await page.mouse.up();
  });
  await activate(page.getByRole("button", { name: /^Save.*Candidate/u }));
}

test("make a platform tileset, inspect its tiles and approve it", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  await s.capture("empty");
  s.plan(1, "complete", sheet("platform-guide-7x7"));
  s.plan(2, "hold", sheet("platform-snow-even"));
  await page.getByLabel("Surface").fill("Short mossy grass, hanging roots");
  // The form can't be sent yet, so the shortcut goes to the empty field.
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByLabel("Inside")).toBeFocused();
  await page.keyboard.type("Brown soil with small stones");
  await page
    .getByRole("group", { name: "Candidates" })
    .getByText("2", { exact: true })
    .click();
  await s.capture("form");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByText("Ready to review").first()).toBeVisible();
  await s.capture("making");
  // The first candidate can be checked while the second is still drawn.
  await activate(button(page, /^Review C-/u));
  const stage = page.locator(".tilesets-stage");
  await expect(button(page, "Show requests")).toBeVisible();
  await expectNoOverflow(page);
  const whileDrawing = await stage.boundingBox();
  await expect(page.locator(".workbench-activity-icon canvas")).toBeVisible();
  await expectMarkOnTile(page, 14);
  await s.capture("review-while-drawing");
  s.release(2);
  await expect(button(page, "Show requests")).toBeHidden();
  await expectNoOverflow(page);
  expect(await stage.boundingBox()).toEqual(whileDrawing);
  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await expect(page.locator(".jobs-ready-image canvas")).toHaveCount(2);
  await s.capture("jobs-to-review");
  await activate(button(page, /^Review .* S1$/u));
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
  await activate(button(page, "Compare"));
  await expect(page.locator(".tilesets-compare canvas")).toHaveCount(2);
  await s.capture("compare");
  await activate(button(page, "Shuffled"));
  await s.capture("compare-shuffled");
  await activate(button(page, "Single"));
  await s.capture("shuffled");
  await activate(button(page, "Sample ground"));
  await expect(page.getByText("144 of 144")).toBeVisible();
  await s.capture("set-check");
  await activate(page.getByRole("button", { name: /^Approve C-/u }));
  await s.capture("name");
  await nameAndApprove(page);
  await s.capture("approved");
  expect(approvedSizes(s)).toEqual(["768 × 128"]);
  // The remaining slot is still in the Jobs review count.
  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await expect(page.locator(".jobs-ready-image canvas")).toHaveCount(1);
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
  // The other candidate is still there and becomes a tileset of its own.
  await expect(page.getByText("Other candidates")).toBeVisible();
  await activate(button(page, "Review S2"));
  await expect(page.getByText("144 of 144")).toBeVisible();
  await s.capture("other-candidate");
  await activate(button(page, /^Approve C-/u));
  await s.capture("name-of-the-other");
  await nameAndApprove(page);
  await expect(page.getByText("Other candidates")).toHaveCount(0);
  await s.capture("both-approved");
  expect(approvedSizes(s)).toEqual(["768 × 128", "768 × 128"]);
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await s.capture("library");
  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await s.capture("jobs");
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await s.capture("generate");
  await s.close();
});

test("make a seamless texture and approve the prepared tile", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  s.plan(1, "complete", sheet("texture-dirt"));
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText("Texture", { exact: true })
    .click();
  await page.getByLabel("Describe the ground").fill("Dry dirt with pebbles");
  await page
    .getByRole("group", { name: "Candidates" })
    .getByText("1", { exact: true })
    .click();
  await activate(page.getByRole("button", { name: /^Generate 1/u }));
  await activate(page.getByRole("button", { name: /^Review C-/u }));
  await expect(
    page.getByText("The prepared tile repeats cleanly")
  ).toBeVisible();
  await s.capture("texture-seams");
  await resize(s.app, page, [1120, 720]);
  const source = page.getByRole("region", { name: "Source", exact: true });
  const prepared = page.getByRole("region", { name: "Prepared", exact: true });
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(prepared).toBeInViewport({ ratio: 1 });
  await s.capture("texture-seams-small");
  await resize(s.app, page, [1440, 900]);
  // A hole shows as a line where copies meet, on one side or on both.
  await activate(button(page, "Open in Editor"));
  await eraseEdges(
    page,
    [
      { x: 63, y: 20 },
      { x: 0, y: 20 },
    ],
    { width: 64 }
  );
  await activate(button(page, "Check this texture"));
  await expect(
    page.getByText("A line still shows where copies meet")
  ).toBeVisible();
  await expect(button(page, /^Approve C-.* as it is$/u)).toBeVisible();
  await expect(button(page, "Open in Editor")).toHaveCount(0);
  await s.capture("texture-hole-both-sides");
  await activate(button(page, "Undo the edits"));
  await expect(
    page.getByText("The prepared tile repeats cleanly")
  ).toBeVisible();
  await s.capture("texture-repaired");
  await activate(page.getByRole("button", { name: /^Approve prepared C-/u }));
  await activate(page.getByRole("button", { name: "Approve new Asset" }));
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await s.capture("texture-approved");
  expect(approvedSizes(s)).toEqual(["64 × 64"]);

  // A texture goes to Godot as the picture itself, without a TileSet.
  const game = resolve(s.root, "game");
  cpSync(godotSample, game, { recursive: true });
  await activate(button(page, "Deliver to Godot…"));
  await s.pickPath(game);
  await activate(button(page, "Choose Godot project…"));
  await expect(
    page.getByText(/set Texture › Repeat to Enabled/u)
  ).toBeVisible();
  await s.capture("texture-delivery");
  await activate(button(page, "Deliver R1 to Godot"));
  await expect(
    page.getByRole("heading", { name: "Decoded from disk" })
  ).toBeVisible();
  await s.capture("texture-delivered");
  const delivery = resolve(game, "gameartcraft");
  const [file = "", ...others] = readdirSync(delivery);
  expect(others).toEqual([]);
  expect(readFileSync(resolve(delivery, file))).toEqual(
    readFileSync(
      resolve(s.projectFolder, "assets", approved(s)[0]?.id ?? "", "result.png")
    )
  );
  await s.close();
});

test("fill a missing tile, and draw a candidate again when nothing can fill it", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  s.plan(1, "complete", await sheetWithout(s, 14));
  s.plan(2, "complete", await sheetWithout(s, 1));
  s.plan(3, "complete", sheet("platform-snow-even"));
  await describeHills(page, 2);
  await activate(button(page, /^Generate 2/u));
  await expect(
    page.getByRole("list", { name: "Candidates" }).getByText("Ready to review")
  ).toHaveCount(2);
  await activate(button(page, /^Review C-/u));
  await expect(page.getByText("Tile 14 is missing")).toBeVisible();
  await expect(button(page, /^Approve C-/u)).toHaveCount(0);
  await s.capture("missing");
  await button(page, /^S2 /u).click();
  await expect(page.getByText(/^No other tile holds/u).last()).toBeVisible();
  await s.capture("cannot-be-filled");
  await activate(button(page, "Make this candidate again"));
  await activate(button(page, /^Review C-.*/u).last());
  await button(page, /^S2 /u).click();
  await expect(page.getByText("144 of 144")).toBeVisible();
  await s.capture("made-again");
  await button(page, /^S1 /u).click();
  await activate(button(page, "Fill tile 14"));
  await expect(page.getByText("Tile 14, filled")).toBeVisible();
  await expect(page.getByText("144 of 144")).toBeVisible();
  await s.capture("filled");
  await activate(button(page, /^Approve C-/u));
  await nameAndApprove(page);
  await s.capture("filled-approved");
  expect(approvedSizes(s)).toEqual(["768 × 128"]);
  const steps = savedResults(s).map(({ record }) => record.local?.parameters);
  expect(JSON.stringify(steps)).toContain('"type":"fill"');
  await s.close();
});

test("see a hole in a join, take it back and keep one as it is", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  await reviewHills(s);
  // Tile 5 meets tile 6 on its right side.
  await activate(button(page, "Open in Editor"));
  await eraseEdges(page, [{ x: 5 * 64 - 1, y: 24 }]);
  await s.capture("editor-one-side");
  await activate(button(page, "Check this set"));
  await expect(page.getByText("143 of 144")).toBeVisible();
  await expect(page.locator(".tilesets-sample-break").first()).toBeVisible();
  await expectMarkOnTile(page, 5);
  await s.capture("break-sample");
  await activate(button(page, "Shuffled"));
  await button(page, "Tile 5 beside tile 6").click();
  await expect(page.locator(".tilesets-sample-break").first()).toBeVisible();
  await s.capture("break-shuffled");
  await activate(button(page, "Compare"));
  await s.capture("break-compare");
  await activate(button(page, "Single"));
  await activate(button(page, "Sample ground"));
  await activate(button(page, "Undo the edits"));
  await expect(page.getByText("144 of 144")).toBeVisible();
  // The same hole in every tile that shares this side is still a hole.
  await activate(button(page, "Open in Editor"));
  await eraseEdges(page, [
    { x: 5 * 64 - 1, y: 24 },
    { x: 5 * 64, y: 24 },
    { x: 8 * 64 - 1, y: 64 + 24 },
    { x: 8 * 64, y: 64 + 24 },
  ]);
  await activate(button(page, "Check this set"));
  await expect(page.getByText("142 of 144")).toBeVisible();
  await expect(page.locator(".tilesets-sample-break").first()).toBeVisible();
  await expect(button(page, "Open in Editor")).toHaveCount(0);
  await s.capture("hole-both-sides");
  await activate(button(page, "Undo the edits"));
  await expect(page.getByText("144 of 144")).toBeVisible();
  await expect(page.locator(".tilesets-sample-break")).toHaveCount(0);
  await s.capture("repaired");
  await activate(button(page, /^Approve C-/u));
  await nameAndApprove(page);

  // An edit that starts in the Library goes through the same checks.
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: /^All assets/u }).click();
  await expect(button(page, "AI edit…")).toBeDisabled();
  await expect(button(page, "AI edit…")).toHaveAttribute(
    "title",
    "AI edit can't change a tileset. Change it in the Tilesets tab."
  );
  await s.capture("library-ai-edit-off");
  await activate(button(page, "Open Asset"));
  await expect(button(page, "Use as reference")).toBeEnabled();
  await expect(button(page, "AI Edit")).toBeDisabled();
  await s.capture("library-detail-ai-edit-off");
  await activate(button(page, "Library"));
  await activate(button(page, "Edit locally"));
  await eraseEdges(page, [{ x: 2 * 64 - 1, y: 64 + 40 }]);
  await expect(button(page, /^(?:Keep|Approve)/u)).toHaveCount(0);
  await s.capture("library-edit");
  await activate(button(page, "Check in Tilesets"));
  await expect(page.locator(".tilesets-sample-break").first()).toBeVisible();
  await s.capture("library-edit-checked");
  // Neither ground has tile 14 beside tile 11, so it gets one of its own.
  const around = button(page, "Around tiles 14 and 11");
  await expect(around).toHaveCount(0);
  await button(page, "Tile 14 beside tile 11").click();
  await expect(around).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".tilesets-sample-break").first()).toBeVisible();
  await expectMarkOnTile(page, 14);
  await expectNoOverflow(page);
  await s.capture("join-ground");
  await activate(button(page, "Sample ground"));
  await expect(around).toHaveCount(0);
  await activate(button(page, /^Approve C-.* as it is$/u));
  await expectApprovedSet(page);
  await s.capture("approved-as-it-is");
  expect(approvedSizes(s)).toEqual(["768 × 128", "768 × 128"]);
  expect(
    approved(s).map(({ record }) => record.local?.parameters.step)
  ).toContainEqual({ type: "approve", acceptedFaults: true });
  await s.close();
});

test("find a tile whose open side is not clear and clear it in the Editor", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  // Rock that sticks out of the wall as far as the next cell.
  const spikes = cellsOf(14).map(({ x, y }) => ({
    x,
    y: y + 0.4,
    width: 0.3,
    height: 0.2,
  }));
  s.plan(1, "complete", await paintedSheet(s, "spikes", "#40557f", spikes));
  await describeHills(page, 1);
  await activate(button(page, /^Generate 1/u));
  await activate(button(page, /^Review C-/u));
  await expect(
    page.getByText("Art touches an open side of tile 14").first()
  ).toBeVisible();
  await button(page, "Tile 3, place 1").click();
  await button(page, "Tile 14 has art on an open side").click();
  await expectMarkOnTile(page, 14);
  await s.capture("blocked-side");
  await activate(button(page, "Open in Editor"));
  // Tile 14 is the second cell of the second row; the brush is 24 px wide.
  await eraseEdges(page, [{ x: 64, y: 64 + 26 }], { brush: "24 px" });
  await activate(button(page, "Check this set"));
  await expect(button(page, /has art on an open side$/u)).toHaveCount(0);
  await s.capture("side-cleared");
  await s.close();
});

test("add thin pieces and extra tiles offline and find them after a restart", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  await reviewHills(s);
  await activate(button(page, /^Approve C-/u));
  await nameAndApprove(page);
  await page.context().setOffline(true);
  await activate(button(page, "Add thin pieces"));
  await expect(page.getByText("338 of 338")).toBeVisible();
  await expect(page.getByText("24 thin pieces added")).toBeVisible();
  await s.capture("thin-pieces");
  await expectNoOverflow(page);
  await activate(button(page, "Shuffled"));
  await s.capture("thin-pieces-shuffled");
  await activate(button(page, /^Approve C-/u));
  await expect(page.getByText("Approved set")).toBeVisible();
  await expect(page.getByText(/^R2 · from/u)).toBeVisible();
  await activate(button(page, "Add extra tiles"));
  await expect(page.getByText("47 + 6 extra")).toBeVisible();
  await s.capture("extra-split");
  await activate(button(page, "After"));
  await s.capture("extra-after");
  await activate(page.getByRole("button", { name: "Tiles", exact: true }));
  await activate(button(page, "Tile 48, extra flat top"));
  await expect(
    page.getByRole("region", { name: "Selected tile" })
  ).toContainText("Tile 48");
  await expectNoOverflow(page);
  await s.capture("extra-tile-inspection");
  await activate(button(page, /^Approve C-/u));
  await expect(page.getByText(/^R3 · from/u)).toBeVisible();
  const files = approvedSizes(s);
  expect(files).toEqual(["768 × 128", "768 × 256", "768 × 320"]);
  await s.close({ keepRoot: true });

  const again = await launchApp({ codex: "offline", root: s.root });
  try {
    await again.pickPath(again.projectFolder);
    await again.page
      .getByRole("button", { name: /Ormanci/u })
      .first()
      .click();
    await again.page
      .getByRole("tab", { name: "Tilesets", exact: true })
      .click();
    await activate(button(again.page, /53 tiles/u));
    await expect(again.page.getByText(/^R3 · from/u)).toBeVisible();
    await again.capture("after-restart");
    await again.page.getByRole("tab", { name: "Library", exact: true }).click();
    await again.capture("library-after-restart");
    expect(approvedSizes(again)).toEqual(files);
    await again.page.getByRole("button", { name: /^All assets/u }).click();
    await activate(button(again.page, "Edit locally"));
    // Tile 48 is the first extra flat top, at the end of the fourth row.
    await eraseEdges(again.page, [{ x: 12 * 64 - 1, y: 3 * 64 + 32 }]);
    await activate(button(again.page, "Check in Tilesets"));
    const brokenVariant = button(again.page, /^Tile 48 beside tile /u).first();
    await brokenVariant.click();
    await expect(
      again.page.locator(".tilesets-sample-break").first()
    ).toBeVisible();
    await expectMarkOnTile(again.page, 48);
    await again.capture("extra-tile-broken-join");
  } finally {
    await again.close({ keepRoot: true });
    rmSync(s.root, { recursive: true, force: true });
  }
});

test("ask again for a slot that was stopped, also after a restart", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  s.plan(1, "complete", sheet("platform-guide-7x7"));
  s.plan(2, "pending");
  await describeHills(page, 2);
  await activate(button(page, /^Generate 2/u));
  await expect(page.getByText("Ready to review").first()).toBeVisible();
  await activate(button(page, "Stop S2"));
  await expect(button(page, "Try S2 again")).toBeEnabled();
  await s.capture("stopped");
  await s.close({ keepRoot: true });

  const again = await launchApp({ codex: "fake", root: s.root });
  try {
    again.plan(3, "complete", sheet("platform-snow-even"));
    await again.pickPath(again.projectFolder);
    await activate(button(again.page, /Ormanci/u).first());
    await again.page
      .getByRole("tab", { name: "Tilesets", exact: true })
      .click();
    await activate(button(again.page, /^Short mossy grass/u));
    await activate(button(again.page, "Show requests"));
    await activate(button(again.page, "Try S2 again"));
    await expect(button(again.page, "Try S2 again")).toHaveCount(0);
    await expect(
      again.page
        .getByRole("list", { name: "Candidates" })
        .getByText("Ready to review")
    ).toHaveCount(2);
    await again.capture("made-after-restart");
    await activate(button(again.page, /^Review C-/u));
    await button(again.page, /^S2 /u).click();
    await expect(again.page.getByText("144 of 144")).toBeVisible();
    await again.capture("second-candidate");
  } finally {
    await again.close({ keepRoot: true });
    rmSync(s.root, { recursive: true, force: true });
  }
});

const textures = [
  {
    size: "16",
    art: "Pixel art",
    from: "texture-dirt",
    zooms: ["24×", "8×", "4×"],
  },
  {
    size: "64",
    art: "Pixel art",
    from: "texture-grass-calm",
    zooms: ["6×", "2×", "1:1"],
    sideways: true,
  },
  {
    size: "128",
    art: "HD",
    from: "texture-rock-hd",
    zooms: ["3×", "1:1", "1:1"],
  },
  {
    size: "Custom",
    art: "Pixel art",
    from: "texture-dirt",
    zooms: ["8×", "2×", "1:1"],
  },
];

test("look at textures of every size in each layout", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText("Texture", { exact: true })
    .click();
  const all = [...textures.entries()];
  await inSequence(all, async ([index, texture]) => {
    const { size, art, from, zooms, sideways } = texture;
    s.plan(index + 1, "complete", sheet(from));
    await page.getByLabel("Describe the ground").fill(`Ground ${size}`);
    const pick = async (group: string, name: string) => {
      await page
        .getByRole("group", { name: group })
        .getByText(name, { exact: true })
        .click();
    };
    await pick("Candidates", "1");
    await pick("Tile size", size);
    await pick("Art type", art);
    await pick("Repeats", sideways === true ? "Sideways only" : "Every side");
    if (size === "Custom") {
      await page.getByLabel("Custom size").fill("48");
    }
    await activate(button(page, /^Generate 1/u));
    await activate(button(page, /^Review C-/u));
    const layouts = [...["1 tile", "3 × 3", "Fill"].entries()];
    await inSequence(layouts, async ([step, name]) => {
      await button(page, name).click();
      await expect(
        page
          .locator(".tilesets-stage > header")
          .getByText(zooms[step] ?? "", { exact: true })
      ).toBeVisible();
      await expectNoOverflow(page);
      await s.capture(`${size}-${name.replaceAll(/\W+/gu, "-")}`);
    });
    await activate(button(page, "New tileset"));
  });
  await s.close();
});
