import { useQuery } from "@tanstack/react-query";

import { offPaletteCount } from "../../canvas/pixel-stats";
import type { AlphaStats, PixelStats } from "../../canvas/pixel-stats";
import type { EditorTool } from "../../store/editor-store";
import {
  useEditorCurrent,
  usePixelStats,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, useEditorEnv } from "./editor-env";
import type { Tone } from "./inspector-kit";

export interface CheckRowProps {
  name: string;
  detail: string;
  tone: Tone;
  tool?: EditorTool;
}

type DetectedGrid =
  | {
      pitchX: number;
      pitchY: number;
      phaseX: number;
      phaseY: number;
    }
  | null
  | undefined;

function gridCheck(grid: DetectedGrid): CheckRowProps {
  if (grid === null || grid === undefined) {
    return {
      name: "Grid",
      detail: "uncertain · review pitch",
      tone: "warning",
      tool: "grid",
    };
  }
  return {
    name: "Grid",
    detail:
      grid.pitchX === grid.pitchY
        ? `${grid.pitchX.toFixed(1)} px · detected`
        : `${grid.pitchX.toFixed(1)} × ${grid.pitchY.toFixed(1)} px · detected`,
    tone: "success",
  };
}

function alphaCheck(
  data: {
    hasPartialAlpha: boolean;
    hasTransparency: boolean;
  },
  stats: AlphaStats | undefined
): CheckRowProps {
  if (data.hasPartialAlpha) {
    return {
      name: "Alpha",
      detail:
        stats === undefined
          ? "partial alpha · soft edges"
          : [
              `${stats.partial.toLocaleString("en-US")} px soft`,
              stats.partialEdge,
            ]
              .filter(Boolean)
              .join(" · "),
      tone: "warning",
      tool: "alpha",
    };
  }
  if (data.hasTransparency) {
    return { name: "Alpha", detail: "binary transparency", tone: "success" };
  }
  return {
    name: "Alpha",
    detail: "opaque · no transparency",
    tone: "warning",
    tool: "cutout",
  };
}

/** Against the first saved palette, the Palette tool's default. */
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

function sizeCheck(
  result: { width: number; height: number },
  target: { width: number; height: number }
): CheckRowProps {
  if (target.width === result.width && target.height === result.height) {
    return {
      name: "Size",
      detail: `${dims(result)} · matches target`,
      tone: "success",
    };
  }
  return {
    name: "Size",
    detail: `${dims(result)} · target ${dims(target)}`,
    tone: "warning",
    tool: "grid",
  };
}

/** Checks of the current result: each row with a tool still needs review. */
export function useChecks() {
  const env = useEditorEnv();
  const { result } = useEditorCurrent();
  const { inspection } = useSourceImage(result);
  const alpha = useQuery(
    env.editing.inspectBackground.queryOptions({
      input: { projectId: env.projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const png = useResultImage(result);
  const stats = usePixelStats(png.data, env.hd);
  const palettes = useQuery(
    env.styles.listPalettes.queryOptions({
      input: { projectId: env.projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const palette = palettes.data?.palettes[0];
  const rows: CheckRowProps[] = [];
  if (!env.hd && inspection.isSuccess) {
    rows.push(gridCheck(inspection.data?.detectedGrid));
  }
  if (alpha.isSuccess) {
    rows.push(alphaCheck(alpha.data, stats.data));
  }
  if (
    !env.hd &&
    stats.data !== undefined &&
    "colors" in stats.data &&
    palette !== undefined
  ) {
    rows.push(paletteCheck(stats.data, palette));
  }
  const { target } = env;
  if (target !== undefined && !env.hd) {
    rows.push(sizeCheck(result, target));
  }
  return { rows, inspection, alpha };
}
