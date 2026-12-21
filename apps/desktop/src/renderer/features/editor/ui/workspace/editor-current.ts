import type { Candidate } from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  decodeCanvasPixels,
  decodeStraightPixels,
} from "../../canvas/pick-color";
import { alphaStats, pixelStats } from "../../canvas/pixel-stats";
import type { AlphaStats, PixelStats } from "../../canvas/pixel-stats";
import type { EditorStep } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";

/** The newest saved result of this editor: the input until a tool applies. */
export function useEditorCurrent() {
  const env = useEditorEnv();
  const steps = useSelector(env.store, (state) => state.steps);
  const result = steps.at(-1)?.result ?? env.input;
  return { result, steps, edited: steps.length > 0 };
}

export function useAddStep() {
  const { store } = useEditorEnv();
  return (step: EditorStep) => {
    store.setState((state) => ({ ...state, steps: [...state.steps, step] }));
  };
}

/** A saved result's PNG at its native size. The cleanup reader verifies
 * the saved PNG without strokes; Library previews are bounded to 256 px and
 * only list results the catalog has indexed, so they are the fallback. */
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

/** The Source (or the preparation input a prepared result was made from)
 * with its decoded dimensions. */
export function useSourceImage(result: Candidate) {
  const {
    editing,
    projectId,
    input: opened,
    hd,
    hdDelivery,
    hdSource,
  } = useEditorEnv();
  // Every step shares the opened input's Source; saved tool results are
  // not grid inputs themselves.
  const input = {
    projectId,
    resultId:
      result.sourceId === opened.sourceId ? opened.resultId : result.resultId,
  };
  const inspection = useQuery({
    ...editing.inspectPixelGrid.queryOptions({
      input,
      retry: false,
      networkMode: "always",
    }),
    enabled: !hd,
  });
  const gridPng = useQuery({
    ...editing.gridInputPreview.queryOptions({
      input,
      retry: false,
      networkMode: "always",
    }),
    enabled: !hd,
  });
  const hdPng = useResultImage(hdSource ?? opened);
  const hdSize = hdDelivery?.sourceSize ?? {
    width: opened.width,
    height: opened.height,
  };
  const { data } = inspection;
  return {
    inspection,
    png: hd ? hdPng : gridPng,
    size: hd ? hdSize : (data?.preparationInput ?? data?.source),
    prepared: data?.preparationInput !== undefined,
    /** The immutable Source's own size, which a preparation input may not share. */
    sourceSize: hd ? hdSize : data?.source,
  };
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
  return useQuery({
    queryKey: ["editor-pixel-stats", src, alphaOnly],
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
