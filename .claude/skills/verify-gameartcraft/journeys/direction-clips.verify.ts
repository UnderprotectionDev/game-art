import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  activate,
  importAtSourceSize,
  launchApp,
  resize,
  test,
} from "../harness";
import type { Session } from "../harness";
import { clipSheet, decideDirections } from "./direction-clips.steps";
import {
  approve,
  editor,
  requests,
  selectAsset,
  sha256,
} from "./mvp-journey-helpers";

const picture = (name: string) =>
  resolve(
    import.meta.dirname,
    `../../../../crates/core/tests/fixtures/direction-views/${name}.png`
  );
const ring = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const compass = (page: Page) =>
  page.getByRole("group", { name: "Directions", exact: true });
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

async function openAnimations(s: Session) {
  const { page } = s;
  await selectAsset(page, "Knight");
  await activate(button(page, "Character card").first());
  await activate(
    page
      .getByRole("navigation", { name: "Character sections" })
      .getByRole("button", { name: /^Animations/u })
  );
}

async function reopen(s: Session, codex: "fake" | "offline") {
  const again = await launchApp({ codex, root: s.root });
  await resize(again.app, again.page, [1440, 900]);
  await again.pickPath(s.projectFolder);
  await activate(button(again.page, "Open project…"));
  // The shelf draws only the cards in sight, and the Knight comes first by name.
  await again.page.getByRole("combobox", { name: "Sort Library" }).click();
  await again.page.getByRole("option", { name: "Name" }).click();
  return again;
}

test("a walk plays in eight directions, and only the wrong one is asked for again", async () => {
  test.setTimeout(300_000);
  let s = await launchApp({ codex: "fake" });
  let open = true;
  const closeForDecisions = async () => {
    await s.close({ keepRoot: true });
    open = false;
  };
  try {
    let { page } = s;
    await resize(s.app, page, [1440, 900]);
    await s.pickPath(s.projectFolder);
    await activate(button(page, "Create project"));
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Ormancı Platformer");
    await activate(button(page, "Choose folder"));
    await activate(button(page, "Create project"));
    await s.pickPath(picture("character"));
    await activate(button(page, "Import PNG").first());
    await importAtSourceSize(page);
    const { assetId } = await approve(
      s,
      editor(page)
        .getByRole("button", { name: /^Keep C-/u })
        .first(),
      "Knight"
    );

    // Without approved views there is nothing to draw a walk from.
    await openAnimations(s);
    await expect(
      details(page).getByText(/Approve the .* view first/u)
    ).toBeVisible();
    await s.capture("animations-without-views");
    await activate(details(page).getByRole("button", { name: "Open views" }));
    await page
      .getByRole("group", { name: "Camera angle" })
      .getByRole("button", { name: "Low top-down" })
      .click();
    await activate(button(page, "Add item"));
    await page.getByRole("textbox", { name: "Item 1 name" }).fill("Sword");
    await button(page, "8 directions").click();
    for (const [index, facing] of ring.entries()) {
      s.plan(index + 1, "ok", picture(facing));
    }
    await activate(button(page, "Make 8 views in Generate"));
    await activate(page.getByRole("button", { name: /^Make 8 views/u }));
    await expect(page.getByText("8 views sent")).toBeVisible();
    await activate(button(page, "Back to views").last());
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, { timeout: 60_000 });
    await closeForDecisions();
    decideDirections(s, assetId);

    // Eight walks go out, each from its own view.
    s = await reopen(s, "fake");
    open = true;
    ({ page } = s);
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
        clipSheet(picture(facing), resolve(s.root, `walk-${facing}.png`))
      );
    }
    await activate(page.getByRole("button", { name: /^Make 8 clips/u }));
    await expect(page.getByText("8 clips sent")).toBeVisible();
    await activate(button(page, "Back to animations").last());
    await s.capture("animations-being-made");
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, { timeout: 60_000 });
    await s.capture("animations-in-review");

    await activate(button(page, "New action"));
    await page.getByRole("combobox", { name: "Action" }).selectOption("Jump");
    const facings = page.getByRole("group", { name: "Directions to make" });
    for (const name of [
      "North",
      "North-east",
      "East",
      "South-east",
      "South-west",
      "West",
      "North-west",
    ]) {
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
    ).toBeVisible({ timeout: 30_000 });
    await closeForDecisions();
    decideDirections(s, assetId, {
      facing: "nw",
      note: "The sword jumps to the other hand on step 3.",
    });

    s = await reopen(s, "fake");
    open = true;
    ({ page } = s);
    await openAnimations(s);
    await expect(
      compass(page).getByRole("button", { name: "North-west, rejected" })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      details(page).getByText("The sword jumps to the other hand on step 3.")
    ).toBeVisible();
    await expect(page.getByText("All eight step together")).toBeVisible();
    await button(page, "Pause").click();
    await s.capture("animations-rejected");

    // The step is shared, and the arrow keys walk around the compass.
    const step = page.getByText(/^\d \/ 6$/u).first();
    const shown = (await step.textContent()) ?? "";
    await button(page, "Next frame").click();
    await expect(step).not.toHaveText(shown);
    await compass(page)
      .getByRole("button", { name: "North-west, rejected" })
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
      "Sword in wrong hand. The sword jumps to the other hand on step 3."
    );
    await s.capture("generate-redo");
    expect(requests(s)).toBe("17");
    const kept = approvedClips(s);
    s.plan(18, "ok", resolve(s.root, "walk-nw.png"));
    await activate(
      page.getByRole("button", { name: /^Redo north-west walk/u })
    );
    await activate(button(page, "Back to animations").last());
    await expect(
      compass(page).getByRole("button", { name: "North-west, in review" })
    ).toBeVisible({ timeout: 30_000 });
    await s.capture("animations-redo-in-review");
    expect(requests(s)).toBe("18");
    expect(approvedClips(s)).toEqual(kept);
    s.note(
      "Request 18 asked for the north-west walk alone, with its view and the third frame of the north walk. The seven approved walks and the jump kept their bytes."
    );

    await activate(button(page, /^Jump/u));
    await expect(page.getByText("One direction so far")).toBeVisible();
    await s.capture("animations-jump");
    await resize(s.app, page, [760, 550]);
    await s.capture("animations-narrow");
  } finally {
    if (open) {
      await s.close({ keepRoot: process.env.GAC_KEEP === "1" });
    }
  }
});
