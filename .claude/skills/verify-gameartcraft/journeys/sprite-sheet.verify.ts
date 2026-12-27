import {
  existsSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, denyFolder, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  clipEditor,
  continueToEdit,
  generateClip,
  hashFolder,
  measurePlayback,
  opaqueBounds,
  openKnight,
  restart,
  savedClips,
  selectKnightInLibrary,
  setClipPixel,
} from "./clip-editing.steps";

const revisionRecord = z.object({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  number: z.number(),
  state: z.object({
    groundY: z.number(),
    frames: z.array(
      z.object({
        id: z.number(),
        pose: z.number(),
        durationMs: z.number(),
        hidden: z.boolean(),
        placement: z.object({
          pivot: z.object({ x: z.number(), y: z.number() }),
          rootOffset: z.number(),
        }),
      })
    ),
  }),
});

const activeFrames = [1, 4, 3];
const originalFrames = [1, 2, 3, 4];
const airborneHeight = 4;
const sheetName = "knight_walk.png";

function approvedRevision(project: string, number: number) {
  const clips = resolve(project, "clips");
  const approved = readdirSync(clips, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(resolve(clips, entry.name, "clip.json"))
    )
    .map((entry) =>
      revisionRecord.parse(
        JSON.parse(
          readFileSync(resolve(clips, entry.name, "clip.json"), "utf-8")
        )
      )
    )
    .filter((revision) => revision.number === number);
  expect(approved).toHaveLength(1);
  const [revision] = approved;
  if (revision === undefined) {
    throw new Error(`No approved R${number}`);
  }
  const folder = `${revision.assetId}.${revision.revisionId}`;
  return {
    ...revision,
    pictures: resolve(clips, folder),
    sheet: resolve(project, "sprite-sheets", folder, sheetName),
  };
}

function expectedSheet(
  revision: ReturnType<typeof approvedRevision>,
  ids: readonly number[]
) {
  const { groundY, frames } = revision.state;
  const visible = frames.filter(({ hidden }) => !hidden);
  expect(visible.map(({ id }) => id)).toEqual(ids);
  const cells = visible.map(
    ({ id, pose, placement: { pivot, rootOffset } }) => {
      const picture = PNG.sync.read(
        readFileSync(resolve(revision.pictures, `pose-${pose + 1}.png`))
      );
      const bounds = opaqueBounds(picture);
      expect(bounds.count, `F${id} has a pose`).toBeGreaterThan(0);
      // This walk is aligned on generation. The only vertical edit puts F4
      // above the line. The horizontal pivot edit keeps that frame's feet down.
      expect(pivot.y).toBe(bounds.bottom + 1);
      return {
        id,
        picture,
        bounds,
        // A cell also makes room for the faintest edge pixel.
        drawn: opaqueBounds(picture, 1),
        pivot,
        rootOffset,
        x: Math.floor(picture.width / 2) - pivot.x,
        y: groundY - pivot.y - rootOffset,
      };
    }
  );
  const left = Math.min(0, ...cells.map(({ x, drawn }) => x + drawn.left));
  const top = Math.min(0, ...cells.map(({ y, drawn }) => y + drawn.top));
  const right = Math.max(
    ...cells.map(({ x, drawn, picture }) =>
      Math.max(picture.width, x + drawn.right + 1)
    )
  );
  const bottom = Math.max(
    ...cells.map(({ y, drawn, picture }) =>
      Math.max(picture.height, y + drawn.bottom + 1)
    )
  );
  return {
    cells,
    left,
    top,
    width: right - left,
    height: bottom - top,
    ground: groundY - top,
  };
}

