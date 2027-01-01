import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  denyFolder,
  launchApp,
  resize,
  scratchRoot,
  test,
} from "../harness";
import type { Session } from "../harness";
import { selectAsset, sha256 } from "./mvp-journey-helpers";

const repo = resolve(import.meta.dirname, "../../../..");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const side = (page: Page) =>
  page.getByRole("complementary", { name: "Colour match" });
const save = (page: Page) => button(page, "Save as new candidate");

/** The approved walks and the teal one, drawn by the core with real pixels. */
function writeProject(folder: string) {
  execFileSync(
    "cargo",
    [
      "test",
      "--locked",
      "-p",
      "gameartcraft-core",
      "--test",
      "character_clips",
      "write_the_teal_walk_project",
      "--",
      "--ignored",
    ],
    { cwd: repo, env: { ...process.env, GAC_MATCH_PROJECT: folder } }
  );
}

function files(folder: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => resolve(entry.parentPath, entry.name))
      .filter((path) => path !== resolve(folder, ".gameartcraft.lock"))
      .map((path) => [path, sha256(readFileSync(path))])
  );
}

async function openAnimations(s: Session) {
  await activate(
    s.page
      .getByRole("navigation", { name: "Character sections" })
      .getByRole("button", { name: /^Animations/u })
  );
}

/** Picks the clip on the Animations page, then its colour match. */
async function openMatch({ page }: Session, facing: string, action: string) {
  await activate(
    page
      .getByRole("list", { name: "Views and actions" })
      .getByRole("button", { name: new RegExp(`^${action}`, "u") })
  );
  await page
    .getByRole("group", { name: "Directions", exact: true })
    .getByRole("button", { name: new RegExp(`^${facing}, `, "u") })
    .click();
  await activate(button(page, "Match colours"));
  await expect(
    page.getByRole("region", { name: "Match colours" })
  ).toBeVisible();
}

/** Where Paper says things are, for the comparison at 1440 × 900. */
const measured = async (page: Page) =>
  await page.evaluate(() =>
    [
      ".clip-match-main > header",
      ".clip-match-main h2",
      ".clip-match-pair > :first-child .character-well",
      ".clip-match-pair > :last-child .character-well",
      ".clip-match-pair canvas",
      ".clip-match-pair figcaption",
      ".character-player",
      ".character-player-toggle",
      ".clip-match-sources > header",
      ".clip-match-sources li",
      ".clip-match-side",
      ".clip-match-side h2",
      ".clip-match-group",
      ".clip-match-swatch",
      ".clip-match-alike",
      ".clip-match-side dl",
      ".clip-match-side dl > div",
      ".clip-match-seed > div",
      ".clip-match-side footer",
      ".clip-match-save",
    ]
      .map((selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        const { x = 0, y = 0, width = 0, height = 0 } = box ?? {};
        return `- ${selector}: ${[x, y, width, height].map((value) => Math.round(value * 10) / 10).join(", ")}`;
      })
      .join("\n")
  );

const teal = "31,138,153";
function colors(path: string) {
  const { data } = PNG.sync.read(readFileSync(path));
  const found = new Set<string>();
  for (let at = 0; at < data.length; at += 4) {
    if ((data[at + 3] ?? 0) > 0) {
      found.add([data[at], data[at + 1], data[at + 2]].join(","));
    }
  }
  return found;
}

