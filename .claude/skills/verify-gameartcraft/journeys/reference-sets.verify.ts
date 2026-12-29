import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import {
  activate,
  importAtSourceSize,
  launchApp,
  scratchRoot,
  test,
} from "../harness";
import type { Session } from "../harness";
import {
  approve,
  editor,
  library,
  requests,
  sha256,
  sources,
} from "./mvp-journey-helpers";

const art = (name: string) =>
  resolve(
    import.meta.dirname,
    "../../../../apps/desktop/src/renderer/features/_states/images/references",
    `${name}.png`
  );
const setsNav = (page: Page) =>
  page.getByRole("navigation", { name: "Reference Sets" });
const setImages = (page: Page) =>
  page.getByRole("list", { name: "Images in Forest cast" });

/** What a provider returns: the sprite drawn four times larger. */
function enlarged(name: string, path: string) {
  const sprite = PNG.sync.read(readFileSync(art(name)));
  const image = new PNG({ width: sprite.width * 4, height: sprite.height * 4 });
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const from = (Math.floor(y / 4) * sprite.width + Math.floor(x / 4)) * 4;
      sprite.data.copy(image.data, (y * image.width + x) * 4, from, from + 4);
    }
  }
  writeFileSync(path, PNG.sync.write(image));
  return path;
}

async function createProject(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
}

async function approvedAsset(s: Session, file: string, name: string) {
  const { page } = s;
  await library(page).click();
  await s.pickPath(art(file));
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await importAtSourceSize(page);
  await expect(editor(page)).toBeVisible();
  return await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u }),
    name
  );
}

async function setPurpose(page: Page, name: string, purpose: string) {
  await page
    .getByRole("button", { name: `Purpose of ${name}: Style` })
    .press("Enter");
  // The menu before this one may still be closing.
  await page
    .getByRole("menu", { name: `Purpose of ${name}: Style` })
    .getByRole("menuitemradio", { name: purpose })
    .press("Enter");
  await expect(
    page.getByRole("button", { name: `Purpose of ${name}: ${purpose}` })
  ).toBeVisible();
}

const readSets = (s: Session) =>
  readdirSync(resolve(s.projectFolder, "reference-sets")).map((file) =>
    readFileSync(resolve(s.projectFolder, "reference-sets", file), "utf-8")
  );
const revisions = (s: Session) =>
  readdirSync(resolve(s.projectFolder, "assets")).filter((id) =>
    id.startsWith("revision-")
  );
const sentRecord = z.object({
  generation: z
    .object({
      sentReferences: z.array(
        z.object({ role: z.string(), sha256: z.string() })
      ),
    })
    .optional(),
});
/** Role and hash of every picture the saved records say was sent. */
const sentPictures = (s: Session) =>
  sources(s).flatMap(({ record }) =>
    (
      sentRecord.safeParse(JSON.parse(record.toString())).data?.generation
        ?.sentReferences ?? []
    ).map(({ role, sha256: hash }) => ({ role, hash }))
  );

