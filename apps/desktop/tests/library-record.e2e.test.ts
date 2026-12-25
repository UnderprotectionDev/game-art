import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { _electron as electron, expect } from "@playwright/test";
import type { ElectronApplication } from "@playwright/test";
import type { BrowserWindow } from "electron";

import savedAi from "../../../crates/core/tests/fixtures/populated-project/assets/knight/source.generation.json" with { type: "json" };
import examples from "../../../packages/contracts/tests/fixtures/library-record.json" with { type: "json" };
import { closeApp, test } from "./close-app";

const desktop = resolve(import.meta.dirname, "..");
const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project"
);

/** The UI's short identity, e.g. "C-7777". */
function shortId(prefix: string, id: string) {
  return `${prefix}-${id.slice(0, 4).toUpperCase()}`;
}

function writeVariantProject(folder: string) {
  const [approved, candidate] = examples.detail.steps;
  const [reference] = examples.detail.generation.sentReferences;
  if (
    approved === undefined ||
    approved.revision === null ||
    candidate === undefined ||
    reference === undefined
  ) {
    throw new Error("Missing approved variant or reference");
  }

  cpSync(fixture, folder, { recursive: true });
  const referenceFile = "assets/reference/source.png";
  mkdirSync(dirname(resolve(folder, referenceFile)), { recursive: true });
  copyFileSync(
    resolve(folder, savedAi.imagePath),
    resolve(folder, referenceFile)
  );
  const {
    resultId: referenceResultId,
    assetId,
    revisionId,
    sourceId,
    sha256,
    role,
    sourceVersion,
  } = reference;
  const evidence = {
    assetId,
    revisionId,
    sourceId,
    sha256,
    role,
    sourceVersion,
  };
  writeFileSync(
    resolve(folder, "assets/reference/source.generation.json"),
    JSON.stringify({
      ...savedAi,
      resultId: referenceResultId,
      sourceId,
      imagePath: referenceFile,
      sourcePath: referenceFile,
      assetId,
      revisionId,
      sourceSha256: sha256,
      sha256,
      targetSize: null,
      kind: "import",
      generation: null,
    })
  );
  const preparedFile = "assets/knight/prepared.png";
  copyFileSync(
    resolve(folder, candidate.result.imagePath),
    resolve(folder, preparedFile)
  );
  rmSync(resolve(folder, "assets/knight/source.generation.json"));
  writeFileSync(
    resolve(folder, "assets/knight/prepared.generation.json"),
    JSON.stringify({
      ...savedAi,
      imagePath: preparedFile,
      sha256: candidate.result.sha256,
      lineage: [revisionId],
      linkedSources: [sourceId],
      generation: {
        ...savedAi.generation,
        requestedSettings: {
          ...savedAi.generation.requestedSettings,
          paletteLock: true,
          palette: {
            id: "88888888-8888-4888-8888-888888888888",
            name: "Knight",
            colors: ["#C86464", "#5A3232"],
          },
        },
        preparation: "locked",
        paletteLockAlgorithmVersion: "1",
        references: [evidence],
        sentReferences: [evidence],
        usedReferences: [evidence],
        observedInputImages: [{ sha256, matchesSentReference: true }],
        turnStatus: "pending",
      },
    })
  );

  const { imagePath, recordPath, ...metadata } = approved.result;
  mkdirSync(dirname(resolve(folder, imagePath)), { recursive: true });
  copyFileSync(
    resolve(folder, candidate.result.imagePath),
    resolve(folder, imagePath)
  );
  writeFileSync(
    resolve(folder, recordPath),
    JSON.stringify({
      ...savedAi,
      ...metadata,
      imagePath,
      assetId: approved.revision.assetId,
      revisionId: approved.revision.revisionId,
      lineage: [candidate.result.resultId],
      kind: "local",
      generation: null,
      local: approved.local,
    })
  );
  return { approved, recordPath, imagePath, candidate, reference };
}

async function openProject(app: ElectronApplication, folder: string) {
  const page = await app.firstWindow();
  await page.context().setOffline(true);
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [path] });
  }, folder);
  await page.getByRole("button", { name: "Open Project" }).press("Enter");
  await expect(
    page.getByRole("button", { name: /^All assets 2$/u })
  ).toBeVisible();
  return page;
}