function verifyPng(path: string, expected: ReturnType<typeof expectedSheet>) {
  const bytes = readFileSync(path);
  const sheet = PNG.sync.read(bytes);
  const { cells, width, height, top, left, ground } = expected;
  expect([sheet.width, sheet.height], "one row of equal cells").toEqual([
    cells.length * width,
    height,
  ]);

  for (const [
    index,
    { id, picture, bounds, x, y, pivot, rootOffset },
  ] of cells.entries()) {
    const actual = new PNG({ width, height });
    const rgba = Buffer.alloc(width * height * 4);
    for (let row = 0; row < height; row += 1) {
      const start = (row * sheet.width + index * width) * 4;
      sheet.data.copy(actual.data, row * width * 4, start, start + width * 4);
    }
    for (let row = 0; row < picture.height; row += 1) {
      for (let column = 0; column < picture.width; column += 1) {
        const from = (row * picture.width + column) * 4;
        const toX = x - left + column;
        const toY = y - top + row;
        if (toX < 0 || toX >= width || toY < 0 || toY >= height) {
          if (picture.data[from + 3] === 0) {
            continue;
          }
          throw new Error(`F${id} would clip a pose pixel at ${toX},${toY}`);
        }
        picture.data.copy(rgba, (toY * width + toX) * 4, from, from + 4);
      }
    }
    // Every stored sample is kept, clear ones too. The rest of the cell is
    // RGBA zero.
    const different = rgba.findIndex(
      (value, offset) => actual.data[offset] !== value
    );
    expect(different, `cell ${index}, F${id}: first differing RGBA byte`).toBe(
      -1
    );
    const drawn = opaqueBounds(actual);
    expect(drawn.left - bounds.left + pivot.x, `F${id} pivot column`).toBe(
      Math.floor(picture.width / 2) - left
    );
    expect(drawn.bottom + 1 + rootOffset, `F${id} ground line`).toBe(ground);
  }
  return bytes;
}

function sheetView(s: Session) {
  return s.page.getByRole("region", { name: "Sprite sheet", exact: true });
}

function button(within: Locator | Page, name: string) {
  return within.getByRole("button", { name, exact: true });
}

async function assertCells(view: Locator, ids: readonly number[]) {
  const cells = view.getByRole("button", { name: /^Cell \d+, F\d+$/u });
  await expect(cells).toHaveCount(ids.length);
  for (const [index, id] of ids.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Read the cells in DOM order.
    await expect(cells.nth(index)).toHaveAccessibleName(
      `Cell ${index}, F${id}`
    );
  }
}

async function nameCharacter(s: Session) {
  const tile = await selectKnightInLibrary(s);
  await tile.click({ button: "right" });
  await s.page.getByRole("menuitem", { name: "Rename…" }).click();
  const rename = s.page.getByRole("dialog", { name: "Rename Asset" });
  const name = rename.getByLabel("Asset name");
  await name.fill("Knight");
  await name.press("Enter");
  await expect(rename).toBeHidden();
}

async function sheetFromJobs(s: Session) {
  const saved = await savedClips(s);
  await activate(saved.getByRole("button", { name: /^Sprite sheet of Walk/u }));
  const view = sheetView(s);
  await expect(view).toBeVisible();
  return view;
}

