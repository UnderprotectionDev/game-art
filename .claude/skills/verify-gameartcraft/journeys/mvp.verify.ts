import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";

import {
  createPalette,
  createProfile,
  onlyPaletteId,
  selectProfilePalette,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import {
  approveButton,
  jobStatus,
  openJob,
  reviewedResultId,
  reviewSelected,
  slotCard,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import {
  activeTool,
  approve,
  assetPath,
  editPrompt,
  editor,
  exportPng,
  inspector,
  knight,
  pixel,
  requests,
  requiredAttribute,
  selectAsset,
  selectTool,
  sha256,
  sources,
} from "./mvp-journey-helpers";
import { findKnight, offlineImport } from "./mvp-local-work";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const prompt = "Kılıçlı şövalye";
const tip = { x: 25, y: 5 };

const colors = [
  "#1a1010",
  "#342020",
  "#563232",
  "#784343",
  "#9a5454",
  "#bc6565",
  "#de7676",
  "#ff8787",
  "#100f1a",
  "#202034",
  "#323256",
  "#434378",
  "#54549a",
  "#6565bc",
  "#7676de",
  "#0050ff",
];
const palette = "Ember 16";

async function createProject(s: Session) {
  const { page } = s;
  await page
    .getByRole("button", { name: "AI Connection", exact: true })
    .click();
  await expect(
    page.getByText(/verified with your first generation/u)
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await s.pickPath(s.projectFolder);
  await activate(
    page.getByRole("button", { name: "Create project", exact: true })
  );
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
  await s.capture("project-created-with-fake-connection");
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
  await createPalette(page, palette, colors);
}

const jobWait = { timeout: 20_000 };

async function generateKnight(s: Session) {
  const { page } = s;
  const keeper = resolve(fixtures, "target-review/sword-tip-kept.png");
  s.plan(1, "ok", keeper);
  s.plan(2, "pending", resolve(fixtures, "target-review/sword-tip-lost.png"));
  s.plan(3, "ok", resolve(fixtures, "real-grid/uncertain-draft.png"));
  s.plan(4, "interrupted");
  s.plan(5, "ok", resolve(fixtures, "real-grid/clean-guided.png"));

  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await page.getByLabel("Candidate count (1–4)").fill("4");
  await activate(page.getByRole("button", { name: "Generate 4 candidates" }));
  await openJob(page, prompt);
  await expect(slotCard(page, 2)).toContainText("Drawing…", jobWait);
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
  const activity = page.getByRole("button", {
    name: /Kılıçlı şövalye 1\/4 ready · Open Jobs/u,
  });
  await expect(activity).toBeVisible();
  await s.capture("generation-running-in-background");
  await activity.click();
  s.release(2);
  await expect(jobStatus(page, prompt)).toHaveText("S4 failed", jobWait);
  const beforeRetry = sources(s);
  expect(beforeRetry).toHaveLength(3);
  expect(requests(s)).toBe("4");
  await activate(slotCard(page, 4));
  await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(1);
  await activate(
    page.getByRole("button", { name: "Retry S4 · 1 new AI request" })
  );
  await expect(jobStatus(page, prompt)).toHaveText("4 to review", jobWait);
  await expect(
    page.getByRole("complementary", { name: "Slot inspector" })
  ).toContainText("Attempt 2");
  const afterRetry = sources(s);
  expect(afterRetry).toHaveLength(4);
  expect(afterRetry).toEqual(expect.arrayContaining(beforeRetry));
  expect(requests(s)).toBe("5");

  await activate(slotCard(page, 1));
  await reviewSelected(page);
  await activate(page.getByRole("button", { name: "Compare", exact: true }));
  const compare = page.getByRole("region", { name: "Source / Prepared" });
  const cards = compare.locator(".jobs-compare-card");
  const previews = compare.getByRole("img", {
    name: "Prepared preview at 1:1",
  });
  await expect(
    compare.getByRole("img", { name: "Source", exact: true })
  ).toHaveCount(4);
  await expect(
    compare.getByRole("img", { name: "Prepared preview", exact: true })
  ).toHaveCount(4);
  await expect(previews).toHaveCount(4);
  const previewsBefore = await Promise.all(
    [0, 1, 2, 3].map(
      async (index) =>
        await previews.nth(index).evaluate((canvas: HTMLCanvasElement) => ({
          width: canvas.width,
          height: canvas.height,
          bytes: [
            ...(canvas
              .getContext("2d")
              ?.getImageData(0, 0, canvas.width, canvas.height).data ?? []),
          ],
        }))
    )
  );
  const [kept, lost] = previewsBefore;
  const tipIndex = (tip.y * 32 + tip.x) * 4;
  expect(kept?.bytes.slice(tipIndex, tipIndex + 4)).toEqual([255, 240, 0, 255]);
  expect(lost?.bytes.slice(tipIndex, tipIndex + 4)).toEqual([0, 0, 0, 0]);
  for (const preview of previewsBefore) {
    expect([preview.width, preview.height]).toEqual([32, 32]);
  }
  await expect(cards.nth(2)).toContainText("Grid uncertain");
  await activate(cards.nth(2));
  await activate(
    page.getByRole("button", { name: "Adjust grid", exact: true })
  );
  const grid = page.getByRole("region", { name: "Pixel grid" });
  await grid.getByLabel("Pitch X", { exact: true }).fill("19");
  await grid.getByLabel("Pitch Y", { exact: true }).fill("20");
  await grid.getByLabel("Phase X", { exact: true }).fill("0.5");
  await grid.getByLabel("Phase Y", { exact: true }).fill("9.5");
  await grid.getByRole("button", { name: "Crop", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Prepared" }).locator("output")
  ).toHaveText("up to date");
  await activate(page.getByRole("button", { name: "Compare", exact: true }));
  await s.capture("retried-and-compared-four-knights");
  await activate(cards.first());
  await activate(page.getByRole("button", { name: "Single", exact: true }));
  const initial = await approve(s, approveButton(page), knight);
  expect(pixel(PNG.sync.read(initial.bytes), tip.x, tip.y)).toEqual([
    255, 240, 0, 255,
  ]);
  const original = afterRetry.find(({ png }) =>
    png.equals(readFileSync(keeper))
  );
  if (original === undefined) {
    throw new Error("Missing selected knight Source");
  }
  expect(JSON.parse(initial.record.toString())).toMatchObject({
    width: 32,
    height: 32,
    sourceSha256: sha256(original.png),
  });
  expect(requests(s)).toBe("5");
  s.note(
    "One interrupted slot retried. The other three Sources and sidecars were preserved. The four local previews distinguished the visible and missing sword tips before the visible tip was approved at 32 × 32."
  );
  return { initial, original };
}

async function editKnight(
  s: Session,
  initial: Awaited<ReturnType<typeof approve>>
) {
  const { page } = s;
  const delivery = await exportPng(
    s,
    await selectAsset(page, knight),
    "knight-r1.png",
    32,
    32
  );
  const edit = PNG.sync.read(initial.bytes);
  for (let offset = 0; offset < edit.data.length; offset += 4) {
    const [r, g, b, a] = edit.data.subarray(offset, offset + 4);
    if (r === 255 && g === 240 && b === 0 && a === 255) {
      edit.data.set([0, 80, 255, 255], offset);
    }
  }
  edit.data[(tip.y * 32 + tip.x) * 4 + 3] = 64;
  const editPath = resolve(s.root, "fake-blue-sword.png");
  const editBytes = PNG.sync.write(edit);
  writeFileSync(editPath, editBytes);
  s.plan(6, "ok", editPath);

  const firstRevision = await selectAsset(page, knight);
  await activate(
    firstRevision.getByRole("button", {
      name: "AI edit…",
      exact: true,
    })
  );
  const source = page.getByRole("region", { name: "Source Revision" });
  await expect(source.getByTitle(initial.revisionId)).toBeVisible();
  await expect(
    source.getByRole("img", { name: "Selected approved Revision" })
  ).toHaveAttribute(
    "src",
    `data:image/png;base64,${initial.bytes.toString("base64")}`
  );
  await page.getByRole("textbox", { name: "Prompt" }).fill(editPrompt);
  await activate(page.getByRole("button", { name: "Generate 1 edit" }));
  await openJob(page, editPrompt);
  await expect(jobStatus(page, editPrompt)).toHaveText("1 to review", jobWait);

  const editedSource = sources(s).find(({ png }) => png.equals(editBytes));
  if (editedSource === undefined) {
    throw new Error("Missing fake edit Source");
  }
  expect(JSON.parse(editedSource.record.toString())).toMatchObject({
    generation: {
      prompt: editPrompt,
      sentReferences: [
        {
          role: "editSource",
          revisionId: initial.revisionId,
          sha256: sha256(initial.bytes),
        },
      ],
    },
  });
  await reviewSelected(page);
  const candidate = await reviewedResultId(page);
  expect(candidate).not.toBe(initial.revisionId);
  await activate(
    page.getByRole("button", { name: "Open in Editor", exact: true })
  );
  await expect(editor(page)).toBeVisible();
  await selectTool(page, "Alpha");
  const cutoff = inspector(page).getByRole("textbox", {
    name: "Alpha cutoff (0–255)",
  });
  await editor(page).getByRole("button", { name: "1:1", exact: true }).click();
  const preview = activeTool(page).getByRole("img", {
    name: "Alpha threshold preview",
  });
  const tipColor = async () =>
    await preview.evaluate(
      (canvas: HTMLCanvasElement, point) => [
        ...(canvas.getContext("2d")?.getImageData(point.x, point.y, 1, 1)
          .data ?? []),
      ],
      tip
    );
  const beforeThreshold = await requiredAttribute(
    editor(page),
    "data-result-id"
  );
  await cutoff.fill("128");
  await expect.poll(tipColor).toEqual([0, 0, 0, 0]);
  await activate(inspector(page).getByRole("button", { name: "Apply 128" }));
  await expect(editor(page)).not.toHaveAttribute(
    "data-result-id",
    beforeThreshold
  );
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "Alpha 128 · saved"
  );
  const highId = await requiredAttribute(editor(page), "data-result-id");
  await cutoff.fill("32");
  await expect.poll(tipColor).toEqual([0, 80, 255, 255]);
  await activate(inspector(page).getByRole("button", { name: "Apply 32" }));
  await expect(editor(page)).not.toHaveAttribute("data-result-id", highId);
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "Alpha 32 · saved"
  );
  const restoredId = await requiredAttribute(editor(page), "data-result-id");
  const restored = PNG.sync.read(
    readFileSync(assetPath(s, restoredId, "result.png"))
  );
  expect(pixel(restored, tip.x, tip.y)).toEqual([0, 80, 255, 255]);
  await s.capture("blue-tip-restored-at-actual-size");

  await selectTool(page, "Grid");
  await inspector(page)
    .getByRole("group", { name: "Target size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await activate(inspector(page).getByRole("button", { name: "Apply grid" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    /Grid 32×32 (?:· .*)?· saved/u
  );
  await selectTool(page, "Palette");
  await inspector(page)
    .getByRole("combobox", { name: "Palette" })
    .selectOption({ label: "Ember 16 · 16 colors" });
  await inspector(page).getByRole("button", { name: "Preview remap" }).click();
  await inspector(page)
    .getByRole("button", { name: "Apply remap", exact: true })
    .click();
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "Remap · Ember 16 · saved"
  );
  const remapId = await requiredAttribute(editor(page), "data-result-id");
  const remap = PNG.sync.read(
    readFileSync(assetPath(s, remapId, "result.png"))
  );
  await selectTool(page, "Eraser");
  const canvas = activeTool(page).getByRole("img", {
    name: "Eraser draft canvas",
  });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  await canvas.click();
  await editor(page)
    .getByRole("button", { name: "Save as new Candidate" })
    .click();
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "stroke erased · saved"
  );
  const gridId = await requiredAttribute(editor(page), "data-result-id");
  const gridBytes = readFileSync(assetPath(s, gridId, "result.png"));
  writeFileSync(test.info().outputPath("knight-32.png"), gridBytes);
  const gridPng = PNG.sync.read(gridBytes);
  expect(pixel(gridPng, tip.x, tip.y)).toEqual([0, 80, 255, 255]);
  expect(
    gridPng.data.some(
      (alpha, i) => i % 4 === 3 && alpha === 0 && remap.data[i] === 255
    )
  ).toBe(true);
  await selectTool(page, "Scale");
  await activate(inspector(page).getByRole("button", { name: "Apply 2×" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "Scale 2× · saved"
  );
  const revised = await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u })
  );
  expect(revised.assetId).toBe(initial.assetId);
  expect(revised.revisionId).not.toBe(initial.revisionId);
  expect(requests(s)).toBe("6");
  expect(readFileSync(initial.path)).toEqual(initial.bytes);
  expect(readFileSync(initial.recordPath)).toEqual(initial.record);
  expect(readFileSync(delivery.path)).toEqual(delivery.bytes);
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs", exact: true })
  );
  const final = await exportPng(
    s,
    await selectAsset(page, `${knight} R2`),
    "knight-r2.png",
    64,
    64
  );
  expect(pixel(final.png, tip.x * 2, tip.y * 2)).toEqual([0, 80, 255, 255]);
  expect(pixel(final.png, 0, 0)).toEqual([0, 0, 0, 0]);
  const expected = Buffer.alloc(final.png.data.length);
  for (let y = 0; y < 64; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const index = (Math.floor(y / 2) * 32 + Math.floor(x / 2)) * 4;
      gridPng.data.copy(expected, (y * 64 + x) * 4, index, index + 4);
    }
  }
  expect(final.png.data.equals(expected)).toBe(true);
  s.note(
    "The fake prompt edit received R1's exact bytes. The saved high threshold removed the blue sword tip and the lower threshold restored it. R2 kept the same Asset and its 64 × 64 delivery preserved every 2 × 2 block. R1 and the previously delivered PNG retained their bytes."
  );
  return revised;
}

