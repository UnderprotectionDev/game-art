import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";

const pictures = resolve(import.meta.dirname, "fixtures/ui-kit");
const art = (name: string) => resolve(pictures, `${name}.png`);
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

async function createKitProject(s: Session) {
  await resize(s.app, s.page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await button(s.page, "Create project").click();
  await s.page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(s.page, "Choose folder"));
  await activate(button(s.page, "Create project"));
  await s.page.getByRole("tab", { name: "Generate", exact: true }).click();
  await s.page.getByText("UI kit", { exact: true }).click();
  await s.page
    .getByLabel("Describe the look")
    .fill(
      "Worn brass edges with round corner studs, dark plum leather inside. Forest fantasy."
    );
  await s.page.getByLabel("Kit name").fill("Brass UI");
}

function pngHash(png: Buffer) {
  return createHash("sha256").update(png).digest("hex");
}

function approvedPngs(s: Session) {
  const assets = resolve(s.projectFolder, "assets");
  return readdirSync(assets)
    .filter((name) => name.startsWith("revision-"))
    .map((name) => pngHash(readFileSync(resolve(assets, name, "result.png"))));
}

async function approveCurrent(page: Page, capture?: () => Promise<string>) {
  await activate(button(page, /^Keep C-/u));
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await expect(dialog).toBeVisible();
  const picture = dialog.getByRole("img", { name: "Candidate to approve" });
  await expect(picture).toBeVisible();
  const png = await picture.getAttribute("src");
  expect(png).toMatch(/^data:image\/png;base64,/u);
  await capture?.();
  await activate(
    dialog.getByRole("button", { name: "Approve new Asset", exact: true })
  );
  return pngHash(Buffer.from(png?.split(",")[1] ?? "", "base64"));
}

