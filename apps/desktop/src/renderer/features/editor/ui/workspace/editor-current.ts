import type { Candidate } from "@gameartcraft/contracts";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { UseMutationOptions, UseQueryResult } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useId, useMemo } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  decodeCanvasPixels,
  decodeStraightPixels,
} from "../../canvas/pick-color";
import { alphaStats, pixelStats, samePixels } from "../../canvas/pixel-stats";
import type { AlphaStats, PixelStats } from "../../canvas/pixel-stats";
import { adoptEditorStep, goToStep } from "../../store/editor-store";
import type { EditorStep } from "../../store/editor-store";
import { useEditorEnv, useOptionalEditorEnv } from "./editor-env";
import type { EditorEnv } from "./editor-env";

/** The newest saved result of this editor: the input until a tool applies. */
export function useEditorCurrent() {
  const env = useEditorEnv();
  const steps = useSelector(env.store, (state) => state.steps);
  const result = steps.at(-1)?.result ?? env.input;
  return { result, steps, edited: steps.length > 0 };
}

export function editorSaveFilter(editorId: string) {
  return { mutationKey: ["editor-save", editorId], exact: true };
}

function baseResultId(env: EditorEnv) {
  return env.store.get().steps.at(-1)?.result.resultId ?? env.input.resultId;
}

export function useEditorSaving() {
  const { editorId } = useEditorEnv();
  return useIsMutating(editorSaveFilter(editorId)) > 0;
}

export function useEditorSave<Data, Failure, Variables>(
  options: Omit<
    UseMutationOptions<Data, Failure, Variables>,
    "onMutate" | "onSuccess"
  >,
  toStep: (
    data: Data,
    variables: Variables
  ) => EditorStep | Promise<EditorStep>,
  afterAdoption?: (data: Data) => void
) {
  const env = useOptionalEditorEnv();
  const standaloneId = useId();
  const client = useQueryClient();
  const filter = editorSaveFilter(env?.editorId ?? standaloneId);
  const saving = useIsMutating(filter) > 0;
  const base = env === null ? undefined : baseResultId(env);
  const mutation = useMutation({
    ...options,
    mutationKey: filter.mutationKey,
    onMutate: () => base,
    onSuccess: async (data, variables, startedFrom) => {
      if (env === null) {
        afterAdoption?.(data);
        return;
      }
      const step = await toStep(data, variables);
      if (startedFrom === undefined || !env.isOpen()) {
        return;
      }
      const state = env.store.get();
      const next = adoptEditorStep(
        state,
        env.input.resultId,
        startedFrom,
        step
      );
      if (next !== state) {
        env.store.setState(() => next);
        afterAdoption?.(data);
      }
    },
  });
  // React's observers update asynchronously. Check the cache before starting,
  // and reject callbacks from an old render whose preview used an earlier base.
  const canStart = () =>
    client.isMutating(filter) === 0 &&
    (env === null || (env.isOpen() && baseResultId(env) === base));
  return {
    ...mutation,
    saving,
    mutate: (variables: Variables) => {
      if (canStart()) {
        mutation.mutate(variables);
      }
    },
    mutateAsync: async (variables: Variables) =>
      canStart() ? await mutation.mutateAsync(variables) : undefined,
  };
}

/** Runs a tool's save and tells whether it saved. A failure stays on the
 * mutation, where the inspector shows it. */
export async function didSave(run: () => Promise<unknown>) {
  try {
    return (await run()) !== undefined;
  } catch {
    return false;
  }
}

/** Width and height from a PNG data URL's IHDR chunk. */
function pngSize(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  const header = Uint8Array.from(
    atob(dataUrl.slice(comma + 1, comma + 33)),
    (char) => char.codePointAt(0) ?? 0
  );
  if (header.length < 24) {
    return null;
  }
  const view = new DataView(header.buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** A saved result's PNG at its native size. The cleanup reader verifies
 * the saved PNG without strokes; Library previews are bounded to 256 px and
 * only list results the catalog has indexed, so they are the fallback. */
export function useSavedResultImage(
  result: Candidate,
  {
    catalog,
    editing,
    projectId,
    hdResizeResultId,
  }: {
    catalog: Pick<CoreQueryUtils["library"], "list" | "preview">;
    editing?: CoreQueryUtils["editing"];
    projectId: string;
    hdResizeResultId?: string;
  },
  enabled = true
) {
  const client = useQueryClient();
  const input = { projectId, resultId: result.resultId };
  const native = editing?.previewCleanup.queryOptions({
    input: { ...input, strokes: [] },
    retry: false,
    networkMode: "always",
  });
  const bounded = catalog.preview.queryOptions({
    input,
    retry: false,
    networkMode: "always",
    enabled,
  });
  const gridInput = editing?.gridInputPreview.queryOptions({
    input,
    retry: false,
    networkMode: "always",
  });
  const fetchBounded = async () =>
    await client.query({ ...bounded, staleTime: 0 });
  // A raw AI result that still needs grid preparation has no cleanup
  // preview; its grid input is the same full-size image.
  const fetchGridInput = async () => {
    if (gridInput === undefined) {
      throw new Error("Grid preview unavailable");
    }
    const png = await client.query({ ...gridInput, staleTime: 0 });
    const size = pngSize(png);
    if (size?.width !== result.width || size.height !== result.height) {
      throw new Error("Grid input is not this result's image");
    }
    return png;
  };
  const exact = editing?.hdResizePreview.queryOptions({
    input,
    retry: false,
    networkMode: "always",
  });
  const options =
    native === undefined
      ? bounded
      : {
          queryKey: [...native.queryKey, "editor-image"],
          enabled,
          retry: false,
          networkMode: "always" as const,
          queryFn: async () => {
            try {
              const preview = await client.query({
                ...native,
                staleTime: 0,
                gcTime: 0,
              });
              return preview.png;
            } catch {
              try {
                return await fetchGridInput();
              } catch {
                // Fall through to the bounded catalog preview.
              }
              try {
                return await fetchBounded();
              } catch {
                await client.query({
                  ...catalog.list.queryOptions({
                    input: { projectId },
                    retry: false,
                    networkMode: "always",
                  }),
                  staleTime: 0,
                });
                return await fetchBounded();
              }
            }
          },
        };
  return useQuery<string>(
    hdResizeResultId === result.resultId && exact
      ? { ...exact, enabled }
      : options
  );
}

export function useResultImage(result: Candidate) {
  const env = useEditorEnv();
  return useSavedResultImage(result, env);
}

/** Reads a file again. Once it is back, every view that failed with it
 * reads it again too, also in the tools that are not on screen. */
export function useReadAgain() {
  const client = useQueryClient();
  return async (read: () => Promise<{ isSuccess: boolean }>) => {
    const { isSuccess } = await read();
    if (isSuccess) {
      await client.refetchQueries({
        type: "active",
        predicate: ({ state }) => state.status === "error",
      });
    }
  };
}

/** Whether an image is an imported PNG without any edit. */
function useIsImport(result: Candidate) {
  const { catalog, projectId } = useEditorEnv();
  const { data = false } = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
      select: ({ steps }) => steps.length === 1 && steps[0].kind === "import",
    })
  );
  return data;
}

