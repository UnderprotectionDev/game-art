import type { ClipTarget, contract } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";

import { ClipEditor } from "../src/renderer/features/animations/ui/clip-editor/clip-editor";
import { useClipWriteFailed } from "../src/renderer/features/animations/ui/clip-editor/use-clip-document";
import {
  DraftBoundary,
  createDraftBoundary,
} from "../src/renderer/features/editor/ui/workspace/draft-guard";
import type { FakeClip } from "./clip-editor-fake";

export type Clips = ContractRouterClient<typeof contract>["clips"];
export const projectId = "77777777-7777-4777-8777-777777777777";

const goBack = () => {
  // Leaving has its own tests.
};

/** Opens `clip` in the editor, which can go on to another target. */
export async function openClip(
  clip: FakeClip,
  client: Partial<Clips> = {},
  onReview?: (jobId: string, resultId: string) => void
) {
  const server: { clips: Clips } = {
    clips: {
      previewPalette: vi.fn<Clips["previewPalette"]>(),
      applyPalette: vi.fn<Clips["applyPalette"]>(),
      open: async () => await Promise.resolve(clip.open()),
      list: async () => await Promise.resolve({ clips: [], damaged: 0 }),
      edit: async (input) => await Promise.resolve(clip.edit(input)),
      approve: async (input) => await Promise.resolve(clip.approve(input)),
      spriteSheet: async (input) =>
        await Promise.resolve(clip.spriteSheet(input)),
      ...client,
    },
  };
  const { clips } = createTanstackQueryUtils(server);
  const first = clip.document().target;
  function Host() {
    const [target, setTarget] = useState<ClipTarget>(first);
    const writeFailed = useClipWriteFailed(clips, projectId);
    return (
      <>
        <ClipEditor
          clips={clips}
          projectId={projectId}
          target={target}
          from="Library"
          onBack={goBack}
          onOpenTarget={setTarget}
          onSheet={goBack}
          onReview={onReview}
          renderGodot={() => null}
        />
        <output aria-label="Project">
          {writeFailed ? "Can’t write" : "Writable"}
        </output>
      </>
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DraftBoundary value={createDraftBoundary()}>
        <Host />
      </DraftBoundary>
    </QueryClientProvider>
  );
  await screen.findByRole("listbox", { name: "Frames" });
}
