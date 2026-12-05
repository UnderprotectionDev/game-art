import { z } from "zod";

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
});

export type CodexDiagnosis = z.infer<typeof codexDiagnosisSchema>;

export const codexLoginStatusSchema = z.enum([
  "idle",
  "pending",
  "completed",
  "cancelled",
  "failed",
]);

export type CodexLoginStatus = z.infer<typeof codexLoginStatusSchema>;
