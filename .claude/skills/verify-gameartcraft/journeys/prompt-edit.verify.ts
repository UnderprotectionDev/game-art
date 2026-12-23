import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  approveButton,
  jobStatus,
  openJob,
  reviewedResultId,
  reviewSelected,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";

const knight = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/background-transparency/real/knight/gradual-32.png"
);

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

const editedKnight = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/background-transparency/real/knight/source.png"
);

test("AI edit makes a separate reviewable Candidate from an approved Revision", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    const edited = readFileSync(editedKnight);
    s.plan(1, "ok", editedKnight);
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Knight prompt edit");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(knight);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const workspace = page.getByRole("region", { name: "Image editor" });
    await activate(workspace.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Knight");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    const revisionId = await approval
      .locator(".approval-receipt-revision")
      .getAttribute("title");
    const assetId = await approval
      .locator(".approval-receipt-asset")
      .getAttribute("title");
    if (revisionId === null || assetId === null) {
      throw new Error("Missing original approval identity");
    }
    await s.capture("knight-approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await expect(approval).toBeHidden();

    const assets = resolve(s.projectFolder, "assets");
    const savedRevision = readdirSync(assets).find((entry) =>
      entry.startsWith("revision-")
    );
    if (savedRevision === undefined) {
      throw new Error("Missing saved Revision");
    }
    const revisionDir = resolve(assets, savedRevision);
    const originalPng = resolve(revisionDir, "result.png");
    const originalRecord = resolve(revisionDir, "result.generation.json");
    const original = readFileSync(originalPng);
    const record = readFileSync(originalRecord);
    expect(JSON.parse(record.toString("utf-8"))).toMatchObject({
      assetId,
      revisionId,
    });
    await workspace
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: "Knight", exact: true }).click();
    const revision = page.getByRole("article", {
      name: `Revision ${revisionId}`,
    });
    const delivery = resolve(s.root, "delivered-knight.png");
    await s.saveTo(delivery);
    await activate(revision.getByRole("button", { name: "Review export" }));
    const exportPanel = page.getByRole("region", { name: "PNG export" });
    await activate(
      exportPanel.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      exportPanel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    const delivered = readFileSync(delivery);
    await s.capture("original-png-delivered");
    await activate(
      exportPanel.getByRole("button", { name: "Library", exact: true })
    );

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Prompt" })
      .fill("Generate another knight");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await activate(
      revision.getByRole("button", { name: "AI edit…", exact: true })
    );
    const source = page.getByRole("region", { name: "Source Revision" });
    await expect(source.getByText(revisionId, { exact: true })).toBeVisible();
    await expect(
      source.getByRole("img", { name: "Selected approved Revision" })
    ).toHaveAttribute(
      "src",
      `data:image/png;base64,${original.toString("base64")}`
    );
    await s.capture("edit-entry-prompt");
    await expect(page.getByRole("textbox", { name: "Prompt" })).toHaveValue("");
    await expect(page.getByLabel("Draft request")).toContainText(
      "New Revision"
    );
    const prompt = "Make the sword blue";
    await page.getByRole("textbox", { name: "Prompt" }).fill(prompt);
    await expect(source).toContainText("Knight");
    await s.capture("edit-composer-with-source-revision");
    const previous = readdirSync(assets);
    await activate(page.getByRole("button", { name: "Generate 1 edit" }));
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
    await s.capture("edit-job-completed");
    const unavailablePng = `${originalPng}.away`;
    renameSync(originalPng, unavailablePng);
    await reviewSelected(page);
    const unavailable = page.getByRole("alert").filter({
      hasText: "The Source Revision is unavailable for approval.",
    });
    await expect(unavailable).toBeVisible();
    await s.capture("recorded-candidate-source-unavailable");
    renameSync(unavailablePng, originalPng);
    await activate(unavailable.getByRole("button", { name: "Retry" }));
    await expect(unavailable).toBeHidden();
    const candidate = await reviewedResultId(page);
    expect(previous).not.toContain(candidate);
    await expect(approveButton(page)).toBeEnabled();
    await s.capture("blue-sword-candidate-review");
    await activate(approveButton(page));
    const proposed = page.getByRole("dialog", { name: "Approve new Revision" });
    await expect(proposed).toContainText(
      `Knight · R-${revisionId.slice(0, 4).toUpperCase()}`
    );
    await s.capture("named-parent-in-approval");
    await activate(
      proposed.getByRole("button", { name: "Cancel", exact: true })
    );
    const shortCandidate = `C-${candidate.slice(0, 4).toUpperCase()}`;
    await expect(page.getByText(/Prepared · 32 × 32/u).first()).toBeVisible();
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    await expect(workspace).toHaveAttribute("data-result-id", candidate);
    await s.capture("same-candidate-from-jobs");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^Candidates [0-9]+$/u }).click();
    await page
      .getByRole("button", {
        name: new RegExp(`AI Candidate ${candidate.slice(0, 8)}`, "u"),
      })
      .first()
      .click();
    const inspector = page.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(inspector).toContainText(shortCandidate);
    await expect(inspector).toContainText(/Source pixels.*1,?254.*1,?254/u);
    await s.capture("same-candidate-in-library");
    await activate(
      inspector.getByRole("button", {
        name: "Inspect target size",
      })
    );
    await expect(workspace).toHaveAttribute("data-result-id", candidate);
    await s.capture("same-candidate-from-library");
    const parentLabel = `Knight · R-${revisionId.slice(0, 4).toUpperCase()}`;
    await expect(
      workspace.getByText(`AI Candidate · Edit of ${parentLabel}`, {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      workspace.getByRole("region", { name: "After image" })
    ).toContainText("32×32");

    const generatedSource = readdirSync(assets).find((entry) => {
      const png = resolve(assets, entry, "source.png");
      return (
        !previous.includes(entry) &&
        existsSync(png) &&
        readFileSync(png).equals(edited)
      );
    });
    if (generatedSource === undefined) {
      throw new Error("Missing saved fake Codex output");
    }
    const result = resolve(assets, generatedSource, "source.png");
    const sourceRecord = resolve(
      assets,
      generatedSource,
      "source.generation.json"
    );
    const resultRecord = resolve(assets, candidate, "result.generation.json");
    const reviewRecord = existsSync(resultRecord) ? resultRecord : sourceRecord;
    expect(JSON.parse(readFileSync(reviewRecord, "utf-8"))).toMatchObject({
      resultId: candidate,
      sourcePath: `assets/${generatedSource}/source.png`,
      sourceSha256: sha256(edited),
      assetId: null,
      revisionId: null,
    });
    expect(readFileSync(result)).toEqual(edited);
    expect(JSON.parse(readFileSync(sourceRecord, "utf-8"))).toMatchObject({
      assetId: null,
      revisionId: null,
      sha256: sha256(edited),
      lineage: [revisionId],
      generation: {
        prompt,
        references: [
          {
            role: "editSource",
            assetId,
            revisionId,
            sourceVersion: revisionId,
            sha256: sha256(original),
          },
        ],
        sentReferences: [
          { role: "editSource", revisionId, sha256: sha256(original) },
        ],
      },
    });
    expect(readFileSync(originalPng)).toEqual(original);
    expect(readFileSync(originalRecord)).toEqual(record);
    expect(readFileSync(delivery)).toEqual(delivered);
    expect(
      readdirSync(assets).filter((entry) => entry.startsWith("revision-"))
    ).toEqual([savedRevision]);
    copyFileSync(result, test.info().outputPath("blue-sword-candidate.png"));
    copyFileSync(delivery, test.info().outputPath("original-delivery.png"));
    s.note(
      `Candidate ${candidate} links to assets/${generatedSource}/source.png, which matches the fake provider fixture and its SHA-256. The Generation Record links the prompt and sent reference hash to Revision ${revisionId}. The existing export, Revision PNG and Revision record stayed byte-identical while the Candidate awaited approval.`
    );
  } finally {
    await s.close();
  }
});
