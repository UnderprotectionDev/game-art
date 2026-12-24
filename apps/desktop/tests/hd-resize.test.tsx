// @vitest-environment jsdom
import type { Candidate, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/hd-resize.json";
import type { HdResizeDraft } from "../src/renderer/features/editor/store/editor-store";
import {
  HdResizeControls,
  useHdResize,
} from "../src/renderer/features/editor/ui/hd-resize";

type Editing = ContractRouterClient<typeof contract>["editing"];

describe("HD delivery controls", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("prepares explicit 4K cover by keyboard offline and reports the saved Candidate only after success", async () => {
    onlineManager.setOnline(false);
    const { projectId, resultId } = fixture.sourceSize;
    const sourceSize = { width: 1536, height: 1024 };
    const candidate: Candidate = {
      ...sourceSize,
      resultId,
      sourceId: resultId,
      hasAlpha: true,
      imagePath: "assets/source.png",
      recordPath: "assets/source.generation.json",
      sha256: "a".repeat(64),
    };
    const { targetSize } = fixture.cover4K;
    const applyHdResize = vi
      .fn<Editing["applyHdResize"]>()
      .mockRejectedValueOnce(new ORPCError("PROCESSING_LIMIT"))
      .mockResolvedValueOnce({
        candidate: {
          ...candidate,
          ...targetSize,
          resultId: "00000000-0000-4000-8000-000000000003",
        },
        settings: {
          inputResultId: resultId,
          inputSize: sourceSize,
          sourceSize,
          targetSize,
          fittedSize: { width: 3840, height: 2560 },
          fit: "cover",
        },
      });
    const onPrepared = vi.fn<(result: Candidate) => void>();
    function Fixture() {
      const [draft, setDraft] = useState<HdResizeDraft>();
      const resize = useHdResize({
        draft,
        onDraftChange: setDraft,
        projectId,
        candidate,
        sourceSize,
        editing: createTanstackQueryUtils({ applyHdResize }),
        onPrepared,
      });
      return <HdResizeControls resize={resize} locked={false} />;
    }
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Fixture />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole("button", { name: "4K" }));
    await user.click(screen.getByRole("button", { name: "Cover" }));
    expect(applyHdResize).not.toHaveBeenCalled();
    const prepare = screen.getByRole("button", { name: "Prepare HD delivery" });
    prepare.focus();
    await user.keyboard("{Enter}");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "This fit exceeds the local processing budget. Try a smaller target or use Contain."
    );
    expect(onPrepared).not.toHaveBeenCalled();
    prepare.focus();
    await user.keyboard("{Enter}");
    await vi.waitFor(() => {
      expect(onPrepared).toHaveBeenCalledExactlyOnceWith({
        ...candidate,
        ...targetSize,
        resultId: "00000000-0000-4000-8000-000000000003",
      });
    });
    expect(applyHdResize).toHaveBeenLastCalledWith(
      fixture.cover4K,
      expect.anything()
    );
  });
});
