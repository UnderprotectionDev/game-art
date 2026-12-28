// @vitest-environment jsdom
import type {
  BackgroundCutoutPreviewResult,
  BackgroundInspection,
  contract,
} from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createStore } from "@tanstack/react-store";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundInspectionResultSchema } from "../../../packages/contracts/src";
import fixture from "../../../packages/contracts/tests/fixtures/background.json";
import { imageCenter } from "../src/renderer/features/editor/canvas/stage-pan";
import { initialEditorState } from "../src/renderer/features/editor/store/editor-store";
import type { EditorState } from "../src/renderer/features/editor/store/editor-store";
import { AlphaTool } from "../src/renderer/features/editor/ui/workspace/alpha-tool";
import { CutoutTool } from "../src/renderer/features/editor/ui/workspace/cutout-tool";
import { EditorEnvProvider } from "../src/renderer/features/editor/ui/workspace/editor-env";
import type { EditorEnv } from "../src/renderer/features/editor/ui/workspace/editor-env";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";

const parsed = backgroundInspectionResultSchema.parse({
  Ok: fixture.overLimitInspection,
});
if (!("Ok" in parsed)) {
  throw new Error("The over-limit fixture is an inspection");
}
const overLimit = parsed.Ok;
const softEdge: BackgroundInspection = {
  ...fixture.softEdgeInspection,
  sampleColor: overLimit.sampleColor,
};
type BackgroundCutoutPreview = Extract<
  BackgroundCutoutPreviewResult,
  { Ok: unknown }
>["Ok"];
const nativeOverLimit: BackgroundInspection = {
  hasTransparency: true,
  hasPartialAlpha: true,
  hasVisiblePixels: true,
  exceedsProcessingLimit: true,
};

function open(
  Tool: ComponentType,
  inspection: BackgroundInspection,
  hd = false,
  preview?: BackgroundCutoutPreview,
  steps: EditorState["steps"] = [],
  onEditOriginal?: () => void
) {
  const requests: string[] = [];
  const cutouts: unknown[] = [];
  const client: CoreQueryUtils = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async (path, input) => {
        const name = path.at(-1) ?? "";
        requests.push(name);
        if (name === "previewBackgroundCutout" && preview !== undefined) {
          cutouts.push(input);
          return await Promise.resolve(preview);
        }
        // The image itself can be read.
        if (name === "preview") {
          return await Promise.resolve("data:image/png;base64,");
        }
        // A saved cutout of an imported PNG.
        if (onEditOriginal !== undefined && name === "record") {
          return await Promise.resolve({ origin: "import", steps: [] });
        }
        if (onEditOriginal !== undefined && name === "gridInputPreview") {
          return await Promise.resolve("data:image/png;base64,");
        }
        return name === "inspectBackground"
          ? await Promise.resolve(inspection)
          : await Promise.reject(new Error("Unavailable in this test"));
      },
    })
  );
  const env: EditorEnv = {
    store: createStore({ ...initialEditorState(), steps }),
    focus: createStore(imageCenter),
    editorId: "editor",
    isOpen: () => true,
    input: { ...fixture.result.candidate, width: 8192, height: 4096 },
    projectId: fixture.input.projectId,
    editing: client.editing,
    styles: client.styles,
    assets: client.assets,
    catalog: client.library,
    identity: {
      kind: "candidate",
      breadcrumb: "Library",
      title: "Large image",
      subtitle: "",
      inputLabel: "Source",
    },
    hd,
    online: true,
    approvedCandidateIds: new Set(),
    renderApproval: () => null,
    cancelLeave: vi.fn<() => void>(),
    pendingChanges: createStore({}),
    onBack: vi.fn<() => void>(),
    onEditOriginal,
  };
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <EditorEnvProvider value={env}>
        <Tool />
      </EditorEnvProvider>
    </QueryClientProvider>
  );
  return Object.assign(requests, { cutouts });
}

