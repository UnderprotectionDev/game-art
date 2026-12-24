import {
  backgroundErrorSchema,
  backgroundErrors,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

export function backgroundErrorMessage(error: unknown, fallback: string) {
  const code = backgroundErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? backgroundErrors[code.data].message : fallback;
}

export const TOO_LARGE_TITLE = "Image too large";
export const TOO_LARGE_DETAIL =
  "Background removal and alpha thresholds support up to 16,777,216 pixels, such as 4096 × 4096. Import a smaller version of this image.";
