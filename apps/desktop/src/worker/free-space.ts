import { statfs } from "node:fs/promises";

import type { TilesetStepResult } from "@gameartcraft/contracts";

/** The core says how much a refused save needed. The free space is added here;
 * a system that does not tell it leaves the answer as it is. */
export async function withFreeSpace(
  result: TilesetStepResult,
  projectFolder: () => Promise<string | null>
): Promise<TilesetStepResult> {
  if (!("StorageFull" in result)) {
    return result;
  }
  try {
    const folder = await projectFolder();
    if (folder === null) {
      return result;
    }
    const { bavail, bsize } = await statfs(folder);
    return {
      StorageFull: { ...result.StorageFull, freeBytes: bavail * bsize },
    };
  } catch {
    return result;
  }
}