async function generatePose(
  s: Session,
  knightRevision: Awaited<ReturnType<typeof approve>>
) {
  const { page } = s;
  const styleRules = "Warm outlines and strong silhouettes";
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();

  const paletteId = onlyPaletteId(s.projectFolder);
  await createProfile(page);
  await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
  await page.getByRole("textbox", { name: "Style rules" }).fill(styleRules);
  await page.getByRole("button", { name: "Pixel art", exact: true }).click();
  await selectProfilePalette(page, palette);
  const lock = page.getByRole("switch", { name: "Profile Palette Lock" });
  await lock.press("Space");
  await expect(lock).toBeChecked();
  await activate(page.getByRole("button", { name: "Save profile" }));
  await expect(
    page.getByRole("button", { name: "Save profile" })
  ).toBeDisabled();

  const posePrompt = "Raise the knight's sword overhead";
  const input = PNG.sync.read(knightRevision.bytes);
  const pose = new PNG({ width: input.width, height: input.height });
  for (let y = 0; y < input.height; y += 1) {
    for (let x = 0; x < input.width; x += 1) {
      const index = (y * input.width + x) * 4;
      input.data.copy(
        pose.data,
        ((input.width - 1 - x) * input.height + y) * 4,
        index,
        index + 4
      );
    }
  }
  const fakePose = resolve(s.root, "fake-pose.png");
  writeFileSync(fakePose, PNG.sync.write(pose));
  s.plan(7, "ok", fakePose);
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page
    .getByRole("button", { name: "From reference", exact: true })
    .click();
  await page
    .getByLabel("Approved Revision Reference (optional)")
    .selectOption(knightRevision.revisionId);
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await page
    .getByLabel("Style Profile for this job")
    .selectOption({ label: "Alevli" });
  await expect(
    page.getByRole("switch", { name: "Profile Palette Lock" })
  ).toBeChecked();
  await page.getByLabel("Prompt", { exact: true }).fill(posePrompt);
  await page.getByLabel("Candidate count (1–4)").fill("1");
  await page
    .getByRole("button", { name: "Generate 1 candidate", exact: true })
    .click();
  await expect.poll(() => requests(s)).toBe("7");
  await openJob(page, /Raise the knight/u);
  await expect(jobStatus(page, /Raise the knight/u)).toHaveText(
    "1 to review",
    jobWait
  );

  const saved = sources(s).find(({ png }) =>
    png.equals(readFileSync(fakePose))
  );
  if (saved === undefined) {
    throw new Error("Missing reference pose Source");
  }
  expect(JSON.parse(saved.record.toString())).toMatchObject({
    generation: {
      prompt: posePrompt,
      sentReferences: [
        {
          role: "reference",
          revisionId: knightRevision.revisionId,
          sha256: sha256(knightRevision.bytes),
        },
      ],
      requestedSettings: {
        artType: "pixelArt",
        palette: { id: paletteId, colors },
        paletteLock: true,
        styleProfile: { name: "Alevli", rules: styleRules },
      },
    },
  });
  await reviewSelected(page);
  const approved = await approve(
    s,
    approveButton(page),
    "Knight pose",
    "Approve separate Asset"
  );
  expect(approved.assetId).not.toBe(knightRevision.assetId);
  expect(requests(s)).toBe("7");
  await s.capture("styled-reference-pose-approved-separately");
  s.note(
    "Alevli's locked 16-color palette and pixel-art settings were recorded for a fake reference generation. The reference record named the 64 × 64 R2 and its exact hash, and the pose was approved as a separate Asset."
  );
}

