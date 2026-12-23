import { z } from "zod";

/** Whether generation can use this device's job journal. A damaged job ID is
 * the stored row key, which can itself be unreadable as a UUID. */
export const journalStatusSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("available"),
    damagedJobIds: z.array(z.string()),
  }),
  z.strictObject({
    state: z.literal("unavailable"),
    reason: z.enum(["damaged", "newerVersion", "inaccessible"]),
  }),
]);
export type JournalStatus = z.infer<typeof journalStatusSchema>;

/** `null` when the journal was already readable, so nothing moved. */
export const journalSetAsideSchema = z.strictObject({
  keptFile: z.string().min(1).nullable(),
});
export type JournalSetAside = z.infer<typeof journalSetAsideSchema>;
