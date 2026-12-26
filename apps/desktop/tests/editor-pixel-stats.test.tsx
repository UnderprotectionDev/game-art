// @vitest-environment jsdom
import {
  hashKey,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { usePixelStats } from "../src/renderer/features/editor/ui/workspace/editor-current";

describe(usePixelStats, () => {
  it("shares a cold query across readers while the PNG is unavailable", () => {
    const client = new QueryClient();
    const { unmount } = renderHook(
      () => [usePixelStats(undefined), usePixelStats(undefined)],
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }
    );
    const queries = client.getQueryCache().getAll();
    expect(queries).toHaveLength(1);
    expect(queries[0]?.queryKey).toStrictEqual([
      "editor-pixel-stats",
      undefined,
      false,
    ]);
    expect(queries[0]?.getObserversCount()).toBe(2);
    unmount();
    client.clear();
  });

  it("reuses the full PNG hash and respects invalidation and garbage collection", async () => {
    const queryKeyHashFn = vi.fn<typeof hashKey>(
      (key) => `test-${hashKey(key)}`
    );
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: 0, queryKeyHashFn } },
    });
    const a = "data:image/png;base64,AA";
    const b = "data:image/png;base64,AB";
    const first = ["editor-pixel-stats", a, false];
    const second = ["editor-pixel-stats", b, false];
    const alpha = ["editor-pixel-stats", b, true];
    client.setQueryData(first, { opaque: 1 });
    client.setQueryData(second, { opaque: 2 });
    client.setQueryData(alpha, { opaque: 3 });
    const { rerender, result, unmount } = renderHook(
      ({ src, alphaOnly }) => usePixelStats(src, alphaOnly).data,
      {
        initialProps: { src: a, alphaOnly: false },
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }
    );
    expect(result.current).toStrictEqual({ opaque: 1 });
    queryKeyHashFn.mockClear();
    rerender({ src: a, alphaOnly: false });
    expect(queryKeyHashFn).not.toHaveBeenCalled();
    rerender({ src: b, alphaOnly: false });
    expect(result.current).toStrictEqual({ opaque: 2 });
    rerender({ src: b, alphaOnly: true });
    expect(result.current).toStrictEqual({ opaque: 3 });
    await act(async () => {
      await client.invalidateQueries({
        queryKey: alpha,
        exact: true,
        refetchType: "none",
      });
    });
    expect(client.getQueryState(alpha)?.isInvalidated).toBeTruthy();
    unmount();
    await waitFor(() => {
      expect(client.getQueryCache().getAll()).toHaveLength(0);
    });
  });
});
