import {
  chmodSync,
  cpSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  clipEditor,
  continueToEdit,
  generateClip,
  opaqueBounds,
  openKnight,
  restart,
  setClipPixel,
} from "./clip-editing.steps";
import { checkGodotWalk, godotClipFixture } from "./godot-clip.engine";
import type { ExpectedWalk } from "./godot-clip.engine";
import {
  approvedRevision,
  assertCells,
  button,
  expectedSheet,
  nameCharacter,
  sheetFromJobs,
  sheetView,
  verifyPng,
} from "./sprite-sheet.steps";

const replacement = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/animation-strategy/sheet-replacement.png"
);
const visibleIds = [1, 4, 2];
const hiddenIds = [3];
const godot = process.env.GAC_VERIFY_GODOT ?? "";

async function posePixels(review: Locator, id: number) {
  await activate(button(review, `Inspect pose ${id}`));
  const image = review.getByRole("img", { name: `Playback pose ${id}` });
  await expect(image).toBeVisible();
  const src = await image.getAttribute("src");
  return PNG.sync.read(Buffer.from(src?.split(",")[1] ?? "", "base64"));
}

async function regenerate(s: Session, review: Locator) {
  const before = await posePixels(review, 2);
  s.plan(2, "ok", replacement);
  await review
    .getByRole("textbox", { name: "Description for F2" })
    .fill("Keep the character and redraw the second walk pose.");
  await activate(button(review, "Redraw F2 · 1 AI request"));
  await expect(
    review.getByRole("img", { name: "Proposed pose" })
  ).toBeVisible();
  await review
    .getByRole("checkbox", { name: "Approve character identity" })
    .press("Space");
  await review
    .getByRole("checkbox", { name: "Approve motion pose" })
    .press("Space");
  await s.capture("single-frame-regeneration");
  await activate(button(review, "Accept F2′"));
  await expect(review.getByText("F2 uses the redrawn pose.")).toBeVisible();
  const after = await posePixels(review, 2);
  expect(after.data.equals(before.data)).toBe(false);
  writeFileSync(
    test.info().outputPath("f2-before.png"),
    PNG.sync.write(before)
  );
  writeFileSync(
    test.info().outputPath("f2-redrawn.png"),
    PNG.sync.write(after)
  );
}

async function approveEdit(s: Session, number: number) {
  const editor = clipEditor(s);
  await editor.press(new RegExp(`^Approve as R${number}`, "u"));
  await editor.press("Approve new Revision");
  await expect(editor.bar).toContainText(`R${number} is saved`);
}

async function makeSheet(s: Session) {
  await clipEditor(s).press("Make sheet");
  await assertCells(sheetView(s), visibleIds);
}

async function preview(s: Session, view: Locator) {
  await assertCells(view, visibleIds);
  await expect(view.getByTitle("F3 hidden, no cell")).toBeVisible();
  await activate(button(view, "Continue to Godot…"));
}

async function fromJobs(s: Session) {
  await preview(s, await sheetFromJobs(s));
}

function approval(s: Session, number: number, durationMs: number[]) {
  const revision = approvedRevision(s.projectFolder, number);
  const sheet = expectedSheet(revision, visibleIds);
  expect(
    revision.state.frames.filter(({ hidden }) => hidden).map(({ id }) => id)
  ).toEqual(hiddenIds);
  expect(
    revision.state.frames
      .filter(({ hidden }) => !hidden)
      .map((frame) => frame.durationMs)
  ).toEqual(durationMs);
  const pivotX = 32 - sheet.left;
  const pivotY = sheet.ground;
  return {
    verifiedPng: verifyPng(revision.sheet, sheet),
    expected: {
      animation: "walk",
      loop: true,
      cellWidth: sheet.width,
      cellHeight: sheet.height,
      pivotX,
      pivotY,
      anchorX: 2 * pivotX - sheet.width,
      anchorY: 2 * pivotY - sheet.height,
      frameIds: visibleIds,
      hiddenFrameIds: hiddenIds,
      durationMs,
    } satisfies ExpectedWalk,
  };
}

function editGodotTiming(resource: string) {
  const original = readFileSync(resource, "utf-8");
  const duration = /"duration"\s*:\s*(?<units>[\d.]+)/u.exec(original);
  if (duration?.groups?.units === undefined) {
    throw new Error("The SpriteFrames file has no editable duration.");
  }
  const edited = original.replace(
    duration[0],
    `"duration": ${Number(duration.groups.units) * 1.5}`
  );
  writeFileSync(resource, edited);
  return Buffer.from(edited);
}