test("a teal walk takes the blue of the seven approved walks as a new candidate", async () => {
  test.setTimeout(300_000);
  const root = scratchRoot();
  const project = resolve(root, "project");
  mkdirSync(project, { recursive: true });
  writeProject(project);
  const s = await launchApp({ codex: "fake", root });
  try {
    const { page } = s;
    await resize(s.app, page, [1440, 900]);
    await s.pickPath(project);
    await activate(button(page, "Open project…"));
    // The shelf draws only the cards in sight, and the Knight comes first by name.
    await page.getByRole("combobox", { name: "Sort Library" }).click();
    await page.getByRole("option", { name: "Name" }).click();
    await selectAsset(page, "Knight");
    await activate(button(page, "Character card").first());
    await openAnimations(s);
    await s.capture("animations");
    const before = files(project);

    await openMatch(s, "North-west", "Walk");
    await expect(
      page.getByRole("heading", { name: "Match the teal colour" })
    ).toBeFocused();
    await expect(page.getByText("Blue, like the others")).toBeVisible();
    await expect(
      page.getByText("Colours come from these seven approved walks")
    ).toBeVisible();
    await expect(side(page).getByText("all 6 frames")).toBeVisible();
    await activate(button(page, "Pause"));
    await s.capture("teal-walk");
    await page
      .getByRole("textbox", { name: "Name of the teal colours" })
      .fill("Cloak");
    const seed = page.getByRole("textbox", { name: "Local Seed" });
    await seed.fill("41");
    await expect(
      page.getByRole("heading", { name: "Match the cloak colour" })
    ).toBeVisible();
    await seed.blur();
    await activate(button(page, "Next frame"));
    await activate(button(page, "Next frame"));
    await s.capture("named-cloak");
    s.note(await measured(page));
    await activate(button(page, "Pause").or(button(page, "Play")));
    await expect(button(page, "Pause")).toBeVisible();
    await s.capture("playing");

    await page.keyboard.press("Escape");
    await openMatch(s, "North-west", "Run");
    await expect(
      page.getByRole("checkbox", { name: "Match the purple colours" })
    ).toBeChecked();
    const shared = page.getByRole("checkbox", {
      name: "Match the teal colours",
    });
    await expect(shared).not.toBeChecked();
    await s.capture("two-groups");
    await shared.focus();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("heading", { name: "Match two colours" })
    ).toBeVisible();
    await s.capture("two-groups-picked");
    await page
      .getByRole("checkbox", { name: "Match the purple colours" })
      .click();
    await shared.click();
    await expect(page.getByText("Pick a colour to match.")).toBeVisible();
    await s.capture("nothing-picked");
    await page.keyboard.press("Escape");

    await openMatch(s, "East", "Walk");
    await expect(page.getByText(/^Nothing to change/u)).toBeVisible();
    await s.capture("nothing-differs");
    await page.keyboard.press("Escape");
    await openMatch(s, "North-west", "Idle");
    await expect(
      page.getByRole("heading", { name: "No other approved idle yet" })
    ).toBeVisible();
    await s.capture("no-other-direction");
    await page.keyboard.press("Escape");
    expect(files(project)).toStrictEqual(before);

    await openMatch(s, "North-west", "Walk");
    const matches = resolve(project, "clip-matches");
    mkdirSync(matches);
    const allow = denyFolder(matches, { mode: 0o500, denied: "(WD,AD)" });
    await expect(save(page)).toBeEnabled();
    await activate(save(page));
    await expect(side(page).getByRole("alert")).toContainText(
      "Could not save the change."
    );
    await s.capture("save-failed");
    await resize(s.app, page, [1000, 700]);
    await s.capture("narrow");
    await resize(s.app, page, [1440, 900]);
    allow();
    await activate(save(page));
    await expect(side(page)).toBeHidden();
    await expect(
      page.getByRole("heading", { name: "Knight walk, north-west only" })
    ).toBeVisible();
    await expect(button(page, "Open the newer clip")).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Approve north-west walk" })
    ).toBeVisible();
    await s.capture("in-review");

    const after = files(project);
    expect(after).toMatchObject(before);
    const [match, ...more] = readdirSync(matches);
    expect(more).toStrictEqual([]);
    const folder = resolve(matches, match ?? "");
    const pictures = readdirSync(folder).filter((name) =>
      name.endsWith(".png")
    );
    expect(pictures).toHaveLength(4);
    for (const picture of pictures) {
      expect(colors(resolve(folder, picture))).not.toContain(teal);
    }
    expect(existsSync(resolve(s.root, "codex-home/count"))).toBe(false);
    s.note(
      "The match wrote one new candidate of four blue pictures. Every file that was there kept its bytes and Codex got no request."
    );
  } finally {
    await s.close();
  }
});
