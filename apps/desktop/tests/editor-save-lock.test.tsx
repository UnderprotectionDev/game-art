// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createStore } from "@tanstack/react-store";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import grid from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { imageCenter } from "../src/renderer/features/editor/canvas/stage-pan";
import { initialEditorState } from "../src/renderer/features/editor/store/editor-store";
import type { EditorStep } from "../src/renderer/features/editor/store/editor-store";
import { useEditorSave } from "../src/renderer/features/editor/ui/workspace/editor-current";
import { EditorEnvProvider } from "../src/renderer/features/editor/ui/workspace/editor-env";
import type { EditorEnv } from "../src/renderer/features/editor/ui/workspace/editor-env";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";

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
  const queriesForEditor: CoreQueryUtils = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async () =>
        await Promise.reject(new Error("Unexpected IPC request")),
    })
  );
  const env: EditorEnv = {
    store,
    focus: createStore(imageCenter),
    editorId,
    isOpen: () => true,
    input: grid.previewMetadata.inputCandidate,
    projectId: grid.input.projectId,
    editing: queriesForEditor.editing,
    styles: queriesForEditor.styles,
    assets: queriesForEditor.assets,
    catalog: queriesForEditor.library,
    identity: {
      kind: "candidate",
      breadcrumb: "Library",
      title: "Grid",
      subtitle: "",
      inputLabel: "Source",
    },
    hd: false,
    online: true,
    approvedCandidateIds: new Set(),
    renderApproval: () => null,
    cancelLeave: vi.fn<() => void>(),
    pendingChanges: createStore({}),
    onBack: vi.fn<() => void>(),
  };
  const first = Promise.withResolvers<EditorStep>();
  const saveFirst = vi.fn<(input: undefined) => Promise<EditorStep>>(
    async () => await first.promise
  );
  const saveSecond = vi
    .fn<(input: undefined) => Promise<EditorStep>>()
    .mockResolvedValue(secondStep);
  const afterAdoption = vi.fn<(step: EditorStep) => void>();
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
      result.current.first.mutate(undefined);
      result.current.first.mutate(undefined);
      result.current.second.mutate(undefined);
    });
    await waitFor(() => {
      expect(result.current.second.saving).toBeTruthy();
    });
    act(() => {
      result.current.first.reset();
      result.current.second.mutate(undefined);
    });
    expect(saveFirst).toHaveBeenCalledOnce();
    expect(saveSecond).not.toHaveBeenCalled();
    first.resolve(firstStep);
    await waitFor(() => {
      expect(result.current.second.saving).toBeFalsy();
    });
    expect(store.get().steps).toStrictEqual([firstStep]);
    act(() => {
      result.current.second.mutate(undefined);
    });
    await waitFor(() => {
      expect(store.get().steps).toStrictEqual([firstStep, secondStep]);
    });
  });

  it("allows another save after an error", async () => {
    const { result, store, first } = setup();
    act(() => {
      result.current.first.mutate(undefined);
    });
    await waitFor(() => {
      expect(result.current.second.saving).toBeTruthy();
    });
    first.reject(new Error("Write failed"));
    await waitFor(() => {
      expect(result.current.second.saving).toBeFalsy();
    });
    expect(store.get().steps).toStrictEqual([]);
    act(() => {
      result.current.second.mutate(undefined);
    });
    await waitFor(() => {
      expect(store.get().steps).toStrictEqual([secondStep]);
    });
  });

  it("ignores a response when a newer base is already present", async () => {
    const { result, store, first, afterAdoption } = setup();
    act(() => {
      result.current.first.mutate(undefined);
    });
    await waitFor(() => {
      expect(result.current.second.saving).toBeTruthy();
    });
    act(() => {
      store.setState((state) => ({ ...state, steps: [secondStep] }));
    });
    const newest = store.get();
    first.resolve(firstStep);
    await waitFor(() => {
      expect(result.current.second.saving).toBeFalsy();
    });
    expect(store.get()).toBe(newest);
    expect(afterAdoption).not.toHaveBeenCalled();
  });

  it("keeps saves and adopted results local to each editor", async () => {
    const queries = new QueryClient();
    const a = setup(queries, "editor-a");
    const b = setup(queries, "editor-b");
    act(() => {
      a.result.current.first.mutate(undefined);
      b.result.current.second.mutate(undefined);
    });
    await waitFor(() => {
      expect(b.store.get().steps).toStrictEqual([secondStep]);
    });
    expect(a.store.get().steps).toStrictEqual([]);
    a.first.resolve(firstStep);
    await waitFor(() => {
      expect(a.store.get().steps).toStrictEqual([firstStep]);
    });
    expect(b.store.get().steps).toStrictEqual([secondStep]);
  });
});
