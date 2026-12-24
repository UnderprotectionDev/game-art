// @vitest-environment jsdom
import type { BackgroundInspection, contract } from "@gameartcraft/contracts";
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
import { initialEditorState } from "../src/renderer/features/editor/store/editor-store";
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
const nativeOverLimit: BackgroundInspection = {
  hasTransparency: true,
  hasPartialAlpha: true,
  hasVisiblePixels: true,
  exceedsProcessingLimit: true,
};

function open(
  Tool: ComponentType,
  inspection: BackgroundInspection,
  hd = false
) {
  const requests: string[] = [];
  const client: CoreQueryUtils = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async (path) => {
        const name = path.at(-1) ?? "";
        requests.push(name);
        return name === "inspectBackground"
          ? await Promise.resolve(inspection)
          : await Promise.reject(new Error("Unavailable in this test"));
      },
    })
  );
  const env: EditorEnv = {
    store: createStore(initialEditorState()),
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
    onBack: vi.fn<() => void>(),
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
  return requests;
}

describe("images above the background processing limit", () => {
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

  it("blocks Set threshold for large native alpha", async () => {
    const requests = open(AlphaTool, nativeOverLimit);
    const action = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Set threshold",
    });
    expect(action.disabled).toBeTruthy();
    expect(screen.getByText(/up to 16,777,216 pixels/u)).toBeTruthy();
    expect(requests).not.toContain("applyBackground");
  });

  it("keeps Preserve native alpha available for large HD artwork", async () => {
    const requests = open(AlphaTool, nativeOverLimit, true);
    await userEvent.click(
      await screen.findByRole("button", { name: "Preserve native alpha" })
    );
    await waitFor(() => {
      expect(requests).toContain("applyBackground");
    });
    expect(screen.queryByText(/up to 16,777,216 pixels/u)).toBeNull();
  });
});
