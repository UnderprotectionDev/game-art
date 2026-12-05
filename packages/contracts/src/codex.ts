import { z } from "zod";

export const codexDiagnosisSchema = z.strictObject({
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
});

export type CodexDiagnosis = z.infer<typeof codexDiagnosisSchema>;
