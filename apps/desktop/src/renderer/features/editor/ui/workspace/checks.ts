import type {
  BackgroundInspection,
  Candidate,
  LibraryRecord,
  PixelGridInspection,
} from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";

import { offPaletteCount } from "../../canvas/pixel-stats";
import type { AlphaStats, PixelStats } from "../../canvas/pixel-stats";
import type { EditorStep, EditorTool } from "../../store/editor-store";
import { savedPalette } from "./chosen-palette";
import {
  useEditorCurrent,
  usePixelStats,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, useEditorEnv } from "./editor-env";
import type { Tone } from "./inspector-kit";
import { useToolSettings } from "./tool-settings";

export interface CheckRowProps {
  name: string;
  detail: string;
  tone: Tone;
  /** The tool that fixes what the row found. */
  tool?: EditorTool;
  /** Set when the check could not run. */
  retry?: () => void;
}

interface Size {
  width: number;
  height: number;
}

const soft = (count: number) =>
  `Soft edges · ${count.toLocaleString("en-US")} px`;

function gridCheck(
  { detectedGrid }: PixelGridInspection,
  applied: Size | undefined,
  /** The image already has its sprite size. */
  sized: boolean
): CheckRowProps {
  const name = "Grid";
  if (applied !== undefined) {
    return {
      name,
      detail: `${dims(applied)} · applied`,
      tone: "success",
    };
  }
  if (detectedGrid === null) {
    return {
      name,
      detail: sized ? "not needed · native size" : "none found · Auto works",
      tone: "muted",
    };
  }
  const { pitchX, pitchY } = detectedGrid;
  return {
    name,
    detail:
      pitchX === pitchY
        ? `${pitchX.toFixed(1)} px · detected`
        : `${pitchX.toFixed(1)} × ${pitchY.toFixed(1)} px · detected`,
    tone: "success",
  };
}

function alphaCheck(
  stats: AlphaStats,
  { hd, needsGrid }: { hd: boolean; needsGrid: boolean }
): CheckRowProps {
  const name = "Alpha";
  if (stats.transparent === 0 && stats.soft === 0) {
    // Cutout works on pixel art, so an opaque HD image has nothing to fix.
    if (hd) {
      return { name, detail: "opaque · no transparency", tone: "muted" };
    }
    return {
      name,
      detail: "opaque · no transparency",
      tone: "warning",
      tool: "cutout",
    };
  }
  if (stats.soft === 0) {
    return { name, detail: "clean edges", tone: "success" };
  }
  if (hd) {
    return { name, detail: soft(stats.soft), tone: "muted" };
  }
  return needsGrid
    ? {
        name,
        detail: "Soft edges · Grid cleans them",
        tone: "muted",
      }
    : { name, detail: soft(stats.soft), tone: "warning", tool: "alpha" };
}

/** An earlier cutout can leave background inside or around the art. */
function backgroundCheck(
  leftover: NonNullable<BackgroundInspection["leftover"]>
): CheckRowProps {
  const { areas, rim } = leftover;
  return {
    name: "Background",
    detail: rim
      ? "pixels left on the edge"
      : `${areas} enclosed ${areas === 1 ? "area" : "areas"} left`,
    tone: "warning",
    tool: "cutout",
  };
}

/** Against the palette the artist chose for this image. */
function paletteCheck(
  stats: PixelStats,
  palette: { name: string; colors: readonly string[] }
): CheckRowProps {
  const off = offPaletteCount(stats, palette.colors);
  const colors = `${stats.colors.size} ${stats.colors.size === 1 ? "color" : "colors"}`;
  if (off === 0) {
    return {
      name: "Palette",
      detail: `${colors} · all in ${palette.name}`,
      tone: "success",
    };
  }
  return {
    name: "Palette",
    detail: `${colors} · ${off} off`,
    tone: "warning",
    tool: "palette",
  };
}

const sizeOperations = new Set([
  "pixelGrid",
  "integerScale",
  "removeIntegerScale",
]);

/** Whether the newest size step saved below this image enlarged it. */
function wasScaled({ steps }: LibraryRecord) {
  const sized = steps.find(({ local }) =>
    sizeOperations.has(local?.operation ?? "")
  );
  return sized?.local?.operation === "integerScale";
}

/** The size this image should have. A scale chosen after Grid replaces the
 * sprite size, as it does in the Library. */
export function useTargetSize(): Size {
  const { target, catalog, projectId } = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const { data: scaledBefore = false } = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
      select: wasScaled,
    })
  );
  const sized = steps.findLast(
    ({ tool }) => tool === "grid" || tool === "scale"
  );
  const scaled = sized === undefined ? scaledBefore : sized.tool === "scale";
  return target === undefined || scaled ? result : target;
}

/** The whole factor between a sprite size and its scaled copy. */
function scaleOf(result: Size, target: Size) {
  const factor = result.width / target.width;
  return Number.isInteger(factor) && result.height === target.height * factor
    ? factor
    : undefined;
}

function sizeCheck(
  result: Size,
  target: Size,
  factor: number | undefined
): CheckRowProps {
  if (factor === undefined) {
    return {
      name: "Size",
      detail: `${dims(result)} · needs ${dims(target)}`,
      tone: "warning",
      tool: "grid",
    };
  }
  return {
    name: "Size",
    detail:
      factor === 1
        ? `${dims(result)} · matches target`
        : `${dims(result)} · ${factor}× of ${dims(target)}`,
    tone: "success",
  };
}