describe("background tools", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn<() => void>();
        disconnect = vi.fn<() => void>();
      }
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("explains the limit when Cutout opens and requests no preview", async () => {
    const requests = open(CutoutTool, overLimit);
    await expect(
      screen.findAllByText(/up to 16,777,216 pixels/u)
    ).resolves.not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Apply cutout" })).toBeNull();
    expect(requests).not.toContain("previewBackgroundCutout");
    expect(requests).not.toContain("applyBackground");
  });

  it("previews the same image when it is within the limit", async () => {
    const { exceedsProcessingLimit: _, ...withinLimit } = overLimit;
    const requests = open(CutoutTool, withinLimit);
    await waitFor(() => {
      expect(requests).toContain("previewBackgroundCutout");
    });
    expect(screen.queryByText(/up to 16,777,216 pixels/u)).toBeNull();
  });

  it("starts from the suggested color distance and keeps it editable", async () => {
    const { separatePieces: _, ...preview } = fixture.cutoutPreview;
    const { cutouts } = open(CutoutTool, softEdge, false, preview);
    const distance = await screen.findByRole("textbox", {
      name: /Color distance/u,
    });
    expect(distance).toHaveProperty("value", "16");
    expect(screen.getByText(/Set for this image/u)).toBeDefined();
    await userEvent.clear(distance);
    await userEvent.type(distance, "7");
    await waitFor(() => {
      expect(cutouts.at(-1)).toMatchObject({
        method: { chromaKey: { color: [30, 210, 80], tolerance: 7 } },
      });
    });
    expect(screen.queryByText(/Set for this image/u)).toBeNull();
  });

  it("offers a better distance next to the pieces a smaller one leaves", async () => {
    const { cutouts } = open(
      CutoutTool,
      softEdge,
      false,
      fixture.cutoutPreview
    );
    const distance = await screen.findByRole("textbox", {
      name: /Color distance/u,
    });
    await userEvent.clear(distance);
    await userEvent.type(distance, "5");
    await userEvent.click(
      await screen.findByRole("button", { name: "Use distance 16" })
    );
    expect(distance).toHaveProperty("value", "16");
    expect(
      screen.queryByRole("button", { name: "Use distance 16" })
    ).toBeNull();
    expect(cutouts.length).toBeGreaterThan(1);
  });

  it("counts enclosed background and removes it only when asked", async () => {
    const { separatePieces: _, ...preview } = fixture.cutoutPreview;
    const { cutouts } = open(CutoutTool, softEdge, false, preview);
    const enclosed = await screen.findByRole("switch", {
      name: /2 enclosed areas have the background color/u,
    });
    expect(enclosed.getAttribute("aria-checked")).toBe("false");
    expect(cutouts).toHaveLength(1);
    expect(cutouts[0]).not.toHaveProperty("method.chromaKey.removeEnclosed");
    enclosed.focus();
    await userEvent.keyboard(" ");
    await waitFor(() => {
      expect(cutouts.at(-1)).toHaveProperty(
        "method.chromaKey.removeEnclosed",
        true
      );
    });
    await screen.findByText(/and will be removed/u);
    expect(document.activeElement).toBe(enclosed);
    // A new color can enclose other areas, so it needs a new decision.
    const color = screen.getByRole("textbox", {
      name: /Background color/u,
    });
    await userEvent.clear(color);
    await userEvent.type(color, "1ED251");
    await waitFor(() => {
      expect(cutouts.at(-1)).toMatchObject({
        method: { chromaKey: { color: [30, 210, 81] } },
      });
    });
    expect(cutouts.at(-1)).not.toHaveProperty(
      "method.chromaKey.removeEnclosed"
    );
  });

  it("names background an earlier cutout left and the way to clear it", async () => {
    const left = backgroundInspectionResultSchema.parse({
      Ok: fixture.leftoverInspection,
    });
    if (!("Ok" in left)) {
      throw new Error("The leftover fixture is an inspection");
    }
    open(CutoutTool, left.Ok);
    await screen.findAllByText("Background edge left");
    expect(screen.getByRole("button", { name: "Open Eraser" })).toBeTruthy();
    expect(screen.queryByText(/nothing left to cut/u)).toBeNull();
    cleanup();
    open(CutoutTool, {
      ...left.Ok,
      leftover: left.Ok.leftover && { ...left.Ok.leftover, rim: false },
    });
    await screen.findAllByText("2 enclosed areas left");
  });

  it("leads a reopened cutout to its original or to Eraser", async () => {
    const left = backgroundInspectionResultSchema.parse({
      Ok: fixture.leftoverInspection,
    });
    if (!("Ok" in left)) {
      throw new Error("The leftover fixture is an inspection");
    }
    const rim = {
      ...left.Ok,
      leftover: left.Ok.leftover && { ...left.Ok.leftover, rim: true },
    };
    const onEditOriginal = vi.fn<() => void>();
    open(CutoutTool, rim, false, undefined, [], onEditOriginal);
    await userEvent.click(
      await screen.findByRole("button", { name: "Edit original" })
    );
    expect(onEditOriginal).toHaveBeenCalledOnce();
    screen.getByText(/cut out the original again/u);
    cleanup();
    open(CutoutTool, rim);
    await screen.findByText(/clear them with Eraser/u);
    expect(screen.queryByRole("button", { name: "Edit original" })).toBeNull();
  });

  it("shows the outline a cutout left right after it is applied", async () => {
    const left = backgroundInspectionResultSchema.parse({
      Ok: fixture.leftoverInspection,
    });
    if (!("Ok" in left)) {
      throw new Error("The leftover fixture is an inspection");
    }
    open(CutoutTool, left.Ok, false, undefined, [
      {
        tool: "cutout",
        label: "Cutout",
        result: fixture.result.candidate,
        enclosedKept: 2,
      },
    ]);
    await screen.findByText("Background edge left");
    screen.getByText("2 enclosed areas kept");
    expect(screen.getByRole("button", { name: "Open Eraser" })).toBeTruthy();
    // One undo is enough for both.
    expect(screen.getAllByRole("button", { name: /^Undo and/u })).toHaveLength(
      1
    );
  });

  it("shows areas the preview did not mention right after a cutout", async () => {
    const left = backgroundInspectionResultSchema.parse({
      Ok: fixture.leftoverInspection,
    });
    if (!("Ok" in left)) {
      throw new Error("The leftover fixture is an inspection");
    }
    const areas = {
      ...left.Ok,
      leftover: left.Ok.leftover && { ...left.Ok.leftover, rim: false },
    };
    const step = {
      tool: "cutout",
      label: "Cutout",
      result: fixture.result.candidate,
    } as const;
    open(CutoutTool, areas, false, undefined, [step]);
    await screen.findByText("2 enclosed areas left");
    screen.getByRole("button", { name: "Undo and choose again" });
    cleanup();
    // The choice in the preview stands, so it is said once.
    open(CutoutTool, areas, false, undefined, [{ ...step, enclosedKept: 2 }]);
    await screen.findByText("2 enclosed areas kept");
    expect(screen.queryByText("2 enclosed areas left")).toBeNull();
  });

  it("has no detour to Alpha for a clean transparent image", async () => {
    open(CutoutTool, {
      hasTransparency: true,
      hasPartialAlpha: false,
      hasVisiblePixels: true,
    });
    await screen.findAllByText("Already transparent");
    expect(screen.queryByRole("button", { name: "Open Alpha" })).toBeNull();
  });

  it("explains the limit instead of offering a cutoff for large alpha", async () => {
    const requests = open(AlphaTool, nativeOverLimit);
    await screen.findByText(/up to 16,777,216 pixels/u);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Apply/u })).toBeNull();
    expect(requests).not.toContain("previewAlphaThreshold");
    expect(requests).not.toContain("applyBackground");
  });

  it("shows large HD alpha without a step that changes nothing", async () => {
    const requests = open(AlphaTool, nativeOverLimit, true);
    await screen.findAllByText(/HD artwork keeps its soft edges/u);
    expect(
      screen.queryByRole("button", { name: "Preserve native alpha" })
    ).toBeNull();
    expect(screen.queryByText(/up to 16,777,216 pixels/u)).toBeNull();
    expect(requests).not.toContain("applyBackground");
  });
});
