import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import {
  inSequence,
  reviewedResultId,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);

/** Clicks the same four Candidates took before issue 140, typing excluded. */
const BASELINE_CLICKS = 16;

async function generate(
  s: Session,
  { prompt, art, images }: { prompt: string; art: string; images: string[] }
) {
  const { page } = s;
  for (const [index, image] of images.entries()) {
    s.plan(index + 1, "ok", resolve(fixtures, image));
  }
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Keepers");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await (art === "HD"
    ? page.getByRole("button", { name: "HD", exact: true }).click()
    : page
        .getByRole("group", { name: "Target Size" })
        .getByRole("button", { name: art, exact: true })
        .click());
  await page.getByLabel("Candidate count (1–4)").fill(images.length.toString());
  await activate(
    page.getByRole("button", { name: `Generate ${images.length} candidates` })
  );
  await expect(
    page.getByRole("tab", { name: "Jobs", exact: true })
  ).toHaveAttribute("aria-description", `${images.length} to review`, {
    timeout: 20_000,
  });
  await activate(
    page.getByRole("button", { name: "Review candidates", exact: true })
  );
}

const keep = (page: Page) => page.getByRole("button", { name: /^Keep C-/u });
const panel = (page: Page) =>
  page.getByRole("dialog", { name: "Approve new Asset" });
const nameField = (page: Page) => panel(page).getByLabel("Asset name");
const nextButton = (page: Page) =>
  panel(page).getByRole("button", { name: "Next Candidate", exact: true });

/** The panel starts on its name: focused, prefilled and fully selected. */
async function expectReadyName(page: Page, name: string) {
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveValue(name);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(name);
}

const recordSchema = z.object({
  assetId: z.string(),
  assetName: z.string(),
  lineage: z.array(z.string()),
});

function approvedRecords(folder: string) {
  const assets = resolve(folder, "assets");
  return readdirSync(assets)
    .filter((entry) => entry.startsWith("revision-"))
    .map((entry) =>
      recordSchema.parse(
        JSON.parse(
          readFileSync(
            resolve(assets, entry, "result.generation.json"),
            "utf-8"
          )
        )
      )
    )
    .toSorted((a, b) => a.assetName.localeCompare(b.assetName));
}

async function countPointerClicks(page: Page) {
  await page.evaluate(() => {
    Reflect.set(globalThis, "gacClicks", 0);
    document.addEventListener(
      "click",
      (event) => {
        if (event.isTrusted && event.detail > 0) {
          const clicks: unknown = Reflect.get(globalThis, "gacClicks");
          Reflect.set(globalThis, "gacClicks", Number(clicks) + 1);
        }
      },
      true
    );
  });
  return async () =>
    await page.evaluate(() => Number(Reflect.get(globalThis, "gacClicks")));
}

test("approves, names and tags the four Candidates of one job with few clicks", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await generate(s, {
      prompt: "Lantern knight, facing left",
      art: "32",
      images: [
        "target-review/sword-tip-kept.png",
        "target-review/sword-tip-lost.png",
        "real-grid/uncertain-draft.png",
        "real-grid/clean-guided.png",
      ],
    });
    await expect(
      page.getByRole("button", { name: "Compare", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(keep(page)).toBeEnabled();
    await expect(
      page.getByRole("button", { name: /^Approve C-/u })
    ).toHaveCount(0);
    await s.capture("compare-with-keep");
    const clicks = await countPointerClicks(page);
    const reviewed: string[] = [];

    await keep(page).click();
    await inSequence([1, 2, 3, 4], async (ordinal) => {
      await expectReadyName(page, `Lantern knight ${ordinal}`);
      reviewed.push(await reviewedResultId(page));
      if (ordinal === 1) {
        await page.keyboard.press("Tab");
        await page.keyboard.type("Player");
        await page.keyboard.press("Enter");
        await page.keyboard.type("Sprite");
        await s.capture("name-and-tags-in-the-approval");
      }
      if (ordinal === 3) {
        await expect(
          panel(page).getByText("Grid confidence is low")
        ).toBeVisible();
        await s.capture("uncertain-grid-still-warns");
      }
      expect(approvedRecords(s.projectFolder)).toHaveLength(ordinal - 1);
      await panel(page)
        .getByRole("button", { name: "Approve new Asset", exact: true })
        .click();
      await expect(
        panel(page).getByText("Approved", { exact: true })
      ).toBeVisible();
      if (ordinal === 4) {
        await expect(nextButton(page)).toHaveCount(0);
        await s.capture("last-candidate-saved");
        return;
      }
      await expect(nextButton(page)).toBeFocused();
      if (ordinal === 1) {
        await expect(
          panel(page).getByRole("list", { name: "Saved tags" })
        ).toHaveText("PlayerSprite");
        await s.capture("saved-with-next-candidate");
      }
      await nextButton(page).click();
    });

    const count = await clicks();
    s.note(
      `Approving and naming the 4 Candidates took ${count} pointer clicks, counted from trusted DOM click events. The baseline before this change was ${BASELINE_CLICKS}.`
    );
    expect(count).toBeLessThan(BASELINE_CLICKS);
    expect(count).toBe(8);

    const records = approvedRecords(s.projectFolder);
    expect(records.map(({ assetName }) => assetName)).toEqual([
      "Lantern knight 1",
      "Lantern knight 2",
      "Lantern knight 3",
      "Lantern knight 4",
    ]);
    // One explicit approval per Candidate, each for the slot on screen.
    expect(records.map(({ lineage }) => lineage)).toEqual(
      reviewed.map((id) => [id])
    );
    const tagDirectory = resolve(s.projectFolder, "asset-tags");
    const tagged = records[0]?.assetId ?? "";
    expect(readdirSync(tagDirectory)).toEqual([`${tagged}.json`]);
    expect(
      JSON.parse(readFileSync(resolve(tagDirectory, `${tagged}.json`), "utf-8"))
    ).toEqual({
      schemaVersion: 1,
      assetId: tagged,
      tags: ["Player", "Sprite"],
    });
    s.note(
      "The four Generation Records carry the names Lantern knight 1 to 4, each made from the Candidate shown while it was approved. asset-tags holds one record, with Player and Sprite for the first Asset."
    );

    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await activate(
      page.getByRole("button", { name: "All assets 4", exact: true })
    );
    const tile = (ordinal: number) =>
      page.getByRole("button", { name: `Lantern knight ${ordinal}` });
    await inSequence([1, 2, 3, 4], async (ordinal) => {
      await expect(tile(ordinal)).toBeVisible();
    });
    await page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: /^Player \d+$/u })
      .click();
    await expect(tile(2)).toHaveCount(0);
    await tile(1).click();
    const tags = page.getByRole("region", { name: "Asset tags" });
    await expect(tags).toContainText("Player");
    await expect(tags).toContainText("Sprite");
    await s.capture("library-filtered-by-the-new-tag");
  } finally {
    await s.close();
  }
});

