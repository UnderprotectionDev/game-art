import { pixelGridSchema } from "@gameartcraft/contracts";
import type { ApplyPixelGridInput, PixelGrid } from "@gameartcraft/contracts";

type Size = ApplyPixelGridInput["targetSize"];

export function estimateSquareGrid(source: Size, target: Size): PixelGrid {
  const ratio =
    Math.max(source.width, source.height) /
    Math.max(target.width, target.height);
  const pitch = Math.max(1, Math.round(ratio * 4) / 4);
  return { pitchX: pitch, pitchY: pitch, phaseX: 0, phaseY: 0 };
}

/** The Target Size Grid starts from when nothing else chose one: 64 px on the
 * longer side, never larger than the image itself. */
export function defaultTargetSize(source: Size): Size {
  const longest = Math.max(source.width, source.height);
  const edge = Math.min(64, longest);
  const side = (length: number) =>
    Math.max(1, Math.round((length * edge) / longest));
  return { width: side(source.width), height: side(source.height) };
}

/** Source pixels one sprite pixel covers at this target. */
export function sourcePixelsPerSpritePixel(
  source: Size,
  target: Size,
  fit: ApplyPixelGridInput["fit"]
) {
  const x = source.width / target.width;
  const y = source.height / target.height;
  return fit === "crop" ? Math.min(x, y) : Math.max(x, y);
}

function cellCount(length: number, pitch: number) {
  return Math.max(1, Math.round(length / pitch));
}

/** The sprite size that gives each cell one pixel. The target covers the whole
 * image, so cut cells at its edges do not add a row or a column. */
export function gridCellCount(source: Size, grid: PixelGrid): Size {
  return {
    width: cellCount(source.width, grid.pitchX),
    height: cellCount(source.height, grid.pitchY),
  };
}

/** Only the grid measurement the canvas overlay shares with the inputs; the
 * remaining apply fields belong to the surrounding workspace. */
export interface GridSettings {
  manual: boolean;
  pitchX: string;
  pitchY: string;
  phaseX: string;
  phaseY: string;
}

/** Without a detected or manual grid the fields stay empty: no measurement is
 * shown as if it came from the image. */
export function initialGridSettings(
  estimate: PixelGrid | null,
  manual: PixelGrid | null = null
): GridSettings {
  const grid = manual ?? estimate;
  return {
    manual: manual !== null,
    pitchX: String(grid?.pitchX ?? ""),
    pitchY: String(grid?.pitchY ?? ""),
    phaseX: String(grid?.phaseX ?? ""),
    phaseY: String(grid?.phaseY ?? ""),
  };
}

/** Editing any field makes the grid manual. A first or square pitch keeps both
 * axes equal, and clearing the pitch returns to the automatic grid. */
export function editGridSettings(
  settings: GridSettings,
  patch: Partial<Omit<GridSettings, "manual">>
): GridSettings {
  const next = { ...settings, ...patch };
  if (patch.pitchX !== undefined && settings.pitchY === settings.pitchX) {
    next.pitchY = patch.pitchX;
  }
  if (next.pitchX.trim() === "" && next.pitchY.trim() === "") {
    return initialGridSettings(null);
  }
  return {
    ...next,
    manual: true,
    phaseX: settings.manual ? next.phaseX : next.phaseX || "0",
    phaseY: settings.manual ? next.phaseY : next.phaseY || "0",
  };
}

export function numericValue(value: string) {
  return value.trim() === "" ? Number.NaN : Number(value);
}

export function manualGrid(settings: GridSettings): PixelGrid | null {
  if (!settings.manual) {
    return null;
  }
  return {
    pitchX: numericValue(settings.pitchX),
    pitchY: numericValue(settings.pitchY),
    phaseX: numericValue(settings.phaseX),
    phaseY: numericValue(settings.phaseY),
  };
}

export function gridIsValid(grid: PixelGrid, width: number, height: number) {
  return (
    pixelGridSchema.safeParse(grid).success &&
    grid.pitchX <= width &&
    grid.pitchY <= height
  );
}