/** The saved grid size and the whole factor of the target the result has. An
 * image without a grid is still the raw Source, even when its size happens
 * to be a whole multiple of the target. */
function gridState({
  result,
  source,
  target,
  applied,
  inspected,
}: {
  result: Size;
  source: Size | undefined;
  target: Size | undefined;
  applied: Size | undefined;
  inspected: boolean;
}) {
  if (target === undefined) {
    return { applied, factor: undefined };
  }
  const raw =
    inspected &&
    applied === undefined &&
    result.width > target.width &&
    result.width === source?.width &&
    result.height === source.height;
  return { applied, factor: raw ? undefined : scaleOf(result, target) };
}

function couldNotCheck(name: string, retry: () => void): CheckRowProps {
  return { name, detail: "Could not check", tone: "danger", retry };
}

/** A row that says so while its data is loading or could not be read. */
function checkRow<Data>(
  name: string,
  query: { data: Data | undefined; isError: boolean },
  retry: () => void,
  toRow: (data: Data) => CheckRowProps
): CheckRowProps {
  if (query.data !== undefined) {
    return toRow(query.data);
  }
  return query.isError
    ? couldNotCheck(name, retry)
    : { name, detail: "Checking…", tone: "muted" };
}

/** The size of the grid below this image, from this session or before it. */
function appliedGrid(
  steps: readonly EditorStep[],
  inspection: PixelGridInspection | undefined,
  record: LibraryRecord | undefined
): Size | undefined {
  const step = steps.findLast(({ tool }) => tool === "grid");
  const saved = record?.steps.find(
    ({ local }) => local?.operation === "pixelGrid"
  );
  return (
    step?.grid?.targetSize ??
    inspection?.startingSettings?.targetSize ??
    step?.result ??
    saved?.result
  );
}

/** Background an earlier cutout left in this image. */
function useLeftover(result: Candidate, stats: AlphaStats | undefined) {
  const { editing, projectId, hd } = useEditorEnv();
  const cutOut = !hd && stats !== undefined && stats.transparent > 0;
  const { data, isPending, isError, refetch } = useQuery(
    editing.inspectBackground.queryOptions({
      input: cutOut ? { projectId, resultId: result.resultId } : skipToken,
      retry: false,
      networkMode: "always",
    })
  );
  return {
    leftover: cutOut ? data?.leftover : undefined,
    checking: cutOut && isPending,
    failed: cutOut && isError && data === undefined,
    retry: () => {
      void refetch();
    },
  };
}

/** Checks of the current result: each row with a tool still needs review. */
export function useChecks() {
  const env = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const { inspection, size: source } = useSourceImage(result);
  const png = useResultImage(result);
  const stats = usePixelStats(png.data, env.hd);
  const palettes = useQuery(
    env.styles.listPalettes.queryOptions({
      input: { projectId: env.projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const record = useQuery(
    env.catalog.record.queryOptions({
      input: { projectId: env.projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const [chosenId] = useToolSettings("palette");
  const palette =
    chosenId === undefined
      ? savedPalette(record.data)?.palette
      : palettes.data?.palettes.find(({ id }) => id === chosenId);
  const pixels: {
    data: AlphaStats | PixelStats | undefined;
    isError: boolean;
  } = {
    // An image that no longer reads is not judged by its earlier pixels.
    data: png.isError ? undefined : stats.data,
    isError: png.isError || stats.isError,
  };
  const retryPixels = () => {
    void (png.isError ? png.refetch() : stats.refetch());
  };
  const background = useLeftover(result, pixels.data);
  const target = env.hd ? undefined : env.target;

  const { applied, factor } = gridState({
    result,
    source,
    target,
    applied: appliedGrid(steps, inspection.data, record.data),
    inspected: inspection.isSuccess,
  });
  const needsGrid = target !== undefined && factor === undefined;
  const rows: CheckRowProps[] =
    target === undefined ? [] : [sizeCheck(result, target, factor)];
  if (!env.hd) {
    rows.push(
      checkRow(
        "Grid",
        inspection,
        () => {
          void inspection.refetch();
        },
        (data) => gridCheck(data, applied, factor !== undefined)
      )
    );
  }
  rows.push(
    checkRow("Alpha", pixels, retryPixels, (data) =>
      alphaCheck(data, { hd: env.hd, needsGrid })
    )
  );
  if (background.failed) {
    rows.push(couldNotCheck("Background", background.retry));
  } else if (background.leftover !== undefined) {
    rows.push(backgroundCheck(background.leftover));
  }
  if (!env.hd && palette !== undefined) {
    rows.push(
      checkRow("Palette", pixels, retryPixels, (data) =>
        "colors" in data
          ? paletteCheck(data, palette)
          : { name: "Palette", detail: "Checking…", tone: "muted" }
      )
    );
  }
  return {
    // What needs review is never below the fold.
    rows: rows.toSorted(
      (a, b) => Number(b.tool !== undefined) - Number(a.tool !== undefined)
    ),
    checking:
      (!env.hd && inspection.isPending) ||
      background.checking ||
      (pixels.data === undefined && !pixels.isError),
  };
}
