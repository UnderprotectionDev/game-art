import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, resize, test } from "../harness";
import {
  approveCurrent,
  approvedPngs,
  art,
  button,
  createKitProject,
  pngHash,
} from "./ui-kit.steps";

async function checkShapeCounts(page: Page) {
  const report = page.getByRole("status", {
    name: "Shape compared with Ready",
  });
  await expect(report).toBeVisible();
  const mask = async (name: string) => {
    const src = await page
      .getByRole("img", { name, exact: true })
      .getAttribute("src");
    if (src === null || !src.startsWith("data:image/png;base64,")) {
      throw new Error(`Missing PNG for ${name}`);
    }
    const png = PNG.sync.read(Buffer.from(src.split(",")[1], "base64"));
    return new Set(
      [...png.data].flatMap((value, index) =>
        index % 4 === 3 && value >= 128 ? [index] : []
      )
    );
  };
  const ready = await mask("Ready");
  const candidate = await mask("State candidate");
  const outside = candidate.difference(ready).size;
  const missing = ready.difference(candidate).size;
  const text = [
    outside ? `${outside} px outside` : "",
    missing ? `${missing} px missing` : "",
  ].join("");
  await expect(report).toHaveText(text || "Same shape");
}

async function verifyKit(resolution: "Compact" | "Detailed") {
  const s = await launchApp({ codex: "fake", fakeImage: art("panel") });
  try {
    const { page } = s;
    await createKitProject(s);
    await expect(button(page, "Detailed")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    if (resolution === "Compact") {
      await activate(button(page, "Compact"));
    }
    const square: [number, number] =
      resolution === "Compact" ? [48, 48] : [96, 96];
    const wide: [number, number] =
      resolution === "Compact" ? [72, 24] : [120, 40];
    await expect(button(page, "Panel")).toContainText(square.join(" × "));
    await expect(button(page, "Frame")).toContainText(square.join(" × "));
    await expect(button(page, "Button")).toContainText(wide.join(" × "));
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
    const faintMarks = page.getByRole("switch", {
      name: "Bring out faint marks",
    });
    await faintMarks.click();
    await expect(page.getByText("Real size", { exact: true })).toBeVisible();
    await s.capture("02-review-residue");

    await activate(button(page, "Review S1"));
    await expect(
      page.getByRole("img", { name: "Panel candidate" })
    ).toBeVisible();
    await expect(faintMarks).toBeChecked();
    await expect(page.getByText("Real size", { exact: true })).toBeVisible();
    await s.capture("03-review-panel");
    const panel = await approveCurrent(page, square);
    await expect.poll(() => approvedPngs(s).length).toBe(1);

    const rail = page.getByRole("complementary", { name: "Kit pieces" });
    await activate(rail.getByRole("button", { name: /^Frame/u }));
    const frame = await approveCurrent(page, square);
    await expect.poll(() => approvedPngs(s).length).toBe(2);

    await activate(rail.getByRole("button", { name: /^Ready/u }));
    await expect(
      page.getByText(/The checkerboard shows transparency/u)
    ).toBeVisible();
    await expect(page.getByRole("img", { name: "State candidate" })).toHaveCSS(
      "background-image",
      /repeating-conic-gradient/u
    );
    const ready = await approveCurrent(page, wide);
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
    const overlay = page.getByRole("switch", { name: "Overlay Ready" });
    await checkShapeCounts(page);
    const originalSize = await page.evaluate(
      () => [innerWidth, innerHeight] as const
    );
    await resize(s.app, page, [760, 550]);
    const layout = page.locator(".kit-layout").filter({ has: overlay });
    await expect
      .poll(
        async () =>
          await layout.evaluate((node) => node.scrollWidth - node.clientWidth)
      )
      .toBeLessThanOrEqual(1);
    const thumbnails = layout.locator(".kit-rail-image img");
    await expect(thumbnails.first()).toBeVisible();
    expect(
      await thumbnails.evaluateAll((images) =>
        images.every(
          (image) =>
            image.parentElement !== null &&
            image.getBoundingClientRect().width <=
              image.parentElement.clientWidth
        )
      )
    ).toBe(true);
    await resize(s.app, page, originalSize);
    const reference = page.locator(".kit-state-comparison > span img");
    await expect(reference).toBeHidden();
    await overlay.focus();
    await page.keyboard.press("Space");
    await expect(reference).toBeVisible();
    await expect(reference).toHaveAttribute(
      "src",
      (await page
        .getByRole("img", { name: "Ready", exact: true })
        .getAttribute("src")) ?? ""
    );
    await page.keyboard.press("Space");
    await expect(reference).toBeHidden();
    const waiting = await approveCurrent(page, wide);
    await expect.poll(() => approvedPngs(s).length).toBe(4);
    expect(approvedPngs(s)).toContain(waiting);
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "13"
    );

    await openKit();
    await expect(
      page.getByRole("heading", { name: "Unavailable is still missing" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("complementary", { name: "Kit inspector" })
        .getByText(`${wide.join(" × ")} px`, { exact: true })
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
    const zoom = resolution === "Compact" ? 6 : 3;
    await expect(
      page.getByRole("img", { name: "State candidate" })
    ).toHaveAttribute("width", String(wide[0] * zoom));
    await s.capture("06-review-unavailable");
    await overlay.click();
    await expect(reference).toBeVisible();
    await activate(button(page, "Review S1"));
    await expect(overlay).not.toBeChecked();
    await expect(reference).toBeHidden();
    await overlay.click();
    await expect(reference).toBeVisible();
    const unavailable = await approveCurrent(
      page,
      wide,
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
    await expect(
      page.getByRole("button", { name: /Review candidates$/u })
    ).toHaveCount(0);
    const itemsTitle = page.getByText("Eşyalar", { exact: true });
    const questsTitle = page.getByText("Görev eşyaları", { exact: true });
    await expect(itemsTitle).toBeVisible();
    await expect(questsTitle).toBeVisible();
    const itemsBox = await itemsTitle.boundingBox();
    const questsBox = await questsTitle.boundingBox();
    expect(itemsBox?.y).toBe(questsBox?.y);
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
    const other = await approveCurrent(page, [96, 96]);
    await expect.poll(() => approvedPngs(s)).toContain(other);
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "18"
    );

    if (resolution === "Detailed") {
      await page.getByRole("tab", { name: "Library", exact: true }).click();
      await button(page, "‹ All Assets").click();
      await button(page, /^All assets/u).click();
      // oxlint-disable eslint/no-await-in-loop -- One Library selection and native save dialog can be open at a time.
      for (const [name, expectedHash, size, centerAlpha] of [
        ["Brass UI · Panel", panel, square, 255],
        ["Brass UI · Frame", frame, square, 0],
        ["Brass UI · Ready", ready, wide, 255],
        ["Brass UI · Waiting", waiting, wide, 255],
        ["Brass UI · Unavailable", unavailable, wide, 255],
        ["Stone divider · Other", other, square, 0],
      ] as const) {
        await button(page, name).press("Space");
        const revision = page
          .getByRole("complementary", { name: "Selected result" })
          .getByRole("article", { name: /^Revision /u });
        const output = resolve(s.root, `${name}.png`);
        await s.saveTo(output);
        await activate(revision.getByRole("button", { name: "Export PNG…" }));
        await expect
          .poll(() =>
            existsSync(output) ? pngHash(readFileSync(output)) : undefined
          )
          .toBe(expectedHash);
        const { width, height, data } = PNG.sync.read(readFileSync(output));
        expect([width, height]).toEqual(size);
        const center =
          (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
        expect([data[3], data[center + 3]]).toEqual([0, centerAlpha]);
        const proof = await s.capture(`export-${name.split(/[ ·,]+/u).at(-1)}`);
        copyFileSync(output, resolve(dirname(proof), `${name}.png`));
      }
      // oxlint-enable eslint/no-await-in-loop
    }

    s.note(
      "Only Waiting and then Unavailable were queued after the three initial pieces. The four Unavailable candidates did not change any earlier approved PNG. The fifth approval kept the selected Unavailable PNG."
    );
    s.note(
      "Twelve separate requests produced three groups of four Candidates. The panel chosen after inspection, Frame and Ready each kept the verified PNG shown in the approval panel."
    );
  } finally {
    await s.close();
  }
}

test("reviews and approves the compact kit at Paper's original dimensions", async () => {
  await verifyKit("Compact");
});

test("reviews and approves all detailed pieces at their target dimensions", async () => {
  await verifyKit("Detailed");
});