test("reviews a text-free panel, then completes only the missing spell button state", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: art("panel") });
  try {
    const { page } = s;
    await createKitProject(s);
    const initial = [
      "panel",
      "residue",
      "panel_c3",
      "panel_c4",
      "frame",
      "frame",
      "frame",
      "frame",
      "ready",
      "ready",
      "ready",
      "ready",
    ];
    for (const [index, name] of initial.entries()) {
      s.plan(index + 1, "ok", art(name));
    }
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Kit name" })).toHaveValue(
      "Brass UI"
    );
    await expect(page.getByText("12 separate requests")).toBeVisible();
    const submitKit = button(page, "Generate panel, frame, Ready");
    await expect(submitKit).toBeEnabled();
    await page.getByRole("heading", { name: "What you will get" }).click();
    await s.capture("01-generate");
    await activate(submitKit);
    await expect(
      page.getByRole("heading", { name: /^Any letters left/u })
    ).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(() => readFileSync(resolve(s.root, "codex-home/count"), "utf-8"), {
        timeout: 45_000,
      })
      .toBe("12");

    await activate(button(page, "Review S2"));
    await expect(
      page.getByRole("img", { name: "Panel candidate" })
    ).toBeVisible();
    await page.getByRole("switch", { name: "Bring out faint marks" }).click();
    await expect(page.getByText("Real size", { exact: true })).toBeVisible();
    await s.capture("02-review-residue");

    await activate(button(page, "Review S1"));
    await expect(
      page.getByRole("img", { name: "Panel candidate" })
    ).toBeVisible();
    await page.getByRole("switch", { name: "Bring out faint marks" }).click();
    await expect(page.getByText("Real size", { exact: true })).toBeVisible();
    await s.capture("03-review-panel");
    const panel = await approveCurrent(page);
    await expect.poll(() => approvedPngs(s).length).toBe(1);

    const rail = page.getByRole("complementary", { name: "Kit pieces" });
    await activate(rail.getByRole("button", { name: /^Frame/u }));
    const frame = await approveCurrent(page);
    await expect.poll(() => approvedPngs(s).length).toBe(2);

    await activate(rail.getByRole("button", { name: /^Ready/u }));
    const ready = await approveCurrent(page);
    await expect.poll(() => approvedPngs(s).length).toBe(3);
    expect(approvedPngs(s).toSorted()).toEqual(
      [panel, frame, ready].toSorted()
    );
    const initialRevisions = approvedPngs(s);
    const openKit = async () => {
      await page.getByRole("tab", { name: "Library", exact: true }).click();
      const link = page
        .getByRole("navigation", { name: "UI kits" })
        .getByRole("button", { name: /^Brass UI/u });
      if (
        !(await page
          .getByRole("complementary", { name: "Kit pieces" })
          .isVisible())
      ) {
        await activate(link);
      }
      await expect(
        page.getByRole("complementary", { name: "Kit pieces" })
      ).toBeVisible();
    };

    await openKit();
    s.plan(13, "ok", art("wait"));
    await activate(button(page, "Generate Waiting"));
    await page.getByLabel("What changes").fill("Cool blue face, dim glow.");
    const fewer = button(page, "Fewer candidates");
    await fewer.click();
    await fewer.click();
    await fewer.click();
    await activate(button(page, "Generate 1 candidate"));
    await expect(
      page.getByRole("heading", { name: "Is it still the same button?" })
    ).toBeVisible({ timeout: 30_000 });
    await approveCurrent(page);
    await expect.poll(() => approvedPngs(s).length).toBe(4);
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "13"
    );

    await openKit();
    await expect(
      page.getByRole("heading", { name: "Unavailable is still missing" })
    ).toBeVisible();
    await expect(rail.getByText("4 of 5 approved")).toBeVisible();
    const partialRevisions = approvedPngs(s);
    expect(partialRevisions).toEqual(expect.arrayContaining(initialRevisions));
    await s.capture("04-approval-partial");

    for (const [index, name] of ["u1", "u2", "u3", "u4"].entries()) {
      s.plan(index + 14, "ok", art(name));
    }
    await activate(button(page, "Generate Unavailable"));
    await page
      .getByLabel("What changes")
      .fill("Dull grey face, no glow. It should look switched off.");
    await expect(button(page, "Generate 4 candidates")).toBeEnabled();
    await page
      .getByRole("heading", { name: "One picture, the rest stays" })
      .click();
    await s.capture("05-generate-unavailable");
    await activate(button(page, "Generate 4 candidates"));
    await expect(
      page.getByRole("heading", { name: "Is it still the same button?" })
    ).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(() => readFileSync(resolve(s.root, "codex-home/count"), "utf-8"), {
        timeout: 45_000,
      })
      .toBe("17");

    await expect(button(page, "Review S4")).toContainText("Candidate");
    await activate(button(page, "Review S2"));
    await expect(
      page.getByRole("img", { name: "State candidate" })
    ).toBeVisible();
    await s.capture("06-review-unavailable");
    await activate(button(page, "Review S1"));
    const unavailable = await approveCurrent(
      page,
      async () => await s.capture("07-approval-unavailable")
    );
    await expect.poll(() => approvedPngs(s).length).toBe(5);
    expect(approvedPngs(s)).toEqual(expect.arrayContaining(partialRevisions));
    expect(approvedPngs(s)).toContain(unavailable);

    await openKit();
    await expect(
      page.getByRole("heading", { name: "Brass UI is complete" })
    ).toBeVisible();
    await expect(rail.getByText("5 of 5 approved")).toBeVisible();
    await s.capture("08-library-complete");

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await activate(button(page, "UI kit"));
    await page.getByLabel("Describe the look").fill("Engraved stone divider");
    await page.getByLabel("Kit name").fill("Stone divider");
    await activate(button(page, "Panel"));
    await activate(button(page, "Frame"));
    await activate(button(page, "Button"));
    await activate(button(page, "Add other graphic"));
    const count = button(page, "Fewer candidates");
    await count.click();
    await count.click();
    await count.click();
    s.plan(18, "ok", art("frame"));
    await activate(button(page, "Generate other"));
    await expect(
      page.getByRole("heading", { name: "Review Other" })
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "State candidate" })
    ).toBeVisible();
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "18"
    );

    s.note(
      "Only Waiting and then Unavailable were queued after the three initial pieces. The four Unavailable candidates did not change any earlier approved PNG. The fifth approval kept the selected Unavailable PNG."
    );
    s.note(
      "Twelve separate requests produced three groups of four Candidates. The panel chosen after inspection, Frame and Ready each kept the verified PNG shown in the approval panel."
    );
  } finally {
    await s.close();
  }
});
