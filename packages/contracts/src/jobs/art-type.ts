import { z } from "zod";

export const artTypeSchema = z.enum(["pixelArt", "hd"]);
