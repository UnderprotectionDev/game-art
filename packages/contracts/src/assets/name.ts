import { z } from "zod";

import { trimUnicodeWhitespace } from "../text";

export const ASSET_NAME_MAX_LENGTH = 80;
export const assetNameSchema = z
  .string()
  .overwrite(trimUnicodeWhitespace)
  .min(1)
  .max(ASSET_NAME_MAX_LENGTH)
  .refine((name) => !/\p{Cc}/u.test(name), "No control characters");
