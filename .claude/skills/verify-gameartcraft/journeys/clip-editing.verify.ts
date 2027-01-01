import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  blockFolder,
  clipEditor,
  continueToEdit,
  drawn,
  editSavedClip,
  generateClip,
  hashFolder,
  measurePlayback,
  movedSheet,
  openKnight,
  restart,
  selectKnightInLibrary,
  setClipPixel,
  settled,
} from "./clip-editing.steps";

// Each test owns its app, project and data. Run them side by side with
// `--workers=3`.
test.describe.configure({ mode: "parallel" });

const exact = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** The approved clips in the details of the Asset selected in the Library. */
const animationsOf = (page: Page) =>
  page
    .getByRole("complementary", { name: "Selected result" })
    .getByRole("region", { name: "Animations" });

/** What the Loop inspector of the open clip says, kept with a screenshot. */
async function loopVerdict(
  s: Session,
  label: string,
  question: "A move or a mistake?" | "A pause or a stutter?",
  intended = false
) {
  const editor = clipEditor(s);
  await editor.mode("Loop");
  const inspector = editor.surface.getByRole("region", {
    name: /^Loop point · /u,
  });
  await expect(inspector).toContainText(question);
  if (intended) {
    await editor.press("Intended", inspector);
  }
  await s.capture(label);
  const lines = await inspector
    .locator("h2, h3, dt, dd, p, strong")
    .allTextContents();
  const said = lines.join(" | ");
  s.note(`${label}: the inspector asks "${question}" and lists "${said}"`);
  return said;
}

/** Every control can be scrolled into view whole and is not covered there. */
async function expectReachable(page: Page, where: string) {
  const lost = await page
    .locator(".clip-editor")
    .filter({ visible: true })
    .evaluate((surface) =>
      [
        ...surface.querySelectorAll(
          "button, input, [role=option], [role=slider]"
        ),
      ]
        .filter(
          // A radio's own input is 1 px; its drawn control is checked instead.
          (control) => control.checkVisibility() && control.clientWidth > 1
        )
        .flatMap((control) => {
          control.scrollIntoView({ block: "nearest", inline: "nearest" });
          const box = control.getBoundingClientRect();
          const inside =
            box.left >= -1 &&
            box.top >= -1 &&
            box.right <= innerWidth + 1 &&
            box.bottom <= innerHeight + 1;
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2
          );
          const open =
            hit !== null && (control.contains(hit) || hit.contains(control));
          const name =
            control.getAttribute("aria-label") ?? control.textContent;
          return inside && open
            ? []
            : [
                `${name} at ${[box.left, box.top, box.right, box.bottom].map(Math.round).join(",")}`,
              ];
        })
    );
  expect.soft(lost, `${where}: controls out of reach at 760×550`).toEqual([]);
}