/** The immutable Source of a result, however many edits lie between them,
 * and what Grid measures in the image it would prepare. */
export function useSourceImage(result: Candidate) {
  const {
    catalog,
    editing,
    projectId,
    input: opened,
    hd,
    hdDelivery,
    hdSource,
  } = useEditorEnv();
  // Every step shares the opened input's Source.
  const resultId =
    result.sourceId === opened.sourceId ? opened.resultId : result.resultId;
  const inspection = useQuery({
    ...editing.inspectPixelGrid.queryOptions({
      input: { projectId, resultId },
      retry: false,
      networkMode: "always",
    }),
    enabled: !hd,
  });
  const record = useQuery({
    ...catalog.record.queryOptions({
      input: { projectId, resultId },
      retry: false,
      networkMode: "always",
    }),
    enabled: !hd,
  });
  // The first result made from the Source still has its exact pixels.
  const origin = record.data?.steps.findLast(
    (step) => step.result.sourceId === result.sourceId
  )?.result.resultId;
  const gridPng = useQuery({
    ...editing.gridInputPreview.queryOptions({
      input: { projectId, resultId: origin ?? resultId },
      retry: false,
      networkMode: "always",
    }),
    enabled: !hd && !record.isPending,
  });
  const hdPng = useResultImage(hdSource ?? opened);
  const hdSize = hdDelivery?.sourceSize ?? {
    width: opened.width,
    height: opened.height,
  };
  return {
    inspection,
    png: hd ? hdPng : gridPng,
    /** The original waits in the Library under Imported PNGs. */
    imported: record.data?.origin === "import",
    size: hd ? hdSize : inspection.data?.source,
  };
}

/** Opens the imported PNG a result was made from. Undefined without one that
 * can be read. */
export function useEditOriginal(result: Candidate) {
  const { onEditOriginal, input, store } = useEditorEnv();
  const { png, imported } = useSourceImage(result);
  // An import opened in this session is still its first image.
  const opensHere = useIsImport(input) && result.resultId !== input.resultId;
  const edit = opensHere
    ? () => {
        store.setState((state) => goToStep(state, 0));
      }
    : onEditOriginal;
  return imported && png.isSuccess ? edit : undefined;
}

/** Whether two PNGs show the same image; colors under full transparency are
 * not part of it. */
export function useSamePixels(
  first: string | undefined,
  second: string | undefined
) {
  const { data = false, isLoading } = useQuery({
    queryKey: ["editor-same-pixels", first, second],
    enabled: first !== undefined && second !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    networkMode: "always",
    queryFn: async () => {
      if (first === undefined || second === undefined) {
        return false;
      }
      const [a, b] = await Promise.all([
        decodeStraightPixels(first),
        decodeStraightPixels(second),
      ]);
      return a !== undefined && b !== undefined && samePixels(a, b);
    },
  });
  return { same: data, comparing: isLoading };
}

/** Inspector counts derived from a decoded PNG; cached per image so every
 * tool reading the same result decodes it once. */
export function usePixelStats(
  src: string | undefined
): UseQueryResult<PixelStats>;
export function usePixelStats(
  src: string | undefined,
  alphaOnly: boolean
): UseQueryResult<AlphaStats | PixelStats>;
export function usePixelStats(src: string | undefined, alphaOnly = false) {
  const client = useQueryClient();
  // Query hashes even cache hits. Avoid serializing the full PNG on every render.
  const key = useMemo(() => {
    const queryKey = ["editor-pixel-stats", src, alphaOnly] as const;
    const { queryHash } = client.defaultQueryOptions({ queryKey });
    // Share the cached string so each observer doesn't retain another PNG-sized hash.
    const cached = client.getQueryCache().get(queryHash);
    return { queryKey, queryHash: cached?.queryHash ?? queryHash };
  }, [client, src, alphaOnly]);
  return useQuery({
    ...key,
    enabled: src !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    networkMode: "always",
    queryFn: async () => {
      if (src === undefined) {
        throw new Error("PNG pixels are unavailable");
      }
      const pixels = await (alphaOnly
        ? decodeCanvasPixels(src)
        : decodeStraightPixels(src));
      if (pixels === undefined) {
        throw new Error("PNG pixels are unavailable");
      }
      return alphaOnly ? alphaStats(pixels) : pixelStats(pixels);
    },
  });
}
