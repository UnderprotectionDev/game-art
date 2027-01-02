import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  createPalette,
  createProfile,
  selectProfilePalette,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import {
  button,
  checkSent,
  compose,
  description,
  frameThree,
  identity,
  prepareCast,
  reasons,
  step,
  submit,
  walkSheet,
} from "./animation-reskin.steps";
import { hashFolder } from "./clip-editing.steps";
import { requests } from "./mvp-journey-helpers";

const alevliColors = [
  "#160816",
  "#84291C",
  "#2747C8",
  "#504D65",
  "#4B6029",
  "#D6442F",
  "#797A92",
  "#769635",
  "#05AFFA",
  "#DE8746",
  "#ABC740",
  "#B3B4C3",
  "#F9BB2A",
  "#5CF4FE",
  "#FBD09C",
  "#F9F5E4",
];

async function setupAlevli(page: Session["page"]) {
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
  await createPalette(page, "Ember 16", alevliColors);
  await createProfile(page);
  await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
  await page
    .getByRole("textbox", { name: "Style rules" })
    .fill("Clean pixel clusters and a dark outline.");
  await selectProfilePalette(page, "Ember 16");
  await page
    .getByRole("switch", { name: "Profile Palette Lock" })
    .press("Space");
  await activate(button(page, "Save profile"));
  await expect(
    page.getByText("Saved to project", { exact: true })
  ).toBeVisible();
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
    const profile = page.getByRole("combobox", {
      name: "Style Profile",
      exact: true,
    });

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await activate(button(page, "Animation"));
    const picks = page.getByRole("region", { name: "Pick a character" });
    const back = button(page, "All characters");
    // The walk made before keeps Knight in the form.
    await expect(back).toBeVisible();
    await s.capture("animation-of-one-character");
    await activate(back);
    await expect(picks.getByRole("button").first()).toBeFocused();
    await expect(back).toBeHidden();
    await s.capture("all-characters");
    await activate(picks.getByRole("button", { name: "Goblin" }));
    await expect(back).toBeVisible();

    await setupAlevli(page);
    await compose(s);
    await profile.selectOption({ label: "Alevli" });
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
      page.getByText("Style Profile · Alevli", { exact: true })
    ).toBeVisible();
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
    await checkSent(s, 3, "both", [character, motion], true);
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

    await compose(s);
    await profile.selectOption({ label: "Alevli" });
    await expect(page.getByText("2 of 2 images")).toBeVisible();
    writeFileSync(resolve(s.root, "codex-home", "reference-limit"), "1");
    await activate(generate);
    await expect(
      page.getByRole("alert").filter({ hasText: "No images were sent." })
    ).toBeVisible();
    expect(requests(s)).toBe("3");
    await activate(button(page, "Choose references in Generate"));
    await expect(page.getByText("1 of 1 image")).toBeVisible();
    await expect(button(page, "Send Goblin")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(generate).toBeEnabled();
    expect(requests(s)).toBe("3");
    await activate(button(page, "Choose motion frame"));
    await page
      .getByRole("menuitemradio", { name: "Frame 2", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "Knight walk, frame 2" })
    ).toBeVisible();
    await activate(button(page, "Choose motion frame"));
    await page
      .getByRole("menuitemradio", { name: "Frame 3", exact: true })
      .click();
    await page.getByRole("heading", { name: /^Codex takes 1 image/u }).click();
    await expect(
      page.getByText("1 Candidate set aside", { exact: true })
    ).toBeHidden({ timeout: 10_000 });
    await s.capture("paper-generate-one-reference", { scale: "css" });

    await activate(button(page, "Send this step"));
    await expect(button(page, "Send Goblin")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(button(page, "Send this step")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      page.getByText("Describe Goblin and the motion", { exact: true })
    ).toBeVisible();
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
