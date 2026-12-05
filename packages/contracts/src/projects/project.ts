import { oc } from "@orpc/contract";
import { z } from "zod";

export const createProjectInputSchema = z.strictObject({
  name: z.string().trim().min(1),
});
const generationRecordEntrySchema = z.strictObject({
  resultId: z.uuid(),
  sourceId: z.uuid(),
  imagePath: z.string().min(1),
  recordPath: z.string().min(1),
});
export const projectSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  folder: z.string().min(1),
  generationRecords: z.array(generationRecordEntrySchema),
});
export type Project = z.infer<typeof projectSchema>;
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
]);
export const projectResultSchema = z.union([
  z.strictObject({ Ok: projectSchema }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export type ProjectResult = z.infer<typeof projectResultSchema>;

export const projectErrors = {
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

export const projectsContract = {
  create: oc
    .errors(projectErrors)
    .input(createProjectInputSchema)
    .output(projectSchema),
  current: oc.output(projectSchema.nullable()),
  open: oc.errors(projectErrors).output(projectSchema),
  close: oc.output(z.null()),
};
