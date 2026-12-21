import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { WritePngInput, WritePngRequest } from "@gameartcraft/contracts";
import type { BrowserWindow, SaveDialogOptions } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createExportDestinationChooser } from "../src/main/ipc/export-destination";
import { createExportSelection } from "../src/worker/export-selection";

const electron = vi.hoisted(() => ({
  getPath: vi.fn<(name: string) => string>(),
  showSaveDialog:
    vi.fn<
      (
        window: unknown,
        options: SaveDialogOptions
      ) => Promise<{ canceled: boolean; filePath?: string }>
    >(),
  showMessageBox:
    vi.fn<
      (
        window: unknown,
        options: { detail?: string; message: string }
      ) => Promise<{ response: number; checkboxChecked: boolean }>
    >(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- the stub replaces only dialog, not Electron's full Dialog type.
vi.mock("electron", () => ({
  app: { getPath: electron.getPath },
  dialog: electron,
}));

const projectId = "0f0f8c8e-8f6b-4a55-9a3c-6f1f2b2c9d01";
const revisionId = "0fd6f459-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the chooser only forwards the window to dialog.
const window = {} as BrowserWindow;

function onPlatform(value: NodeJS.Platform) {
  Object.defineProperty(process, "platform", { value });
}

function setup(folder: string) {
  const projectFolder = join(folder, "Downloads");
  const saveFolder = join(folder, "Desktop");
  mkdirSync(projectFolder);
  mkdirSync(saveFolder);
  electron.getPath.mockImplementation((name) =>
    name === "desktop" ? saveFolder : join(folder, "Pictures")
  );
  const worker = createExportSelection(
    async () => await Promise.resolve(true),
    async () => await Promise.resolve(null)
  );
  const bridge = {
    getExportSaveFolder: vi
      .fn<() => Promise<{ projectFolder: string; saveFolder: string }>>()
      .mockResolvedValue({ projectFolder, saveFolder }),
    checkExportDestination: vi
      .fn<() => Promise<{ Ok: null } | { Err: "DESTINATION_INSIDE_PROJECT" }>>()
      .mockResolvedValue({ Ok: null }),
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
    projectFolder,
    saveFolder,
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

  it("opens Save with an absolute filename outside the project", async () => {
    const { choose, saveFolder } = setup(folder);
    electron.showSaveDialog.mockResolvedValue({ canceled: true });
    await choose({ projectId, revisionId, suggestedName: "knight.png" });
    expect(electron.showSaveDialog.mock.lastCall?.[1].defaultPath).toBe(
      join(saveFolder, "knight.png")
    );
  });

  it.each(["save", "cancel"])(
    "warns about the project folder and reopens Save before the user can %s",
    async (action) => {
      const { bridge, choose, projectFolder, saveFolder } = setup(folder);
      const file = join(saveFolder, "knight.png");
      bridge.checkExportDestination.mockResolvedValueOnce({
        Err: "DESTINATION_INSIDE_PROJECT",
      });
      electron.showSaveDialog
        .mockResolvedValueOnce({
          canceled: false,
          filePath: join(projectFolder, "knight.png"),
        })
        .mockResolvedValueOnce(
          action === "cancel"
            ? { canceled: true }
            : { canceled: false, filePath: file }
        );
      const result = await choose({
        projectId,
        revisionId,
        suggestedName: "knight.png",
      });
      expect(electron.showSaveDialog).toHaveBeenCalledTimes(2);
      expect(electron.showMessageBox.mock.lastCall?.[1].message).toContain(
        "Downloads"
      );
      expect(electron.showSaveDialog.mock.lastCall?.[1].defaultPath).toBe(file);
      expect(result?.path ?? null).toBe(action === "cancel" ? null : file);
      expect(bridge.selectExportDestination.mock.calls).toStrictEqual(
        action === "cancel" ? [] : [[result?.selectionId, file, null]]
      );
    }
  );

  it("trusts the macOS save panel's replace confirmation", async () => {
    onPlatform("darwin");
    const file = join(folder, "knight.png");
    writeFileSync(file, "existing");
    electron.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: file,
    });
    const { choose } = setup(folder);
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
    const { choose } = setup(folder);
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
    const { bridge, choose, failValidation } = setup(folder);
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
    const { choose } = setup(folder);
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
    const { choose, failValidation } = setup(folder);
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
    const { choose } = setup(folder);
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
    const { choose, close, failValidation } = setup(folder);
    const first = await choose({ projectId, revisionId });
    const retrySelectionId = first?.selectionId ?? "";
    await failValidation(retrySelectionId);
    close();
    await expect(
      choose({ projectId, revisionId, retrySelectionId })
    ).rejects.toThrow("Export retry destination unavailable");
  });
});
