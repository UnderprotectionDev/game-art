// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createStore } from "@tanstack/react-store";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import grid from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { initialEditorState } from "../src/renderer/features/editor/store/editor-store";
import type { EditorStep } from "../src/renderer/features/editor/store/editor-store";
import { useEditorSave } from "../src/renderer/features/editor/ui/workspace/editor-current";
import { EditorEnvProvider } from "../src/renderer/features/editor/ui/workspace/editor-env";
import type { EditorEnv } from "../src/renderer/features/editor/ui/workspace/editor-env";

const firstStep: EditorStep = {
  tool: "grid",
  label: "Grid",
  result: grid.result.candidate,
};
const secondStep: EditorStep = {
  tool: "scale",
  label: "Scale",
  result: { ...firstStep.result, resultId: "scale-result" },
};

function setup(queries = new QueryClient(), editorId = "editor") {
  const store = createStore(initialEditorState());
  const env = {
    store,
    editorId,
    input: grid.previewMetadata.inputCandidate,
  } as EditorEnv;
  const first = Promise.withResolvers<EditorStep>();
  const saveFirst = vi.fn(async () => await first.promise);
  const saveSecond = vi.fn(async () => secondStep);
  const afterAdoption = vi.fn();
  const { result } = renderHook(
    () => ({
      first: useEditorSave(
        { mutationFn: saveFirst },
        (step) => step,
        afterAdoption
      ),
      second: useEditorSave({ mutationFn: saveSecond }, (step) => step),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queries}>
          <EditorEnvProvider value={env}>{children}</EditorEnvProvider>
        </QueryClientProvider>
      ),
    }
  );
  return { result, store, first, saveFirst, saveSecond, afterAdoption };
}

describe("saving editor results", () => {
  it("blocks synchronous and later attempts until the result becomes the base", async () => {
    const { result, store, first, saveFirst, saveSecond } = setup();
    act(() => {
      result.current.first.mutate();
      result.current.first.mutate();
      result.current.second.mutate();
    });
    await waitFor(() => expect(result.current.second.saving).toBe(true));
    act(() => {
      result.current.first.reset();
      result.current.second.mutate();
    });
    expect(saveFirst).toHaveBeenCalledTimes(1);
    expect(saveSecond).not.toHaveBeenCalled();
    first.resolve(firstStep);
    await waitFor(() => expect(result.current.second.saving).toBe(false));
    expect(store.get().steps).toEqual([firstStep]);
    act(() => result.current.second.mutate());
    await waitFor(() =>
      expect(store.get().steps).toEqual([firstStep, secondStep])
    );
  });

  it("allows another save after an error", async () => {
    const { result, store, first } = setup();
    act(() => result.current.first.mutate());
    await waitFor(() => expect(result.current.second.saving).toBe(true));
    first.reject(new Error("Write failed"));
    await waitFor(() => expect(result.current.second.saving).toBe(false));
    expect(store.get().steps).toEqual([]);
    act(() => result.current.second.mutate());
    await waitFor(() => expect(store.get().steps).toEqual([secondStep]));
  });

  it("ignores a response when a newer base is already present", async () => {
    const { result, store, first, afterAdoption } = setup();
    act(() => result.current.first.mutate());
    await waitFor(() => expect(result.current.second.saving).toBe(true));
    act(() => store.setState((state) => ({ ...state, steps: [secondStep] })));
    const newest = store.get();
    first.resolve(firstStep);
    await waitFor(() => expect(result.current.second.saving).toBe(false));
    expect(store.get()).toBe(newest);
    expect(afterAdoption).not.toHaveBeenCalled();
  });

  it("keeps saves and adopted results local to each editor", async () => {
    const queries = new QueryClient();
    const a = setup(queries, "editor-a");
    const b = setup(queries, "editor-b");
    act(() => {
      a.result.current.first.mutate();
      b.result.current.second.mutate();
    });
    await waitFor(() => expect(b.store.get().steps).toEqual([secondStep]));
    expect(a.store.get().steps).toEqual([]);
    a.first.resolve(firstStep);
    await waitFor(() => expect(a.store.get().steps).toEqual([firstStep]));
    expect(b.store.get().steps).toEqual([secondStep]);
  });
});
