import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { createPalette } from "../../../../apps/desktop/tests/art-direction-helpers";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  continueToEdit,
  generateClip,
  hashFolder,
  openKnight,
  openProject,
  restart,
  settled,
  sheet,
} from "./clip-editing.steps";
import {
  activeTool,
  approve,
  editor,
  inspector,
  library,
  selectTool,
  tile,
} from "./mvp-journey-helpers";
import { approvedRevision, approveFirstSliceWalk } from "./sprite-sheet.steps";

const art = resolve(import.meta.dirname, "character-art");

const cardFile = z.strictObject({
  schemaVersion: z.literal(1),
  assetId: z.uuid(),
  links: z.array(
    z.strictObject({
      assetId: z.uuid(),
      kind: z.enum(["view", "pose", "portrait", "equipment"]),
      note: z.string().optional(),
    })
  ),
});

type Approved = Awaited<ReturnType<typeof approve>>;

async function createProject(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await activate(
    page.getByRole("button", { name: "Create project", exact: true })
  );
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(
    page.getByRole("tab", { name: "Library", exact: true })
  ).toBeVisible();
}

/** Paper's palette for this project. */
const ember = {
  name: "Ember 16",
  colors: [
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
  ],
};

async function lockToPalette({ page }: Session, palette: string) {
  await selectTool(page, "Palette");
  await inspector(page)
    .getByRole("combobox", { name: "Palette" })
    .selectOption({ label: `${palette} · 16 colors` });
  await inspector(page).getByRole("switch", { name: "Palette Lock" }).click();
  await inspector(page).getByRole("button", { name: "Apply lock" }).click();
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(palette);
}

/** Import PNG, then approval in the editor. A palette is applied before it. */
async function importApproved(
  s: Session,
  path: string,
  name: string,
  palette?: string
) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await s.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await expect(
    page.getByRole("img", { name: "Selected PNG preview" })
  ).toBeVisible();
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
  if (palette !== undefined) {
    await lockToPalette(s, palette);
  }
  const approved = await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u }),
    name
  );
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
  );
  return approved;
}

function characterCard(s: Session) {
  const surface = s.page.getByRole("region", { name: "Character Card" });
  const sections = surface.getByRole("navigation", {
    name: "Character sections",
  });
  return {
    surface,
    stage: surface.getByRole("region", { name: "Character stage" }),
    selected: surface.getByRole("complementary", { name: "Selected Asset" }),
    linked: surface.getByRole("toolbar", { name: "Linked Assets" }),
    section: sections.getByRole("button"),
    open: async (name: string) => {
      await activate(
        sections.getByRole("button", { name: new RegExp(`^${name}`, "u") })
      );
    },
  };
}

async function openCard(s: Session, name: string) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: /^All assets \d+$/u }).click();
  // The shelf holds the newest Assets in one row; the rest open from it.
  const all = page.getByRole("button", { name: /^All \d+/u });
  const wanted = tile(page, name);
  await expect(wanted.or(all).first()).toBeVisible();
  if (!(await wanted.isVisible())) {
    await activate(all);
  }
  // A press on the selected tile would close its details again.
  if ((await wanted.getAttribute("aria-pressed")) !== "true") {
    await wanted.press("Space");
  }
  // Small windows have no details column; the Asset's page has the same button.
  if (await page.evaluate(() => innerWidth <= 1150)) {
    await wanted.press("Enter");
  }
  await activate(
    page
      .getByRole("button", { name: "Character card", exact: true })
      .filter({ visible: true })
  );
  const card = characterCard(s);
  await expect(
    card.surface.getByRole("heading", { name, level: 1 })
  ).toBeVisible();
  return card;
}

async function link(s: Session, name: string, kind: string, note?: string) {
  const { surface } = characterCard(s);
  await activate(
    surface.getByRole("button", { name: "Link an Asset", exact: true }).last()
  );
  const dialog = s.page.getByRole("dialog", { name: "Link an Asset" });
  await dialog
    .getByRole("searchbox", { name: "Search approved Assets" })
    .fill(name);
  await dialog
    .getByRole("list", { name: "Approved Assets" })
    .getByRole("button", { name: new RegExp(`^${name}`, "u") })
    .first()
    .click();
  await dialog.getByRole("button", { name: kind, exact: true }).click();
  if (note !== undefined) {
    await dialog.getByRole("textbox", { name: /\(optional\)$/u }).fill(note);
  }
  await settled(s);
  await s.capture(`link-${kind.toLowerCase()}`);
  await activate(dialog.getByRole("button", { name: /^Link to /u }));
  await expect(dialog).toBeHidden({ timeout: 20_000 });
}

