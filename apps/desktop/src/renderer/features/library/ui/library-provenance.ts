import type { LibraryRecord } from "@gameartcraft/contracts";

import type { LibraryItem } from "./library-state";

export function candidateOriginLabel(
  item: Exclude<LibraryItem, { kind: "revision" }>,
  record?: LibraryRecord
) {
  const origin =
    record?.origin ?? (item.kind === "import" ? "import" : item.saved.origin);
  return {
    ai: "AI generation",
    local: "Local edit",
    import: "Imported PNG",
  }[origin];
}
