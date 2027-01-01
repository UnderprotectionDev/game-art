import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";
import { createReferenceSet } from "./reference-sets.steps";
import { button } from "./ui-kit.steps";

const art = (name: string) =>
  resolve(
    import.meta.dirname,
    "../../../../apps/desktop/src/renderer/features/_states/images/vfx",
    `${name}.png`
  );
const spell = "A protective forest ward. Gold sparks rise through it.";

async function createProject(s: Session) {
  await resize(s.app, s.page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await button(s.page, "Create project").click();
  await s.page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(s.page, "Choose folder"));
  await activate(button(s.page, "Create project"));
}

async function addFromDisk(s: Session, name: string, count: number) {
  await s.pickPath(art(name));
  await activate(
    s.page.getByRole("button", { name: "Add image", exact: true }).first()
  );
  await activate(
    s.page.getByRole("dialog").getByRole("button", { name: "PNG from disk…" })
  );
  await activate(button(s.page, "Import and add"));
  await expect(
    s.page
      .getByRole("list", { name: "Images in Spell parts" })
      .getByRole("listitem")
  ).toHaveCount(count);
}

const count = (s: Session) => resolve(s.root, "codex-home/count");
const savedSet = (s: Session): unknown => {
  const folder = resolve(s.projectFolder, "reference-sets");
  const [file = ""] = readdirSync(folder);
  return JSON.parse(readFileSync(resolve(folder, file), "utf-8"));
};

test("describes an effect, adds saved parts and starts one request", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await createProject(s);
    await createReferenceSet(s, "Spell parts");
    await addFromDisk(s, "part_glow", 1);
    await addFromDisk(s, "part_ring", 2);

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await button(page, "Effect").click();
    await page.getByRole("textbox", { name: "Describe it" }).fill(spell);
    await activate(button(page, "Cast"));
    await expect(
      page.getByRole("heading", { name: "Only your words go to Codex" })
    ).toBeVisible();
    await s.capture("text-only");

    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Describe it" })
    ).toHaveValue(spell);
    await expect(button(page, "Cast")).toHaveAttribute("aria-pressed", "true");
    s.note("The draft is still there after a visit to Jobs.");

    await activate(button(page, "Image"));
    await activate(button(page, "Effect"));
    await expect(
      page.getByRole("textbox", { name: "Describe it" })
    ).toHaveValue(spell);
    await expect(button(page, "Cast")).toHaveAttribute("aria-pressed", "true");
    s.note("The draft is still there after a switch to Image.");

    const shelf = page.getByRole("region", { name: "Reference Set" });
    await activate(shelf.getByRole("button", { name: /^Add /u }).first());
    await expect(button(page, "From reference")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await activate(shelf.getByRole("button", { name: /^Add /u }).first());
    const stage = page.getByRole("region", { name: "Parts for Codex" });
    await expect(
      stage.getByRole("button", { name: /^(?:Glow|Ring): role of/u })
    ).toHaveCount(2);

    await stage.getByRole("button", { name: /^Ring: role of/u }).press("Enter");
    await page.getByRole("menuitemradio", { name: "Smoke" }).press("Enter");
    await expect
      .poll(() => savedSet(s))
      .toMatchObject({ set: { items: [{}, { part: "smoke" }] } });
    await s.capture("from-reference");
    s.note("reference-sets/ holds the role chosen on the stage.");

    await activate(button(page, "What’s sent"));
    const sent = page.getByRole("dialog", { name: "What’s sent" });
    await expect(
      sent.getByRole("img", { name: "The joined parts" })
    ).toBeVisible();
    await expect(sent).toContainText(
      "Left: the glow. Keep its shape and colour."
    );
    await expect(sent).toContainText(
      "Right: smoke. Keep its shape and colour."
    );
    await expect(sent).toContainText(spell);
    await s.capture("whats-sent");
    await activate(sent.getByRole("button", { name: "Close" }));

    await resize(s.app, page, [760, 550]);
    await s.capture("smallest-window");
    await resize(s.app, page, [1440, 900]);

    await activate(
      page
        .getByRole("group", { name: "Candidates" })
        .getByRole("button", { name: "1", exact: true })
    );
    await activate(button(page, "Generate 1 candidate"));
    await expect(
      page.getByRole("tab", { name: "Jobs", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect
      .poll(() => existsSync(count(s)) && readFileSync(count(s), "utf-8"), {
        timeout: 30_000,
      })
      .toBe("1");
    await s.capture("started");
    s.note("One request reached the fake Codex and Jobs opened.");
  } finally {
    await s.close();
  }
});

test("an effect with no frames to cut is asked for again from the same words", async () => {
  // The fake draws one sprite, not a row of frames.
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await createProject(s);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await button(page, "Effect").click();
    await page.getByRole("textbox", { name: "Describe it" }).fill(spell);
    await activate(button(page, "Cast"));
    await activate(button(page, "Generate 3 candidates"));
    const review = page.getByRole("region", { name: "Effect review" });
    await expect(review.getByText("0 of 3 ready")).toBeVisible({
      timeout: 30_000,
    });
    await expect(review.getByText(/^No Candidate here plays\./u)).toBeVisible();
    await expect(review.getByRole("button", { name: /^Approve/u })).toHaveCount(
      0
    );
    await s.capture("no-candidate-plays");

    await activate(button(page, "Draw again…"));
    await expect(
      page.getByRole("textbox", { name: "Describe it" })
    ).toHaveValue(spell);
    await expect(button(page, "Cast")).toHaveAttribute("aria-pressed", "true");
    expect(readFileSync(count(s), "utf-8")).toBe("3");
    await s.capture("same-words-again");
    s.note("Draw again filled the form and sent nothing.");
  } finally {
    await s.close();
  }
});
