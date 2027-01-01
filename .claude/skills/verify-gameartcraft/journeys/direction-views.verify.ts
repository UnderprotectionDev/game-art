import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  importAtSourceSize,
  launchApp,
  resize,
  test,
} from "../harness";
import type { Session } from "../harness";
import {
  approve,
  editor,
  requests,
  selectAsset,
  sha256,
} from "./mvp-journey-helpers";

const art = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/direction-views"
);
const picture = (name: string) => resolve(art, `${name}.png`);
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const directions = (page: Page) =>
  page.getByRole("group", { name: "Directions", exact: true });
const review = (page: Page) =>
  page.getByRole("region", { name: "Direction view review" });
const details = (page: Page) =>
  page.getByRole("complementary", { name: "View review" });

async function createKnight(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await activate(button(page, "Create project"));
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(page, "Choose folder"));
  await activate(button(page, "Create project"));
  await s.pickPath(picture("character"));
  await activate(button(page, "Import PNG").first());
  await expect(
    page.getByRole("img", { name: "Selected PNG preview" })
  ).toBeVisible();
  await importAtSourceSize(page);
  await approve(
    s,
    editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .first(),
    "Knight"
  );
}

async function openViews(page: Page) {
  await selectAsset(page, "Knight");
  await activate(button(page, "Open views").first());
  await expect(
    page.getByRole("heading", { name: "Views", exact: true })
  ).toBeVisible();
}

/** Waits for the picture of one direction, then opens its review from Views. */
async function openReview(page: Page, name: string) {
  const tile = directions(page).getByRole("button", {
    name: `${name}, in review`,
  });
  await expect(tile).toBeVisible({ timeout: 20_000 });
  await tile.click();
  await activate(button(page, `Review ${name.toLowerCase()} in Jobs`));
  await expect(
    review(page).getByRole("heading", {
      name: `Knight, ${name.toLowerCase()} view`,
    })
  ).toBeVisible();
  await expect(review(page).getByLabel("Local checks")).toBeVisible();
}

const answer = async (page: Page, key: "y" | "n") => {
  await page.keyboard.press(key);
};

async function approveView(page: Page, name: string) {
  const action = button(page, `Approve ${name.toLowerCase()} view`);
  await expect(action).toBeDisabled();
  for (const progress of ["1/4", "2/4", "3/4", "4/4"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the questions open one after another
    await expect(details(page).getByText(progress)).toBeVisible();
    // oxlint-disable-next-line eslint/no-await-in-loop -- the questions open one after another
    await answer(page, "y");
  }
  await expect(action).toBeEnabled();
  await activate(action);
  await expect(
    details(page).getByText("Approved", { exact: true })
  ).toBeVisible();
}

function approvedFiles({ projectFolder }: Session) {
  const assets = resolve(projectFolder, "assets");
  return Object.fromEntries(
    readdirSync(assets)
      .filter((id) => id.startsWith("revision-"))
      .flatMap((id) =>
        readdirSync(resolve(assets, id)).map((file) => [
          `${id}/${file}`,
          sha256(readFileSync(resolve(assets, id, file))),
        ])
      )
  );
}

function feetRow(path: string) {
  const { data, width, height } = PNG.sync.read(readFileSync(path));
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
        return y;
      }
    }
  }
  return -1;
}

async function send(page: Page, action: string, count: number) {
  await expect(
    page.getByText(
      `Sends ${count} Codex ${count === 1 ? "request" : "requests"}`
    )
  ).toBeVisible();
  await activate(
    page.getByRole("button", { name: new RegExp(`^${action}`, "u") })
  );
  await expect(
    page.getByText(`${count} ${count === 1 ? "view" : "views"} sent`)
  ).toBeVisible();
  await activate(button(page, "Back to views").last());
}

