import { z } from "zod";

export const resultMetadataSchema = z.strictObject({
  resultId: z.uuid(),
  sourceId: z.uuid(),
  imagePath: z.string().min(1),
  recordPath: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  hasAlpha: z.boolean(),
});
export type ResultMetadata = z.infer<typeof resultMetadataSchema>;
export type Candidate = ResultMetadata;
