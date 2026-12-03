import { oc } from "@orpc/contract";
import { z } from "zod";

export const versionSchema = z.object({
  appVersion: z.string().min(1),
  coreVersion: z.string().min(1),
});

export type Version = z.infer<typeof versionSchema>;

export const contract = {
  version: oc.output(versionSchema),
};
