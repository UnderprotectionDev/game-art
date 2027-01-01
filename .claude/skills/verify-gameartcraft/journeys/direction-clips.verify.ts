import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  approveEightViews,
  button,
  clipSheet,
  compass,
  decide,
  importCharacter,
  names,
  openAnimations,
  pick,
  picture,
  ring,
  sortByName,
} from "./direction-clips.steps";
import { requests, sha256 } from "./mvp-journey-helpers";

const note = "The sword jumps to the other hand on step 3.";
const details = (page: Page) =>
  page.getByRole("complementary", { name: "Clip details" });

/** Every file of the approved clips, by its hash. */
function approvedClips({ projectFolder }: Session) {
  const clips = resolve(projectFolder, "clips");
  return readdirSync(clips, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => resolve(file.parentPath, file.name))
    .toSorted()
    .map((path) => [relative(clips, path), sha256(readFileSync(path))]);
}

test("a walk plays in eight directions, and only the wrong one is asked for again", async () => {
  test.setTimeout(300_000);
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await importCharacter(s);

    // Without approved views there is nothing to draw a walk from.
    await openAnimations(s);
    await expect(
      details(page).getByText(/Approve the .* view first/u)
    ).toBeVisible();
    await s.capture("animations-without-views");
    await activate(details(page).getByRole("button", { name: "Open views" }));
    await approveEightViews(s);

    // Eight walks go out, each from its own view.
    await sortByName(page);
    await openAnimations(s);
    await expect(button(page, /^Views 8 of 8 approved$/u)).toBeVisible();
    await s.capture("animations-ready");
    await activate(button(page, "Make 8 clips in Generate"));
    await page
      .getByRole("group", { name: "Frames" })
      .getByRole("button", { name: "6" })
      .click();
    await s.capture("generate-eight");
    for (const [index, facing] of ring.entries()) {
      s.plan(
        index + 9,
        "ok",
        clipSheet(
          // The first north-west walk holds the sword in the other hand.
          picture(facing === "nw" ? "nw-wrong-hand" : facing),
          resolve(s.root, `walk-${facing}.png`)
        )
      );
    }
    await activate(page.getByRole("button", { name: /^Make 8 clips/u }));
    await expect(page.getByText("8 clips sent")).toBeVisible();
    await activate(button(page, "Back to animations").last());
    await s.capture("animations-being-made");
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, {
      timeout: 60_000,
    });
    await s.capture("animations-in-review");

    await activate(button(page, "New action"));
    await page.getByRole("combobox", { name: "Action" }).selectOption("Jump");
    const facings = page.getByRole("group", { name: "Directions to make" });
    for (const name of names.filter((facing) => facing !== "South")) {
      // oxlint-disable-next-line no-await-in-loop -- one press after another
      await facings.getByRole("button", { name, exact: true }).click();
    }
    await s.capture("generate-new-action");
    s.plan(17, "ok", clipSheet(picture("s"), resolve(s.root, "jump-s.png"), 5));
    await activate(page.getByRole("button", { name: /^Make south jump/u }));
    await activate(button(page, "Back to animations").last());
    await activate(button(page, /^Jump/u));
    await expect(
      compass(page).getByRole("button", { name: "South, in review" })
    ).toBeVisible({
      timeout: 30_000,
    });
    await activate(button(page, /^Walk/u));
    for (const name of names) {
      const facing = name.toLowerCase();
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await pick(page, name);
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await activate(button(page, `Review ${name.toLowerCase()} in Jobs`));
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await decide(page, {
        heading: `Knight walk, ${facing} only`,
        subject: `${facing} walk`,
        rejection:
          name === "North-west"
            ? { asked: "3/3", note, reason: "Sword in wrong hand" }
            : undefined,
      });
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await activate(button(page, "Open Knight"));
    }

    await expect(
      compass(page).getByRole("button", { name: "North-west, set aside" })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(details(page).getByText(note)).toBeVisible();
    await expect(page.getByText("All eight step together")).toBeVisible();
    await button(page, "Pause").click();
    await s.capture("animations-rejected");

    // The step is shared, and the arrow keys walk around the compass.
    const step = page.getByText(/^\d \/ 6$/u).first();
    const shown = (await step.textContent()) ?? "";
    await button(page, "Next frame").click();
    await expect(step).not.toHaveText(shown);
    await compass(page)
      .getByRole("button", { name: "North-west, set aside" })
      .focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      details(page).getByRole("heading", { name: "North walk" })
    ).toBeVisible();
    await expect(
      details(page).getByRole("button", { name: "Redo north in Generate" })
    ).toBeVisible();
    await s.capture("animations-approved-direction");
    await page.keyboard.press("ArrowLeft");
    await activate(button(page, "Redo north-west in Generate"));
    await expect(page.getByText("2 images", { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Will go to Codex" })
        .getByText("N walk, frame 3")
    ).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue(
      `Sword in wrong hand. ${note}`
    );
    await s.capture("generate-redo");
    expect(requests(s)).toBe("17");
    const kept = approvedClips(s);
    s.plan(
      18,
      "ok",
      clipSheet(picture("nw"), resolve(s.root, "walk-nw-redo.png"))
    );
    await activate(
      page.getByRole("button", { name: /^Redo north-west walk/u })
    );
    await activate(button(page, "Back to animations").last());
    await expect(
      compass(page).getByRole("button", { name: "North-west, in review" })
    ).toBeVisible({
      timeout: 30_000,
    });
    await s.capture("animations-redo-in-review");
    expect(requests(s)).toBe("18");
    expect(approvedClips(s)).toEqual(kept);
    s.note(
      "Request 18 asked for the north-west walk alone, with its view and the third frame of the north walk. The seven approved walks and the jump kept their bytes."
    );

    await pick(page, "North-west");
    await activate(button(page, "Review north-west in Jobs"));
    await decide(page, {
      heading: "Knight walk, north-west only",
      subject: "north-west walk",
    });
    await activate(button(page, "Open Knight"));
    await expect(
      compass(page).getByRole("button", { name: "North-west, approved" })
    ).toBeVisible();
    await s.capture("animations-redo-approved");

    await activate(button(page, /^Jump/u));
    await expect(page.getByText("One direction so far")).toBeVisible();
    await s.capture("animations-jump");
    await resize(s.app, page, [760, 550]);
    await expect(button(page, /^Jump/u)).toBeInViewport({ ratio: 0.99 });
    await s.capture("animations-narrow");
  } finally {
    await s.close();
  }
});
