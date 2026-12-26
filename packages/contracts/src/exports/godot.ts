import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";
import {
  pngExportErrors,
  pngExportErrorSchema,
  writePngInputSchema,
  writtenPngSchema,
} from "./write-png";

export const godotTargetErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "GODOT_ROOT_REQUIRED",
  "GODOT_ROOT_MISSING",
  "GODOT_ROOT_NOT_WRITABLE",
  "NOT_GODOT_PROJECT",
  "UNSUPPORTED_GODOT_VERSION",
  "GODOT_ROOT_INSIDE_PROJECT",
  "DELIVERY_FOLDER_CONFLICT",
  "DELIVERY_FOLDER_IGNORED",
  "WORKING_FILES_EXPOSED",
  "TARGET_UNREADABLE",
  "TARGET_NOT_SAVED",
]);
export type GodotTargetError = z.infer<typeof godotTargetErrorSchema>;

export const godotTargetErrors = {
  PROJECT_REQUIRED: { message: "Open the project before using Godot." },
  GODOT_ROOT_REQUIRED: { message: "Choose the Godot project first." },
  GODOT_ROOT_MISSING: {
    message:
      "The Godot project folder is not available. Reconnect it or choose it again.",
  },
  GODOT_ROOT_NOT_WRITABLE: {
    message:
      "No write access to the Godot project. Check its permissions or choose another folder.",
  },
  NOT_GODOT_PROJECT: {
    message:
      "This folder has no readable project.godot. Choose the folder that contains it.",
  },
  UNSUPPORTED_GODOT_VERSION: {
    message:
      "This project was not made with Godot 4. Open it in Godot 4 to convert it, or choose another project.",
  },
  GODOT_ROOT_INSIDE_PROJECT: {
    message:
      "This folder belongs to the GameArtCraft project. Keep the Godot project outside it and choose it again.",
  },
  DELIVERY_FOLDER_CONFLICT: {
    message:
      "The Godot project's gameartcraft folder cannot receive deliveries. It is a file, a link or this GameArtCraft project. Rename or move it, then try again.",
  },
  DELIVERY_FOLDER_IGNORED: {
    message:
      "A .gdignore file in the gameartcraft folder stops Godot from importing deliveries. Remove it, then try again.",
  },
  WORKING_FILES_EXPOSED: {
    message:
      "Could not add .gdignore to the GameArtCraft project, so Godot would import its working files. Check the project's permissions.",
  },
  TARGET_UNREADABLE: {
    message:
      "Could not read the saved Godot project. Choose the Godot project again.",
  },
  TARGET_NOT_SAVED: {
    message:
      "Could not save the Godot project choice. Check the GameArtCraft project's permissions and try again.",
  },
} satisfies Record<GodotTargetError, { message: string }>;

export const godotDeliveryErrors = {
  ...pngExportErrors,
  ...godotTargetErrors,
  ALREADY_DELIVERED: {
    message:
      "This Asset already has a file at its Godot path. The file was left unchanged.",
  },
  FILE_OCCUPIED: {
    message:
      "Other files already use this Asset's names in the delivery folder. Move them or rename the Asset.",
  },
};
export const godotDeliveryErrorSchema = z.enum([
  ...pngExportErrorSchema.options,
  ...godotTargetErrorSchema.options,
  "ALREADY_DELIVERED",
  "FILE_OCCUPIED",
]);

export const godotTargetSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("unset") }),
  z.strictObject({
    status: z.literal("ready"),
    root: z.string().min(1),
    deliveryFolder: z.string().min(1),
    resFolder: z.string().startsWith("res://"),
    /** Null when `project.godot` names no version. */
    godotVersion: z.string().min(1).nullable(),
    /** Whether a real import with this version is on record. */
    tested: z.boolean(),
  }),
  z.strictObject({
    status: z.literal("unavailable"),
    root: z.string().min(1),
    reason: godotTargetErrorSchema,
  }),
]);
export type GodotTarget = z.infer<typeof godotTargetSchema>;

export const godotDeliveryPlanSchema = z.strictObject({
  path: z.string().min(1),
  resPath: z.string().startsWith("res://"),
  state: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new") }),
    z.strictObject({
      kind: z.literal("delivered"),
      exportId: z.uuid(),
      revisionId: z.uuid(),
    }),
  ]),
});
export type GodotDeliveryPlan = z.infer<typeof godotDeliveryPlanSchema>;

const godotDeliverySchema = z.strictObject({
  receipt: writtenPngSchema,
  resPath: z.string().startsWith("res://"),
});
export type GodotDelivery = z.infer<typeof godotDeliverySchema>;

export const godotTargetResultSchema = z.union([
  z.strictObject({ Ok: godotTargetSchema }),
  z.strictObject({ Err: godotTargetErrorSchema }),
]);
export const godotDeliveryPlanResultSchema = z.union([
  z.strictObject({ Ok: godotDeliveryPlanSchema }),
  z.strictObject({ Err: godotDeliveryErrorSchema }),
]);
export const godotDeliveryResultSchema = z.union([
  z.strictObject({ Ok: godotDeliverySchema }),
  z.strictObject({ Err: godotDeliveryErrorSchema }),
]);
export type GodotTargetResult = z.infer<typeof godotTargetResultSchema>;
export type GodotDeliveryPlanResult = z.infer<
  typeof godotDeliveryPlanResultSchema
>;
export type GodotDeliveryResult = z.infer<typeof godotDeliveryResultSchema>;

export const godotContract = {
  godotTarget: oc
    .errors(godotTargetErrors)
    .input(projectAssetsInputSchema)
    .output(godotTargetSchema),
  /** Saves the folder the user just picked in the native dialog. */
  saveGodotTarget: oc
    .errors(godotTargetErrors)
    .input(projectAssetsInputSchema)
    .output(godotTargetSchema),
  planGodotDelivery: oc
    .errors(godotDeliveryErrors)
    .input(writePngInputSchema)
    .output(godotDeliveryPlanSchema),
  deliverToGodot: oc
    .errors(godotDeliveryErrors)
    .input(writePngInputSchema)
    .output(godotDeliverySchema),
};