/** A generated sheet: four 64 × 64 poses, one px down so none touches an edge. */
function poseSheet(s: Session, name: string, poses: readonly string[]) {
  const sheetPng = new PNG({ width: 128, height: 128 });
  for (const [index, pose] of poses.entries()) {
    const source = PNG.sync.read(readFileSync(resolve(art, `${pose}.png`)));
    PNG.bitblt(
      source,
      sheetPng,
      0,
      0,
      64,
      63,
      (index % 2) * 64,
      Math.floor(index / 2) * 64 + 1
    );
  }
  const path = resolve(s.root, `${name}.png`);
  writeFileSync(path, PNG.sync.write(sheetPng));
  return path;
}

/** The knight's other views, as Paper draws them. His own picture is south-east. */
const views = [
  "North",
  "North-east",
  "East",
  "South",
  "South-west",
  "West",
  "North-west",
] as const;
const viewName = (view: string) => `Knight ${view.toLowerCase()}`;

test("the knight's pose, view, portrait, walk and equipment open from one Character Card", async () => {
  test.setTimeout(300_000);
  let s = await launchApp({ codex: "fake", fakeImage: sheet });
  try {
    await resize(s.app, s.page, [1440, 900]);
    s.page.setDefaultTimeout(10_000);
    await createProject(s);
    await s.page
      .getByRole("tab", { name: "Art Direction", exact: true })
      .click();
    await createPalette(s.page, ember.name, ember.colors);
    const files = {
      Knight: resolve(art, "knight.png"),
      Thrust: resolve(art, "thrust.png"),
      Portrait: resolve(art, "portrait.png"),
      Sword: resolve(art, "sword.png"),
      Shield: resolve(art, "shield.png"),
      Goblin: resolve(art, "goblin.png"),
      ...Object.fromEntries(
        views.map((view) => [
          viewName(view),
          resolve(art, `${view.toLowerCase()}.png`),
        ])
      ),
    };
    const assets = new Map<string, Approved>();
    for (const [name, path] of Object.entries(files)) {
      const palette = name === "Sword" ? ember.name : undefined;
      // oxlint-disable-next-line eslint/no-await-in-loop -- The app imports one PNG at a time.
      assets.set(name, await importApproved(s, path, name, palette));
    }
    const knight = assets.get("Knight");
    if (knight === undefined) {
      throw new Error("The knight was not approved");
    }
    const east = assets.get(viewName("East"));
    const review = await generateClip(s, {
      request: 1,
      frames: 6,
      png: poseSheet(s, "walk", ["walk-1", "walk-3", "walk-4", "walk-6"]),
      reference: east?.revisionId,
    });
    const walkEditor = await continueToEdit(s, review);
    for (const frame of [1, 2, 3, 4, 5, 6]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One frame is selected at a time.
      await walkEditor.select(frame);
      // oxlint-disable-next-line eslint/no-await-in-loop -- See above.
      await walkEditor.setDuration(frame, 100);
    }
    await approveFirst(s, "Walk");
    const standing = await generateClip(s, {
      request: 2,
      preset: "Idle",
      frames: 4,
      png: poseSheet(s, "idle", ["east", "east", "east", "east"]),
      reference: east?.revisionId,
    });
    await continueToEdit(s, standing);
    await approveFirst(s, "Idle");
    // Nothing on the card may change an Asset or a clip.
    const untouched = () => ({
      assets: hashFolder(resolve(s.projectFolder, "assets")),
      clips: hashFolder(resolve(s.projectFolder, "clips")),
    });
    const before = untouched();
    const characters = resolve(s.projectFolder, "characters");
    const savedCard = () =>
      cardFile.parse(
        JSON.parse(
          readFileSync(resolve(characters, `${knight.assetId}.json`), "utf-8")
        )
      );

    let goblin = await openCard(s, "Goblin");
    await expect(goblin.section).toHaveText([
      "Overview 1",
      "Views 0 of 4",
      "Animations 0",
      "Portraits 0",
      "Equipment 0",
    ]);
    await expect(goblin.stage).toContainText("Goblin, one approved image");
    await settled(s);
    await s.capture("goblin-new-subject");
    expect(existsSync(characters), "looking writes nothing").toBe(false);
    await s.page.keyboard.press("Escape");
    await expect(goblin.surface).toBeHidden();
    await expect(tile(s.page, "Goblin")).toBeFocused();

    const linked = [
      ["Portrait", "Portrait", "For the dialogue box"],
      ["Thrust", "Pose", undefined],
      ["Sword", "Equipment", "Right hand"],
      ["Shield", "Equipment", "Left arm"],
      ...views.map((view) => [viewName(view), "View", view] as const),
    ] as const;
    let card = await openCard(s, "Knight");
    await expect(card.section.first()).toHaveText("Overview 1");
    for (const [name, kind, note] of linked) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The dialog links one Asset.
      await link(s, name, kind, note);
    }
    const sections = [
      "Overview 6",
      "Views 8",
      "Animations 2",
      "Portraits 1",
      "Equipment 2",
    ];
    await expect(card.section).toHaveText(sections);
    const links = linked.map(([name, kind, note]) => ({
      assetId: assets.get(name)?.assetId,
      kind: kind.toLowerCase(),
      ...(note === undefined ? {} : { note }),
    }));
    expect(savedCard()).toEqual({
      schemaVersion: 1,
      assetId: knight.assetId,
      links,
    });
    expect(untouched()).toEqual(before);
    s.note(
      `characters/${knight.assetId}.json lists eleven links by Asset ID. Every file in assets/ and clips/ kept its bytes.`
    );

    s = await restart(s);
    card = await openCard(s, "Knight");
    await expect(card.section).toHaveText(sections);
    await settled(s);
    // Paper draws the walk on its third frame.
    const next = card.stage.getByRole("button", { name: "Next frame" });
    await expect(async () => {
      await next.click();
      await expect(card.stage).toContainText("3 / 6", { timeout: 100 });
    }).toPass();
    await s.capture("knight-overview");

    await card.surface
      .getByRole("button", { name: /^Show Knight west/u })
      .click();
    await expect(card.stage).toContainText("Knight west");
    await s.capture("view-on-stage");
    await card.surface.getByRole("button", { name: /^Show Walk/u }).click();
    await expect(card.stage).toContainText("Walk, east");

    await card.linked.getByRole("button", { name: /^Inspect Sword/u }).click();
    await expect(
      card.surface
        .getByRole("toolbar", { name: "Linked to Knight" })
        .getByRole("button", { name: /^Sword/u })
    ).toBeFocused();
    const facts = [
      ["Sword", "28 × 11", "Right hand"],
      ["Shield", "22 × 24", "Left arm"],
      ["Portrait", "31 × 40", "For the dialogue box"],
      ["Thrust", "64 × 64", "Imported PNG"],
    ];
    for (const [name = "", size = "", note = ""] of facts) {
      // oxlint-disable eslint/no-await-in-loop -- One Asset is inspected at a time.
      await card.surface
        .getByRole("toolbar", { name: "Linked to Knight" })
        .getByRole("button", { name: new RegExp(`^${name}`, "u") })
        .click();
      await expect(card.selected).toContainText(size);
      await expect(card.selected).toContainText(note);
      await expect(card.selected).toContainText("Approved");
      const id = assets.get(name)?.assetId ?? "";
      await expect(card.selected).toContainText(
        `A-${id.slice(0, 4).toUpperCase()}/R1`
      );
      await settled(s);
      await s.capture(`inspect-${name.toLowerCase().replaceAll(/\W+/gu, "-")}`);
      // oxlint-enable eslint/no-await-in-loop
    }

    await card.surface
      .getByRole("toolbar", { name: "Linked to Knight" })
      .getByRole("button", { name: /^Sword/u })
      .click();
    await activate(card.selected.getByRole("button", { name: "Open Sword" }));
    await expect(
      s.page.getByRole("heading", { name: "Sword" }).first()
    ).toBeVisible();
    await expect(card.surface).toBeHidden();
    await s.capture("sword-own-page");
    await s.page.keyboard.press("Escape");
    await expect(card.surface).toBeVisible();

    await card.open("Animations");
    await expect(card.stage).toContainText("Walk");
    await settled(s);
    await s.capture("animations");
    await activate(
      card.surface.getByRole("button", { name: /^Edit clip Walk/u })
    );
    const clip = s.page.getByRole("region", { name: /^Clip editor, /u });
    await expect(clip).toBeVisible();
    await s.capture("walk-from-the-card");
    await activate(clip.getByRole("button", { name: /Library/u }).first());
    await expect(card.surface).toBeVisible();

    await activate(
      card.surface.getByRole("button", { name: /^Sprite sheet of Walk/u })
    );
    const walkSheet = s.page.getByRole("region", {
      name: "Sprite sheet",
      exact: true,
    });
    await expect(
      walkSheet.getByRole("navigation", { name: "Clip location" })
    ).toContainText("Walk");
    await settled(s);
    await s.capture("sheet-from-the-card");
    await activate(walkSheet.getByRole("button", { name: "‹ Library" }));
    await expect(card.surface).toBeVisible();

    await activate(
      card.surface.getByRole("button", { name: "Deliver to Godot…" })
    );
    const delivery = s.page.getByRole("navigation", {
      name: "Delivery location",
    });
    await expect(delivery).toContainText("Walk");
    await settled(s);
    await s.capture("godot-from-the-card");
    await activate(
      delivery.getByRole("button", { name: "Library", exact: true })
    );
    await expect(card.surface).toBeVisible();

    await card.open("Equipment");
    await settled(s);
    await s.capture("equipment");
    await card.surface
      .getByRole("toolbar", { name: "Equipment of Knight" })
      .getByRole("button", { name: /^Shield/u })
      .click();
    const linkOption = async (name: string) => {
      await activate(
        card.selected.getByRole("button", { name: "Link options for Shield" })
      );
      await activate(s.page.getByRole("menuitem", { name, exact: true }));
    };
    await linkOption("Edit link");
    const edit = s.page.getByRole("dialog", { name: "Edit link to Shield" });
    await edit
      .getByRole("textbox", { name: "Held in (optional)" })
      .fill("Left hand");
    await activate(edit.getByRole("button", { name: "Save link" }));
    await expect(edit).toBeHidden();
    await expect(card.selected).toContainText("Left hand");
    expect(savedCard().links).toEqual(
      links.map((saved) =>
        "note" in saved && saved.note === "Left arm"
          ? { ...saved, note: "Left hand" }
          : saved
      )
    );
    await settled(s);
    await s.capture("shield-note-edited");
    await linkOption("Unlink");
    await expect(card.section.last()).toHaveText("Equipment 1");
    expect(savedCard().links).toEqual(
      links.filter((saved) => !("note" in saved && saved.note === "Left arm"))
    );
    expect(untouched()).toEqual(before);
    s.note("Unlinking the shield removed one link; the shield Asset stayed.");
    await s.page.keyboard.press("Escape");
    await expect(tile(s.page, "Shield")).toBeVisible();

    for (const size of [
      [1024, 700],
      [760, 550],
    ] as const) {
      // oxlint-disable eslint/no-await-in-loop -- One window has one size.
      await resize(s.app, s.page, size);
      card = await openCard(s, "Knight");
      await settled(s);
      await s.capture(`knight-overview-${size[0]}`);
      expect(
        await card.surface.evaluate(
          (element) => element.scrollWidth - element.clientWidth
        ),
        "nothing scrolls sideways"
      ).toBe(0);
      await s.page.keyboard.press("Escape");
      // oxlint-enable eslint/no-await-in-loop
    }
    goblin = await openCard(s, "Goblin");
    await expect(goblin.section.first()).toHaveText("Overview 1");
    await s.page.keyboard.press("Escape");

    await resize(s.app, s.page, [1440, 900]);
    card = await openCard(s, "Knight");
    await activate(card.surface.getByRole("button", { name: "New animation" }));
    await expect(
      s.page
        .getByRole("group", { name: "Generation type" })
        .getByRole("button", { name: "Animation", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      s.page.getByRole("combobox", { name: "Choose Reference" })
    ).toHaveValue(knight.revisionId);
    await settled(s);
    await s.capture("new-animation-from-the-card");
    await activate(library(s.page));
    await expect(card.surface).toBeVisible();

    await generateClip(s, { request: 3, reference: knight.revisionId });
    await activate(library(s.page));
    const needsYou = card.surface.getByRole("region", { name: "Needs you" });
    await expect(needsYou).toContainText("waits for approval");
    await settled(s);
    await s.capture("needs-you");
    await activate(needsYou.getByRole("button", { name: /^Review /u }));
    await expect(
      s.page.getByRole("region", {
        name: "Clip candidate review",
        exact: true,
      })
    ).toBeVisible();
    await settled(s);
    await s.capture("review-from-the-card");
    await activate(library(s.page));
    await expect(card.surface).toBeVisible();
    await expect(needsYou).toContainText("waits for approval");
    s.note(
      "The third clip waited for approval on the card, opened in review and left the card where it was."
    );
  } finally {
    await s.close();
  }
});

test("the first-slice walk opens on the card and the last unlink returns focus", async () => {
  test.setTimeout(120_000);
  let s = await openKnight();
  try {
    await approveFirstSliceWalk(s);
    const { state } = approvedRevision(s.projectFolder, 1);
    expect(
      state.frames
        .filter(({ hidden }) => !hidden)
        .map(({ id, durationMs }) => [id, durationMs])
    ).toEqual([
      [1, 160],
      [4, 80],
      [2, 80],
    ]);
    expect(state.frames.find(({ id }) => id === 2)?.placement.pivot.x).toBe(30);
    await importApproved(s, resolve(art, "sword.png"), "Sword");
    s = await restart(s);
    const card = await openCard(s, "Knight");
    await card.open("Animations");
    const walk = card.surface.getByRole("button", { name: /^Show Walk/u });
    await expect(walk).toContainText("3 frames · 320 ms");
    await expect(walk.locator("canvas")).toBeVisible();
    await expect(card.stage).toContainText("Walk");
    await s.capture("first-slice-walk-on-the-card");

    await card.open("Overview");
    await link(s, "Sword", "Equipment");
    await activate(
      card.linked.getByRole("button", { name: /^Inspect Sword/u })
    );
    await activate(
      card.selected.getByRole("button", { name: "Link options for Sword" })
    );
    await activate(
      s.page.getByRole("menuitem", { name: "Unlink", exact: true })
    );
    await expect(card.section.first()).toBeFocused();
    await expect(card.section.last()).toHaveText("Equipment 0");
  } finally {
    await s.close();
  }
});

test("a damaged card keeps its file and takes no links", async () => {
  let s = await launchApp({ codex: "fake", fakeImage: sheet });
  try {
    await resize(s.app, s.page, [1440, 900]);
    s.page.setDefaultTimeout(10_000);
    await createProject(s);
    const knight = await importApproved(
      s,
      resolve(art, "knight.png"),
      "Knight"
    );
    await importApproved(s, resolve(art, "sword.png"), "Sword");
    await openCard(s, "Knight");
    await link(s, "Sword", "Equipment", "Right hand");
    const [file = ""] = readdirSync(resolve(s.projectFolder, "characters"));
    expect(file).toBe(`${knight.assetId}.json`);
    const path = resolve(s.projectFolder, "characters", file);
    const healthy = resolve(s.root, "healthy.json");
    copyFileSync(path, healthy);
    writeFileSync(path, "{ broken");

    s = await restart(s);
    let card = await openCard(s, "Knight");
    await expect(card.surface.getByRole("alert")).toContainText(
      "The saved character card can’t be read"
    );
    await expect(
      card.surface.getByRole("button", { name: "Link an Asset" }).last()
    ).toBeDisabled();
    await s.capture("damaged-card");
    expect(readFileSync(path, "utf-8")).toBe("{ broken");

    copyFileSync(healthy, path);
    s = await restart(s);
    card = await openCard(s, "Knight");
    await expect(
      card.linked.getByRole("button", { name: /^Inspect Sword/u })
    ).toBeVisible();
    s.note("The damaged file kept its bytes; the restored file came back.");
  } finally {
    await s.close();
  }
});

test("a full character card still lets the user unlink and replace one Asset offline", async () => {
  const s = await launchApp({ codex: "offline" });
  try {
    const fixture = resolve(
      import.meta.dirname,
      "../../../../crates/core/tests/fixtures/approved-knight"
    );
    const entry = resolve(fixture, "assets/knight");
    const original = z
      .looseObject({ assetId: z.string() })
      .parse(
        JSON.parse(
          readFileSync(resolve(entry, "revision.generation.json"), "utf-8")
        )
      );
    copyFileSync(
      resolve(fixture, "gameartcraft.json"),
      resolve(s.projectFolder, "gameartcraft.json")
    );
    const links = [];
    for (let i = 0; i <= 65; i += 1) {
      const stem = `assets/pose-${i}`;
      const folder = resolve(s.projectFolder, stem);
      mkdirSync(folder, { recursive: true });
      const imagePath = `${stem}/revision.png`;
      copyFileSync(
        resolve(entry, "revision.png"),
        resolve(folder, "revision.png")
      );
      const assetId = i === 0 ? original.assetId : randomUUID();
      const assetName =
        i === 0 ? "A Knight" : `Pose ${String(i).padStart(2, "0")}`;
      const item = {
        ...original,
        sourceId: randomUUID(),
        resultId: randomUUID(),
        revisionId: randomUUID(),
        assetId,
        assetName,
        sourcePath: imagePath,
        imagePath,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 65 - i)).toISOString(),
      };
      writeFileSync(
        resolve(folder, "revision.generation.json"),
        JSON.stringify(item)
      );
      if (i > 0 && i <= 64) {
        links.push({ assetId, kind: "pose" });
      }
    }
    const cards = resolve(s.projectFolder, "characters");
    mkdirSync(cards);
    const path = resolve(cards, `${original.assetId}.json`);
    writeFileSync(
      path,
      JSON.stringify({ schemaVersion: 1, assetId: original.assetId, links })
    );
    const before = hashFolder(resolve(s.projectFolder, "assets"));
    await resize(s.app, s.page, [1440, 900]);
    await openProject(s);
    const card = await openCard(s, "A Knight");
    await expect(card.linked.getByRole("button")).toHaveCount(64);
    await s.capture("full-card");
    await activate(
      card.surface
        .getByRole("button", { name: "Link an Asset", exact: true })
        .last()
    );
    const dialog = s.page.getByRole("dialog", { name: "Link an Asset" });
    await expect(dialog.getByRole("alert")).toContainText("64 linked Assets");
    await s.capture("full-link-limit");
    await activate(dialog.getByRole("button", { name: "Back to card" }));
    await card.linked
      .getByRole("button", { name: /^Inspect Pose 64/u })
      .click();
    await activate(
      card.selected.getByRole("button", { name: "Link options for Pose 64" })
    );
    await activate(
      s.page.getByRole("menuitem", { name: "Unlink", exact: true })
    );
    await expect
      .poll(
        () =>
          cardFile.parse(JSON.parse(readFileSync(path, "utf-8"))).links.length
      )
      .toBe(63);
    await card.open("Overview");
    await activate(
      card.surface
        .getByRole("button", { name: "Link an Asset", exact: true })
        .last()
    );
    const choices = dialog
      .getByRole("list", { name: "Approved Assets" })
      .getByRole("button");
    await expect(choices.nth(1)).toHaveAccessibleName(/^Pose 65/u);
    await choices.nth(1).click();
    await dialog.getByRole("button", { name: "Pose", exact: true }).click();
    await activate(dialog.getByRole("button", { name: /^Link to /u }));
    await expect(dialog).toBeHidden();
    await expect(
      card.linked.getByRole("button", { name: /^Inspect Pose 65/u })
    ).toBeVisible();
    expect(hashFolder(resolve(s.projectFolder, "assets"))).toEqual(before);
    await s.capture("full-link-replaced");
  } finally {
    await s.close();
  }
});
