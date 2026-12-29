import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import {
  approveFirst,
  continueToEdit,
  generateClip,
  hashFolder,
  restart,
  settled,
  sheet,
} from "./clip-editing.steps";
import { approve, editor, library, tile } from "./mvp-journey-helpers";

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
  await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(
    page.getByRole("tab", { name: "Library", exact: true })
  ).toBeVisible();
}

/** Import PNG, then approval in the editor, with no edit in between. */
async function importApproved(s: Session, path: string, name: string) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await s.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await expect(
    page.getByRole("img", { name: "Selected PNG preview" })
  ).toBeVisible();
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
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
  await expect(dialog).toBeHidden();
}

/** The knight seen from the other side. */
function mirrored(source: string, path: string) {
  const from = PNG.sync.read(readFileSync(source));
  const to = new PNG({ width: from.width, height: from.height });
  for (let y = 0; y < from.height; y += 1) {
    for (let x = 0; x < from.width; x += 1) {
      const at = (y * from.width + x) * 4;
      const target = (y * from.width + from.width - 1 - x) * 4;
      from.data.copy(to.data, target, at, at + 4);
    }
  }
  writeFileSync(path, PNG.sync.write(to));
  return path;
}

test("the knight's pose, view, portrait, walk and equipment open from one Character Card", async () => {
  test.setTimeout(300_000);
  let s = await launchApp({ codex: "fake", fakeImage: sheet });
  try {
    await resize(s.app, s.page, [1440, 900]);
    s.page.setDefaultTimeout(10_000);
    await createProject(s);
    const files = {
      Knight: resolve(art, "knight.png"),
      Thrust: resolve(art, "thrust.png"),
      "Knight left": mirrored(
        resolve(art, "knight.png"),
        resolve(s.root, "knight-left.png")
      ),
      Portrait: resolve(art, "portrait.png"),
      Sword: resolve(art, "sword.png"),
      Shield: resolve(art, "shield.png"),
      Goblin: resolve(art, "goblin.png"),
    };
    const assets = new Map<string, Approved>();
    for (const [name, path] of Object.entries(files)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The app imports one PNG at a time.
      assets.set(name, await importApproved(s, path, name));
    }
    const knight = assets.get("Knight");
    if (knight === undefined) {
      throw new Error("The knight was not approved");
    }
    const review = await generateClip(s, {
      request: 1,
      reference: knight.revisionId,
    });
    await continueToEdit(s, review);
    await approveFirst(s, "Walk");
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
      "Views 1",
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

    let card = await openCard(s, "Knight");
    await expect(card.stage).toContainText("Walk");
    await link(s, "Portrait", "Portrait", "Dialogue box");
    await link(s, "Thrust", "Pose", "Sword raised");
    await link(s, "Sword", "Equipment", "Right hand");
    await link(s, "Shield", "Equipment", "Left hand");
    await link(s, "Knight left", "View", "From the left");
    const sections = [
      "Overview 7",
      "Views 2",
      "Animations 1",
      "Portraits 1",
      "Equipment 2",
    ];
    await expect(card.section).toHaveText(sections);
    const links = [
      ["Portrait", "portrait", "Dialogue box"],
      ["Thrust", "pose", "Sword raised"],
      ["Sword", "equipment", "Right hand"],
      ["Shield", "equipment", "Left hand"],
      ["Knight left", "view", "From the left"],
    ].map(([name = "", kind, note]) => ({
      assetId: assets.get(name)?.assetId,
      kind,
      note,
    }));
    expect(savedCard()).toEqual({
      schemaVersion: 1,
      assetId: knight.assetId,
      links,
    });
    expect(untouched()).toEqual(before);
    s.note(
      `characters/${knight.assetId}.json lists five links by Asset ID. Every file in assets/ and clips/ kept its bytes.`
    );

    s = await restart(s);
    card = await openCard(s, "Knight");
    await expect(card.section).toHaveText(sections);
    await settled(s);
    await s.capture("knight-overview");

    await card.surface
      .getByRole("button", { name: /^Show Knight left/u })
      .click();
    await expect(card.stage).toContainText("Knight left");
    await s.capture("view-on-stage");
    await card.surface.getByRole("button", { name: /^Show Walk/u }).click();
    await expect(card.stage).toContainText("Walk");

    await card.linked.getByRole("button", { name: /^Inspect Sword/u }).click();
    await expect(
      card.surface
        .getByRole("toolbar", { name: "Linked to Knight" })
        .getByRole("button", { name: /^Sword/u })
    ).toBeFocused();
    const facts = [
      ["Sword", "28 × 11", "Right hand"],
      ["Shield", "22 × 24", "Left hand"],
      ["Portrait", "31 × 40", "Dialogue box"],
      ["Thrust", "64 × 64", "Sword raised"],
      ["Knight left", "64 × 64", "From the left"],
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
      card.surface.getByRole("button", { name: "Export to Godot" })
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
    await activate(card.selected.getByRole("button", { name: "Edit link" }));
    const edit = s.page.getByRole("dialog", { name: "Edit link to Shield" });
    await edit
      .getByRole("textbox", { name: "Held in (optional)" })
      .fill("Left arm");
    await activate(edit.getByRole("button", { name: "Save link" }));
    await expect(edit).toBeHidden();
    await expect(card.selected).toContainText("Left arm");
    expect(savedCard().links).toEqual(
      links.map((saved) =>
        saved.note === "Left hand" ? { ...saved, note: "Left arm" } : saved
      )
    );
    await activate(
      card.selected.getByRole("button", { name: "Unlink Shield" })
    );
    await expect(card.section.last()).toHaveText("Equipment 1");
    expect(savedCard().links).toEqual(
      links.filter(({ note }) => note !== "Left hand")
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
        .getByRole("group", { name: "Start from" })
        .getByRole("button", { name: "Motion", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      s.page.getByRole("combobox", { name: "Choose Reference" })
    ).toHaveValue(knight.revisionId);
    await settled(s);
    await s.capture("new-animation-from-the-card");
    await activate(library(s.page));
    await expect(card.surface).toBeVisible();

    await generateClip(s, { request: 2, reference: knight.revisionId });
    // The project lists clips without approval as they were when it opened.
    s = await restart(s);
    card = await openCard(s, "Knight");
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
      "The second walk waited for approval on the card, opened in review and left the card where it was."
    );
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
