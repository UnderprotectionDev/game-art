import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import {
  approveButton,
  reviewSelected,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, importAtSourceSize, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  continueToEdit,
  generateClip,
} from "./clip-editing.steps";
import {
  approve,
  editor,
  requests,
  selectAsset,
  sha256,
  sources,
} from "./mvp-journey-helpers";
import { createReferenceSet, enlargedReference } from "./reference-sets.steps";
import { approvedRevision } from "./sprite-sheet.steps";

export const description =
  "Six-step walk to the right. Short, bouncy steps. Arms swing opposite the feet.";
export const reasons = ["Steps are too small", "Arms do not swing"] as const;
const art = (name: string) =>
  resolve(import.meta.dirname, "character-art", `${name}.png`);
export const button = (within: Page | Locator, name: string) =>
  within.getByRole("button", { name, exact: true });

export const identity = (review: Locator) =>
  review.getByRole("group", { name: /^Is this still Goblin\?/u });
export const step = (review: Locator) =>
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
export function walkSheet(s: Session, prefix: "walk" | "goblin-walk") {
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

async function makeStyledGoblin(
  s: Session,
  knight: Awaited<ReturnType<typeof importCharacter>>
) {
  const { page } = s;
  await createReferenceSet(s, "Forest cast");
  await activate(button(page, "Add image").first());
  const picker = page.getByRole("dialog");
  await activate(button(picker, "Knight"));
  await activate(picker.getByRole("button", { name: /^Add 1 image/u }));
  await expect(button(page, "Purpose of Knight: Style")).toBeVisible();
  await activate(button(page, "Use in Generate"));

  const prompt =
    "Goblin with a red cap and long ears. Match the Knight's pixel-art outlines and muted palette.";
  await page.getByRole("textbox", { name: "Prompt" }).fill(prompt);
  await activate(
    page
      .getByRole("group", { name: /Candidates|Candidate count/u })
      .getByRole("button", { name: "1", exact: true })
  );
  await activate(button(page, "64"));
  await expect(page.getByText("1 of 2 images")).toBeVisible();
  const providerImage = enlargedReference(
    art("goblin"),
    test.info().outputPath("fake-codex-style-result.png")
  );
  s.plan(2, "ok", providerImage);
  writeFileSync(resolve(s.root, "codex-home", "images-2"), "all");
  await s.capture("goblin-style-reference");
  await activate(page.getByRole("button", { name: /^Generate 1 candidate/u }));

  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await activate(button(page, "‹ Jobs"));
  await activate(
    page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: /^Goblin with a red cap.*1\/1 done$/u })
  );
  await expect.poll(() => requests(s)).toBe("2");
  await s.capture("styled-goblin-job");
  await reviewSelected(page);
  const goblin = await approve(s, approveButton(page), "Goblin");
  const receiptShape = z.object({
    sourceId: z.uuid(),
    sha256: z.string(),
    generation: z.object({
      prompt: z.string(),
      sentReferences: z.array(sentImage),
      usedReferences: z.array(sentImage),
    }),
  });
  const styleReceipt = sources(s)
    .flatMap(({ record }) => {
      const parsed = receiptShape.safeParse(JSON.parse(record.toString()));
      return parsed.success ? [{ record, ...parsed.data }] : [];
    })
    .find((receipt) => receipt.generation.prompt.includes(prompt));
  if (styleReceipt === undefined) {
    throw new Error("No saved receipt for the styled Goblin");
  }
  const style = {
    role: "style",
    assetId: knight.assetId,
    revisionId: knight.revisionId,
    sourceVersion: knight.revisionId,
    sha256: sha256(knight.bytes),
  };
  expect(styleReceipt.generation.sentReferences).toEqual([style]);
  expect(styleReceipt.generation.usedReferences).toEqual([style]);
  expect(styleReceipt.sha256).toBe(sha256(readFileSync(providerImage)));
  expect(JSON.parse(goblin.record.toString())).toMatchObject({
    sourceId: styleReceipt.sourceId,
  });
  writeFileSync(
    test.info().outputPath("request-2-style.generation.json"),
    styleReceipt.record
  );
  cpSync(
    goblin.recordPath,
    test.info().outputPath("approved-goblin.generation.json")
  );
  await s.capture("styled-goblin-approved");
  s.note(
    "Request 2 sent and confirmed the approved Knight Revision as its Style reference. Fake Codex returned the existing Goblin fixture and it was approved in Jobs."
  );
  return goblin;
}

