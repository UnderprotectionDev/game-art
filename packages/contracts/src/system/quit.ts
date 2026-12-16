import { z } from "zod";

export const quitImpactSchema = z.strictObject({
  projectName: z.string().nullable(),
  activeJobIds: z.array(z.uuid()).nullable(),
});
export type QuitImpact = z.infer<typeof quitImpactSchema>;
