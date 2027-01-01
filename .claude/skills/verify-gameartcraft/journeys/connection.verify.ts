import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";

test("diagnose a missing Codex executable, select the fake CLI and verify the image tool", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Connection check");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));

    const entry = page.getByRole("button", {
      name: "AI Connection",
      exact: true,
    });
    const unverified =
      "Image tool availability is not verified. It will be verified with your first generation.";
    const codexTooltip = page.getByTitle(unverified, { exact: true });
    await activate(entry);
    const connection = page.getByRole("region", {
      name: "AI Connection",
      exact: true,
    });
    const status = connection.getByRole("region", { name: "Codex connection" });
    await expect(status.getByText("Connected", { exact: true })).toBeVisible();
    await expect(status.getByText(unverified)).toBeVisible();
    await expect(codexTooltip).toContainText("Connected");
    await s.capture("first-job-verification-pending");
    await page.keyboard.press("Escape");
    await expect(entry).toBeFocused();
    await activate(entry);

    const choose = connection.getByRole("button", {
      name: "Choose Codex executable",
      exact: true,
    });
    await s.pickPath(resolve(s.root, "missing-codex"));
    await activate(choose);
    await expect(status.getByText("Not found", { exact: true })).toBeVisible();
    if (process.platform === "win32") {
      await expect(status).toContainText("codex.exe");
      await expect(status).not.toContainText(/Finder|Dock/u);
    }
    await expect(
      status.getByRole("button", { name: "Choose Codex executable…" })
    ).toBeEnabled();
    await s.capture("missing-executable-remediation");

    await activate(connection.getByRole("button", { name: "Back to Library" }));
    await expect(entry).toBeFocused();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const workspaceEntry = page.getByRole("button", {
      name: "Open AI Connection",
      exact: true,
    });
    const backToGenerate = connection.getByRole("button", {
      name: "Back to Generate",
    });
    await activate(workspaceEntry);
    await page.keyboard.press("Escape");
    await expect(workspaceEntry).toBeFocused();
    await activate(workspaceEntry);
    await activate(backToGenerate);
    await expect(workspaceEntry).toBeFocused();
    await activate(workspaceEntry);

    const executable = resolve(
      s.providerBin,
      process.platform === "win32" ? "codex.exe" : "codex"
    );
    await s.pickPath(executable);
    await activate(
      status.getByRole("button", { name: "Choose Codex executable…" })
    );
    await expect(status.getByText("Connected", { exact: true })).toBeVisible();
    const diagnostics = connection.getByRole("region", {
      name: "Connection details",
    });
    await expect(diagnostics.getByText(/0\.174\.0/u).first()).toBeVisible();
    if (process.platform === "win32") {
      const selected = `& '${executable.replaceAll("'", "''")}'`;
      await expect(connection.locator(".connection-command code")).toHaveText(
        `PS> ${selected} logout; if ($?) { ${selected} login }`
      );
    }
    await s.capture("selected-cli-diagnosed");

    await activate(backToGenerate);
    await expect(workspaceEntry).toHaveCount(0);
    await expect(entry).toBeFocused();
    s.note(
      "Escape and Back restored focus to the opener. After the Generate opener disappeared, Back focused the status bar entry."
    );
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page.getByLabel("Prompt", { exact: true }).fill("A tiny knight icon");
    const generate = page.getByRole("button", {
      name: "Generate 1 candidate",
      exact: true,
    });
    await expect(generate).toBeEnabled();
    await s.capture("first-generation-ready");
    s.plan(1, "pending");
    await activate(generate);
    const stage = page.getByRole("region", { name: "Generation Jobs" });
    const slots = stage.getByRole("list", { name: "Candidate slots" });
    const detail = page.getByRole("region", { name: "Job detail" });
    try {
      await expect(slots).toBeVisible();
      await expect(
        stage.getByText("Waiting for first candidate", { exact: true })
      ).toBeVisible();
      await expect(slots.getByRole("listitem")).toHaveCount(1);
      await expect(slots.getByText("drawing", { exact: true })).toBeVisible();
      await expect(
        stage.getByText("Checking the image tool", { exact: true })
      ).toHaveCount(0);
      const locked = page.getByRole("button", {
        name: "Generate again",
        exact: true,
      });
      await expect(locked).toBeDisabled();
      await expect(
        page.getByText("Waiting for the first job to verify the image tool.", {
          exact: true,
        })
      ).toBeVisible();
      await expect(locked).toHaveAccessibleDescription(
        "Waiting for the first job to verify the image tool."
      );
      await s.capture("first-job-waiting");
      await activate(
        stage.getByRole("button", { name: "View job", exact: true })
      );
      await expect(detail).toBeVisible();
      await s.capture("opened-first-job-before-verification");
    } finally {
      s.release(1);
      await expect(
        stage
          .getByRole("button", { name: "Review candidates" })
          .or(page.getByText("1 to review", { exact: true }).first())
          .first()
      ).toBeVisible();
    }
    await activate(entry);
    await expect(
      connection.getByText(/Image tool verified in a turn/u)
    ).toBeVisible();
    await expect(codexTooltip).toHaveCount(0);
    await s.capture("image-tool-verified");

    const enable = connection.getByRole("switch", { name: "Enable Codex" });
    await activate(enable);
    await expect(enable).toHaveAttribute("aria-checked", "false");
    await s.capture("codex-disabled");
    await activate(enable);
    await expect(status.getByText("Connected", { exact: true })).toBeVisible();
    await s.capture("codex-reenabled");
    await expect(
      connection.getByText("Last image job in this session", { exact: true })
    ).toBeVisible();
    await expect(
      connection.getByText("No job observed", {
        exact: true,
      })
    ).toBeVisible();
    await activate(connection.getByRole("button", { name: "Back to Jobs" }));
    await expect(
      page.getByRole("region", { name: "Job detail" })
    ).toBeVisible();
    await expect(
      page.getByText("1 to review", { exact: true }).first()
    ).toBeVisible();
    await s.capture("job-history-still-present");

    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "1"
    );
    s.note(
      "The first unverified turn used the normal waiting stage. View job opened its detail before the fake returned an image."
    );
    s.note("The isolated fake Codex recorded exactly one submitted turn.");
  } finally {
    await s.close();
  }
});
