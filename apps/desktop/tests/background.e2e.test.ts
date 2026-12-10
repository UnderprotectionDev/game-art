import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
);

test("offline chroma-key publishes an immutable local Candidate and reloads its preserved PNG", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  const bin = resolve(root, "bin");
  mkdirSync(folder, { recursive: true });
  mkdirSync(bin);
  const marker = resolve(root, "provider-called");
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
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  try {
    const page = await app.firstWindow();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline background");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await expect(
      page.getByText("Opaque pixels — no native transparency.")
    ).toBeVisible();
    const [sourceId] = readdirSync(resolve(folder, "assets"));
    if (sourceId === undefined) {
      throw new Error("Missing original Source");
    }
    const source = resolve(folder, "assets", sourceId, "source.png");
    const sourceRecord = resolve(
      folder,
      "assets",
      sourceId,
      "source.generation.json"
    );
    const originalRecord = readFileSync(sourceRecord);
    await page
      .getByRole("textbox", { name: "Background color (hex)" })
      .fill("#1ed250");
    await page.getByRole("button", { name: "Apply Chroma-key" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Background result preview" })
    ).toBeVisible();
    await expect(page.getByText("Pre-threshold PNG preserved")).toBeVisible();
    const id = readdirSync(resolve(folder, "assets")).find(
      (entry) => entry !== sourceId
    );
    if (id === undefined) {
      throw new Error("Missing background Candidate");
    }
    const result = readFileSync(resolve(folder, "assets", id, "result.png"));
    const preserved = readFileSync(
      resolve(folder, "assets", id, "pre-threshold.png")
    );
    const rgba = await page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: "image/png" })
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return {
          background: [...context.getImageData(0, 0, 1, 1).data],
          core: [...context.getImageData(15, 15, 1, 1).data],
          tip: [...context.getImageData(30, 6, 1, 1).data],
        };
      },
      [...result]
    );
    expect(rgba).toEqual({
      background: [0, 0, 0, 0],
      core: [146, 175, 192, 255],
      tip: [209, 226, 235, 255],
    });
    expect(preserved).toEqual(result);
    expect(readFileSync(source)).toEqual(readFileSync(fixture));
    expect(readFileSync(sourceRecord)).toEqual(originalRecord);
    await page.getByRole("button", { name: "Close Project" }).press("Enter");
    await expect(page.getByText("No folder selected")).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Background result preview" })
    ).toBeVisible();
    expect(
      readFileSync(resolve(folder, "assets", id, "pre-threshold.png"))
    ).toEqual(preserved);
    await page
      .getByRole("tab", { name: "Generate & Jobs", exact: true })
      .click();
    await expect(page.getByText("No generation jobs yet.")).toBeVisible();
    expect(existsSync(marker)).toBeFalsy();
  } finally {
    await app.close();
  }
});
