import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { createPalette } from "./art-direction-helpers";
import { closeApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";

const png = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/palette-lock.png"
);

for (const operation of ["import", "palette lock", "save palette"] as const) {
  test(`retries ${operation} after the worker's reply is lost`, async () => {
    const desktop = resolve(import.meta.dirname, "..");
    const executablePath: unknown = createRequire(import.meta.url)("electron");
    if (typeof executablePath !== "string") {
      throw new TypeError("Electron binary path is unavailable");
    }
    const project = test.info().outputPath("project");
    mkdirSync(project, { recursive: true });
    const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
    const env = offlineCodexEnvironment(test.info().outputPath("codex-bin"));
    const app = await electron.launch(
      process.env.PACKAGED_SMOKE === "1"
        ? {
            executablePath: resolve(
              desktop,
              "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
            ),
            args: [userDataArg],
            env,
          }
        : { executablePath, args: [desktop, userDataArg], env }
    );
    try {
      const page = await app.firstWindow();
      page.setDefaultTimeout(5000);
      await expect(
        page.getByRole("button", { name: "Create project", exact: true })
      ).toBeVisible();
      await page.addInitScript(() => {
        let connection = 0;
        window.addEventListener("message", (event: MessageEvent) => {
          const [port] = event.ports;
          if (event.data !== "core:port" || port === undefined) {
            return;
          }
          connection += 1;
          const portId = String(connection);
          document.documentElement.dataset.corePort = portId;
          port.addEventListener("message", (reply) => {
            const root = document.documentElement;
            if (root.dataset.dropCoreReplies === portId) {
              reply.stopImmediatePropagation();
              root.dataset.droppedCoreReply = "true";
            }
          });
        });
      });
      await page.reload();
      await page.context().setOffline(true);
      const pick = async (path: string) => {
        await app.evaluate(({ dialog }, filePath) => {
          dialog.showOpenDialog = async () =>
            await Promise.resolve({ canceled: false, filePaths: [filePath] });
        }, path);
      };
      await pick(project);
      await activate(
        page.getByRole("button", { name: "Create project", exact: true })
      );
      await page
        .getByRole("textbox", { name: "Project name" })
        .fill("Action retry");
      await page.getByRole("button", { name: "Choose folder" }).press("Enter");
      const create = page.getByRole("button", { name: "Create Project" });
      await expect(create).toBeEnabled();
      await create.press("Enter");
      await expect(page.getByText("Writable", { exact: true })).toBeVisible();

      const assets = () => {
        const folder = resolve(project, "assets");
        return existsSync(folder)
          ? readdirSync(folder).filter((id) => !id.startsWith("."))
          : [];
      };
      const records = () => {
        if (operation !== "save palette") {
          return assets();
        }
        const folder = resolve(project, "palettes");
        return existsSync(folder)
          ? readdirSync(folder).filter((name) => name.endsWith(".json"))
          : [];
      };
      const editor = page.getByRole("region", { name: "Image editor" });
      const library = page.getByRole("tab", { name: "Library", exact: true });
      const artDirection = page.getByRole("tab", {
        name: "Art Direction",
        exact: true,
      });
      // Clicks wait for animation frames, which can stall for seconds on a cold
      // CI display. Use activate() here, not click().
      const browseLibrary = async () => {
        if (await editor.isVisible()) {
          await activate(
            editor
              .getByRole("navigation", { name: "Editor location" })
              .getByTitle("Back to Library")
          );
        }
        await activate(library);
      };
      const prepareImport = async () => {
        await browseLibrary();
        await pick(png);
        await activate(
          page.getByRole("button", { name: "Import PNG" }).first()
        );
        await expect(
          page.getByRole("img", { name: "Selected PNG preview" })
        ).toBeVisible();
        // The lost reply hid an import that did reach the Project.
        const again = page.getByRole("button", { name: "Import again" });
        if (assets().length > 0) {
          await activate(again);
        }
        return page.getByRole("button", { name: "Import and edit" });
      };

      let sourceId = "";
      if (operation === "palette lock") {
        await activate(artDirection);
        await createPalette(page, "Retry palette", ["#000000", "#FF0000"]);
        const confirm = await prepareImport();
        await confirm.press("Enter");
        await expect(editor).toBeVisible();
        [sourceId = ""] = assets();
      }
      const prepare = async () => {
        if (operation === "import") {
          return await prepareImport();
        }
        if (operation === "save palette") {
          await activate(artDirection);
          await activate(
            page
              .getByRole("complementary", { name: "Art Direction records" })
              .getByRole("button", { name: "New palette", exact: true })
          );
          await page
            .getByRole("textbox", { name: "Palette name" })
            .fill("Retry palette");
          await page.getByRole("textbox", { name: "Hex" }).fill("000000");
          return page.getByRole("button", { name: "Save palette" });
        }
        if (
          !(await editor.isVisible()) ||
          (await editor.getAttribute("data-result-id")) !== sourceId
        ) {
          await browseLibrary();
          // The locked result stands in for its Source under Candidates.
          await activate(page.getByRole("button", { name: /^Imported PNGs/u }));
          await activate(
            page
              .getByRole("complementary", { name: "Selected result" })
              .getByRole("button", { name: "Edit original" })
          );
          await expect(editor).toHaveAttribute("data-result-id", sourceId);
        }
        await activate(
          editor
            .getByRole("toolbar", { name: "Editor tools" })
            .getByRole("button", { name: "Palette", exact: true })
        );
        const inspector = page.locator(
          ".editor-tool-mount:not([hidden]) .editor-inspector"
        );
        await inspector
          .getByRole("combobox", { name: "Palette" })
          .selectOption({
            label: "Retry palette · 2 colors",
          });
        const lock = inspector.getByRole("switch", { name: /Palette Lock/u });
        await activate(lock);
        return inspector.getByRole("button", { name: "Apply lock" });
      };
      const initial = records();
      const first = await prepare();
      await expect(first).toBeEnabled();
      await page.evaluate(() => {
        const { dataset } = document.documentElement;
        if (dataset.corePort === undefined) {
          throw new Error("Core message port was not intercepted");
        }
        dataset.dropCoreReplies = dataset.corePort;
      });
      await first.press("Enter");
      await expect.poll(() => records()).toHaveLength(initial.length + 1);
      await expect(page.locator("html")).toHaveAttribute(
        "data-dropped-core-reply",
        "true"
      );
      const committed = records();
      await app.evaluate(({ app: electronApp }) => {
        const worker = electronApp
          .getAppMetrics()
          .find((metric) => metric.name === "GameArtCraft Core");
        if (!worker) {
          throw new Error("Core utility process not found");
        }
        process.kill(worker.pid, "SIGKILL");
      });
      await pick(project);
      await page.getByRole("button", { name: "Open Project" }).press("Enter");
      await expect(page.getByText("Writable", { exact: true })).toBeVisible();

      const submit = async () => {
        const button = await prepare();
        await expect(button).toBeEnabled();
        await button.press("Enter");
        if (operation === "save palette") {
          await expect(page.getByText("Saved to project")).toBeVisible();
        } else if (operation === "palette lock") {
          await expect(
            page
              .locator(".editor-tool-mount:not([hidden])")
              .getByText("Palette Lock · Retry palette · saved")
          ).toBeVisible();
        } else {
          await expect(editor).toBeVisible();
        }
      };
      await submit();
      expect(records()).toEqual(committed);
      await submit();
      expect(records()).toHaveLength(committed.length + 1);
      expect(records()).toEqual(expect.arrayContaining(committed));
    } finally {
      await closeApp(app);
    }
  });
}
