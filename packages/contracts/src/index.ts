import { oc } from "@orpc/contract";
import { z } from "zod";

import {
  codexDiagnosisSchema,
  codexLoginStatusSchema,
} from "./ai-connection/codex";
import { projectsContract } from "./projects/project";

export {
  codexDiagnosisSchema,
  codexLoginStatusSchema,
} from "./ai-connection/codex";
export type { CodexDiagnosis, CodexLoginStatus } from "./ai-connection/codex";

export {
  createProjectInputSchema,
  projectSchema,
  projectErrorSchema,
  projectErrors,
  projectCreationResultSchema,
} from "./projects/project";
export type { ProjectCreationResult } from "./projects/project";

export const versionSchema = z.object({
  appVersion: z.string().min(1),
  coreVersion: z.string().min(1),
});

export type Version = z.infer<typeof versionSchema>;

export const contract = {
  version: oc.output(versionSchema),
  projects: projectsContract,
  codex: {
    diagnose: oc.output(codexDiagnosisSchema),
    // The utility worker cancels the attempt when Main cannot open the browser.
    startLogin: oc
      .errors({
        BROWSER_UNAVAILABLE: {
          message: "Could not open the browser for ChatGPT sign-in",
        },
      })
      .output(codexLoginStatusSchema),
    loginStatus: oc.output(codexLoginStatusSchema),
    cancelLogin: oc.output(codexLoginStatusSchema),
  },
};
