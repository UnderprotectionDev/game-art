import { z } from "zod";

/** What a saved picture gives a new effect. */
export const vfxPartRoleSchema = z.enum(["glow", "ring", "sparks", "smoke"]);
export type VfxPartRole = z.infer<typeof vfxPartRoleSchema>;

/** Parts are joined into one picture before they are sent. */
export const VFX_PART_LIMIT = 3;
export const vfxTargetSizes = [64, 96, 128] as const;

export const vfxIntentSchema = z.strictObject({
  effect: z.enum(["aura", "cast", "impact", "projectile"]),
  plays: z.enum(["loop", "once"]),
  frames: z.literal([4, 6, 8]),
  /** From left to right in the joined picture. Empty for a text-only effect. */
  parts: z
    .array(z.strictObject({ resultId: z.uuid(), role: vfxPartRoleSchema }))
    .max(VFX_PART_LIMIT)
    .refine(
      (parts) =>
        new Set(parts.map(({ resultId }) => resultId)).size === parts.length,
      "Pick each part once."
    ),
});
export type VfxIntent = z.infer<typeof vfxIntentSchema>;
