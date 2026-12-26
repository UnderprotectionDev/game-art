import { z } from "zod";

export const motionSchema = z.enum(["walk", "custom"]);
export const motionSettings = {
  artType: "pixelArt",
  targetSize: { width: 64, height: 64 },
  grid: "none",
  transparentBackground: true,
} as const;

export const clipPreviewInputSchema = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  resultId: z.uuid(),
});
export type ClipPreviewInput = z.infer<typeof clipPreviewInputSchema>;

const groundRow = z.number().int().min(1).max(62);
const playbackCells = z.array(z.number().int().min(0).max(3)).length(8);
export const clipPreviewSchema = z.strictObject({
  poses: z
    .array(
      z.strictObject({
        png: z.string().startsWith("data:image/png;base64,"),
        groundRow,
      })
    )
    .length(4),
  playbackCells,
});

export type ClipPreview = z.infer<typeof clipPreviewSchema>;

export const nativeClipPreviewSchema = clipPreviewSchema.extend({
  poses: z
    .array(
      z.strictObject({
        png: z.array(z.number().int().min(0).max(255)).min(1),
        groundRow,
      })
    )
    .length(4),
});
