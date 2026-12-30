import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import {
  activate,
  importAtSourceSize,
  launchApp,
  resize,
  test,
} from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  continueToEdit,
  generateClip,
  hashFolder,
} from "./clip-editing.steps";
import {
  approve,
  editor,
  requests,
  selectAsset,
  sha256,
  sources,
} from "./mvp-journey-helpers";
import { approvedRevision } from "./sprite-sheet.steps";

const description =
  "Six-step walk to the right. Short, bouncy steps. Arms swing opposite the feet.";
const reasons = ["Steps are too small", "Arms do not swing"] as const;
const art = (name: string) =>
  resolve(import.meta.dirname, "character-art", `${name}.png`);
const button = (within: Page | Locator, name: string) =>
  within.getByRole("button", { name, exact: true });

const identity = (review: Locator) =>
  review.getByRole("group", { name: /^Is this still Goblin\?/u });
const step = (review: Locator) =>
  review.getByRole("group", { name: /^Does it step like Knight/u });

const sentImage = z.object({
  role: z.string(),
  assetId: z.uuid(),
  revisionId: z.uuid(),
  sourceVersion: z.string(),
  sha256: z.string(),
});
type SentImage = z.infer<typeof sentImage>;

const generationRecord = z.object({
  generation: z.object({
    prompt: z.string(),
    sentReferences: z.array(sentImage),
    usedReferences: z.array(sentImage).nullable(),
    requestedSettings: z.object({
      motion: z.object({
        clip: z.object({
          reskin: z.object({
            send: z.enum(["both", "character", "motion"]),
          }),
        }),
      }),
    }),
  }),
});

async function importCharacter(s: Session, name: "Knight" | "Goblin") {
  const { page } = s;
  await page.getByRole("tab", { name: "Library" }).click();
  await s.pickPath(art(name.toLowerCase()));
  await activate(button(page, "Import PNG").first());
  await importAtSourceSize(page);
  return await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u }),
    name
  );
}

/** The provider returns four drawn poses for the six playback cells. */
function walkSheet(s: Session, prefix: "walk" | "goblin-walk") {
  const sheet = new PNG({ width: 128, height: 128 });
  for (const [slot, frame] of [1, 3, 4, 6].entries()) {
    const pose = PNG.sync.read(readFileSync(art(`${prefix}-${frame}`)));
    // The Knight's plume touches the Paper image edge. A one-pixel inset
    // keeps it inside the pose cell when the real clip decoder checks it.
    const inset = prefix === "walk" ? 1 : 0;
    PNG.bitblt(
      pose,
      sheet,
      0,
      0,
      64,
      64 - inset,
      (slot % 2) * 64,
      Math.floor(slot / 2) * 64 + inset
    );
  }
  const path = resolve(s.root, `${prefix}.png`);
  writeFileSync(path, PNG.sync.write(sheet));
  return path;
}

async function prepareCast(s: Session) {
  const { page } = s;
  await resize(s.app, page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await activate(button(page, "Create project"));
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(page, "Choose folder"));
  await activate(button(page, "Create project"));

  const knight = await importCharacter(s, "Knight");
  const walk = await generateClip(s, {
    request: 1,
    reference: knight.revisionId,
    frames: 6,
    png: walkSheet(s, "walk"),
  });
  await continueToEdit(s, walk);
  await approveFirst(s, "Knight walk");
  const approved = approvedRevision(s.projectFolder, 1);
  const third = approved.state.frames.at(2);
  expect(third).toMatchObject({ id: 3, pose: 1, hidden: false });
  const motion: SentImage = {
    role: "motion",
    assetId: approved.assetId,
    revisionId: approved.revisionId,
    sourceVersion: approved.revisionId,
    sha256: sha256(readFileSync(resolve(approved.pictures, "pose-2.png"))),
  };

  const goblin = await importCharacter(s, "Goblin");
  const character: SentImage = {
    role: "character",
    assetId: goblin.assetId,
    revisionId: goblin.revisionId,
    sourceVersion: goblin.revisionId,
    sha256: sha256(goblin.bytes),
  };
  return { character, motion, approved, goblin };
}

