import type {
  ExportDestination,
  ExportHistoryIssue,
  PreparedPng,
  Project,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import {
  decodeCanvasPixels,
  decodeStraightPixels,
} from "../../editor/canvas/pick-color";
import { pixelStats } from "../../editor/canvas/pixel-stats";
import { dims, shortId } from "../../editor/ui/workspace/editor-env";
import { sameSize } from "../../image-viewer/ui/hd-delivery-summary";

export function hasUnreadableExportRecords(
  issues: readonly ExportHistoryIssue[] = []
) {
  return issues.some(({ reason }) => reason !== "DESTINATION_UNCONFIRMED");
}

export function unrecordedExportLabel(unreadable: boolean) {
  return unreadable ? "receipt may be unreadable" : "not exported";
}

export type Size = PreparedPng["actualSize"];
export type Lens = "Image" | "Alpha" | "Blocks" | "Palette";

export interface ExportQueries {
  exports: Pick<
    CoreQueryUtils["exports"],
    | "list"
    | "preparePng"
    | "writePng"
    | "openWrittenPng"
    | "godotTarget"
    | "saveGodotTarget"
    | "planGodotDelivery"
    | "deliverToGodot"
  >;
  assets: Pick<CoreQueryUtils["assets"], "approvedRevisionPreview">;
}

export function useExportRevision(
  orpc: ExportQueries,
  projectId: string,
  entry: RevisionEntry | undefined
) {
  const input = {
    projectId,
    revisionId: entry?.approvedRevision.revisionId ?? "",
  };
  const options = {
    input,
    enabled: entry !== undefined,
    networkMode: "always",
    retry: false,
    staleTime: Infinity,
  } as const;
  return {
    prepared: useQuery(orpc.exports.preparePng.queryOptions(options)),
    preview: useQuery(
      orpc.assets.approvedRevisionPreview.queryOptions({
        ...options,
        gcTime: 0,
      })
    ),
  };
}

/** Newest first, following corrections: records arrive in file-path order. */
export function assetRevisions(
  records: Project["generationRecords"],
  assetId: string
) {
  const entries = records
    .filter(isRevisionEntry)
    .filter(({ approvedRevision }) => approvedRevision.assetId === assetId);
  const byId = new Map(
    entries.map((entry) => [entry.approvedRevision.revisionId, entry])
  );
  const ordered: RevisionEntry[] = [];
  let entry = entries.find((item) => item.activeRevision === true);
  while (entry !== undefined && ordered.length < entries.length) {
    ordered.push(entry);
    const parentId = entry.correctionParent?.revisionId;
    entry = parentId === undefined ? undefined : byId.get(parentId);
  }
  return ordered.length === entries.length ? ordered : entries;
}

export function revisionLabel(revisions: RevisionEntry[], id: string) {
  const index = revisions.findIndex(
    (entry) => entry.approvedRevision.revisionId === id
  );
  return index === -1 ? `R-${id.slice(0, 8)}` : `R${revisions.length - index}`;
}

export function revisionTrail(
  ids: { assetId: string; sourceId: string },
  revision: string
) {
  return `${shortId("A", ids.assetId)}/${revision} ← ${shortId("SRC", ids.sourceId)}`;
}

export type ExportIntent =
  | { kind: "prepare" }
  /** Prepares the Godot delivery instead of a PNG at a chosen path. */
  | { kind: "godot" }
  | { kind: "history" }
  | { kind: "receipt"; exportId: string }
  | { kind: "failed"; error: unknown; destination?: ExportDestination };

export function fileName(path: string) {
  return path.split(/[\\/]/u).at(-1) ?? path;
}

export function folderName(path: string) {
  return path.slice(0, path.length - fileName(path).length);
}

export function aspectOf({ width, height }: Size) {
  let divisor = width;
  let remainder = height;
  while (remainder > 0) {
    [divisor, remainder] = [remainder, divisor % remainder];
  }
  return `${width / divisor}:${height / divisor}`;
}

export function gridLabel(preparation: PreparedPng | undefined) {
  if (!preparation) {
    return "—";
  }
  if (preparation.hd) {
    return "Not applied · HD";
  }
  const { blockFactor, sourceSize, actualSize } = preparation;
  if (blockFactor !== null) {
    const grid = {
      width: actualSize.width / blockFactor,
      height: actualSize.height / blockFactor,
    };
    return `Grid ${dims(grid)} from ${dims(sourceSize)} source · ${blockFactor}×${blockFactor} blocks`;
  }
  return sameSize(sourceSize, actualSize)
    ? `Source size kept · ${dims(actualSize)}`
    : `Grid ${dims(actualSize)} from ${dims(sourceSize)} source`;
}

export function numberLabel(value: number) {
  return value.toLocaleString("en-US");
}

export function timeLabel(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString("en-GB");
}

interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ImageFacts {
  clear: number;
  partial: number;
  solid: number;
  margins?: Margins;
  colors?: ReadonlyMap<string, number>;
  reducedPrecision?: boolean;
}

function alphaFacts(
  alpha: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  stride: number
): ImageFacts {
  let clear = 0;
  let partial = 0;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let index = 0; index < width * height; index += 1) {
    const channel = alpha[index * stride + stride - 1];
    if (channel === 0) {
      clear += 1;
    } else {
      partial += Number(channel !== 255);
      const x = index % width;
      const y = Math.floor(index / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return {
    clear,
    partial,
    solid: width * height - clear - partial,
    margins:
      right < 0
        ? undefined
        : { left, top, right: width - 1 - right, bottom: height - 1 - bottom },
  };
}

function reducedPreviewPrecision(src: string) {
  const offset = src.indexOf(",") + 1;
  const header = atob(src.slice(offset, offset + 36));
  // IHDR bit depth at byte 24; Canvas reads RGBA8 even from RGBA16 PNGs.
  return (header.codePointAt(24) ?? 0) > 8;
}

export function useImageFacts(src: string | undefined, measureColors: boolean) {
  return useQuery({
    queryKey: ["export-image-facts", src, measureColors],
    enabled: src !== undefined,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    networkMode: "always",
    queryFn: async () => {
      if (src === undefined) {
        throw new Error("PNG preview unavailable");
      }
      const reducedPrecision = reducedPreviewPrecision(src);
      const needsStraightColors = measureColors && !reducedPrecision;
      // Canvas 2D preserves alpha without the GPU readback needed for straight RGB.
      const pixels = needsStraightColors
        ? await decodeStraightPixels(src)
        : await decodeCanvasPixels(src);
      if (pixels === undefined) {
        throw new Error("PNG preview could not be decoded");
      }
      if (reducedPrecision) {
        return {
          ...alphaFacts(pixels.data, pixels.width, pixels.height, 4),
          reducedPrecision: true,
        };
      }
      if (needsStraightColors) {
        const { alpha, colors } = pixelStats(pixels);
        return { ...alphaFacts(alpha, pixels.width, pixels.height, 1), colors };
      }
      return alphaFacts(pixels.data, pixels.width, pixels.height, 4);
    },
  });
}