test("keeps pictures in a set, sends the chosen ones and approves only after both answers", async () => {
  test.setTimeout(240_000);
  const root = scratchRoot();
  let s = await launchApp({ codex: "fake", root });
  const home = resolve(root, "codex-home");
  await createProject(s);
  const knight = await approvedAsset(s, "knight", "Knight");
  const thrust = await approvedAsset(s, "knight-thrust", "Knight, thrust");
  await approvedAsset(s, "ranger", "Ranger");
  const approvedBefore = revisions(s).length;

  await library(s.page).click();
  await activate(s.page.getByRole("button", { name: "New Reference Set" }));
  await setsNav(s.page).getByRole("textbox").fill("Forest cast");
  await activate(s.page.getByRole("button", { name: "Create", exact: true }));
  await expect(
    s.page.getByRole("heading", { name: "Forest cast", level: 1 })
  ).toBeVisible();
  await s.capture("empty-set");
  await activate(
    s.page.getByRole("button", { name: "Add image", exact: true }).first()
  );
  const picker = s.page.getByRole("dialog");
  await activate(picker.getByRole("button", { name: "Knight", exact: true }));
  await activate(
    picker.getByRole("button", { name: "Knight, thrust", exact: true })
  );
  await activate(picker.getByRole("button", { name: "Ranger", exact: true }));
  await s.capture("add-images");
  await activate(picker.getByRole("button", { name: "Add 3 images" }));
  await expect(setImages(s.page).getByRole("listitem")).toHaveCount(3);
  await setPurpose(s.page, "Knight", "Character");
  await setPurpose(s.page, "Knight, thrust", "Pose");

  await s.pickPath(art("spirit"));
  await activate(
    s.page.getByRole("button", { name: "Add image", exact: true })
  );
  await activate(
    s.page.getByRole("dialog").getByRole("button", { name: "PNG from disk…" })
  );
  await activate(s.page.getByRole("button", { name: "Import and add" }));
  await expect(setImages(s.page).getByRole("listitem")).toHaveCount(4);
  await expect(setImages(s.page)).toContainText("Not an Asset");
  expect(revisions(s)).toHaveLength(approvedBefore);
  await activate(
    setImages(s.page).getByRole("button", {
      name: "Knight, thrust",
      exact: true,
    })
  );
  await s.capture("reference-set");
  const [saved] = readSets(s);
  expect(JSON.parse(saved ?? "")).toMatchObject({
    set: {
      name: "Forest cast",
      items: [
        { purpose: "character", sha256: sha256(knight.bytes) },
        { purpose: "pose", sha256: sha256(thrust.bytes) },
        { purpose: "style" },
        { purpose: "style" },
      ],
    },
  });
  s.note("reference-sets/ holds one set with four exact pictures.");

  await s.close({ keepRoot: true });
  s = await launchApp({ codex: "fake", root });
  const { page } = s;
  await page
    .getByRole("button", { name: /Ormancı Platformer/u })
    .first()
    .press("Enter");
  await activate(
    setsNav(page).getByRole("button", { name: /^Forest cast 4$/u })
  );
  await expect(setImages(page).getByRole("listitem")).toHaveCount(4);
  await activate(page.getByRole("button", { name: "Use in Generate" }));

  await expect(page.getByText("2 of 2 images")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Prompt" })
    .fill(
      "Knight thrusts his sword forward. Keep the red plume, blue cloak and round shield."
    );
  await activate(
    page
      .getByRole("group", { name: /Candidates|Candidate count/u })
      .getByRole("button", { name: "4", exact: true })
  );
  await activate(page.getByRole("button", { name: "64", exact: true }));
  await expect(
    page.getByRole("button", { name: /^Generate 4 candidates/u })
  ).toBeEnabled();
  await s.capture("will-go-to-codex");

  await page
    .getByRole("button", { name: /^Swap for….*Ranger$/u })
    .press("Enter");
  await page
    .getByRole("menuitem", { name: "Add without swapping" })
    .press("Enter");
  await expect(page.getByText("3 images picked, 2 can go")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Generate 4 candidates/u })
  ).toBeDisabled();
  await s.capture("over-capacity");
  expect(() => requests(s)).toThrow();
  s.note("Three pictures: Generate is off and Codex got no request.");
  await activate(page.getByRole("button", { name: "Knight + thrust" }));

  await activate(
    page
      .getByRole("group", { name: /Candidates|Candidate count/u })
      .getByRole("button", { name: "1", exact: true })
  );
  mkdirSync(home, { recursive: true });
  s.plan(1, "ok", enlarged("knight-thrust", resolve(root, "candidate-1.png")));
  writeFileSync(resolve(home, "images-1"), "some");
  await activate(page.getByRole("button", { name: /^Generate 1 candidate/u }));
  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await activate(
    page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: /^Knight thrusts.*1\/1 done$/u })
  );
  await activate(page.getByRole("button", { name: "Sent images" }));
  await expect(page.getByText("Codex confirms it")).toBeVisible();
  await expect(page.getByText("No answer from Codex")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Stayed on this Mac" })
  ).toContainText("Ranger");
  expect(sentPictures(s)).toEqual([
    { role: "character", hash: sha256(knight.bytes) },
    { role: "pose", hash: sha256(thrust.bytes) },
  ]);
  s.note("The record holds the two sent files with their roles and hashes.");

  const approveNew = page.getByRole("button", { name: "Approve new Asset" });
  await expect(approveNew).toBeDisabled();
  await page.keyboard.press("y");
  await expect(
    page.getByRole("region", { name: "Is this the thrust?" })
  ).toBeVisible();
  await expect(
    page.getByText("Answer the second question first.")
  ).toBeVisible();
  await s.capture("sent-and-confirmed");
  await page.keyboard.press("n");
  await expect(
    page.getByText("You answered No, so this can’t be approved.")
  ).toBeVisible();
  await expect(approveNew).toBeDisabled();
  await s.capture("answered-no");

  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Codex takes 1 image this time. Which one goes?",
    })
  ).toBeVisible();
  await expect(page.getByText(/^It used 1 of 2 last time\./u)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Prompt" })).toBeFocused();
  // Three pictures still fit beside the result.
  await expect(page.getByText("1 of 1 image")).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("1 new candidate")).toBeInViewport({ ratio: 1 });
  await s.capture("one-image-choice");
  await activate(
    page.getByRole("button", { name: "Generate with Knight only" })
  );
  await expect.poll(() => requests(s)).toBe("2");
  await expect.poll(() => sentPictures(s).length).toBe(3);

  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await activate(
    page.getByRole("button", { name: /Is this the thrust\?/u }).first()
  );
  await activate(page.getByRole("button", { name: "Yes", exact: true }));
  await s.capture("both-answers-yes");
  await approve(s, approveNew, "Knight thrust");
  expect(revisions(s)).toHaveLength(approvedBefore + 1);
  s.note("Both answers Yes: the Candidate became a new Asset.");
  await s.close();
});
