// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLibraryCamera } from "../src/renderer/features/library/ui/library-camera";

describe("library camera", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("keeps a chosen magnification whole when the display scale changes", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { result } = renderHook(() =>
      useLibraryCamera({ width: 32, height: 32 }, false)
    );
    act(() => {
      result.current.setZoom(1.5);
    });
    expect(result.current.scale).toBe(1.5);

    vi.stubGlobal("devicePixelRatio", 1);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current.scale).toBe(3);
  });
});