async function deliverHd(s: Session) {
  const { page } = s;
  const name = "HD treasure chest";
  const source = new PNG({ width: 48, height: 24 });
  for (let y = 3; y < 22; y += 1) {
    for (let x = 5; x < 43; x += 1) {
      source.data.set(
        [143, y < 10 ? 95 : 67, 24, x === 5 ? 128 : 255],
        (y * source.width + x) * 4
      );
    }
  }
  const path = resolve(s.root, "hd-chest.png");
  const bytes = PNG.sync.write(source);
  writeFileSync(path, bytes);
  s.plan(8, "ok", path);
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Style Profile for this job").selectOption("");
  await page.getByRole("button", { name: "Text only", exact: true }).click();
  await page.getByRole("button", { name: "HD", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(name);
  await page.getByLabel("Candidate count (1–4)").fill("1");
  await activate(
    page.getByRole("button", { name: "Generate 1 candidate", exact: true })
  );
  await openJob(page, name);
  await expect(jobStatus(page, name)).toHaveText("1 to review", jobWait);
  const saved = sources(s).find(({ png }) => png.equals(bytes));
  if (saved === undefined) {
    throw new Error("Missing HD Source");
  }
  expect(JSON.parse(saved.record.toString())).toEqual(
    expect.objectContaining({
      generation: expect.objectContaining({
        sentReferences: [],
        requestedSettings: {
          artType: "hd",
          grid: "none",
          targetSize: null,
          candidateCount: 1,
          transparentBackground: true,
        },
      }),
    })
  );
  await reviewSelected(page);
  await approve(s, approveButton(page), name);
  await page.keyboard.press("Escape");
  const delivery = await exportPng(
    s,
    await selectAsset(page, name),
    "hd-chest.png",
    48,
    24
  );
  expect(delivery.png.data.equals(source.data)).toBe(true);
  expect(requests(s)).toBe("8");
}

test("MVP 21.03 follows one project from four generated candidates to an approved PNG and offline work", async () => {
  test.setTimeout(120_000);
  const s = await launchApp({ codex: "fake" });
  s.page.setDefaultTimeout(8000);
  try {
    await test.step("Connect to the fake provider and create Ormancı Platformer", async () => {
      await createProject(s);
    });
    const { initial, original } =
      await test.step("Generate, retry, compare and approve the knight", async () =>
        await generateKnight(s));
    const knightRevision =
      await test.step("Edit the approved knight and export its cleanup as R2", async () =>
        await editKnight(s, initial));
    await test.step("Approve a separate pose from the knight reference with Alevli enabled", async () => {
      await generatePose(s, knightRevision);
    });
    await test.step("Export the HD chest at its native size with style off", async () => {
      await deliverHd(s);
    });
    await test.step("Find the tagged knight and its record after reopening", async () => {
      await findKnight(s);
    });
    await test.step("Reopen the same project offline and import, clean up, and deliver a local PNG", async () => {
      await offlineImport(s);
    });
    expect(readFileSync(assetPath(s, original.id, "source.png"))).toEqual(
      original.png
    );
    expect(
      readFileSync(assetPath(s, original.id, "source.generation.json"))
    ).toEqual(original.record);
  } catch (error) {
    writeFileSync(
      test.info().outputPath("last-screen.yaml"),
      await s.page.locator("body").ariaSnapshot()
    );
    throw error;
  } finally {
    await s.close();
  }
});
