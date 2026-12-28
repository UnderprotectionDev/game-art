import { z } from "zod";

export const optionalActionId = z
  .uuid()
  .refine(
    (id) => id !== "00000000-0000-0000-0000-000000000000",
    "Action ID must be non-nil."
  )
  .optional();

export const actionConflict = {
  message: "This action was already used. Try again to save a new result.",
};
