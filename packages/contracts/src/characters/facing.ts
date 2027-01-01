import { z } from "zod";

/** Where the character looks, as seen on the screen: south faces the player. */
export const facingSchema = z.enum([
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
]);
export type Facing = z.infer<typeof facingSchema>;