test("timeline: hide, hold, reorder, delete, repeat and play a walk", async () => {
  let s = await openKnight();
  try {
    const { page } = s;
    const review = await generateClip(s, { request: 1 });
    let editor = await continueToEdit(s, review);
    await expect(editor.bar).toContainText("Not approved yet");
    await expect(editor.surface.getByText("8 of 8 frames play")).toBeVisible();
    await s.capture("opened-from-review");
    await activate(page.getByRole("button", { name: "Shortcuts" }));
    const shortcuts = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(
      shortcuts.getByRole("region", { name: "Clip editor" })
    ).toContainText("Play or pause");
    await settled(s);
    await s.capture("keyboard-shortcuts");
    await page.keyboard.press("Escape");
    await expect(shortcuts).toHaveCount(0);

    await editor.select(5);
    await editor.press("Hidden");
    await expect(editor.frame(5)).toHaveAccessibleName("F5, hidden");
    await expect(editor.surface.getByText("playback skips F5")).toBeVisible();
    await s.capture("f5-hidden");
    await editor.select(1);
    await editor.press("2× 160");
    await expect(editor.frame(1)).toHaveAccessibleName("F1, 160 ms");
    await expect(editor.bar).toContainText("2 changes since");
    expect(await editor.order()).toBe("F1 F2 F3 F4 (F5) F6 F7 F8");

    // Keyboard: Escape puts the frame back, letting go of Alt drops it.
    await editor.select(7);
    await page.keyboard.down("Alt");
    await page.keyboard.press("ArrowLeft");
    await expect(
      editor.surface.getByText("Let go to put F7 after F5")
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.up("Alt");
    expect(await editor.order()).toBe("F1 F2 F3 F4 (F5) F6 F7 F8");
    await page.keyboard.down("Alt");
    await page.keyboard.press("ArrowLeft");
    await s.capture("f7-lifted-by-keyboard");
    await page.keyboard.up("Alt");
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F3 F4 (F5) F7 F6 F8");

    // Pointer: F8 goes between F2 and F3.
    const from = await editor.frame(8).boundingBox();
    const to = await editor.frame(3).boundingBox();
    if (from === null || to === null) {
      throw new Error("The timeline cells are not on screen");
    }
    await page.mouse.move(from.x + 40, from.y + 40);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y + 40, { steps: 4 });
    await page.mouse.move(to.x + 5, to.y + 40, { steps: 8 });
    await expect(
      editor.surface.getByText("Let go to put F8 after F2")
    ).toBeVisible();
    await page.mouse.up();
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F8 F3 F4 (F5) F7 F6");
    await s.capture("reordered");

    await editor.select(3);
    await editor.press("Delete frame…");
    const confirm = page.getByRole("alertdialog", { name: "Delete F3?" });
    await settled(s);
    await s.capture("delete-question");
    await activate(confirm.getByRole("button", { name: "Delete frame" }));
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F8 F4 (F5) F7 F6");
    await editor.press("Undo", editor.bar);
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F8 F3 F4 (F5) F7 F6");

    await editor.select(1);
    await editor.press("Play F1 again at the end");
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F8 F3 F4 (F5) F7 F6 F9");
    await expect(editor.bar).toContainText("F9 repeats F1");
    expect(
      readFileSync(resolve(s.root, "codex-home", "count"), "utf-8"),
      "the repeated frame is not a new AI frame"
    ).toBe("1");

    // Onion skin passes over the hidden frame between F4 and F7.
    await editor.select(4);
    const onion = editor.stage.getByRole("button", { name: "Onion skin" });
    await expect(onion).toHaveAttribute("aria-pressed", "true");
    await activate(onion);
    await expect(editor.stage.getByText("F3 before")).toHaveCount(0);
    await activate(onion);
    await expect(editor.stage.getByText("F3 before")).toBeVisible();
    await expect(editor.stage.getByText("F7 after")).toBeVisible();
    await s.capture("onion-skips-hidden");

    const duration = editor.surface.getByRole("textbox", {
      name: "F4 duration in ms",
    });
    await duration.fill("0");
    await expect(
      editor.surface.getByRole("alert").filter({ hasText: "Type 1 ms" })
    ).toHaveText("Type 1 ms or more. F4 still plays 80 ms.");
    await expect(
      editor.surface.getByRole("button", { name: /^Approve as R1/u })
    ).toBeDisabled();
    await s.capture("invalid-duration");
    await duration.press("Escape");
    await expect(duration).toHaveValue("80");

    // 9 frames, F5 hidden, F1 and its repeat held for 160 ms.
    await editor.press("First frame");
    await editor.press("Play");
    const played = await measurePlayback(editor.stage, 4500);
    await s.capture("playing");
    await editor.press("Pause");
    s.note(`Median time on the stage over 4.5 s of playback: ${played.text}.`);
    s.note(
      "Each number is the time between two frame callbacks that saw the stage change, so it carries up to one display frame of rounding. Display latency is not included."
    );
    writeFileSync(
      test.info().outputPath("playback.json"),
      JSON.stringify(played, null, 2)
    );
    expect(played.sequence).not.toContain("F5");
    expect(played.sequence).toContain("F1 F2 F8 F3 F4 F7 F6 F9 F1");
    for (const [frame, ms] of Object.entries(played.median)) {
      const target = frame === "F1" || frame === "F9" ? 160 : 80;
      expect(Math.abs(ms - target), `${frame} ${ms} ms`).toBeLessThan(20);
    }

    const before = await editor.order();
    const [file] = readdirSync(resolve(s.projectFolder, "clip-edits"));
    writeFileSync(
      test.info().outputPath("clip-edit.json"),
      readFileSync(resolve(s.projectFolder, "clip-edits", file ?? ""))
    );
    s = await restart(s);
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    await activate(
      s.page.getByRole("button", { name: "Review saved clip Walk" })
    );
    editor = await continueToEdit(
      s,
      s.page.getByRole("region", { name: "Clip candidate review" })
    );
    expect(await editor.order()).toBe(before);
    await expect(editor.frame(1)).toHaveAccessibleName("F1, 160 ms");
    await expect(
      editor.surface.getByRole("button", { name: "Undo", exact: true })
    ).toBeEnabled();
    await s.capture("reopened-after-restart");
    s.note(
      `Order ${before} came back after an app restart, with its undo steps.`
    );
  } finally {
    await s.close();
  }
});

