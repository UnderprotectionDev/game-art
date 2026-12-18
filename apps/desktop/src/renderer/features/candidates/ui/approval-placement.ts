import { createContext } from "react";
import type { RefObject } from "react";

/** The inspector slot owned by the surface opening an approval. Library
 * actions without an inspector slot continue to use the standard dialog. */
export const ApprovalPlacement = createContext<
  RefObject<HTMLDivElement | null> | undefined
>(undefined);

/** The visible canvas PNG, if any. Approval can omit an identical preview. */
export const ApprovalOnCanvas = createContext<string | undefined>(undefined);
