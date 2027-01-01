import {
  cpSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, scratchRoot, test } from "../harness";
import type { AppWindow, Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const sheet = resolve(fixtures, "animation-strategy/sheet.png");
const replacement = resolve(
  fixtures,
  "animation-strategy/sheet-replacement.png"
);
const newerReplacement = resolve(
  fixtures,
  "animation-strategy/single-replacement.png"
);
const knight = resolve(fixtures, "approved-knight");
const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";

async function reviewClip(s: Session, mode: string, title: string) {
  const { page } = s;
  s.plan(1, "hold", sheet);
  await activate(
    page.getByRole("button", {
      name: /^Generate (?:Walk|clip) · 1 AI request$/u,
    })
  );
  const drawing = page.getByRole("region", {
    name: "Drawing the clip",
    exact: true,
  });
  const animationRail = page.getByRole("region", {
    name: "Animations",
    exact: true,
  });
  await expect(
    page
      .getByRole("complementary", { name: "Animation character" })
      .getByText("knight", { exact: true })
  ).toBeVisible();
  await expect(
    animationRail.getByRole("button", { name: /Walk.*8 frames/u })
  ).toHaveAttribute("aria-current", "true");
  await expect(
    animationRail.getByRole("button", { name: "New animation" })
  ).toBeVisible();
  await expect(
    drawing.getByRole("progressbar", {
      name: /(?:Drawing|Finishing) the sprite sheet/u,
    })
  ).toBeVisible();
  await expect(
    drawing.getByRole("list", { name: "Planned frames" }).getByRole("listitem")
  ).toHaveCount(8);
  const planned = drawing.getByRole("list", { name: "Planned frames" });
  if (title === "Walk") {
    // The guide bends the approved image into four poses and plays them.
    await expect
      .poll(
        async () =>
          new Set(
            await planned
              .locator("img")
              .evaluateAll((images) =>
                images.map((image) => image.getAttribute("src"))
              )
          ).size
      )
      .toBe(4);
    await expect(planned.getByText("F5 ◆", { exact: true })).toBeVisible();
    const guide = drawing.getByRole("img", {
      name: "Approved reference silhouette",
    });
    const first = await guide.getAttribute("src");
    await expect(guide).not.toHaveAttribute("src", first ?? "");
  }
  await expect(
    drawing.getByRole("button", { name: /started \d{2}:\d{2}$/u })
  ).toBeVisible();
  await expect(drawing.getByText(/^0:\d{2}$/u)).toBeVisible();
  await expect(
    drawing.getByRole("button", { name: "Cancel", exact: true })
  ).toBeEnabled();
  await expect(
    drawing.getByRole("button", { name: "Pause clip", exact: true })
  ).toBeDisabled();
  await expect(
    drawing
      .getByRole("list", { name: "Clip generation steps" })
      .getByRole("listitem")
      .filter({ hasText: "Drawing the sprite sheet" })
  ).toHaveAttribute("aria-current", "step");
  await expect(
    page
      .getByRole("navigation", { name: "Character sections" })
      .getByRole("button", { name: "Overview" })
  ).toBeEnabled();
  s.release(1);
  const review = page.getByRole("region", {
    name: "Clip candidate review",
    exact: true,
  });
  await expect(
    review.getByRole("heading", { name: `${title} · new clip`, exact: true })
  ).toBeVisible();
  await expect(
    animationRail.getByRole("button", { name: /Walk.*8 frames.*To approve/u })
  ).toHaveAttribute("aria-current", "true");
  await expect(
    review.getByText("4 source poses · 8 playback cells")
  ).toBeVisible();
  await expect(
    review.getByRole("img", { name: "Approved character Revision" })
  ).toBeVisible();
  const playbackSpeed = review.getByRole("group", {
    name: "Preview frame rate",
  });
  await activate(
    playbackSpeed.getByRole("button", { name: "12", exact: true })
  );
  await expect(
    playbackSpeed.getByRole("button", { name: "12", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await activate(
    playbackSpeed.getByRole("button", { name: "10", exact: true })
  );
  await activate(review.getByRole("button", { name: "Inspect current frame" }));
  await expect(
    review
      .getByRole("complementary", { name: "Frame inspector" })
      .getByRole("textbox", { name: /^Description for F/u })
  ).toBeVisible();
  const loopSwitch = review.getByRole("switch", { name: "Loop", exact: true });
  await expect(loopSwitch).toBeChecked();
  await loopSwitch.press("Space");
  await expect(loopSwitch).not.toBeChecked();
  await loopSwitch.press("Space");
  await activate(
    review.getByRole("button", { name: "Source sheet", exact: true })
  );
  await expect(
    review.getByRole("img", {
      name: "Source sheet with four cell boundaries",
    })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Inspect pose 3" }));
  await activate(review.getByRole("button", { name: "Onion", exact: true }));
  await expect(
    review.getByRole("img", { name: "Previous pose overlay" })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Ground", exact: true }));
  const pose = review.getByRole("img", { name: "Playback pose 3" });
  await expect(pose).toBeVisible();
  await expect(review.getByRole("button", { name: "Play clip" })).toBeVisible();
  const src = await pose.getAttribute("src");
  const png = Buffer.from(src?.split(",")[1] ?? "", "base64");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([32, 32]);
  writeFileSync(test.info().outputPath(`${mode}-pose-3.png`), png);
  const loop = review.getByText("Compare loop transition");
  await loop.focus();
  await loop.press("Enter");
  await expect(review.getByRole("img", { name: "Last pose" })).toBeVisible();
  await expect(review.getByRole("img", { name: "First pose" })).toBeVisible();
  await activate(review.getByRole("button", { name: "Inspect pose 4" }));
  await expect(
    review.getByRole("img", { name: "Playback pose 4" })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Play clip" }));
  await expect(
    review.getByRole("img", { name: "Playback pose 1" })
  ).toBeVisible();
  await expect(
    review.getByRole("img", { name: "Playback pose 2" })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Pause clip" }));
  await s.capture(`${mode}-review`);
  s.note(
    `${title}: four 32 × 32 source poses, eight playback cells, keyboard inspection and actual playback from pose 4 through the loop to poses 1 and 2.`
  );
  return review;
}

async function imageBytes(image: Locator) {
  await expect(image).toBeVisible();
  const source = await image.getAttribute("src");
  return Buffer.from(source?.split(",")[1] ?? "", "base64");
}

async function readPoses(review: Locator) {
  const frames: Buffer[] = [];
  for (const index of [1, 2, 3, 4]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each capture uses the current playback selection
    await activate(
      review.getByRole("button", { name: `Inspect pose ${index}` })
    );
    frames.push(
      // oxlint-disable-next-line eslint/no-await-in-loop -- Read the selected pose before moving the playhead
      await imageBytes(
        review.getByRole("img", { name: `Playback pose ${index}` })
      )
    );
  }
  return frames;
}

async function inspectKeyframe(review: Locator, index: number, mark: boolean) {
  await activate(review.getByRole("button", { name: `Inspect pose ${index}` }));
  const key = review.getByRole("button", {
    name: "Set as keyframe",
  });
  // A new Walk already marks its two contact poses.
  if (mark && (await key.getAttribute("aria-pressed")) !== "true") {
    await activate(key);
  }
  await expect(key).toHaveAttribute("aria-pressed", "true");
}

async function openReplacementJob(s: Session, review: Locator, title: string) {
  const nav = s.page.getByRole("navigation", { name: "Generation jobs" });
  await activate(
    nav
      .getByRole("button", { name: "Jobs overview" })
      .or(review.getByRole("button", { name: "‹ Jobs" }))
      .filter({ visible: true })
  );
  await activate(nav.getByRole("button", { name: /^All /u }));
  await activate(nav.getByRole("button", { name: new RegExp(title, "u") }));
  await activate(s.page.getByRole("button", { name: "Review clip candidate" }));
}

test("an approved knight yields a Walk and a separately described clip", async () => {
  const root = scratchRoot();
  const projectFolder = resolve(root, "project");
  cpSync(knight, projectFolder, { recursive: true });
  const revision = resolve(projectFolder, "assets/knight/revision.png");
  const approvedBytes = readFileSync(revision);
  let s = await launchApp({ root, codex: "fake", fakeImage: sheet });
  try {
    const { page } = s;
    await s.pickPath(projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    const generate = page.getByRole("tab", { name: "Generate", exact: true });
    await activate(generate);
    const modes = page.getByRole("group", { name: "Start from" });
    const window = await s.app.browserWindow(page);
    const originalBounds = await window.evaluate((nativeWindow: AppWindow) =>
      nativeWindow.getContentBounds()
    );
    await window.evaluate((nativeWindow: AppWindow) => {
      nativeWindow.setContentSize(820, 900);
    });
    await activate(modes.getByRole("button", { name: "From reference" }));
    await expect
      .poll(
        async () =>
          await modes
            .getByRole("button")
            .evaluateAll((buttons) =>
              buttons.every(
                (button) => button.scrollWidth <= button.clientWidth
              )
            )
      )
      .toBe(true);
    await activate(
      page
        .getByRole("group", { name: "Generation type" })
        .getByRole("button", { name: "Animation", exact: true })
    );
    const animations = page.getByRole("region", {
      name: "Animations",
      exact: true,
    });
    await expect(
      animations.getByRole("button", { name: "New animation" })
    ).toBeInViewport();
    await window.evaluate(
      (nativeWindow: AppWindow, bounds: { width: number; height: number }) => {
        nativeWindow.setContentSize(bounds.width, bounds.height);
      },
      originalBounds
    );
    await expect(
      page.getByRole("heading", { name: "Motion preview" })
    ).toBeVisible();
    // The only character of the project is picked already.
    await expect(
      page.getByRole("combobox", { name: "Choose Reference" })
    ).toHaveValue(revisionId);
    await expect(
      page.getByRole("button", {
        name: /^Generate (?:Walk|clip) · 1 AI request$/u,
      })
    ).toBeEnabled();
    await expect(
      page.getByRole("region", { name: "Motion reference preview" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "New animation" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Planned playback" })
        .getByRole("listitem")
    ).toHaveCount(8);
    await activate(page.getByRole("button", { name: "Run", exact: true }));
    await expect(
      page.getByRole("textbox", { name: "Motion description" })
    ).toHaveValue(/Run in place/u);
    await activate(animations.getByRole("button", { name: "New animation" }));
    await expect(
      page.getByRole("textbox", { name: "Motion description" })
    ).toHaveValue(
      "Side-view walk cycle that loops. Keep the feet on one baseline."
    );
    const motionReference = page.getByRole("region", {
      name: "Motion reference preview",
    });
    await expect(motionReference.getByText("32 × 32 per pose")).toBeVisible();
    await expect(motionReference.getByText("Transparent")).toBeVisible();
    await expect(page.getByText(/^One sheet · 4 source poses/u)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Walk", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await s.capture("walk-composer");

    const walk = await reviewClip(s, "walk", "Walk");
    const before = await readPoses(walk);
    for (const index of [1, 3, 4]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The keyframe button follows the selected pose
      await inspectKeyframe(walk, index, true);
    }
    const strip = walk.getByRole("list", { name: "Playback frames" });
    await expect(strip.getByText("F1 ◆", { exact: true })).toBeVisible();
    const tileSizes = await strip
      .locator(".clip-frame-tile")
      .evaluateAll((tiles) =>
        tiles.map(({ clientWidth, clientHeight }) => [
          clientWidth,
          clientHeight,
        ])
      );
    expect(tileSizes).toHaveLength(8);
    expect(
      tileSizes.every(
        ([width, height]) => width === height && height === tileSizes[0]?.[1]
      )
    ).toBe(true);
    await activate(walk.getByRole("button", { name: "Inspect pose 2" }));
    s.plan(2, "hold", replacement);
    const posePrompt =
      "Keep the left leg planted and lower the shield slightly";
    await walk
      .getByRole("textbox", { name: "Description for F3–F4" })
      .fill(posePrompt);
    await activate(
      walk.getByRole("button", { name: "Redraw F3–F4 · 1 AI request" })
    );
    await expect(
      walk.getByText("Drawing F3–F4", { exact: true })
    ).toBeVisible();
    s.release(2);
    const proposed = await imageBytes(
      walk.getByRole("img", { name: "Proposed pose" })
    );
    await expect(
      walk.getByRole("img", { name: "Replacement on stage" })
    ).toBeVisible();
    await activate(
      walk.getByRole("button", { name: "Old F3–F4", exact: true })
    );
    await expect(
      walk.getByRole("img", { name: "Original on stage" })
    ).toBeVisible();
    await activate(
      walk.getByRole("button", { name: "New F3–F4′", exact: true })
    );
    const stageImages = await walk
      .locator(".clip-loop-preview img, .clip-comparison-pose img")
      .evaluateAll((images) =>
        images.map((image) => {
          const { x, y, width, height } = image.getBoundingClientRect();
          return { x, y, width, height };
        })
      );
    expect(stageImages).toHaveLength(2);
    expect(stageImages[0]).toEqual(stageImages[1]);
    await activate(
      walk.getByRole("button", { name: "Play clip", exact: true })
    );
    await expect(
      walk.getByRole("img", { name: "Playback pose 3" })
    ).toBeVisible();
    await expect(
      walk.getByRole("button", { name: "New F3–F4′", exact: true })
    ).toBeVisible();
    await expect(
      walk.getByRole("img", { name: "Replacement on stage" })
    ).toBeVisible();
    await activate(
      walk.getByRole("button", { name: "Inspect pose 2", exact: true })
    );
    const old = await imageBytes(
      walk.getByRole("img", { name: "Current pose" })
    );
    expect(PNG.sync.read(old).data).toEqual(
      PNG.sync.read(before[1] ?? Buffer.alloc(0)).data
    );
    expect(PNG.sync.read(proposed).data).not.toEqual(PNG.sync.read(old).data);
    writeFileSync(test.info().outputPath("walk-before-pose-2.png"), old);
    writeFileSync(test.info().outputPath("walk-proposed-pose-2.png"), proposed);
    await expect(
      walk.getByRole("group", { name: "Head-core preview" })
    ).toBeVisible();
    const apply = walk.getByRole("button", { name: "Accept F3–F4′" });
    const identity = walk.getByRole("checkbox", {
      name: "Approve character identity",
    });
    const pose = walk.getByRole("checkbox", { name: "Approve motion pose" });
    await expect(apply).toBeDisabled();
    await identity.focus();
    await identity.press("Space");
    await expect(apply).toBeDisabled();
    await pose.focus();
    await pose.press("Space");
    await expect(apply).toBeEnabled();
    await s.capture("targeted-pose-review");
    await activate(apply);
    await expect(walk.getByText("F3–F4 uses the redrawn pose.")).toBeVisible();
    const after = await readPoses(walk);
    for (const [index, frame] of after.entries()) {
      expect(PNG.sync.read(frame).data).toEqual(
        PNG.sync.read(
          (index === 1 ? proposed : before[index]) ?? Buffer.alloc(0)
        ).data
      );
      writeFileSync(
        test.info().outputPath(`walk-after-pose-${index + 1}.png`),
        frame
      );
    }

    await activate(walk.getByRole("button", { name: "Inspect pose 2" }));
    const newerPrompt = "Raise the foot slightly in the passing pose";
    s.plan(3, "hold", newerReplacement);
    await walk
      .getByRole("textbox", { name: "Description for F3–F4" })
      .fill(newerPrompt);
    await activate(
      walk.getByRole("button", { name: "Redraw F3–F4 · 1 AI request" })
    );
    await expect(
      walk.getByText("Drawing F3–F4", { exact: true })
    ).toBeVisible();
    await openReplacementJob(s, walk, posePrompt);
    await expect(walk.getByText(posePrompt, { exact: true })).toBeVisible();
    await expect(walk.getByText("Earlier redraw of F3–F4.")).toBeVisible();
    expect(
      await imageBytes(walk.getByRole("img", { name: "Proposed pose" }))
    ).toEqual(proposed);
    await expect(
      walk.getByRole("button", { name: "Accept F3–F4′" })
    ).toHaveCount(0);
    s.release(3);
    await expect(animations.getByText("F3–F4′ ready")).toBeVisible();
    await openReplacementJob(s, walk, newerPrompt);
    expect(
      await imageBytes(walk.getByRole("img", { name: "Proposed pose" }))
    ).not.toEqual(proposed);
    await expect(
      walk.getByRole("button", { name: "Accept F3–F4′" })
    ).toBeDisabled();
    s.note(
      "The earlier Job kept its own pose while a newer Job was pending. Only the newest Job offered approval after completion."
    );

    await activate(
      animations.getByRole("button", { name: "New animation", exact: true })
    );
    await expect(
      page.getByRole("heading", { name: "New animation", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Choose Reference" })
    ).toHaveValue(revisionId);
    await expect(
      animations.getByRole("button", { name: /Walk.*8 frames.*To approve/u })
    ).toBeVisible();
    await activate(page.getByRole("button", { name: "Custom motion" }));
    await expect(
      page.getByRole("button", {
        name: /^Generate (?:Walk|clip) · 1 AI request$/u,
      })
    ).toBeDisabled();
    const custom = "Raise the shield and return to guard";
    const clipName = "Shield guard";
    await page
      .getByRole("textbox", { name: "Name", exact: true })
      .fill(clipName);
    await activate(page.getByRole("button", { name: "4", exact: true }));
    await expect(
      page
        .getByRole("region", { name: "Planned playback" })
        .getByRole("listitem")
    ).toHaveCount(4);
    await activate(page.getByRole("button", { name: "6", exact: true }));
    await activate(page.getByRole("button", { name: "Once", exact: true }));
    await page
      .getByRole("textbox", { name: "Motion description" })
      .fill(custom);
    await activate(
      page.getByRole("button", {
        name: "Generate Shield guard · 1 AI request",
        exact: true,
      })
    );
    const customReview = page.getByRole("region", {
      name: "Clip candidate review",
      exact: true,
    });
    await expect(
      customReview.getByRole("heading", { name: clipName })
    ).toBeVisible();
    await expect(
      customReview.getByText("4 source poses · 6 playback cells")
    ).toBeVisible();
    await expect(
      customReview.getByRole("switch", { name: "Loop", exact: true })
    ).not.toBeChecked();
    await expect(
      customReview.getByRole("button", { name: "Play clip", exact: true })
    ).toBeVisible();
    await expect(
      customReview.getByRole("img", { name: "Playback pose 4" })
    ).toBeVisible();

    const sources = readdirSync(resolve(projectFolder, "assets")).filter(
      (name) => name !== "knight"
    );
    expect(sources).toHaveLength(4);
    for (const name of sources) {
      const directory = resolve(projectFolder, "assets", name);
      const record = readFileSync(resolve(directory, "source.generation.json"));
      let fixture = sheet;
      if (record.includes(Buffer.from(posePrompt))) {
        fixture = replacement;
      } else if (record.includes(Buffer.from(newerPrompt))) {
        fixture = newerReplacement;
      }
      expect(readFileSync(resolve(directory, "source.png"))).toEqual(
        readFileSync(fixture)
      );
      writeFileSync(test.info().outputPath(`${name}.json`), record);
    }
    const [reviewFile] = readdirSync(resolve(projectFolder, "clip-reviews"));
    const reviewRecord = readFileSync(
      resolve(projectFolder, "clip-reviews", reviewFile ?? "")
    );
    writeFileSync(test.info().outputPath("walk-review.json"), reviewRecord);
    expect(readFileSync(revision)).toEqual(approvedBytes);
    expect(readFileSync(resolve(root, "codex-home", "count"), "utf-8")).toBe(
      "4"
    );
    s.note(
      "Two clip Sources and two targeted Sources came from four fake provider requests. Both approvals were required and only pose 2 changed. The approved Revision PNG stayed byte-identical."
    );
    await s.close({ keepRoot: true });
    const journal = resolve(root, "user-data", "jobs.sqlite3");
    renameSync(journal, `${journal}.previous`);
    s = await launchApp({ root, codex: "fake", fakeImage: sheet });
    await s.pickPath(projectFolder);
    await activate(
      s.page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    await activate(
      s.page.getByRole("button", {
        name: "Review saved clip Shield guard",
        exact: true,
      })
    );
    await expect(
      s.page.getByText("4 source poses · 6 playback cells")
    ).toBeVisible();
    await expect(
      s.page.getByRole("switch", { name: "Loop", exact: true })
    ).not.toBeChecked();
    await activate(s.page.getByRole("button", { name: "‹ Jobs", exact: true }));
    await activate(
      s.page
        .getByRole("region", { name: "Saved clips" })
        .getByRole("button", { name: "Review saved clip Walk", exact: true })
    );
    const reopened = s.page.getByRole("region", {
      name: "Clip candidate review",
      exact: true,
    });
    for (const index of [1, 3, 4]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The keyframe button follows the selected pose
      await inspectKeyframe(reopened, index, false);
    }
    expect(await readPoses(reopened)).toEqual(after);
    await activate(
      s.page
        .getByRole("navigation", { name: "Character sections" })
        .getByRole("button", { name: "Views", exact: true })
    );
    await expect(
      s.page.getByRole("heading", { name: "Views", exact: true })
    ).toBeVisible();
    expect(readFileSync(resolve(root, "codex-home", "count"), "utf-8")).toBe(
      "4"
    );
    s.note(
      "Keyframes, applied RGBA and frame order survived reopening from Saved clips after moving the device journal aside. Reopening issued no request."
    );
  } finally {
    await s.close();
  }
});

test("a missing Walk pose can be repaired in the compiled clip review", async () => {
  const root = scratchRoot();
  const folder = resolve(root, "project");
  cpSync(knight, folder, { recursive: true });
  const missingPoseSheet = PNG.sync.read(readFileSync(sheet));
  for (let row = 0; row < missingPoseSheet.height / 2; row += 1) {
    const start =
      (row * missingPoseSheet.width + missingPoseSheet.width / 2) * 4;
    const end = (row + 1) * missingPoseSheet.width * 4;
    missingPoseSheet.data.fill(0, start, end);
  }
  const missingPosePath = resolve(root, "missing-pose-sheet.png");
  writeFileSync(missingPosePath, PNG.sync.write(missingPoseSheet));
  const s = await launchApp({
    root,
    codex: "fake",
    fakeImage: missingPosePath,
  });
  try {
    const { page } = s;
    await s.pickPath(folder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(page.getByRole("tab", { name: "Generate", exact: true }));
    await activate(
      page
        .getByRole("group", { name: "Generation type" })
        .getByRole("button", { name: "Animation", exact: true })
    );
    await page
      .getByRole("combobox", { name: "Choose Reference" })
      .selectOption(revisionId);
    const generateClip = page.getByRole("button", {
      name: /^Generate (?:Walk|clip) · 1 AI request$/u,
    });
    await expect(generateClip).toBeEnabled({ timeout: 15_000 });
    await activate(generateClip);
    const review = page.getByRole("region", { name: "Clip candidate review" });
    await expect(
      review.getByText("3 source poses · 8 playback cells")
    ).toBeVisible();
    // The open frame and its text stay when playback stops on another pose.
    const missing = review.getByRole("textbox", {
      name: "Description for F3–F4",
    });
    await missing.fill("Unsent description");
    await expect(
      review.getByRole("img", { name: "Playback pose 4" })
    ).toBeVisible();
    await activate(review.getByRole("button", { name: "Pause clip" }));
    await expect(missing).toHaveValue("Unsent description");
    await activate(review.getByRole("button", { name: "Inspect pose 2" }));
    await expect(review.getByText("Pose 2 is missing.")).toBeVisible();
    await expect(
      review.getByRole("img", { name: "Playback pose 2" })
    ).toHaveCount(0);
    await expect(
      review.getByRole("button", { name: "Set as keyframe" })
    ).toHaveCount(0);
    await expect(review.getByText("F3–F4 has no drawing")).toBeVisible();
    await activate(review.getByRole("button", { name: "Inspect pose 3" }));
    await review
      .getByRole("radio", { name: "Mark F5–F6 as a problem" })
      .press("Space");
    await activate(
      review.getByRole("button", { name: "Mark F5–F6 as a problem" })
    );
    await expect(review.getByText("2 of 2", { exact: true })).toBeVisible();
    await expect(page.getByText("2 to check")).toBeVisible();
    const toClipEdit = review.getByRole("button", {
      name: "Continue to clip edit",
    });
    await expect(toClipEdit).toBeDisabled();
    await expect(review.getByText(/^F.+ first\.$/u)).toContainText(
      "Decide F3–F4"
    );
    await activate(
      review.getByRole("button", { name: "Source sheet", exact: true })
    );
    await expect(
      review.getByRole("list", { name: "Sheet cells" })
    ).toContainText("F5–F6 · Review");
    await activate(review.getByRole("button", { name: "Previous problem" }));
    s.plan(2, "fail");
    await review
      .getByRole("textbox", { name: "Description for F3–F4" })
      .fill("Restore the left passing pose");
    await activate(
      review.getByRole("button", { name: "Redraw F3–F4 · 1 AI request" })
    );
    await expect(review.getByText("F3–F4 was not redrawn")).toBeVisible();
    await expect(
      review.getByRole("heading", { name: "Walk · F3–F4 redraw failed" })
    ).toBeVisible();
    await activate(review.getByRole("button", { name: "Edit description" }));
    await expect(
      review.getByRole("textbox", { name: "Description for F3–F4" })
    ).toHaveValue("Restore the left passing pose");
    await activate(
      review.getByRole("button", { name: "‹ Back to the failed redraw" })
    );
    s.plan(3, "ok", replacement);
    await activate(
      review.getByRole("button", { name: "Try again · 1 AI request" })
    );
    await expect(review.getByText("Missing source pose")).toBeVisible();
    await review
      .getByRole("checkbox", { name: "Approve character identity" })
      .press("Space");
    await review
      .getByRole("checkbox", { name: "Approve motion pose" })
      .press("Space");
    await activate(review.getByRole("button", { name: "Accept F3–F4′" }));
    await expect(
      review.getByText("4 source poses · 8 playback cells")
    ).toBeVisible();
    const repaired = await imageBytes(
      review.getByRole("img", { name: "Playback pose 2" })
    );
    writeFileSync(test.info().outputPath("repaired-pose-2.png"), repaired);
    await activate(review.getByRole("button", { name: "Inspect pose 3" }));
    await review
      .getByRole("radio", { name: "Keep F5–F6 as it is" })
      .press("Space");
    await activate(review.getByRole("button", { name: "Keep F5–F6 as it is" }));
    await expect(review.getByText("8 of 8 ready")).toBeVisible();
    // Only the clip waits. Its redraws were decided here.
    await expect(
      page.getByRole("tab", { name: "Jobs", exact: true })
    ).toHaveAttribute("aria-description", "1 to review");
    expect(readFileSync(resolve(root, "codex-home", "count"), "utf-8")).toBe(
      "3"
    );
    await activate(toClipEdit.first());
    await expect(
      page.getByRole("region", { name: /^Clip editor, .+ · Walk$/u })
    ).toContainText("8 of 8 frames play");
    await s.capture("continued-to-clip-edit");
    s.note(
      "Continue to clip edit stayed closed while a frame waited for a decision and opened the clip editor after the last one."
    );
    s.note(
      "A vacant cell had no image or keyframe control. A failed redraw left the clip unchanged and kept its description. One retry and both approvals restored pose 2 in its original playback position. A frame marked by hand stayed listed until it was kept."
    );
  } finally {
    await s.close();
  }
});

test("a sheet with no four poses leads back to the same motion", async () => {
  const root = scratchRoot();
  const folder = resolve(root, "project");
  cpSync(knight, folder, { recursive: true });
  // The fake draws one sprite, not a sheet.
  const s = await launchApp({ root, codex: "fake" });
  try {
    const { page } = s;
    await s.pickPath(folder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(page.getByRole("tab", { name: "Generate", exact: true }));
    await activate(
      page
        .getByRole("group", { name: "Generation type" })
        .getByRole("button", { name: "Animation", exact: true })
    );
    await page
      .getByRole("combobox", { name: "Choose Reference" })
      .selectOption(revisionId);
    const generateClip = page.getByRole("button", {
      name: /^Generate Walk · 1 AI request$/u,
    });
    await expect(generateClip).toBeEnabled({ timeout: 15_000 });
    await activate(generateClip);
    const review = page.getByRole("region", { name: "Clip candidate review" });
    await expect(
      review.getByRole("heading", { name: "Walk · can’t be used" })
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      review.getByRole("img", {
        name: "Source sheet with four cell boundaries",
      })
    ).toBeVisible();
    const clip = page
      .getByRole("region", { name: "Animations", exact: true })
      .getByRole("button", { name: /Walk.*8 frames/u });
    await expect(clip).toContainText("Can’t use");
    await s.capture("sheet-cannot-be-used");

    await activate(
      review.getByRole("button", { name: "Set aside", exact: true })
    );
    await expect(
      review.getByRole("button", { name: "Bring back", exact: true })
    ).toBeVisible();
    await activate(review.getByRole("button", { name: "Draw Walk again…" }));
    await expect(generateClip).toBeEnabled();
    await expect(
      page
        .getByRole("region", { name: "Animations", exact: true })
        .getByRole("button", { name: /Walk.*8 frames/u })
    ).toContainText("Set aside");
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "1"
    );
    await s.capture("same-motion-again");
  } finally {
    await s.close();
  }
});
