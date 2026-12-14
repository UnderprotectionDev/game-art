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