async function compose(s: Session, clipAssetId: string, singleImage = false) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  const goblinCard = page
    .getByRole("region", { name: "Character Card" })
    .filter({
      has: page.getByRole("heading", { name: "Goblin", level: 1, exact: true }),
    });
  const allAssets = page.getByRole("button", { name: /^All assets \d+$/u });
  // Library can restore the Character Card when the user returns from Jobs.
  await expect(goblinCard.or(allAssets).first()).toBeVisible();
  if (!(await goblinCard.isVisible())) {
    await selectAsset(page, "Goblin");
    await activate(button(page, "Character card").filter({ visible: true }));
  }
  await activate(button(goblinCard, "Reskin animation"));
  const clips = page.getByRole("combobox", { name: "Approved source clip" });
  const walk = clips.getByRole("option", { name: /^Knight walk\b/u });
  await expect(walk).toHaveCount(1);
  await clips.selectOption(clipAssetId);
  if (singleImage) {
    await activate(button(page, "Choose motion frame"));
    await page
      .getByRole("menuitemradio", { name: "Frame 3", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "Knight walk, frame 3" })
    ).toBeVisible();
  } else {
    await activate(button(page, "Motion frame 3"));
    await expect(button(page, "Motion frame 3")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  }
  await page
    .getByRole("textbox", { name: "Motion description" })
    .fill(description);
}

async function checkSent(
  s: Session,
  request: number,
  send: "both" | "motion",
  expected: readonly SentImage[]
) {
  await expect.poll(() => requests(s)).toBe(String(request));
  const records = sources(s).flatMap(({ record }) => {
    const parsed = generationRecord.safeParse(JSON.parse(record.toString()));
    return parsed.success ? [{ record, ...parsed.data.generation }] : [];
  });
  expect(records).toHaveLength(request - 1);
  const receipt = records.find(
    ({ prompt, requestedSettings }) =>
      requestedSettings.motion.clip.reskin.send === send &&
      reasons.every((reason) => prompt.includes(reason) === (request === 3))
  );
  if (receipt === undefined) {
    throw new Error(`No saved reskin receipt for request ${request}`);
  }
  expect(receipt.prompt).toContain(description);
  expect(receipt.requestedSettings.motion.clip.reskin.send).toBe(send);
  expect(receipt.sentReferences).toEqual(expected);
  expect(receipt.usedReferences).toEqual(expected);
  writeFileSync(
    test.info().outputPath(`request-${request}.generation.json`),
    receipt.record
  );
  s.note(
    `Request ${request} sent and confirmed ${expected.map(({ role }) => role).join(" and ")} with the approved Revision IDs and PNG hashes.`
  );
}

async function submit(s: Session, request: number, sheet: string) {
  s.plan(request, "ok", sheet);
  writeFileSync(resolve(s.root, "codex-home", `images-${request}`), "all");
  await activate(button(s.page, "Generate Goblin walk"));
  const review = s.page.getByRole("region", { name: "Reskin comparison" });
  await expect(
    review.getByRole("complementary", { name: "Reskin review" })
  ).toBeVisible({ timeout: 20_000 });
  return review;
}