export async function prepareCast(s: Session, withStyle = false) {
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

  const goblin = await (withStyle
    ? makeStyledGoblin(s, knight)
    : importCharacter(s, "Goblin"));
  const character: SentImage = {
    role: "character",
    assetId: goblin.assetId,
    revisionId: goblin.revisionId,
    sourceVersion: goblin.revisionId,
    sha256: sha256(goblin.bytes),
  };
  return { character, motion, approved, goblin, knight };
}

async function openGoblinCard(page: Page) {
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
  return goblinCard;
}

export async function compose(
  s: Session,
  clipAssetId: string,
  singleImage = false
) {
  const { page } = s;
  await activate(button(await openGoblinCard(page), "Reskin animation"));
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

export async function checkSent(
  s: Session,
  request: number,
  send: "both" | "motion",
  expected: readonly SentImage[],
  redrawn = false
) {
  await expect.poll(() => requests(s)).toBe(String(request));
  const records = sources(s).flatMap(({ record }) => {
    const parsed = generationRecord.safeParse(JSON.parse(record.toString()));
    return parsed.success ? [{ record, ...parsed.data.generation }] : [];
  });
  const receipt = records.find(
    ({ prompt, requestedSettings }) =>
      requestedSettings.motion.clip.reskin.send === send &&
      reasons.every((reason) => prompt.includes(reason) === redrawn)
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

export async function submit(s: Session, request: number, sheet: string) {
  s.plan(request, "ok", sheet);
  writeFileSync(resolve(s.root, "codex-home", `images-${request}`), "all");
  await activate(button(s.page, "Generate Goblin walk"));
  const review = s.page.getByRole("region", { name: "Reskin comparison" });
  await expect(
    review.getByRole("complementary", { name: "Reskin review" })
  ).toBeVisible({
    timeout: 20_000,
  });
  return review;
}

export async function frameThree(review: Locator) {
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

/** The same approved cast and reference comparison in the direction slice. */
export async function approveSliceReskin(s: Session) {
  const { character, motion, approved, goblin, knight } = await prepareCast(
    s,
    true
  );
  await compose(s, approved.assetId);
  await expect(s.page.getByText("2 of 2 images")).toBeVisible();
  await s.capture("reskin-inputs");
  const sheet = walkSheet(s, "goblin-walk");
  const review = await submit(s, 3, sheet);
  await checkSent(s, 3, "both", [character, motion]);
  await frameThree(review);
  await activate(button(review, "Play clip"));
  await expect(review.getByText(/^Both on frame [12456]$/u)).toBeVisible();
  await frameThree(review);
  await s.capture("reskin-playback");
  await activate(button(identity(review), "Yes"));
  const approval = button(review, "Approve new Goblin clip");
  await expect(approval).toBeDisabled();
  await activate(button(step(review), "Yes"));
  await activate(approval);
  await expect(
    review.getByText("Approved clip", { exact: true })
  ).toBeVisible();
  await s.capture("reskin-approved");

  const goblinClip = approvedRevision(s.projectFolder, 1, "Goblin walk");
  const result = readFileSync(resolve(goblinClip.pictures, "clip.json"));
  expect(JSON.parse(result.toString())).toMatchObject({
    name: "Goblin walk",
    origin: { referenceRevisionId: character.revisionId },
  });
  cpSync(approved.pictures, test.info().outputPath("knight-walk"), {
    recursive: true,
  });
  cpSync(goblinClip.pictures, test.info().outputPath("goblin-walk"), {
    recursive: true,
  });
  cpSync(knight.path, test.info().outputPath("knight.png"));
  cpSync(goblin.path, test.info().outputPath("goblin.png"));
  cpSync(sheet, test.info().outputPath("fake-codex-goblin-result.png"));

  // Each approved clip stays attached to its own character.
  const card = await openGoblinCard(s.page);
  const sections = card.getByRole("navigation", { name: "Character sections" });
  await activate(sections.getByRole("button", { name: /^Animations/u }));
  await activate(card.getByRole("button", { name: /^Other clips/u }));
  const stage = card.getByRole("region", { name: "Character stage" });
  await expect(stage.getByText("Goblin walk", { exact: true })).toBeVisible();
  await expect(
    card.getByRole("button", { name: /^Show Knight walk/u })
  ).toHaveCount(0);
  await s.capture("goblin-character-card-clip");
  await activate(button(card, "All assets"));
}
