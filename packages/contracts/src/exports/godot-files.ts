/** What every two-file Godot delivery says the same way: a picture, and the
 * resource that reads it. */
import { z } from "zod";

import { godotTargetErrors } from "./godot";

export const resPath = z.string().startsWith("res://");

export const revisionNumberSchema = z.strictObject({
  revisionId: z.uuid(),
  number: z.number().int().min(1),
});

/** What is at a file's path before a delivery. `same`: what the delivery wants
 * is already there, so it doesn't write the file. `delivered`: what the last
 * delivery put there. */
export const fileBefore = z.enum(["nothing", "same", "delivered", "edited"]);

export const deliveryFile = z.strictObject({
  name: z.string().min(1),
  resPath,
  before: fileBefore,
  /** `waiting`: not written yet. `written`: read back and as it should be.
   * `restored`: written, then put back. `untouched`: never written.
   * `left`: someone else changed it, so going back left it alone. */
  state: z.enum(["waiting", "written", "restored", "untouched", "left"]),
});

export const fileOnDisk = z.enum(["same", "edited", "missing"]);

/** One file of an `open` delivery, read just now. `before`: as the delivery
 * found it. `after`: as it should be. `misread`: we wrote it, but it didn't
 * read back right. `other` and `missing`: someone else changed it. */
export const openFile = z.enum([
  "before",
  "after",
  "misread",
  "other",
  "missing",
]);

export const deliveryTarget = z.strictObject({
  resFolder: resPath,
  /** Whether the project shows pixels with the nearest filter by default. */
  nearestFilter: z.boolean(),
});

/** Text scenes of the Godot project that name the resource. */
export const namingScenes = z.strictObject({
  names: z.array(z.string().regex(/\.tscn$/iu)),
  /** False when the search stopped at a limit, so there may be more. */
  complete: z.boolean(),
});

export const checkResult = z.enum(["ok", "problem", "unchecked"]);

/** What the user saw in Godot. We never see it ourselves. */
export const godotCheck = <Results extends z.ZodType>(results: Results) =>
  z.strictObject({
    recordedAt: z.iso.datetime(),
    /** The version `project.godot` named then. */
    godotVersion: z.string().min(1).nullable(),
    results,
  });

/** Failures that read the same for whatever is delivered. */
export const godotFileErrors = {
  ...godotTargetErrors,
  FILES_CHANGED: {
    message:
      "The files in the Godot project changed, so they were left as they are. Check them, then try again.",
  },
  DELIVERY_UNAVAILABLE: { message: "This delivery can't be read." },
  DELIVERY_CHANGED: {
    message:
      "Something changed in the meantime, so nothing was written. Look at it again.",
  },
  HISTORY_UNREADABLE: {
    message: "The delivery record can't be read or written.",
  },
  DISK_FULL: { message: "The disk is full." },
  WRITE_FAILED: { message: "The Godot project folder can't be written." },
  READ_BACK_FAILED: {
    message: "The file read back from the disk isn't the one we wrote.",
  },
};