test("a knight gets four, then eight views, and only the rejected one is drawn again", async () => {
  test.setTimeout(240_000);
  const s = await launchApp({ codex: "fake" });
  let again: Session | undefined;
  try {
    const { page } = s;
    await resize(s.app, page, [1440, 900]);
    await createKnight(s);
    await openViews(page);
    await s.capture("first-use");

    await page
      .getByRole("group", { name: "Camera angle" })
      .getByRole("button", { name: "Low top-down" })
      .click();
    await activate(button(page, "Add item"));
    await page.getByRole("textbox", { name: "Item 1 name" }).fill("Sword");
    await activate(button(page, "Add item"));
    await page.getByRole("textbox", { name: "Item 2 name" }).fill("Shield");
    await page
      .getByRole("group", { name: "Where Shield is held" })
      .getByRole("button", { name: "Arm" })
      .click();
    await page
      .getByRole("group", { name: "Side of Shield" })
      .getByRole("button", { name: "Left" })
      .click();
    await s.capture("camera-and-equipment-chosen");
    await activate(button(page, "Make 4 views in Generate"));

    // Directions go out clockwise from north.
    for (const [index, facing] of ["n", "e", "s", "w"].entries()) {
      s.plan(index + 1, facing === "e" ? "cutoff" : "ok", picture(facing));
    }
    await expect(
      page.getByRole("heading", { name: "Will go to Codex" })
    ).toBeVisible();
    await s.capture("generate-four");
    expect(existsSync(resolve(s.root, "codex-home/count"))).toBe(false);
    await send(page, "Make 4 views", 4);

    for (const name of ["North", "East", "South"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await openReview(page, name);
      if (name === "North") {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
        await s.capture("first-review");
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await approveView(page, name);
      if (name === "East") {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
        await s.capture("east-approved-after-interrupt");
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await activate(button(page, "Open all views"));
    }
    await directions(page)
      .getByRole("button", { name: "South, approved" })
      .click();
    await expect(page.getByText("West is waiting in Jobs.")).toBeVisible();
    await expect(page.getByText("3 of 4 approved")).toBeVisible();
    await s.capture("views-four");
    await openReview(page, "West");
    await approveView(page, "West");
    await activate(button(page, "Open all views"));

    await activate(button(page, "Make the 4 diagonals in Generate"));
    for (const [index, name] of ["ne", "se", "sw", "nw-wrong-hand"].entries()) {
      s.plan(index + 5, "ok", picture(name));
    }
    await s.capture("generate-diagonals");
    await send(page, "Make 4 views", 4);
    for (const name of ["North-east", "South-east", "South-west"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await openReview(page, name);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await approveView(page, name);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one review at a time
      await activate(button(page, "Open all views"));
    }

    await openReview(page, "North-west");
    await answer(page, "y");
    await answer(page, "y");
    await expect(details(page).getByText("3/4")).toBeVisible();
    await s.capture("review-north-west-wrong-hand");
    await answer(page, "n");
    await expect(details(page).getByText("Sword in wrong hand")).toBeVisible();
    await page
      .getByRole("textbox", { name: /What should change/u })
      .fill("He turned, but the sword did not change side on the screen.");
    await s.capture("review-reject-reason");
    const kept = approvedFiles(s);
    await activate(button(page, "Reject north-west view"));
    await activate(button(page, "Open all views"));
    await expect(page.getByText("7 of 8 approved")).toBeVisible();
    await expect(page.getByText("1 to redo")).toBeVisible();
    await s.capture("views-eight-rejected");

    s.plan(9, "ok", picture("nw"));
    await activate(button(page, "Redo north-west in Generate"));
    await s.capture("generate-redo");
    await send(page, "Redo north-west view", 1);
    await openReview(page, "North-west");
    await answer(page, "y");
    await answer(page, "y");
    await expect(details(page).getByText("3/4")).toBeVisible();
    await s.capture("review-north-west-redo");
    await answer(page, "y");
    await answer(page, "y");
    await activate(button(page, "Approve north-west view"));
    await activate(button(page, "Open all views"));
    await expect(page.getByText("All 8 views are approved.")).toBeVisible();
    await s.capture("views-eight-approved");
    await resize(s.app, page, [1120, 720]);
    const compass = directions(page);
    await compass.evaluate((element) => {
      element.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    await expect(compass.getByRole("button")).toHaveCount(8);
    await expect(compass).toBeInViewport({ ratio: 1 });
    await s.capture("views-eight-compact");
    await resize(s.app, page, [1440, 900]);

    expect(Number(requests(s))).toBe(9);
    const after = approvedFiles(s);
    expect(after).toMatchObject(kept);
    const pictures = Object.keys(after).filter((name) => name.endsWith(".png"));
    expect(pictures).toHaveLength(9);
    for (const name of pictures) {
      const path = resolve(s.projectFolder, "assets", name);
      expect(feetRow(path)).toBe(61);
      expect(PNG.sync.read(readFileSync(path))).toMatchObject({
        width: 64,
        height: 64,
      });
    }
    s.note(
      "Nine Codex requests made eight approved views. The rejected north-west view alone was drawn again; the character and seven approved views kept their bytes. Every picture is 64 × 64 with its feet on row 61."
    );

    await s.close({ keepRoot: true });
    again = await launchApp({ codex: "offline", root: s.root });
    await again.pickPath(s.projectFolder);
    await activate(button(again.page, "Open project…"));
    await again.capture("reopened-library");
    // The shelf draws only the cards in sight, and the Knight comes first by name.
    await again.page.getByRole("combobox", { name: "Sort Library" }).click();
    await again.page.getByRole("option", { name: "Name" }).click();
    await openViews(again.page);
    await expect(again.page.getByText("8 of 8 approved")).toBeVisible();
    await again.capture("reopened-offline");
    await resize(again.app, again.page, [760, 550]);
    await again.capture("views-narrow");
  } finally {
    await (again ?? s).close();
  }
});