test("reopens an approved variant's saved AI Record and verified reference offline", async () => {
  test.setTimeout(60_000);

  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  const moved = test.info().outputPath("moved");
  const data = test.info().outputPath("user-data");
  const { approved, recordPath, imagePath, candidate, reference } =
    writeVariantProject(folder);
  const retained = [
    recordPath,
    imagePath,
    "assets/knight/prepared.generation.json",
    "assets/knight/source.png",
    "assets/reference/source.png",
  ].map((path) => ({ path, bytes: readFileSync(resolve(folder, path)) }));

  const bin = test.info().outputPath("bin");
  const marker = test.info().outputPath("provider-called");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    resolve(bin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.PROVIDER_MARKER = marker;
  const dataArg = `--user-data-dir=${data}`;
  const launch = async () =>
    await electron.launch(
      process.env.PACKAGED_SMOKE === "1"
        ? {
            env,
            args: [dataArg],
            executablePath: resolve(
              desktop,
              "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
            ),
          }
        : { env, executablePath: electronPath, args: [desktop, dataArg] }
    );

  const first = await launch();
  try {
    await openProject(first, folder);
  } finally {
    await closeApp(first);
  }
  rmSync(resolve(data, "catalog"), { recursive: true });
  rmSync(resolve(data, "jobs.sqlite3"));
  renameSync(folder, moved);

  const reopened = await launch();
  try {
    const page = await openProject(reopened, moved);
    // A reopened window is fitted to the display, and small CI displays
    // would otherwise get the narrow layout.
    await reopened.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
    });
    const inspector = page.getByRole("complementary", {
      name: "Selected result",
    });
    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("tiny knight icon");
    const gallery = page.getByRole("region", { name: /^Approved assets/u });
    await expect(gallery.getByRole("button", { name: /^Asset /u })).toHaveCount(
      1
    );
    // Space selects the tile; the inspector's lineage strip opens the Record.
    const variantTile = gallery.getByRole("button", { name: "Asset ffffffff" });
    await variantTile.press("Space");
    await expect(
      inspector.getByText("Local edit", { exact: true })
    ).toBeVisible();
    await inspector.getByRole("button", { name: /Record$/u }).press("Enter");
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await detail.getByRole("tab", { name: "Preview" }).press("Enter");
    await expect(detail.getByText(/· local edit$/u)).toBeVisible();
    await detail.getByRole("tab", { name: "Preview" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    const record = detail.getByRole("tabpanel", { name: "Record" });
    await record.getByText("Show full prompt").click();
    await expect(
      record.getByText(savedAi.generation.prompt, { exact: true })
    ).toBeVisible();
    await expect(
      record
        .getByRole("table", { name: "Generation settings" })
        .getByRole("row", { name: /^Target size/iu })
    ).toContainText("32 × 32 px");
    await expect(
      record.getByText("Verified PNG", { exact: true })
    ).toBeVisible();
    await expect(record.getByText("Approved", { exact: true })).toBeVisible();
    await expect(
      record.getByText("Unknown", { exact: true }).first()
    ).toBeVisible();
    // Lineage steps show short IDs; the full chain stays one button each.
    const lineage = record.getByRole("region", { name: "Lineage" });
    const candidateStep = lineage.getByRole("button", {
      name: new RegExp(shortId("C", candidate.result.resultId), "u"),
    });
    await expect(candidateStep).toBeVisible();
    await expect(
      lineage.getByRole("button", {
        name: new RegExp(
          `${shortId("A", approved.revision?.assetId ?? "")} / ${shortId("R", approved.revision?.revisionId ?? "")}`,
          "u"
        ),
      })
    ).toBeVisible();
    await candidateStep.press("Enter");
    await expect(
      lineage.getByRole("img", {
        name: `${shortId("C", candidate.result.resultId)} preview`,
      })
    ).toBeVisible();
    await expect(
      record.getByRole("table", { name: "Saved color mappings" })
    ).toBeVisible();
    await record.getByText("Reference evidence").click();
    await expect(
      record.getByText(reference.assetId, { exact: true })
    ).toHaveCount(2);
    await record
      .getByRole("button", { name: "Preview used reference" })
      .press("Enter");
    const thumbnail = record.getByRole("img", {
      name: "Saved reference preview",
    });
    await expect(thumbnail).toBeVisible();
    await expect
      .poll(
        async () =>
          await thumbnail.evaluate(
            (image: HTMLImageElement) => image.naturalWidth
          )
      )
      .toBe(2);

    const sourceStep = lineage.getByRole("button", {
      name: /Original Source · preserved/u,
    });
    await sourceStep.press("Enter");
    await expect(
      lineage.getByRole("img", { name: "Original Source preview" })
    ).toBeVisible();
    await expect(
      record.getByText(savedAi.imagePath, { exact: true }).first()
    ).toBeVisible();

    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .include('[aria-label="Generation Record"]')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    for (const { path, bytes } of retained) {
      expect(readFileSync(resolve(moved, path))).toEqual(bytes);
    }
    await detail.getByRole("tab", { name: "Preview" }).press("Enter");
    // Returning to Record must mount a fresh panel that reads the moved files.
    await expect(record).toHaveCount(0);
    rmSync(resolve(moved, imagePath));
    rmSync(resolve(moved, savedAi.imagePath));
    rmSync(resolve(moved, candidate.result.imagePath));
    await detail.getByRole("tab", { name: "Record" }).press("Enter");
    await expect(
      record.getByText(
        `${shortId("A", approved.revision?.assetId ?? "")} / ${shortId("R", approved.revision?.revisionId ?? "")} preview unavailable.`
      )
    ).toBeAttached();
    await expect(
      record.getByText("Original Source preview unavailable.")
    ).toBeAttached();
    await expect(
      record.getByText(
        `${shortId("C", candidate.result.resultId)} preview unavailable.`
      )
    ).toBeAttached();
    await record.getByText("Show full prompt").click();
    await expect(
      record.getByText(savedAi.generation.prompt, { exact: true })
    ).toBeVisible();

    await detail
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await expect(detail).toBeHidden();
    await expect(variantTile).toBeFocused();
    await search.fill("");
    await expect(search).toHaveValue("");
    await page
      .getByRole("button", { name: /^Asset aaaaaaaa$/u })
      .press("Space");
    await inspector.getByRole("button", { name: /Record$/u }).press("Enter");
    await expect(
      record.getByRole("heading", { name: "Local import · preserved source" })
    ).toBeVisible();
    await expect(
      record.getByText("No AI generation was involved")
    ).toBeVisible();
    await expect(
      record.getByRole("heading", { name: /AI generation$/u })
    ).toHaveCount(0);
    expect(existsSync(marker)).toBe(false);
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      const window = await reopened.browserWindow(page);
      expect(
        await window.evaluate((win: BrowserWindow) => ({
          visible: win.isVisible(),
          focused: win.isFocused(),
        }))
      ).toEqual({ visible: false, focused: false });
    }
  } finally {
    await closeApp(reopened);
  }
});
