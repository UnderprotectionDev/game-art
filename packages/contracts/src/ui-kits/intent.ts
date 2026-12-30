import { z } from "zod";

import { assetNameSchema } from "../assets/approval";

export const uiKitPieceSchema = z.enum([
  "panel",
  "frame",
  "ready",
  "waiting",
  "unavailable",
  "other",
]);
export type UiKitPiece = z.infer<typeof uiKitPieceSchema>;

export const uiKitIntentSchema = z
  .strictObject({
    kitId: z
      .uuid()
      .refine((id) => id !== "00000000-0000-0000-0000-000000000000"),
    name: assetNameSchema,
    piece: uiKitPieceSchema,
    plannedPieces: z.array(uiKitPieceSchema).max(6).optional(),
  })
  .refine(
    ({ piece, plannedPieces }) =>
      plannedPieces === undefined ||
      (plannedPieces.includes(piece) &&
        new Set(plannedPieces).size === plannedPieces.length &&
        ((!plannedPieces.includes("waiting") &&
          !plannedPieces.includes("unavailable")) ||
          plannedPieces.includes("ready"))),
    {
      message:
        "Choose this piece once and include Ready before planning Waiting or Unavailable.",
      path: ["plannedPieces"],
    }
  );
export type UiKitIntent = z.infer<typeof uiKitIntentSchema>;
