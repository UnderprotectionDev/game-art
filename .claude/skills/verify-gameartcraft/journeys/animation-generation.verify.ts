import { cpSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, scratchRoot, test } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const sheet = resolve(fixtures, "animation-strategy/sheet.png");
const replacement = resolve(
  fixtures,
  "animation-strategy/sheet-replacement.png"
);
const knight = resolve(fixtures, "approved-knight");
const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";

async function reviewClip(s: Session, mode: string, title: string) {
  const { page } = s;
  await activate(page.getByRole("button", { name: "Generate clip" }));
  const review = page.getByRole("region", {
    name: "Clip candidate review",
    exact: true,
  });
  await expect(
    review.getByRole("heading", { name: title, exact: true })
  ).toBeVisible();
  await expect(
    review.getByText("4 source poses · 8 playback cells")
  ).toBeVisible();
  await expect(
    review.getByRole("img", { name: "Approved character Revision" })
  ).toBeVisible();
  await expect(
    review.getByRole("img", {
      name: "Source sheet with four cell boundaries",
    })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Inspect pose 3" }));
  const pose = review.getByRole("img", { name: "Playback pose 3" });
  await expect(pose).toBeVisible();
  await expect(review.getByRole("button", { name: "Play clip" })).toBeVisible();
  const src = await pose.getAttribute("src");
  const png = Buffer.from(src?.split(",")[1] ?? "", "base64");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([64, 64]);
  writeFileSync(test.info().outputPath(`${mode}-pose-3.png`), png);
  const loop = review.getByText("Compare loop transition");
  await loop.focus();
  await loop.press("Enter");
  await expect(review.getByRole("img", { name: "Last pose" })).toBeVisible();
  await expect(review.getByRole("img", { name: "First pose" })).toBeVisible();
  if (process.platform !== "win32") {
    await s.capture(`${mode}-review`);
  }
  s.note(
    `${title}: four 64 × 64 source poses, eight playback cells, ordered keyboard inspection and loop comparison.`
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
    name: `Keyframe for pose ${index}`,
  });
  if (mark) {
    await activate(key);
  }
  await expect(key).toHaveAttribute("aria-pressed", "true");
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
    await activate(page.getByRole("button", { name: "Motion", exact: true }));
    await expect(
      page.getByRole("button", { name: "Generate clip" })
    ).toBeDisabled();
    await page
      .getByRole("combobox", { name: "Choose Reference" })
      .selectOption(revisionId);
    await expect(
      page.getByText("64 × 64 px per pose · Transparent · One sheet")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Walk", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    if (process.platform !== "win32") {
      await s.capture("walk-composer");
    }

    const walk = await reviewClip(s, "walk", "Walk");
    const before = await readPoses(walk);
    for (const index of [1, 3, 4]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The keyframe button follows the selected pose
      await inspectKeyframe(walk, index, true);
    }
    await activate(walk.getByRole("button", { name: "Inspect pose 2" }));
    s.plan(2, "ok", replacement);
    const posePrompt =
      "Keep the left leg planted and lower the shield slightly";
    await walk
      .getByRole("textbox", { name: "Description for pose 2" })
      .fill(posePrompt);
    await activate(walk.getByRole("button", { name: "Regenerate pose 2" }));
    const proposed = await imageBytes(
      walk.getByRole("img", { name: "Proposed pose" })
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
    const apply = walk.getByRole("button", { name: "Apply replacement" });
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
    if (process.platform !== "win32") {
      await s.capture("targeted-pose-review");
    }
    await activate(apply);
    await expect(
      walk.getByText("Replacement applied to pose 2.")
    ).toBeVisible();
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

    await activate(generate);
    await activate(page.getByRole("button", { name: "Custom motion" }));
    await expect(
      page.getByRole("button", { name: "Generate clip" })
    ).toBeDisabled();
    const custom = "Raise the shield and return to guard";
    await page
      .getByRole("textbox", { name: "Motion description" })
      .fill(custom);
    await reviewClip(s, "custom", custom);

    const sources = readdirSync(resolve(projectFolder, "assets")).filter(
      (name) => name !== "knight"
    );
    expect(sources).toHaveLength(3);
    for (const name of sources) {
      const directory = resolve(projectFolder, "assets", name);
      const record = readFileSync(resolve(directory, "source.generation.json"));
      const targeted = record.includes(Buffer.from(posePrompt));
      expect(readFileSync(resolve(directory, "source.png"))).toEqual(
        readFileSync(targeted ? replacement : sheet)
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
      "3"
    );
    s.note(
      "Two clip Sources and one targeted Source came from three fake provider requests. Both approvals were required and only pose 2 changed. The approved Revision PNG stayed byte-identical."
    );
    if (process.platform === "win32") {
      s.note(
        "Hidden Windows Electron screenshots timed out at baseline. This run retains UI assertions, decoded pose PNGs and the on-disk Source records."
      );
    }
    await s.close({ keepRoot: true });
    s = await launchApp({ root, codex: "fake", fakeImage: sheet });
    await s.pickPath(projectFolder);
    await activate(
      s.page.getByRole("button", { name: "Open project…", exact: true })
    );
    await activate(s.page.getByRole("tab", { name: "Jobs", exact: true }));
    await activate(
      s.page
        .getByRole("navigation", { name: "Generation jobs" })
        .getByRole("button", { name: /Walk/u })
    );
    await activate(
      s.page.getByRole("button", { name: "Review clip candidate" })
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
    expect(readFileSync(resolve(root, "codex-home", "count"), "utf-8")).toBe(
      "3"
    );
    s.note(
      "Keyframes, applied RGBA and frame order survived a fresh Electron process. Reopening issued no request."
    );
  } finally {
    await s.close();
  }
});