/** Presses Stop as soon as it shows. Both files are written in milliseconds,
 * so a press from outside the page would come too late. */
async function stopOnceOffered(s: Session) {
  await s.page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const stop = [...document.querySelectorAll("button")].find(
        ({ textContent }) => textContent === "Stop delivery"
      );
      if (stop) {
        observer.disconnect();
        stop.click();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

/** The window stays hidden, so it never gets the focus on its own. */
async function comeBackToWindow(s: Session) {
  await s.page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

/** The rail at twice its size and otherwise unchanged, where a lost dot in a
 * file name shows. */
async function captureRailDoubled(s: Session, name: string) {
  const rail = s.page.getByRole("complementary", { name: "Delivery" });
  await rail.evaluate((element) => {
    const { width } = element.getBoundingClientRect();
    element.style.cssText = `position: fixed; inset: 0 0 auto auto; width: ${width}px; height: 440px; zoom: 2; z-index: 99`;
  });
  for (const [part, show] of [
    ["note", rail.getByRole("alert")],
    ["button", rail.getByRole("button", { name: /^Finish/u })],
  ] as const) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- The rail scrolls to one part at a time.
    await show.screenshot({
      path: test.info().outputPath(`${name}-${part}.png`),
    });
  }
  await rail.evaluate((element) => {
    element.removeAttribute("style");
  });
}

function expectEditedCopy(s: Session, bytes: Buffer) {
  const folder = resolve(s.projectFolder, "godot-clips");
  const files = readdirSync(folder, { recursive: true, withFileTypes: true });
  expect(
    files.some(
      (file) =>
        file.isFile() &&
        statSync(resolve(file.parentPath, file.name)).size === bytes.length &&
        readFileSync(resolve(file.parentPath, file.name)).equals(bytes)
    ),
    "the edited SpriteFrames bytes are kept in the GameArtCraft project"
  ).toBe(true);
}

test("an approved knight walk keeps its timing, feet and scene through Godot deliveries", async () => {
  test.skip(
    godot === "",
    "Set GAC_VERIFY_GODOT to the Godot 4.8 console binary."
  );
  test.setTimeout(480_000);
  let s = await openKnight();
  try {
    const game = resolve(s.root, "godot-clip");
    cpSync(godotClipFixture, game, { recursive: true });
    const scene = resolve(game, "proof.tscn");
    const sceneBytes = readFileSync(scene);
    const picture = resolve(game, "gameartcraft/knight_walk.png");
    const resource = resolve(game, "gameartcraft/knight_walk.tres");
    const verify = (
      label: string,
      approved: ReturnType<typeof approval>,
      durationMs = approved.expected.durationMs
    ) => {
      expect(readFileSync(scene)).toEqual(sceneBytes);
      expect(readFileSync(picture)).toEqual(approved.verifiedPng);
      writeFileSync(
        test.info().outputPath(`${label}.png`),
        readFileSync(picture)
      );
      writeFileSync(
        test.info().outputPath(`${label}.tres`),
        readFileSync(resource)
      );
      return checkGodotWalk(
        godot,
        game,
        { ...approved.expected, durationMs },
        test.info().outputPath(`${label}-godot.json`)
      );
    };
    const screen = (name: string) =>
      s.page.getByRole("heading", { name, exact: true });
    const press = async (name: string) => {
      await activate(button(s.page, name));
    };
    const receipt = async (label: string) => {
      await expect(screen("Delivered to Godot")).toBeVisible();
      await s.capture(label);
    };

    await nameCharacter(s);
    const review = await generateClip(s, { request: 1, frames: 4 });
    await regenerate(s, review);
    const f1 = await posePixels(review, 1);
    const f2 = await posePixels(review, 2);
    const f4 = await posePixels(review, 4);
    for (const pose of [f1, f2, f4]) {
      expect([pose.width, pose.height]).toEqual([64, 64]);
    }
    const feet = [
      [1, opaqueBounds(f1).bottom + 1],
      [2, opaqueBounds(f2).bottom + 1],
      [4, opaqueBounds(f4).bottom + 1],
    ] as const;
    let editor = await continueToEdit(s, review);
    await editor.select(4);
    await editor.press("← Earlier");
    await expect.poll(editor.order).toBe("F1 F2 F4 F3");
    await editor.press("← Earlier");
    await expect.poll(editor.order).toBe("F1 F4 F2 F3");
    await editor.select(3);
    await editor.press("Hidden");
    await editor.select(1);
    await editor.press("2× 160");
    await expect(editor.frame(1)).toHaveAccessibleName("F1, 160 ms");
    expect(await editor.order()).toBe("F1 F4 F2 (F3)");
    await editor.mode("Align");
    for (const [id, y] of feet) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The inspector follows the selected frame.
      await editor.frame(id).click();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Apply each pivot before selecting the next frame.
      await setClipPixel(
        editor.surface.getByRole("spinbutton", { name: `F${id} pivot y` }),
        y
      );
    }
    await editor.frame(2).click();
    await setClipPixel(
      editor.surface.getByRole("spinbutton", { name: "F2 pivot x" }),
      30
    );
    await s.capture("aligned-with-double-stance-and-hidden-frame");
    await editor.mode("Timeline");
    await approveFirst(s, "Walk");
    await makeSheet(s);
    const r1 = approval(s, 1, [160, 80, 80]);
    await preview(s, sheetView(s));
    await s.pickPath(game);
    await press("Choose folder…");
    await s.capture("godot-target-preview");
    await press("Use this project");
    await expect(
      s.page.getByRole("img", { name: "F1 on the foot line" })
    ).toBeVisible();
    await s.capture("first-delivery-preview");
    await press("Deliver 2 files");
    await receipt("first-delivery");
    const foot = verify("r1", r1);

    await activate(button(await sheetFromJobs(s), "Back to clip"));
    editor = clipEditor(s);
    await editor.mode("Align");
    await editor.frame(2).click();
    await setClipPixel(
      editor.surface.getByRole("spinbutton", { name: "F2 pivot x" }),
      -32
    );
    await s.capture("edit-expands-cell");
    await approveEdit(s, 2);
    await makeSheet(s);
    const r2 = approval(s, 2, [160, 80, 80]);
    expect(r2.expected.cellWidth).toBeGreaterThan(r1.expected.cellWidth);
    r2.expected.anchorX = r1.expected.anchorX;
    r2.expected.anchorY = r1.expected.anchorY;
    const firstMtime = Math.floor(statSync(picture).mtimeMs / 1000);
    await preview(s, sheetView(s));
    await expect(s.page.getByText("proof.tscn", { exact: true })).toBeVisible();
    await press("Redeliver walk");
    await receipt("resized-redelivery");
    expect(Math.floor(statSync(picture).mtimeMs / 1000)).toBeGreaterThan(
      firstMtime
    );
    expect(verify("r2-resized", r2)).toEqual(foot);

    const changedTiming = editGodotTiming(resource);
    await fromJobs(s);
    await s.capture("edited-timing-choice");
    await press("Deliver, keep edited timing");
    await receipt("kept-godot-timing");
    expectEditedCopy(s, changedTiming);
    expect(verify("r2-godot-timing", r2, [240, 80, 80])).toEqual(foot);

    const changedAgain = editGodotTiming(resource);
    await fromJobs(s);
    await press("Deliver with our timing");
    await receipt("restored-clip-timing");
    expectEditedCopy(s, changedAgain);
    expect(verify("r2-clip-timing", r2)).toEqual(foot);

    const stablePicture = readFileSync(picture);
    const stableResource = readFileSync(resource);
    await sheetFromJobs(s);
    await activate(button(sheetView(s), "Back to clip"));
    editor = clipEditor(s);
    await editor.mode("Timeline");
    await editor.select(4);
    await editor.setDuration(4, 120);
    await editor.mode("Align");
    await editor.frame(2).click();
    await setClipPixel(
      editor.surface.getByRole("spinbutton", { name: "F2 pivot x" }),
      -40
    );
    await approveEdit(s, 3);
    await makeSheet(s);
    const r3 = approval(s, 3, [160, 120, 80]);
    r3.expected.anchorX = r1.expected.anchorX;
    r3.expected.anchorY = r1.expected.anchorY;
    expect(r3.verifiedPng.equals(stablePicture)).toBe(false);
    await preview(s, sheetView(s));
    const expectOldFiles = async (label: string) => {
      await expect(screen("Delivery stopped")).toBeVisible();
      await s.capture(label);
      expect(readFileSync(picture)).toEqual(stablePicture);
      expect(readFileSync(resource)).toEqual(stableResource);
    };
    const expectOneFileWritten = async () => {
      await expect(screen("Delivery not finished")).toBeVisible();
      expect(readFileSync(picture)).toEqual(r3.verifiedPng);
      expect(readFileSync(resource)).toEqual(stableResource);
    };
    // Godot saves the resource while this screen is open.
    await expect(button(s.page, "Redeliver walk")).toBeVisible();
    const editedMeanwhile = editGodotTiming(resource);
    await press("Redeliver walk");
    await expect(
      s.page.getByRole("heading", { name: "knight_walk.tres was edited" })
    ).toBeVisible();
    await expect(button(s.page, "Deliver, keep edited timing")).toBeVisible();
    await s.capture("edited-while-the-screen-was-open");
    expect(readFileSync(resource)).toEqual(editedMeanwhile);
    expect(readFileSync(picture)).toEqual(stablePicture);
    writeFileSync(resource, stableResource);
    await comeBackToWindow(s);

    await stopOnceOffered(s);
    await press("Redeliver walk");
    await expectOldFiles("delivery-stopped");

    // Windows refuses to replace a read-only file, so only the PNG is written.
    chmodSync(resource, 0o444);
    await press("Deliver again");
    await expectOneFileWritten();
    await s.capture("one-file-written");
    await captureRailDoubled(s, "file-names-at-200");
    await activate(s.page.getByRole("button", { name: /^Go back to E-/u }));
    await expectOldFiles("went-back");

    // A checkout changes both files while the delivery is unfinished.
    await press("Deliver again");
    await expectOneFileWritten();
    chmodSync(resource, 0o666);
    writeFileSync(picture, r1.verifiedPng);
    const checkedOut = editGodotTiming(resource);
    await comeBackToWindow(s);
    await expect(
      s.page.getByText("This delivery can’t be finished")
    ).toBeVisible();
    await s.capture("both-files-changed-by-someone-else");
    await press("Go back");
    await expect(screen("Delivery stopped")).toBeVisible();
    await s.capture("both-files-left-alone");
    expect(readFileSync(picture)).toEqual(r1.verifiedPng);
    expect(readFileSync(resource)).toEqual(checkedOut);
    writeFileSync(picture, stablePicture);
    writeFileSync(resource, stableResource);
    chmodSync(resource, 0o444);
    await comeBackToWindow(s);

    await press("Redeliver walk");
    await expectOneFileWritten();
    s = await restart(s, "offline");
    chmodSync(resource, 0o666);
    await fromJobs(s);
    await expectOneFileWritten();
    await s.capture("unfinished-delivery-after-restart");
    await press("Finish: write knight_walk.tres");
    await receipt("finished-after-restart");
    expect(verify("r3-recovered", r3)).toEqual(foot);

    await press("Record my check");
    for (const name of [
      "Import",
      "Frame order",
      "Timing",
      "Foot line",
      "Trimmed edges",
    ]) {
      const row = s.page.getByRole("row", { name: new RegExp(name, "u") });
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each result is entered through its own check row.
      await row.getByRole("radio", { name: "OK", exact: true }).press("Space");
    }
    await press("Save my check");
    await expect(screen("Checked in Godot")).toBeVisible();
    await s.capture("checked-in-godot");

    // Timing kept from Godot meets a Revision that only changes a duration.
    editGodotTiming(resource);
    await fromJobs(s);
    await press("Deliver, keep edited timing");
    await receipt("kept-before-the-next-revision");
    await activate(button(await sheetFromJobs(s), "Back to clip"));
    editor = clipEditor(s);
    await editor.mode("Timeline");
    await editor.select(4);
    await editor.setDuration(4, 100);
    await approveEdit(s, 4);
    await makeSheet(s);
    const r4 = approval(s, 4, [160, 100, 80]);
    r4.expected.anchorX = r1.expected.anchorX;
    r4.expected.anchorY = r1.expected.anchorY;
    await preview(s, sheetView(s));
    await expect(
      s.page.getByText("You kept this timing from Godot")
    ).toBeVisible();
    await expect(
      s.page.getByRole("row", { name: /knight_walk\.png/u })
    ).toContainText("Same");
    // Nine deliveries later the choice is still in view, over the long list.
    for (const name of [
      "Deliver, keep edited timing",
      "Deliver with our timing",
    ]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One button at a time.
      await expect(button(s.page, name)).toBeInViewport({ ratio: 1 });
    }
    await s.capture("kept-timing-choice-for-a-new-revision");
    const pictureTime = statSync(picture).mtimeMs;
    await press("Deliver, keep edited timing");
    await receipt("kept-timing-with-the-new-revision");
    expect(statSync(picture).mtimeMs).toBe(pictureTime);
    expect(verify("r4-godot-timing", r4, [240, 100, 80])).toEqual(foot);
    s.note(
      `Godot 4.8 played F1, F4 and the redrawn F2 with F3 hidden. The same scene kept its foot position at ${foot?.join(", ")} through resized redelivery, timing edits and restart recovery.`
    );
  } finally {
    await s.close();
  }
});
