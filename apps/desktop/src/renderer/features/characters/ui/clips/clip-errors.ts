import {
  clipDirectionErrors,
  clipDirectionErrorSchema,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

export function directionErrorCode(error: unknown) {
  return clipDirectionErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  ).data;
}

export function directionErrorMessage(error: unknown, fallback: string) {
  const code = directionErrorCode(error);
  return code === undefined ? fallback : clipDirectionErrors[code].message;
}
