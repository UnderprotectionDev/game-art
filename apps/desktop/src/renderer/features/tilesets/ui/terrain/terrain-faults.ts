import type { TilesetStorageFull } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import { tilesetErrorCode, tilesetErrorMessage } from "../tileset-data";
import type { TerrainFact } from "./terrain-parts";

/** Why an atlas could not be made. */
export interface TerrainFault {
  /** Next to the status dot. */
  detail: string;
  text: string;
  storage?: TilesetStorageFull;
  /** Only other textures can help; the same build fails again. */
  sources: boolean;
}

const mega = 1_000_000;
/** Needed space is rounded up and free space down, so the two never look
 * enough when they are not. */
const spaceText = (bytes: number, round: "ceil" | "floor") =>
  `${Math[round](bytes / mega)} MB`;

function storageOf(error: unknown): TilesetStorageFull | undefined {
  if (!(error instanceof ORPCError) || error.code !== "STORAGE_FULL") {
    return undefined;
  }
  const data: unknown = error.data;
  const read = (key: string) => {
    const value: unknown =
      typeof data === "object" && data !== null
        ? Reflect.get(data, key)
        : undefined;
    return typeof value === "number" ? value : undefined;
  };
  const neededBytes = read("neededBytes");
  return neededBytes === undefined
    ? undefined
    : { neededBytes, freeBytes: read("freeBytes") };
}

const details: Partial<
  Record<NonNullable<ReturnType<typeof tilesetErrorCode>>, string>
> = {
  SOURCE_CHANGED: "a texture changed",
  SOURCE_UNAVAILABLE: "a texture can't be read",
  SOURCES_DONT_FIT: "the textures don't fit",
  WRITE_FAILED: "the project folder can't be written",
};

export function terrainFault(
  error: unknown,
  fallback = "The build stopped. The tiles that are done stay here. Try again."
): TerrainFault {
  const storage = storageOf(error);
  if (storage !== undefined) {
    return {
      detail: "the disk is full",
      text: "All 32 tiles were made, but this device ran out of space while saving them. Free some space, then try again.",
      storage,
      sources: false,
    };
  }
  const code = tilesetErrorCode(error);
  return {
    detail: (code && details[code]) ?? "something went wrong",
    text: tilesetErrorMessage(error, fallback),
    sources:
      code === "SOURCE_CHANGED" ||
      code === "SOURCE_UNAVAILABLE" ||
      code === "SOURCES_DONT_FIT",
  };
}

export function storageFacts({ storage }: TerrainFault): TerrainFact[] {
  if (storage === undefined) {
    return [];
  }
  const { neededBytes, freeBytes } = storage;
  return [
    { label: "Needed", value: spaceText(neededBytes, "ceil") },
    ...(freeBytes === undefined
      ? []
      : [
          {
            label: "Free",
            value: spaceText(freeBytes, "floor"),
            tone: "warning" as const,
          },
        ]),
  ];
}
