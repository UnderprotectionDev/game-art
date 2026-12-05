import { oc } from "@orpc/contract";
import { z } from "zod";

import { codexDiagnosisSchema } from "./codex";

export { codexDiagnosisSchema } from "./codex";
export type { CodexDiagnosis } from "./codex";

export const versionSchema = z.object({
  appVersion: z.string().min(1),
  coreVersion: z.string().min(1),
});

export type Version = z.infer<typeof versionSchema>;

export const contract = {
  version: oc.output(versionSchema),
  codex: { diagnose: oc.output(codexDiagnosisSchema) },
};
