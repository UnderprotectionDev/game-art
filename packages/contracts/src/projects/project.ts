import { oc } from "@orpc/contract";
import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";
import { facingSchema } from "../characters/facing";
import { uiKitIntentSchema } from "../ui-kits/intent";

export const createProjectInputSchema = z.strictObject({
  name: z.string().trim().min(1),
});
export const approvedRevisionSchema = z.strictObject({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  sourceId: z.uuid(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
});
export const generationRecordEntrySchema = z.strictObject({
  resultId: z.uuid(),
  uiKit: uiKitIntentSchema.optional(),
  /** The character and the side an approved direction view shows. */
  view: z
    .strictObject({
      characterAssetId: z.uuid(),
      characterName: z.string().min(1),
      facing: facingSchema,
    })
    .optional(),
  clip: z
    .strictObject({
      jobId: z.uuid(),
      title: z.string().min(1),
      referenceRevisionId: z.uuid().optional(),
      frames: z.literal([4, 6, 8]).optional(),
      plays: z.enum(["loop", "once"]).optional(),
    })
    .optional(),
  sourceId: z.uuid(),
  imagePath: z.string().min(1),
  recordPath: z.string().min(1),
  approvedRevision: approvedRevisionSchema.optional(),
  approvedCandidateResultId: z.uuid().optional(),
  correctionParent: approvedRevisionSchema.optional(),
  activeRevision: z.boolean().optional(),
  revisionResult: resultMetadataSchema.optional(),
  /** Display name of the Asset; absent for Assets approved before names. */
  assetName: z.string().min(1).optional(),
  /** A Revision of a tileset: only the tileset approval adds the next one. */
  tileset: z.literal(true).optional(),
});
/** A record left out at open; its files stay unchanged in the folder. */
const damagedRecordSchema = z.strictObject({
  resultId: z.uuid().optional(),
  kind: z.enum(["source", "candidate", "revision"]),
  recordPath: z.string().min(1),
  imagePath: z.string().min(1).optional(),
  reason: z.enum([
    "missingImage",
    "imageMismatch",
    "invalidRecord",
    "brokenLineage",
    "invalidApproval",
  ]),
});
export type DamagedRecord = z.infer<typeof damagedRecordSchema>;
export const projectIdentitySchema = z.strictObject({
  id: z.uuid(),
  folder: z.string().min(1),
});
export const projectSchema = projectIdentitySchema.extend({
  name: z.string().min(1),
  generationRecords: z.array(generationRecordEntrySchema),
  damagedRecords: z.array(damagedRecordSchema).min(1).optional(),
});
export type Project = z.infer<typeof projectSchema>;
/** What the worker tells Electron main when a project opens or closes. */
export const openedProjectSchema = projectSchema.pick({
  name: true,
  folder: true,
});
export type OpenedProject = z.infer<typeof openedProjectSchema>;
/** The message carrying it. */
export const projectChangeSchema = z.strictObject({
  type: z.literal("project:changed"),
  project: openedProjectSchema.nullable(),
});
export type ProjectChange = z.infer<typeof projectChangeSchema>;
/** A folder this computer opened before. `available` is false while its
 * manifest cannot be found, e.g. on a disconnected disk. */
export const recentProjectSchema = openedProjectSchema.extend({
  openedAt: z.iso.datetime(),
  available: z.boolean(),
});
export type RecentProject = z.infer<typeof recentProjectSchema>;
/** Native menu items that run an action the renderer already offers. */
export const appCommandSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum([
      "project:create",
      "project:open",
      "project:close",
      "import:png",
      "view:library",
      "view:generate",
      "view:tilesets",
      "view:jobs",
      "view:art-direction",
      "help:shortcuts",
    ]),
  }),
  z.strictObject({
    type: z.literal("project:open-recent"),
    folder: z.string(),
  }),
  z.strictObject({
    type: z.literal("job:review"),
    projectId: z.uuid(),
    jobId: z.uuid(),
  }),
]);
export type AppCommand = z.infer<typeof appCommandSchema>;
export const projectErrorSchema = z.enum([
  "INVALID_NAME",
  "INVALID_FOLDER",
  "FOLDER_NOT_WRITABLE",
  "OWNERSHIP_BLOCKED",
  "PROJECT_EXISTS",
  "PROJECT_ACTIVE",
  "WRITE_FAILED",
  "FOLDER_REQUIRED",
  "MANIFEST_MISSING",
  "MANIFEST_INVALID",
  "UNSUPPORTED_VERSION",
  "RECORD_INVALID",
  "JOB_CLOSE_FAILED",
  "JOB_DRAIN_TIMEOUT",
]);
export const projectResultSchema = z.union([
  z.strictObject({ Ok: projectSchema }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export const currentProjectResultSchema = z.union([
  z.strictObject({ Ok: projectSchema.nullable() }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export type CurrentProjectResult = z.infer<typeof currentProjectResultSchema>;
export const projectCloseResultSchema = z.union([
  z.strictObject({ Ok: z.null() }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export type ProjectCloseResult = z.infer<typeof projectCloseResultSchema>;
// Utility-process shutdown can fail before any core lifecycle response exists.
export const workerShutdownResultSchema = z.union([
  projectCloseResultSchema,
  z.strictObject({ Err: z.literal("WORKER_SHUTDOWN_UNCONFIRMED") }),
]);
export type WorkerShutdownResult = z.infer<typeof workerShutdownResultSchema>;
export type ProjectResult = z.infer<typeof projectResultSchema>;

export const projectErrors = {
  JOB_CLOSE_FAILED: {
    message:
      "Could not persist generation jobs during close. Reopen to reconcile.",
  },
  JOB_DRAIN_TIMEOUT: {
    message: "Generation jobs are still shutting down. Wait before reopening.",
  },
  INVALID_NAME: { message: "Enter a valid project name." },
  INVALID_FOLDER: { message: "Choose an accessible project folder." },
  FOLDER_NOT_WRITABLE: {
    message:
      "This project folder is not writable. Check folder permissions or choose another folder.",
  },
  OWNERSHIP_BLOCKED: {
    message:
      "Another process owns this project folder. Close it safely or choose another folder.",
  },
  PROJECT_EXISTS: {
    message:
      "A project already exists in this folder. Use Open Project to open it, or choose another folder for a new project.",
  },
  PROJECT_ACTIVE: { message: "A project is already active." },
  WRITE_FAILED: {
    message:
      "Could not write the project manifest. Check folder permissions and retry.",
  },
  FOLDER_REQUIRED: { message: "Choose a project folder first." },
  MANIFEST_MISSING: {
    message:
      "No project manifest was found. Choose an existing project folder.",
  },
  MANIFEST_INVALID: {
    message: "The project manifest is invalid. Check the saved manifest.",
  },
  UNSUPPORTED_VERSION: {
    message:
      "This project uses an unsupported file version. Use a compatible application version.",
  },
  RECORD_INVALID: {
    message:
      "A saved generation record or image is invalid. Check the project files and retry.",
  },
};

const folderInspectionSchema = z.strictObject({
  folder: z.string().min(1),
  existingEntries: z.number().int().nonnegative(),
  projectName: z.string().nullable(),
});
export const folderInspectionResultSchema = z.union([
  z.strictObject({ Ok: folderInspectionSchema }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export type FolderInspection = z.infer<typeof folderInspectionSchema>;
export type FolderInspectionResult = z.infer<
  typeof folderInspectionResultSchema
>;

export const projectsContract = {
  inspectFolder: oc.errors(projectErrors).output(folderInspectionSchema),
  create: oc
    .errors(projectErrors)
    .input(createProjectInputSchema)
    .output(projectSchema),
  current: oc.errors(projectErrors).output(projectSchema.nullable()),
  open: oc.errors(projectErrors).output(projectSchema),
  close: oc.errors(projectErrors).output(z.null()),
};
