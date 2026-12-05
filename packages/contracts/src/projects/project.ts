import { oc } from "@orpc/contract";
import { z } from "zod";

export const createProjectInputSchema = z.strictObject({
  name: z.string().trim().min(1),
});
export const projectSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  folder: z.string().min(1),
});
export const projectErrorSchema = z.enum([
  "INVALID_NAME",
  "INVALID_FOLDER",
  "OWNERSHIP_BLOCKED",
  "PROJECT_EXISTS",
  "PROJECT_ACTIVE",
  "WRITE_FAILED",
  "FOLDER_REQUIRED",
]);
export const projectCreationResultSchema = z.union([
  z.strictObject({ Ok: projectSchema }),
  z.strictObject({ Err: projectErrorSchema }),
]);
export type ProjectCreationResult = z.infer<typeof projectCreationResultSchema>;

export const projectErrors = {
  INVALID_NAME: { message: "Enter a valid project name." },
  INVALID_FOLDER: { message: "Choose an accessible project folder." },
  OWNERSHIP_BLOCKED: {
    message:
      "Another process owns this project folder. Close it safely or choose another folder.",
  },
  PROJECT_EXISTS: {
    message: "A project already exists in this folder. Choose another folder.",
  },
  PROJECT_ACTIVE: { message: "A project is already active." },
  WRITE_FAILED: {
    message:
      "Could not write the project manifest. Check folder permissions and retry.",
  },
  FOLDER_REQUIRED: { message: "Choose a project folder first." },
};

export const projectsContract = {
  create: oc
    .errors(projectErrors)
    .input(createProjectInputSchema)
    .output(projectSchema),
  current: oc.output(projectSchema.nullable()),
};
