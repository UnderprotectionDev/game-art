// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import grid from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { EditorWorkspace } from "../src/renderer/features/editor/ui/workspace/editor-workspace";

function open(onNineSlice?: () => void) {
  const core = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async () => await Promise.reject(new Error("Not answered")),
    })
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EditorWorkspace
        surface="library"
        input={grid.previewMetadata.inputCandidate}
        projectId={grid.input.projectId}
        catalog={core.library}
        editing={core.editing}
        styles={core.styles}
        assets={core.assets}
        identity={{
          kind: "revision",
          breadcrumb: "Library",
          title: "Panel",
          subtitle: "",
          inputLabel: "Source",
        }}
        online
        approvedCandidateIds={new Set()}
        renderApproval={() => null}
        onNineSlice={onNineSlice}
        onBack={vi.fn<() => void>()}
      />
    </QueryClientProvider>
  );
  return userEvent.setup();
}

describe("Nine-slice in the editor's dock", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn<() => void>();
        unobserve = vi.fn<() => void>();
        disconnect = vi.fn<() => void>();
      }
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("opens from its tile and from N for a kit piece with margins", async () => {
    const onNineSlice = vi.fn<() => void>();
    const user = open(onNineSlice);
    await user.click(await screen.findByRole("button", { name: "Nine-slice" }));
    expect(onNineSlice).toHaveBeenCalledOnce();
    await user.keyboard("n");
    expect(onNineSlice).toHaveBeenCalledTimes(2);
  });

  it("is absent for every other picture", async () => {
    open();
    await screen.findByRole("toolbar", { name: "Editor tools" });
    expect(screen.queryByRole("button", { name: "Nine-slice" })).toBeNull();
  });
});
