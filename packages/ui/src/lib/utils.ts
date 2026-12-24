import { createCn } from "cn/engine";

import tables from "./cn-tables.gen";

/** Merges classes; the scales it knows are in `cn-config.ts`. */
export const cn = createCn(tables);
