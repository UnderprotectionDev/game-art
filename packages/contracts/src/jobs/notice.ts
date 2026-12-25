import { z } from "zod";

/** Tells main that a job stopped working, for a system notification. */
export const jobNoticeSchema = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  title: z.string().min(1).max(80),
  body: z.string().max(200),
});
export type JobNotice = z.infer<typeof jobNoticeSchema>;