test("an edited walk produces a pixel-aligned sprite sheet", async () => {
  let s = await openKnight();
  try {
    await nameCharacter(s);
    const editor = await continueToEdit(
      s,
      await generateClip(s, { request: 1, frames: 4 })
    );
    await approveFirst(s, "Walk");
    await s.capture("walk-r1-approved");
    const clips = resolve(s.projectFolder, "clips");
    const originalHashes = hashFolder(clips);
    const r1 = approvedRevision(s.projectFolder, 1);

    await editor.select(3);
    await editor.press("Later →");
    await editor.select(2);
    await editor.press("Hidden");
    await editor.select(1);
    await editor.press("2× 160");
    await expect(editor.bar).toContainText("3 changes since R1");
    expect(await editor.order()).toBe("F1 (F2) F4 F3");
    await s.capture("walk-r2-timeline");

    await editor.mode("Align");
    await editor.frame(3).click();
    await setClipPixel(
      editor.surface.getByRole("spinbutton", { name: "F3 pivot x" }),
      0
    );
    await expect(editor.bar).toContainText("4 changes since R1");
    await s.capture("walk-r2-pivot");
    await editor.frame(4).click();
    await setClipPixel(
      editor.surface.getByRole("spinbutton", { name: "F4 root offset" }),
      airborneHeight
    );
    await expect(editor.bar).toContainText("5 changes since R1");
    await s.capture("walk-r2-root-offset");
    await editor.mode("Timeline");
    await editor.press(/^Approve as R2/u);
    await s.capture("walk-r2-approval");
    await editor.press("Approve new Revision");
    await expect(editor.bar).toContainText("R2 is saved");
    await s.capture("walk-r2-approved");
    expect(hashFolder(clips)).toMatchObject(originalHashes);

    const r2 = approvedRevision(s.projectFolder, 2);
    expect(r2.assetId).toBe(r1.assetId);
    expect(
      r2.state.frames.map(({ id, hidden, durationMs }) => [
        id,
        hidden,
        durationMs,
      ])
    ).toEqual([
      [1, false, 160],
      [2, true, 80],
      [4, false, 80],
      [3, false, 80],
    ]);
    expect(r2.state.frames.find(({ id }) => id === 3)?.placement.pivot.x).toBe(
      0
    );
    expect(
      r2.state.frames.find(({ id }) => id === 4)?.placement.rootOffset
    ).toBe(airborneHeight);
    const r1Expected = expectedSheet(r1, originalFrames);
    const r2Expected = expectedSheet(r2, activeFrames);
    s.note(
      `R1 and R2 were approved. From their pose files, expected R2 order is ${activeFrames.map((id) => `F${id}`).join(", ")} and each cell is ${r2Expected.width} × ${r2Expected.height} px.`
    );

    await editor.press("Make sheet");
    let view = sheetView(s);
    await assertCells(view, activeFrames);
    await expect(view.getByTitle("F2 hidden, no cell")).toBeVisible();
    await expect(view.getByText("F2, hidden", { exact: true })).toBeVisible();
    await expect(button(view, "Continue to Godot…")).toBeDisabled();
    const png = verifyPng(r2.sheet, r2Expected);
    writeFileSync(test.info().outputPath("walk-r2.png"), png);
    await s.capture("visible-frames-and-fixed-cells");

    await activate(button(view, "Next cell"));
    await s.capture("next-cell");
    await activate(button(view, "Previous cell"));
    await activate(button(view, "Play"));
    await expect(button(view, "Pause")).toBeEnabled();
    await s.capture("playing-walk");
    const playback = await measurePlayback(view, 2400);
    await activate(button(view, "Pause"));
    await s.capture("paused-walk");
    const shown = playback.sequence.split(" ");
    const loop = activeFrames.map((id) => `F${id}`);
    const first = loop.indexOf(shown[0] ?? "");
    expect(first).toBeGreaterThanOrEqual(0);
    expect(shown).toEqual(
      shown.map((_, index) => loop[(first + index) % loop.length])
    );
    for (const id of [3, 4]) {
      const usual = playback.median[`F${id}`] ?? 0;
      expect(usual).toBeGreaterThan(45);
      expect(playback.median.F1 ?? 0).toBeGreaterThan(usual * 1.5);
    }
    writeFileSync(
      test.info().outputPath("playback.json"),
      JSON.stringify(playback, null, 2)
    );

    const grounds = view.getByRole("radiogroup", { name: "Preview ground" });
    for (const ground of ["Dark", "Light", "Grass", "Checker"]) {
      const radio = grounds.getByRole("radio", { name: ground, exact: true });
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each ground has its own capture.
      await radio.click();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Check the selected ground before capturing it.
      await expect(radio).toBeChecked();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Capture the ground while it is selected.
      await s.capture(`cells-on-${ground.toLowerCase()}`);
    }

    const zoom = view.getByRole("group", { name: "Zoom", exact: true });
    await activate(button(zoom, "Actual pixels"));
    await expect(button(zoom, "Actual pixels")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    // At true size every ground is on screen, so there is nothing to pick.
    await expect(grounds).toBeHidden();
    for (const ground of [
      "Clear areas",
      "Dark ground",
      "Light ground",
      "Grass green",
    ]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Read the rows in order.
      await expect(view.getByText(ground, { exact: true })).toBeVisible();
    }
    await s.capture("prepared-png-1x");
    await activate(button(zoom, "Fit to the stage"));
    await expect(button(zoom, "Fit to the stage")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(readFileSync(r2.sheet).equals(png)).toBe(true);

    const revisions = view.getByRole("combobox", {
      name: "Revision",
      exact: true,
    });
    await activate(revisions);
    await s.page.getByRole("option", { name: /\/R1$/u }).click();
    await expect(revisions).toContainText("/R1");
    await assertCells(view, originalFrames);
    writeFileSync(
      test.info().outputPath("walk-r1.png"),
      verifyPng(r1.sheet, r1Expected)
    );
    await s.capture("older-approved-r1");

    await activate(button(view, "Back to clip"));
    await expect(editor.surface).toBeVisible();
    await editor.select(3);
    await editor.setDuration(3, 240);
    await expect(editor.bar).toContainText("1 change since R2");
    await s.capture("unapproved-f3-duration");
    const approvals = hashFolder(clips);
    const edits = resolve(s.projectFolder, "clip-edits");
    const edit = hashFolder(edits);
    expect(Object.keys(edit).length).toBeGreaterThan(0);

    await selectKnightInLibrary(s);
    const animations = s.page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("region", { name: "Animations" });
    await activate(
      animations.getByRole("button", { name: /^Sprite sheet of Walk/u })
    );
    await assertCells(view, activeFrames);
    await expect(revisions).toContainText("/R2 active");
    const pending = view.getByRole("region", { name: "Not in this sheet" });
    await expect(pending).toContainText("1 change");
    await expect(pending).toContainText(/F3 .*after R2/u);
    expect(verifyPng(r2.sheet, r2Expected).equals(png)).toBe(true);
    await s.capture("active-r2-excludes-working-edit");

    // Remove the first output so the reopened app must actually write it again.
    unlinkSync(r2.sheet);
    s = await restart(s, "offline");
    view = await sheetFromJobs(s);
    await assertCells(view, activeFrames);
    expect(verifyPng(r2.sheet, r2Expected).equals(png)).toBe(true);
    await s.capture("offline-r2-recreated");

    await activate(button(view, "Back to clip"));
    await expect(clipEditor(s).surface).toBeVisible();
    unlinkSync(r2.sheet);
    const restore = denyFolder(dirname(r2.sheet), {
      mode: 0o555,
      denied: "(WD,AD)",
    });
    try {
      view = await sheetFromJobs(s);
      await expect(button(view, "Try again")).toBeEnabled();
      await expect(button(view, "Copy details")).toBeEnabled();
      expect(existsSync(r2.sheet)).toBe(false);
      expect(hashFolder(clips)).toEqual(approvals);
      expect(hashFolder(edits)).toEqual(edit);
      await s.capture("preparation-failed");
    } finally {
      restore();
    }
    await activate(button(view, "Try again"));
    await expect(button(view, "Try again")).toBeHidden();
    expect(verifyPng(r2.sheet, r2Expected).equals(png)).toBe(true);
    expect(hashFolder(clips)).toEqual(approvals);
    expect(hashFolder(edits)).toEqual(edit);
    await s.capture("preparation-retry-succeeded");
    await activate(button(view, "Back to clip"));
    const reopenedEditor = clipEditor(s);
    await expect(reopenedEditor.frame(3)).toHaveAccessibleName("F3, 240 ms");
    await expect(reopenedEditor.bar).toContainText("1 change since R2");
    await s.capture("working-edit-preserved");
    s.note(
      `R2 has ${activeFrames.length} cells of ${r2Expected.width} × ${r2Expected.height} px. Every cell matched its approved pose. The offline and retry writes reproduced its bytes.`
    );
  } finally {
    await s.close();
  }
});
