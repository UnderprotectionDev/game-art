import { z } from "zod";

const usageWindowSchema = z.strictObject({
  usedPercent: z.number().int().min(0).max(100),
  windowDurationMins: z.number().int().positive().max(525_600).nullable(),
  resetsAt: z.number().int().positive().max(253_402_300_799).nullable(),
});

export const codexDiagnosisSchema = z.strictObject({
  diagnosticId: z.uuid(),
  canSignIn: z.boolean(),
  capabilityCheckFailed: z.boolean(),
  status: z.enum([
    "missingExecutable",
    "incompatibleProtocol",
    "launchFailed",
    "initializeFailed",
    "processExited",
    "noSession",
    "apiKeySession",
    "unsupportedAccount",
    "sessionExpired",
    "accountCheckFailed",
    "chatgptSession",
  ]),
  executable: z.string().min(1).nullable(),
  version: z.string().min(1).nullable(),
  imageGenerationCapability: z.boolean().nullable(),
  imageToolStatus: z.enum(["unknown", "unavailable", "verified"]),
  /** Set once a finished turn showed that Codex used fewer Reference images
   * than one request sent. Missing means the default limit. */
  referenceLimit: z.number().int().positive().optional(),
  runtime: z
    .strictObject({
      selectedExecutable: z.boolean(),
      codexHome: z.string().nullable(),
      accountEmail: z.string().max(320).nullable(),
      accountPlan: z.string().nullable(),
    })
    .optional(),
  usage: z
    .strictObject({
      primary: usageWindowSchema.nullable(),
      secondary: usageWindowSchema.nullable(),
    })
    .optional(),
  imageToolObservedAt: z
    .number()
    .int()
    .nonnegative()
    .max(253_402_300_799)
    .optional(),
});

export type CodexDiagnosis = z.infer<typeof codexDiagnosisSchema>;
