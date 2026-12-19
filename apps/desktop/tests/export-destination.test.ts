import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { WritePngInput, WritePngRequest } from "@gameartcraft/contracts";
import type { BrowserWindow } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createExportDestinationChooser } from "../src/main/ipc/export-destination";
import { createExportSelection } from "../src/worker/export-selection";

const electron = vi.hoisted(() => ({
  showSaveDialog:
    vi.fn<() => Promise<{ canceled: boolean; filePath?: string }>>(),
  showMessageBox:
    vi.fn<
      (
        window: unknown,
        options: { detail?: string }
      ) => Promise<{ response: number; checkboxChecked: boolean }>
    >(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- the stub replaces only dialog, not Electron's full Dialog type.
vi.mock("electron", () => ({ dialog: electron }));

const projectId = "0f0f8c8e-8f6b-4a55-9a3c-6f1f2b2c9d01";
const revisionId = "0fd6f459-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the chooser only forwards the window to dialog.
const window = {} as BrowserWindow;

function onPlatform(value: NodeJS.Platform) {
  Object.defineProperty(process, "platform", { value });
}

function setup() {
  const worker = createExportSelection(
    async () => await Promise.resolve(true),
    async () => await Promise.resolve(null)
  );
  const bridge = {
    getExportReceipt: vi.fn<() => Promise<null>>().mockResolvedValue(null),
    async reserveExport(input: WritePngInput, retry?: string) {
      const result = await worker.receive({
        type: "export:reserve",
        input: retry === undefined ? input : { ...input, selectionId: retry },
        retry: retry !== undefined,
      });
      return typeof result === "string" ? result : null;
    },
    async getExportRetryDestination(input: WritePngRequest) {
      const result = await worker.receive({
        type: "export:retry-destination",
        input,
      });
      return result !== null && typeof result === "object" && "file" in result
        ? result
        : null;
    },
    selectExportDestination: vi.fn<
      (
        id: string,
        file: string,
        confirmedVersion: string | null
      ) => Promise<boolean>
    >(
      async (id: string, file: string, confirmedVersion: string | null) =>
        (await worker.receive({
          type: "export:destination",
          id,
          file,
          confirmedVersion,
        })) === true
    ),
  };
  return {
    bridge,
    choose: createExportDestinationChooser(window, bridge),
    close: () => {
      worker.clear();
    },
    failValidation: async (selectionId: string) =>
      await worker.write(
        { projectId, revisionId, selectionId },
        async () => await Promise.resolve({ Err: "VALIDATION_FAILED" })
      ),
  };
}

describe("Export destination chooser", () => {
  let folder: string;
  let platform: PropertyDescriptor | undefined;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "gac-export-destination-"));
    platform = Object.getOwnPropertyDescriptor(process, "platform");
    electron.showMessageBox.mockResolvedValue({
      response: 1,
      checkboxChecked: false,
    });
  });

  afterEach(() => {
    if (platform) {
      Object.defineProperty(process, "platform", platform);
    }
    rmSync(folder, { recursive: true, force: true });
    vi.resetAllMocks();
  });

  it("trusts the macOS save panel's replace confirmation", async () => {
    onPlatform("darwin");
    const file = join(folder, "knight.png");
    writeFileSync(file, "existing");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { choose } = setup();
    const selection = await choose({ projectId, revisionId });
    expect(selection).toStrictEqual(
      expect.objectContaining({ path: file, replacesExisting: true })
    );
    expect(electron.showMessageBox).not.toHaveBeenCalled();
  });

  it("asks before replacing a save-dialog path off macOS, naming the R label", async () => {
    onPlatform("linux");
    const file = join(folder, "knight.png");
    writeFileSync(file, "existing");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { choose } = setup();
    await choose({ projectId, revisionId, revisionLabel: "R1" });
    expect(electron.showMessageBox).toHaveBeenCalledOnce();
    expect(electron.showMessageBox.mock.lastCall?.[1].detail).toBe(
      `Write R1 to ${file}.`
    );
  });

  it("retries the issued path without reopening Save or asking twice", async () => {
    onPlatform("linux");
    const file = join(folder, "knight.png");
    writeFileSync(file, "existing");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { bridge, choose, failValidation } = setup();
    const first = await choose({ projectId, revisionId, revisionLabel: "R1" });
    const retrySelectionId = first?.selectionId ?? "";
    await failValidation(retrySelectionId);
    const retry = await choose({
      projectId,
      revisionId,
      revisionLabel: "R1",
      retrySelectionId: first?.selectionId,
    });
    expect(retry).toMatchObject({
      path: file,
      replacesExisting: true,
    });
    expect(retry?.selectionId).not.toBe(first?.selectionId);
    expect(electron.showSaveDialog).toHaveBeenCalledOnce();
    expect(electron.showMessageBox).toHaveBeenCalledOnce();
    const firstVersion = bridge.selectExportDestination.mock.calls[0]?.[2];
    expect(bridge.selectExportDestination).toHaveBeenLastCalledWith(
      retry?.selectionId,
      file,
      firstVersion
    );
  });

  it("requires a validation failure before retrying an issued selection", async () => {
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: join(folder, "knight.png"),
    });
    const { choose } = setup();
    const first = await choose({ projectId, revisionId });
    await expect(
      choose({ projectId, revisionId, retrySelectionId: first?.selectionId })
    ).rejects.toThrow("Export retry destination unavailable");
  });

  it("asks again on retry when the file changed since it was confirmed", async () => {
    onPlatform("darwin");
    const file = join(folder, "knight.png");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { choose, failValidation } = setup();
    const first = await choose({ projectId, revisionId });
    await failValidation(first?.selectionId ?? "");
    writeFileSync(file, "appeared meanwhile");
    await choose({
      projectId,
      revisionId,
      retrySelectionId: first?.selectionId,
    });
    expect(electron.showMessageBox).toHaveBeenCalledOnce();
  });

  it("refuses a retry for a selection it did not issue", async () => {
    const { choose } = setup();
    await expect(
      choose({
        projectId,
        revisionId,
        retrySelectionId: "11111111-1111-4111-8111-111111111111",
      })
    ).rejects.toThrow("Export retry destination unavailable");
    expect(electron.showSaveDialog).not.toHaveBeenCalled();
  });

  it("invalidates a failed selection when the project closes", async () => {
    const file = join(folder, "knight.png");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { choose, close, failValidation } = setup();
    const first = await choose({ projectId, revisionId });
    const retrySelectionId = first?.selectionId ?? "";
    await failValidation(retrySelectionId);
    close();
    await expect(
      choose({ projectId, revisionId, retrySelectionId })
    ).rejects.toThrow("Export retry destination unavailable");
  });
});
