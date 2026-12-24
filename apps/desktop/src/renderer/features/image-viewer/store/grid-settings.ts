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

/** Only the grid measurement the canvas overlay shares with the inputs; the
 * remaining apply fields belong to the surrounding workspace. */
export interface GridSettings {
  manual: boolean;
  pitchX: string;
  pitchY: string;
  phaseX: string;
  phaseY: string;
}

export function initialGridSettings(
  estimate: PixelGrid | null,
  manual: PixelGrid | null = null
): GridSettings {
  const grid = manual ?? estimate;
  return {
    manual: manual !== null,
    pitchX: String(grid?.pitchX ?? 1),
    pitchY: String(grid?.pitchY ?? 1),
    phaseX: String(grid?.phaseX ?? 0),
    phaseY: String(grid?.phaseY ?? 0),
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
