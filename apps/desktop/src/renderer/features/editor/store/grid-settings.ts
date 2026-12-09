import { pixelGridSchema } from "@gameartcraft/contracts";
import type { ApplyPixelGridInput, PixelGrid } from "@gameartcraft/contracts";

export interface GridSettings {
  width: string;
  height: string;
  manual: boolean;
  pitchX: string;
  pitchY: string;
  phaseX: string;
  phaseY: string;
  fit: ApplyPixelGridInput["fit"];
  paletteId: string;
  alphaThreshold: string;
}

export function initialGridSettings(
  target: ApplyPixelGridInput["targetSize"] | undefined,
  estimate: PixelGrid | null
): GridSettings {
  return {
    width: String(target?.width ?? 32),
    height: String(target?.height ?? 32),
    manual: false,
    pitchX: String(estimate?.pitchX ?? 1),
    pitchY: String(estimate?.pitchY ?? 1),
    phaseX: String(estimate?.phaseX ?? 0),
    phaseY: String(estimate?.phaseY ?? 0),
    fit: "pad",
    paletteId: "",
    alphaThreshold: "",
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
