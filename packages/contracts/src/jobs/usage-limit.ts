import { z } from "zod";

export const usageLimitSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("available") }),
  z.strictObject({
    state: z.literal("blocked"),
    resetsAt: z.number().int().positive().max(253_402_300_799).nullable(),
  }),
  z.strictObject({ state: z.literal("awaitingContinuation") }),
]);

export type UsageLimit = z.infer<typeof usageLimitSchema>;
