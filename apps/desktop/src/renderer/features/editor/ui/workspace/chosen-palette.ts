import type { LibraryRecord } from "@gameartcraft/contracts";
import { savePaletteResultSchema } from "@gameartcraft/contracts";

const labels: Partial<Record<string, string>> = {
  paletteLock: "Saved Palette Lock",
  paletteRemap: "Saved remap",
  pixelGrid: "Saved in Grid",
};

/** The palette saved with a result by its newest Grid, Lock or remap. */
export function savedPalette(record: LibraryRecord | undefined) {
  for (const { local } of record?.steps ?? []) {
    const label = labels[local?.operation ?? ""];
    const parsed = savePaletteResultSchema.safeParse({
      Ok: local?.parameters.palette,
    });
    if (label !== undefined && parsed.success && "Ok" in parsed.data) {
      return {
        label,
        locked: local?.operation === "paletteLock",
        palette: parsed.data.Ok,
      };
    }
  }
  return null;
}
