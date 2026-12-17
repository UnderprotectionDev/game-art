// @vitest-environment jsdom
import { setTimeout } from "node:timers/promises";

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { useSettledPreviewInput } from "../src/renderer/features/editor/ui/workspace/use-settled-preview-input";

describe("Editor previews", () => {
  it("waits for the in-flight native preview and skips superseded inputs", async () => {
    const queries = new QueryClient();
    const first = Promise.withResolvers<number>();
    const nativePreview = vi.fn<(phase: number) => Promise<number>>(
      async (phase: number) => (phase === 0 ? await first.promise : phase)
    );
    const previewKey = ["grid-preview"];
    const { rerender, unmount } = renderHook(
      ({ phase }) => {
        const settled = useSettledPreviewInput(phase, previewKey);
        return useQuery({
          queryKey: [...previewKey, settled],
          queryFn: async () => await nativePreview(settled ?? 0),
          enabled: settled !== undefined,
        });
      },
      {
        initialProps: { phase: 0 },
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={queries}>{children}</QueryClientProvider>
        ),
      }
    );
    try {
      await waitFor(() => {
        expect(nativePreview.mock.calls).toStrictEqual([[0]]);
      });
      rerender({ phase: 1 });
      await act(async () => {
        await setTimeout(160);
      });
      expect(nativePreview.mock.calls).toStrictEqual([[0]]);

      rerender({ phase: 2 });
      first.resolve(0);
      await waitFor(() => {
        expect(nativePreview.mock.calls).toStrictEqual([[0], [2]]);
      });
    } finally {
      unmount();
      queries.clear();
    }
  });
});