test("loops: a real jump, an intended hold and an even walk", async () => {
  const s = await openKnight();
  try {
    const { page } = s;
    // Poses drift 2 px each, so only the step back to F1 is a 6 px jump.
    const drift = movedSheet(s.root, "drift", [
      [0, 0],
      [2, 0],
      [4, 0],
      [6, 0],
    ]);
    const even = movedSheet(s.root, "even", [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    const nameOf = async () => {
      const chips = clipEditor(s).surface.getByRole("group", {
        name: "Clip state",
      });
      return (
        /C-[0-9A-F]{4}/u.exec((await chips.textContent()) ?? "")?.[0] ?? ""
      );
    };

    let review = await generateClip(s, { request: 1 });
    let editor = await continueToEdit(s, review);
    const steady = await nameOf();

    review = await generateClip(s, { request: 2, name: "Walk", png: even });
    editor = await continueToEdit(s, review);
    const waits = await nameOf();
    await editor.select(8);
    await editor.press("3× 240");
    await expect(editor.frame(8)).toHaveAccessibleName("F8, 240 ms");
    expect(
      await loopVerdict(s, "loop-hold-inspector", "A pause or a stutter?")
    ).toContain("240 ms");

    review = await generateClip(s, { request: 3, name: "Walk", png: drift });
    editor = await continueToEdit(s, review);
    const jumps = await nameOf();
    expect(
      await loopVerdict(s, "loop-jump-inspector", "A move or a mistake?")
    ).toContain("6 px");
    await activate(page.getByRole("button", { name: "‹ Jobs" }).first());
    await activate(
      page
        .getByRole("region", { name: "Clip candidate review" })
        .getByRole("button", { name: "Compare loops" })
    );
    const compare = page.getByRole("region", {
      name: "Compare loops",
      exact: true,
    });
    const row = (name: string) =>
      compare.getByRole("group", { name, exact: true });
    await expect(row(jumps)).toContainText("Body moves 6 px");
    await expect(row(jumps)).toContainText("between F8 and F1");
    await expect(row(waits)).toContainText("F8 stays 240 ms");
    await expect(row(waits)).toContainText("3× its neighbours");
    await expect(row(steady)).toContainText("even timing");
    await expect(compare).toContainText("No candidate chosen yet");
    await expect(exact(page, "Edit as clip")).toBeDisabled();
    await s.capture("compare-no-choice");

    // The two marked loop points side by side, with a note on each.
    await activate(exact(page, `Compare loop point, ${jumps}`));
    await activate(exact(page, `Compare loop point, ${waits}`));
    await expect(compare).toContainText(
      "Both are marked, for different reasons"
    );
    await activate(
      compare
        .getByRole("group", { name: `Your note on ${jumps}` })
        .getByRole("button", { name: "Stutter" })
    );
    await activate(
      compare
        .getByRole("group", { name: `Your note on ${waits}` })
        .getByRole("button", { name: "Intended" })
    );
    await compare
      .getByRole("radio", { name: `Choose ${waits}` })
      .press("Space");
    await expect(compare).toContainText(`You chose ${waits}`);
    await activate(
      compare
        .getByRole("group", { name: "Play speed" })
        .getByRole("button", { name: "¼×" })
    );
    await activate(exact(page, "Replay both loop points"));
    await s.capture("12.2-b-jump-hold");
    await activate(exact(page, `Compare loop point, ${jumps}`));
    await s.capture("12.2-a-candidates");
    await activate(exact(page, "Whole loop"));
    await activate(
      compare
        .getByRole("group", { name: "Play speed" })
        .getByRole("button", { name: "1×" })
    );
    if (await exact(page, "Play").isVisible()) {
      await activate(exact(page, "Play"));
    }
    const wait = await measurePlayback(
      compare.getByRole("region", { name: waits, exact: true }),
      3500
    );
    s.note(
      `${waits} in the comparison, median time on its stage: ${wait.text}.`
    );
    expect(wait.median.F8).toBeGreaterThan(220);
    expect(wait.median.F8).toBeLessThan(260);

    await resize(s.app, page, [760, 550]);
    await expectReachable(page, "compare");
    await s.capture("narrow-compare");
    await resize(s.app, page, [1440, 900]);

    await activate(exact(page, `Edit ${waits} as clip`));
    editor = clipEditor(s);
    await expect(editor.frame(8)).toHaveAccessibleName("F8, 240 ms");
    await editor.mode("Loop");
    await expect(
      editor.surface
        .getByRole("group", { name: "Your note" })
        .getByRole("button", { name: "Intended" })
    ).toHaveAttribute("aria-pressed", "true");
    await s.capture("chosen-in-loop-mode");
    s.note(`${steady}: even walk preset. No warning. Right.`);
    s.note(
      `${jumps}: poses drift 2 px each and snap back 6 px. Marked "Body moves 6 px". Right, noted as Stutter.`
    );
    s.note(
      `${waits}: F8 held for 240 ms on purpose. Marked "F8 stays 240 ms". A false alarm if read as a fault; the app asks and does not decide. Noted as Intended and chosen.`
    );
    s.note(
      "An agent compared these loops from screenshots and measured times. A person has not judged them yet."
    );
  } finally {
    await s.close();
  }
});

test("loops: one pose out of line, and a wanted pose that is marked", async () => {
  const s = await openKnight();
  try {
    const pop = movedSheet(s.root, "pop", [
      [0, 0],
      [0, 0],
      [0, 0],
      [6, 0],
    ]);
    const editor = await continueToEdit(
      s,
      await generateClip(s, { request: 1, name: "Walk", png: pop })
    );
    await editor.mode("Loop");
    const edit = editor.surface
      .getByRole("region", { name: "Loop comparison" })
      .getByRole("group", { name: "Working edit" });
    await s.capture("one-pose-6-px-off");
    const measured = (await edit.textContent()) ?? "";
    s.note(
      `Only the last pose is 6 px off: "${measured.replaceAll(/\s+/gu, " ")}". The step into it is as long, and the step back is still marked. Right.`
    );
    await expect(edit).toContainText("Body moves 6 px");
    await editor.mode("Timeline");
    await editor.select(1);
    await editor.press("2× 160");
    await editor.mode("Loop");
    await expect(edit).toContainText("F1 stays 160 ms");
    s.note(
      'The doubled contact frame of ticket 02 is marked "F1 stays 160 ms, 2× its neighbours" as well. A false alarm for this walk, left to the user.'
    );
    await s.capture("contact-frame-marked");

    // F3–F4 rise 5 px. That step must not hide the 6 px back to F1.
    const high = movedSheet(s.root, "high-step", [
      [0, 0],
      [2, -5],
      [4, 0],
      [6, 0],
    ]);
    const next = await continueToEdit(
      s,
      await generateClip(s, { request: 2, name: "High step", png: high })
    );
    await loopVerdict(
      s,
      "high-step-sideways-jump",
      "A move or a mistake?",
      true
    );
    await expect(
      next.surface
        .getByRole("region", { name: "Loop comparison" })
        .getByRole("group", { name: "Working edit" })
    ).toContainText("Body moves 6 px");
  } finally {
    await s.close();
  }
});

test("jump: ground line, height in the air, pivots and Revisions", async () => {
  let s = await openKnight();
  try {
    const jump = movedSheet(s.root, "jump", [
      [0, 0],
      [0, -4],
      [0, 0],
      [0, 0],
    ]);
    let editor = await continueToEdit(
      s,
      await generateClip(s, { request: 1, name: "Jump", frames: 4, png: jump })
    );
    await expect(
      editor.surface.getByText("F2 is 4 px above the ground")
    ).toBeVisible();
    await editor.press("Open in Align →");
    const field = (name: string) =>
      clipEditor(s).surface.getByRole("spinbutton", { name, exact: true });
    const setField = async (name: string, value: number) => {
      await setClipPixel(field(name), value);
    };
    const strip = editor.surface.getByRole("region", {
      name: "Feet of every frame",
    });
    await expect(strip).toContainText("3 on the line · F2 is 4 px above");
    await s.capture("jump-needs-a-decision");
    const whole = await drawn(editor.stage);

    await editor.press("Lower 4 px");
    await expect(strip).toContainText("4 on the line");
    await s.capture("jump-put-on-the-line");
    await editor.press("Undo", editor.bar);
    await editor.press("Keep in the air");
    await expect(strip).toContainText("F2 is 4 px in the air");
    await expect(field("F2 root offset")).toHaveValue("4");
    await s.capture("jump-kept-in-the-air");
    const kept = await drawn(editor.stage);
    expect([kept.top, kept.bottom], "keeping the height moves nothing").toEqual(
      [whole.top, whole.bottom]
    );

    // Higher than the 64 px picture allows: the canvas grows, nothing is cut.
    await setField("F2 root offset", 20);
    await expect
      .poll(async () => {
        const { height } = await drawn(editor.stage);
        return height;
      })
      .toBeGreaterThan(64);
    const high = await drawn(editor.stage);
    expect(high.count, "every opaque pixel is drawn").toBe(whole.count);
    await s.capture("jump-20-px-canvas-grows");
    s.note(
      `F2 at 20 px: canvas ${high.width}×${high.height}, ${high.count} opaque px drawn as at 4 px on 64×64.`
    );
    await setField("F2 root offset", 4);
    // Every frame is painted again on the 64 px canvas.
    await expect
      .poll(async () => {
        const frames = await Promise.all(
          [1, 2, 3, 4].map(async (id) => await drawn(editor.frame(id)))
        );
        return frames.map(({ height }) => height);
      })
      .toEqual([64, 64, 64, 64]);

    const lineOf = async (id: number) => {
      const { bottom } = await drawn(editor.frame(id));
      return bottom + 1;
    };
    const lines = [
      await lineOf(1),
      await lineOf(2),
      await lineOf(3),
      await lineOf(4),
    ];
    const [ground = 0] = lines;
    expect(lines).toEqual([ground, ground - 4, ground, ground]);
    s.note(
      `Lowest opaque row + 1 of F1–F4 on the clip canvas: ${lines.join(", ")}. The ground frames share one line and F2 is 4 px above it.`
    );

    await editor.frame(1).click();
    const before = await drawn(editor.frame(1));
    await setField("F1 pivot x", 30);
    await expect
      .poll(async () => {
        const { left } = await drawn(editor.frame(1));
        return left - before.left;
      })
      .toBe(2);
    await s.capture("pivot-moved");
    await editor.press("Pivot to all");
    await editor.frame(3).click();
    await expect(field("F3 pivot x")).toHaveValue("30");
    await expect(strip).toContainText("F2 is 4 px in the air");

    await approveFirst(s, "Knight jump");
    await s.capture("r1-saved");
    const clips = resolve(s.projectFolder, "clips");
    const r1 = hashFolder(clips);
    expect(Object.keys(r1).length).toBeGreaterThan(1);

    // The character's details in the Library list the clip and open it.
    await selectKnightInLibrary(s);
    let animations = animationsOf(s.page);
    await expect(animations).toContainText("Knight jump");
    await expect(animations).toContainText("/R1 · 4 frames play · 320 ms");
    await animations.scrollIntoViewIfNeeded();
    await settled(s);
    await s.capture("library-animations");
    await activate(
      animations.getByRole("button", { name: /^Edit clip Knight jump, A-/u })
    );
    await expect(editor.surface).toBeVisible();
    await expect(editor.bar).toContainText("R1 is saved");
    await s.capture("opened-from-library");
    await activate(s.page.getByRole("button", { name: "‹ Library" }).first());
    await expect(editor.surface).toBeHidden();
    await expect(animations).toBeVisible();
    await s.capture("back-in-library");

    // The Asset's own page lists it too.
    await activate(exact(s.page, "Open Asset"));
    const onPage = s.page
      .getByRole("complementary", { name: "Result inspector" })
      .getByRole("region", { name: "Animations" });
    await expect(onPage).toContainText("Knight jump");
    await expect(onPage).toBeInViewport({ ratio: 1 });
    await settled(s);
    await s.capture("asset-page-animations");

    // Clip review keeps the generated frames and leads to the approved ones.
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    const generated = s.page.getByRole("region", {
      name: "Clip candidate review",
    });
    await expect(generated).toContainText(/Approved as A-[0-9A-F]{4}\/R1\. /u);
    await s.capture("review-of-approved");
    await activate(
      generated.getByRole("button", { name: /^Open A-[0-9A-F]{4}\/R1$/u })
    );
    await expect(editor.bar).toContainText("R1 is saved");

    s = await restart(s);
    editor = await editSavedClip(s, /^Edit clip .*jump, A-/iu);
    await expect(editor.bar).toContainText("R1 is saved");
    expect(await editor.order()).toBe("F1 F2 F3 F4");
    await editor.mode("Align");
    await editor.frame(2).click();
    await expect(field("F2 pivot x")).toHaveValue("30");
    await expect(field("F2 root offset")).toHaveValue("4");
    await s.capture("r1-reopened");

    await editor.mode("Timeline");
    await editor.select(3);
    await editor.press("2× 160");
    await expect(editor.bar).toContainText("1 change since R1");
    expect(hashFolder(clips), "editing leaves R1 alone").toEqual(r1);
    await editor.press(/^Approve as R2/u);
    // A maximized window at 120 % display scale: both lanes stay on screen.
    await resize(s.app, s.page, [1587, 800]);
    await settled(s);
    expect(
      await s.page
        .locator(".clip-editor-work")
        .evaluate((work) => work.scrollHeight - work.clientHeight)
    ).toBeLessThanOrEqual(0);
    await s.capture("approve-short-window");
    await resize(s.app, s.page, [1440, 900]);
    await editor.press("Approve new Revision");
    await expect(editor.bar).toContainText("R2 is saved");
    await s.capture("r2-saved");
    await editor.press("Show in Library");
    const characterClips = s.page
      .getByRole("complementary", { name: "Result inspector" })
      .getByRole("region", { name: "Animations" });
    await expect(characterClips).toContainText("Knight jump");
    await expect(characterClips).toContainText("/R2 · 4 frames play");
    await s.capture("show-r2-in-library");
    await activate(
      characterClips.getByRole("button", {
        name: /^Edit clip Knight jump, A-/u,
      })
    );
    await expect(editor.bar).toContainText("R2 is saved");
    const r2 = hashFolder(clips);
    expect(r2).toMatchObject(r1);
    expect(Object.keys(r2).length).toBeGreaterThan(Object.keys(r1).length);

    await editor.select(4);
    await editor.press("Hidden");
    await editor.press(/^Approve as R3/u);
    await editor.press("Approve separate Asset");
    const panel = editor.surface.getByRole("region", {
      name: "Approve as new Asset",
    });
    await panel.getByRole("textbox").fill("Short jump");
    await s.capture("separate-asset-review");
    await editor.press("Approve separate Asset", panel);
    editor = clipEditor(s);
    await expect(editor.bar).toContainText("R1 is saved");
    await expect(editor.bar).toContainText("stays on R2");
    expect(await editor.order()).toBe("F1 F2 F3 (F4)");
    await s.capture("separate-asset-saved");
    await editor.press("Show in Library");
    await expect(characterClips).toContainText("Short jump");
    await expect(characterClips).toContainText("/R1 · 3 frames play");
    await s.capture("show-separate-in-library");
    await activate(
      characterClips.getByRole("button", { name: /^Edit clip Short jump, A-/u })
    );
    await expect(editor.bar).toContainText("R1 is saved");
    expect(await editor.order()).toBe("F1 F2 F3 (F4)");
    expect(hashFolder(clips)).toMatchObject(r2);
    await activate(s.page.getByRole("button", { name: "‹ Library" }).first());
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    const saved = s.page.getByRole("region", { name: "Saved clips" });
    await expect(saved).toContainText("Short jump");
    await expect(saved).toContainText("/R2 · 4 frames play");
    await expect(saved).toContainText("/R1 · 3 frames play");
    await s.capture("saved-clips");
    expect
      .soft(await saved.textContent(), "the row shows the approved name")
      .toContain("Knight jump");
    // The approval says "Shown in Library and search".
    await activate(s.page.getByRole("tab", { name: "Library", exact: true }));
    const search = s.page.getByLabel("Search assets");
    await search.fill("jump");
    await search.press("Enter");
    await expect(
      s.page.getByRole("heading", { name: "Search results" })
    ).toBeVisible();
    // A clip has no card of its own: its character is found, with the clip in
    // the details.
    animations = animationsOf(s.page);
    const found = s.page
      .getByRole("region", { name: "Library", exact: true })
      .getByRole("button", { name: /^Asset 81ca6336/u });
    await expect
      .soft(found, "the search for a clip finds its character")
      .toBeVisible();
    if (
      (await found.isVisible()) &&
      (await found.getAttribute("aria-pressed")) !== "true"
    ) {
      await activate(found);
    }
    await expect
      .soft(animations, "the found character lists the clip")
      .toContainText("Knight jump");
    await settled(s);
    await s.capture("library-search-jump");
    writeFileSync(
      test.info().outputPath("clip-hashes.json"),
      JSON.stringify({ r1, r2, separate: hashFolder(clips) }, null, 2)
    );
    s.note(
      "SHA-256 of every R1 and R2 file stayed the same through the later edit, the next Revision and the separate Asset (clip-hashes.json)."
    );
  } finally {
    await s.close();
  }
});

test("Library: an approved clip gets another name", async () => {
  let s = await openKnight();
  try {
    await continueToEdit(
      s,
      await generateClip(s, { request: 1, name: "Walk" })
    );
    await approveFirst(s, "Walk");
    const saved = hashFolder(resolve(s.projectFolder, "clips"));
    await activate(s.page.getByRole("tab", { name: "Library", exact: true }));
    const clip = (name: string) =>
      s.page
        .getByRole("region", { name: "Animations", exact: true })
        .getByRole("button", { name: new RegExp(`^${name}`, "u") });
    await clip("Walk").click();
    const inspector = s.page.getByRole("complementary", {
      name: "Selected clip",
    });
    await activate(inspector.getByRole("button", { name: "Rename Asset" }));
    const dialog = s.page.getByRole("dialog", { name: "Rename Asset" });
    await dialog.getByRole("textbox", { name: "Asset name" }).fill("Patrol");
    await s.capture("rename");
    await activate(dialog.getByRole("button", { name: "Rename", exact: true }));
    await expect(dialog).toBeHidden();
    await expect(inspector.getByRole("heading", { level: 2 })).toContainText(
      "Patrol"
    );
    await s.capture("renamed");
    expect(hashFolder(resolve(s.projectFolder, "clips"))).toEqual(saved);

    s = await restart(s);
    await expect(clip("Patrol")).toBeVisible();
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    await expect(
      s.page.getByRole("button", { name: "Review saved clip Patrol" })
    ).toBeVisible();
    await s.capture("renamed-after-restart");
  } finally {
    await s.close();
  }
});

test("combined: hidden frame, double contact, new order and pivot loop", async () => {
  const s = await openKnight();
  try {
    const png = movedSheet(s.root, "side-step", [
      [0, 0],
      [0, 0],
      [0, 0],
      [3, 0],
    ]);
    const editor = await continueToEdit(
      s,
      await generateClip(s, { request: 1, name: "Walk", png })
    );
    await editor.select(5);
    await editor.press("Hidden");
    await editor.select(1);
    await editor.press("2× 160");
    await editor.select(3);
    await editor.press("Later →");
    await expect
      .poll(async () => await editor.order())
      .toBe("F1 F2 F4 F3 (F5) F6 F7 F8");
    await editor.mode("Align");
    for (const id of [7, 8]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One frame is aligned after the other.
      await editor.frame(id).click();
      const pivot = editor.surface.getByRole("spinbutton", {
        name: `F${id} pivot x`,
      });
      // oxlint-disable-next-line eslint/no-await-in-loop -- One frame is aligned after the other.
      await pivot.fill("35");
      // oxlint-disable-next-line eslint/no-await-in-loop -- One frame is aligned after the other.
      await pivot.press("Enter");
      // oxlint-disable-next-line eslint/no-await-in-loop -- One frame is aligned after the other.
      await expect(editor.bar).toContainText(`${id - 3} changes since`);
    }
    await s.capture("aligned");
    await editor.mode("Loop");
    await activate(exact(s.page, "Whole loop"));
    await activate(
      editor.surface
        .getByRole("group", { name: "Play speed" })
        .getByRole("button", { name: "1×" })
    );
    if (await exact(s.page, "Play").isVisible()) {
      await activate(exact(s.page, "Play"));
    }
    const played = await measurePlayback(
      editor.surface.getByRole("region", { name: "Working edit", exact: true }),
      4000
    );
    await s.capture("loop-playing");
    writeFileSync(
      test.info().outputPath("playback.json"),
      JSON.stringify(played, null, 2)
    );
    s.note(`Loop as watched: ${played.text}.`);
    s.note(
      `Row under the feet of every frame played: ${JSON.stringify(played.feet)}.`
    );
    expect(played.sequence).toContain("F1 F2 F4 F3 F6 F7 F8 F1");
    expect(played.sequence).not.toContain("F5");
    expect(new Set(Object.values(played.feet)).size, "one ground line").toBe(1);
    for (const [frame, ms] of Object.entries(played.median)) {
      expect(
        Math.abs(ms - (frame === "F1" ? 160 : 80)),
        `${frame} ${ms} ms`
      ).toBeLessThan(20);
    }
    await expect(
      editor.surface
        .getByRole("region", { name: "Loop comparison" })
        .getByRole("group", { name: "Working edit" })
    ).toContainText("F1 stays 160 ms");
  } finally {
    await s.close();
  }
});

test("states of the design, with failed writes and the way out", async () => {
  const s = await openKnight();
  try {
    const { page } = s;
    // F3 and F4 share a pose 2 px up. R1 lowers F3, so only F4 is left.
    const png = movedSheet(s.root, "step", [
      [0, 0],
      [0, -2],
      [0, 0],
      [0, 0],
    ]);
    const editor = await continueToEdit(
      s,
      await generateClip(s, { request: 1, name: "Walk", png })
    );
    await editor.mode("Align");
    await editor.frame(3).click();
    await editor.press("Lower 2 px");
    await editor.mode("Timeline");
    await approveFirst(s, "Walk");

    await editor.select(5);
    await editor.press("Hidden");
    await editor.select(1);
    await editor.press("2× 160");
    await expect(editor.bar).toContainText("2 changes since R1");

    // The status bar at the bottom follows the latest write.
    const disk = page.getByRole("status").filter({ hasText: /^Project/u });
    await expect(disk).toContainText("Writable");

    // An edit that can't be written.
    let restore = blockFolder(s, "clip-edits");
    await editor.select(6);
    await editor.press("2× 160");
    await expect(editor.bar).toContainText("Last change not saved");
    await expect(editor.bar).toContainText("F6 duration");
    await expect(disk).toContainText("Can’t write");
    await editor.select(1);
    await editor.press("Save again", editor.bar);
    await expect(editor.bar).toContainText("Still not saved");
    await activate(page.getByRole("button", { name: "‹ Jobs" }).first());
    const leave = page.getByRole("alertdialog", {
      name: "Leave without your last change?",
    });
    await expect(leave).toContainText("F6 duration, 80 → 160 ms");
    await expect(leave).toContainText("F1 duration, F5 hidden");
    await settled(s);
    await s.capture("12.3-f-exit");
    await activate(leave.getByRole("button", { name: "Stay here" }));
    await expect(editor.frame(6)).toHaveAccessibleName("F6, 160 ms");

    await s.app.evaluate(({ app }) => {
      app.quit();
    });
    const quit = page.getByRole("alertdialog", { name: "Quit GameArtCraft?" });
    await expect(quit).toContainText("unsaved editor changes");
    await settled(s);
    await s.capture("quit-question");
    await activate(quit.getByRole("button", { name: "Keep working" }));
    restore();
    await editor.press("Save again", editor.bar);
    await expect(editor.bar).toContainText("3 changes since R1");
    await expect(disk).toContainText("Writable");

    // The Timeline frames.
    await editor.select(1);
    await s.capture("12.1-c-onion");
    await editor.select(5);
    await s.capture("12.1-b-hidden-double");
    const from = await editor.frame(7).boundingBox();
    const to = await editor.frame(4).boundingBox();
    if (from === null || to === null) {
      throw new Error("The timeline cells are not on screen");
    }
    await page.mouse.move(from.x + 20, from.y + 60);
    await page.mouse.down();
    await page.mouse.move(from.x + 5, from.y + 60, { steps: 3 });
    await page.mouse.move(to.x + 38, to.y + 60, { steps: 8 });
    await expect(
      editor.surface.getByText("Let go to put F7 after F3")
    ).toBeVisible();
    await s.capture("12.1-a-reorder", { keepPointer: true });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(await editor.order()).toBe("F1 F2 F3 F4 (F5) F6 F7 F8");
    await editor.select(1);
    const duration = editor.surface.getByRole("textbox", {
      name: "F1 duration in ms",
    });
    await duration.fill("0");
    await s.capture("12.1-e-invalid");
    await duration.press("Escape");
    await editor.select(6);
    await editor.press("Play");
    await expect(
      editor.stage.getByRole("img", { name: "F6", exact: true })
    ).toBeVisible();
    await s.capture("12.1-d-playing");
    await editor.press("Pause");

    await editor.mode("Loop");
    await activate(
      editor.surface
        .getByRole("group", { name: "Your note" })
        .getByRole("button", { name: "Intended" })
    );
    await activate(
      editor.surface
        .getByRole("group", { name: "Play speed" })
        .getByRole("button", { name: "¼×" })
    );
    await editor.press("Replay loop point");
    await s.capture("12.2-c-edit-vs-r1");

    await editor.mode("Align");
    await editor.frame(4).click();
    await s.capture("12.3-a-pivot");
    await editor.press("Keep in the air");
    await expect(editor.bar).toContainText("F4 in air");
    await s.capture("12.3-b-airborne");
    await editor.press("Undo", editor.bar);
    await editor.press("Lower 2 px");
    await expect(editor.bar).toContainText("F4 lowered");
    await editor.mode("Timeline");

    // An approval that can't be written.
    const clips = resolve(s.projectFolder, "clips");
    const r1 = hashFolder(clips);
    await editor.press(/^Approve as R2/u);
    const panel = editor.surface.getByRole("region", { name: "Approve as R2" });
    await activate(panel.getByRole("button", { name: /F4\s*lowered/u }));
    await s.capture("12.3-c-approve");
    restore = blockFolder(s, "clips");
    await editor.press("Approve new Revision", panel);
    await expect(panel.getByRole("alert")).toContainText("R2 wasn’t saved");
    await expect(panel.getByRole("alert")).toContainText(
      "R1 is still active and your working edit is kept."
    );
    await expect(disk).toContainText("Can’t write");
    await s.capture("12.3-e-save-failed");
    restore();
    expect(hashFolder(clips)).toEqual(r1);
    await editor.press("Try again", panel);
    await expect(editor.bar).toContainText("R2 is saved");
    await expect(disk).toContainText("Writable");
    await editor.select(1);
    await s.capture("12.3-d-saved");
    expect(hashFolder(clips)).toMatchObject(r1);

    // The smallest window the app allows.
    await resize(s.app, page, [760, 550]);
    for (const mode of ["Timeline", "Loop", "Align"] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One mode is on screen at a time.
      await editor.mode(mode);
      // oxlint-disable-next-line eslint/no-await-in-loop -- One mode is on screen at a time.
      await s.capture(`narrow-${mode.toLowerCase()}`);
      // oxlint-disable-next-line eslint/no-await-in-loop -- One mode is on screen at a time.
      await expectReachable(page, mode);
    }
    await editor.mode("Timeline");
    await editor.select(2);
    await editor.press("2× 160");
    await editor.press(/^Approve as R3/u);
    await s.capture("narrow-approve");
    await expectReachable(page, "approve");
    await editor.press("Cancel");
    await resize(s.app, page, [1440, 900]);

    // Leaving without the change goes back to what the project holds.
    restore = blockFolder(s, "clip-edits");
    await editor.select(3);
    await editor.setDuration(3, 240);
    await expect(editor.bar).toContainText("Last change not saved");
    await activate(page.getByRole("button", { name: "‹ Jobs" }).first());
    await activate(leave.getByRole("button", { name: "Leave without it" }));
    // Back leads to the clip review the editor was opened from.
    const review = page.getByRole("region", { name: "Clip candidate review" });
    await expect(review).toBeVisible();
    restore();
    await activate(review.getByRole("button", { name: "‹ Jobs" }));
    const again = await editSavedClip(s, /^Edit clip Walk, A-/u);
    await expect(again.frame(3)).toHaveAccessibleName("F3, 80 ms");
    await expect(again.frame(2)).toHaveAccessibleName("F2, 160 ms");
    s.note(
      "Writes failed because new files were denied in the folder while its files stayed readable, so the app reports WRITE_FAILED. The design shows a full disk."
    );
  } finally {
    await s.close();
  }
});