test("keeps Candidates with the keyboard only and ignores a held Enter", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await generate(s, {
      prompt: "Slime",
      art: "32",
      images: [
        "target-review/sword-tip-kept.png",
        "real-grid/uncertain-draft.png",
        "target-review/sword-tip-lost.png",
      ],
    });
    await activate(page.getByRole("button", { name: "Single", exact: true }));
    await expect(keep(page)).toBeEnabled();
    await keep(page).focus();
    // Holding the Enter that opens the panel repeats inside the name field.
    await page.keyboard.down("Enter");
    await expectReadyName(page, "Slime 1");
    await inSequence([1, 2, 3], async () => {
      await page.keyboard.down("Enter");
    });
    await page.keyboard.up("Enter");
    await expectReadyName(page, "Slime 1");
    expect(approvedRecords(s.projectFolder)).toHaveLength(0);

    await page.keyboard.down("Enter");
    await expect(nextButton(page)).toBeFocused();
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(nextButton(page)).toBeFocused();
    await page.keyboard.press("Enter");

    // Slot 2 has an uncertain grid, so Single shows its grid editor.
    await expectReadyName(page, "Slime 2");
    await expect(panel(page).getByText("Grid confidence is low")).toBeVisible();
    await s.capture("uncertain-single-review-opened-by-next");
    await page.keyboard.type("Blue slime");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Enemy");
    await page.keyboard.press("Enter");
    await expect(
      panel(page).getByRole("button", { name: "Remove tag Enemy" })
    ).toBeVisible();
    expect(approvedRecords(s.projectFolder)).toHaveLength(1);
    await page.keyboard.press("Enter");
    await expect(nextButton(page)).toBeFocused();

    // Leaving the panel drops the flow; coming back never reopens it.
    await page.keyboard.press("Enter");
    await expectReadyName(page, "Slime 3");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(keep(page)).toBeFocused();
    await activate(page.getByRole("button", { name: /^Slot 1/u }));
    await activate(page.getByRole("button", { name: /^Slot 3/u }));
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(keep(page)).toBeEnabled();
    await expect(panel(page)).toHaveCount(0);

    await keep(page).press("Enter");
    await expectReadyName(page, "Slime 3");
    await page.keyboard.press("Enter");
    await expect(
      panel(page).getByText("Approved", { exact: true })
    ).toBeVisible();
    await expect(nextButton(page)).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        document.activeElement?.closest("[role=dialog]")
      )
    ).not.toBeNull();
    expect(
      approvedRecords(s.projectFolder).map(({ assetName }) => assetName)
    ).toEqual(["Blue slime", "Slime 1", "Slime 3"]);
    s.note(
      "Kept three Candidates in Single review without a pointer. Three repeats of the held Enter approved nothing, Enter in the tag field added the tag before it approved, and a cancelled panel stayed closed through slot and tab changes."
    );
  } finally {
    await s.close();
  }
});

test("carries the name into HD review and the editor opened from a slot", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await generate(s, {
      prompt: "Harbor at dusk",
      art: "HD",
      images: [
        "target-review/sword-tip-kept.png",
        "target-review/sword-tip-lost.png",
      ],
    });
    await expect(keep(page)).toBeEnabled();
    await activate(
      page.getByRole("button", { name: "Open in Editor", exact: true })
    );
    const editor = page.getByRole("region", { name: "Image editor" });
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    await expectReadyName(page, "Harbor at dusk 1");
    await s.capture("editor-approval-with-name-and-tags");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button")
        .first()
    );
    await resize(s.app, page, [760, 550]);
    await activate(keep(page));
    await expectReadyName(page, "Harbor at dusk 1");
    await expect(nameField(page)).toBeInViewport({ ratio: 1 });
    await expect(
      panel(page).getByRole("button", { name: "Approve new Asset" })
    ).toBeInViewport({ ratio: 1 });
    await s.capture("hd-approval-in-a-small-window");
    await page.keyboard.press("Enter");
    await expect(nextButton(page)).toBeFocused();
    await expect(nextButton(page)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await expectReadyName(page, "Harbor at dusk 2");
    await page.keyboard.press("Enter");
    await expect(
      panel(page).getByText("Approved", { exact: true })
    ).toBeVisible();
    expect(
      approvedRecords(s.projectFolder).map(({ assetName }) => assetName)
    ).toEqual(["Harbor at dusk 1", "Harbor at dusk 2"]);
    s.note(
      "The editor opened from an HD slot and HD review both offered the prompt title with the slot number, and Next Candidate continued to the second HD Candidate."
    );
  } finally {
    await s.close();
  }
});