async function frameThree(review: Locator) {
  const source = review.getByRole("list", { name: "Source motion frames" });
  const result = review.getByRole("list", { name: "Reskin frames" });
  await expect(source.getByRole("button")).toHaveCount(6);
  await expect(result.getByRole("button")).toHaveCount(6);
  const pause = button(review, "Pause clip");
  if (await pause.isVisible()) {
    await activate(pause);
  }
  await activate(button(source, "Frame 3"));
  await expect(button(source, "Frame 3")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(button(result, "Frame 3")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(review.getByText("Both on frame 3")).toBeVisible();
}

test("reskins an approved Knight walk and sends only the chosen image when Codex takes one", async () => {
  test.setTimeout(180_000);
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    const { character, motion, approved, goblin } = await prepareCast(s);
    const sourceFiles = hashFolder(approved.pictures);
    const clips = resolve(s.projectFolder, "clips");
    const clipFolders = readdirSync(clips).filter(
      (name) => !name.startsWith(".")
    );
    expect(clipFolders).toHaveLength(1);
    const sheet = walkSheet(s, "goblin-walk");
    const generate = button(page, "Generate Goblin walk");
    const prompt = page.getByRole("textbox", { name: "Motion description" });

    await compose(s, approved.assetId);
    await expect(page.getByText("2 of 2 images")).toBeVisible();
    await expect(page.getByText("1 request, 2 images")).toBeVisible();
    await expect(generate).toBeEnabled();
    expect(requests(s)).toBe("1");
    await page
      .getByRole("heading", { name: "Goblin walks like Knight" })
      .click();
    await s.capture("paper-generate-two-references", { scale: "css" });
    await activate(button(page, "What's sent"));
    await expect(
      page.getByRole("listitem").filter({ hasText: "Character · Goblin" })
    ).toContainText("R1");
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Motion · Knight walk, frame 3" })
    ).toContainText("R1");
    await page.keyboard.press("Escape");

    const review = await submit(s, 2, sheet);
    await checkSent(s, 2, "both", [character, motion]);
    await frameThree(review);
    await activate(button(review, "Play clip"));
    await expect(review.getByText(/^Both on frame [12456]$/u)).toBeVisible();
    await frameThree(review);
    await activate(button(review, "Overlay"));
    await expect(
      review.getByRole("img", { name: "Overlay of source and reskin frames" })
    ).toBeVisible();
    await activate(button(review, "Side by side"));

    const approveClip = button(review, "Approve new Goblin clip");
    await expect(approveClip).toBeDisabled();
    await activate(button(identity(review), "Yes"));
    await expect(approveClip).toBeDisabled();
    await s.capture("paper-review-identity-motion", { scale: "css" });

    await activate(button(step(review), "No"));
    const reject = button(review, "Reject and redo in Generate");
    await expect(reject).toBeDisabled();
    await step(review).getByRole("checkbox", { name: reasons[0] }).check();
    await step(review).getByRole("checkbox", { name: reasons[1] }).check();
    await expect(approveClip).toBeHidden();
    await s.capture("paper-review-motion-mismatch", { scale: "css" });
    await activate(reject);
    await expect(prompt).toBeVisible();
    await expect(prompt).toHaveValue(new RegExp(reasons[0], "u"));
    await expect(prompt).toHaveValue(new RegExp(reasons[1], "u"));
    expect(requests(s)).toBe("2");

    const redo = await submit(s, 3, sheet);
    await checkSent(s, 3, "both", [character, motion]);
    await activate(button(step(redo), "Yes"));
    await expect(approveClip).toBeDisabled();
    await activate(button(identity(redo), "Yes"));
    await activate(approveClip);
    await expect(
      redo.getByText("Approved clip", { exact: true })
    ).toBeVisible();
    const [newClip, ...extraClips] = readdirSync(clips).filter(
      (name) => !name.startsWith(".") && !clipFolders.includes(name)
    );
    expect(extraClips).toHaveLength(0);
    if (!newClip) {
      throw new Error("Approval did not save a new clip");
    }
    const saved = readFileSync(resolve(clips, newClip, "clip.json"));
    expect(JSON.parse(saved.toString())).toMatchObject({
      name: "Goblin walk",
      number: 1,
      origin: { referenceRevisionId: character.revisionId },
    });
    writeFileSync(test.info().outputPath("approved-goblin-clip.json"), saved);
    expect(hashFolder(approved.pictures)).toEqual(sourceFiles);
    expect(readFileSync(goblin.path)).toEqual(goblin.bytes);
    expect(readFileSync(goblin.recordPath)).toEqual(goblin.record);
    s.note(
      "The two Yes answers saved a separate Goblin clip, and both approved inputs kept their bytes."
    );

    writeFileSync(resolve(s.root, "codex-home", "reference-limit"), "1");
    await activate(button(page, "AI Connection"));
    const connection = page.getByRole("region", {
      name: "AI Connection",
      exact: true,
    });
    const recheck = button(connection, "Recheck");
    await activate(recheck);
    await expect(recheck).toBeEnabled();
    await activate(connection.getByRole("button", { name: /^Back to /u }));
    await expect(connection).toBeHidden();
    await compose(s, approved.assetId, true);
    await expect(page.getByText("0 of 1 image")).toBeVisible();
    await expect(generate).toBeDisabled();
    expect(requests(s)).toBe("3");
    await page.getByRole("heading", { name: /^Codex takes 1 image/u }).click();
    await expect(
      page.getByText("1 Candidate set aside", { exact: true })
    ).toBeHidden({ timeout: 10_000 });
    await s.capture("paper-generate-one-reference", { scale: "css" });

    await activate(button(page, "Send Goblin"));
    await expect(page.getByText("1 of 1 image")).toBeVisible();
    await expect(generate).toBeEnabled();
    await activate(button(page, "Send this step"));
    await expect(button(page, "Send Goblin")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(button(page, "Send this step")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await prompt.fill(
      `${description} Draw the green Goblin with a red cap and long ears.`
    );
    const single = await submit(s, 4, sheet);
    await checkSent(s, 4, "motion", [motion]);
    await frameThree(single);
  } finally {
    await s.close();
  }
});
