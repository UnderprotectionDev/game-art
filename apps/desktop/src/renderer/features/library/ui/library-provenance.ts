import type { LibraryRecord } from "@gameartcraft/contracts";

import { editsText } from "./library-candidates";
import type { LibraryItem } from "./library-state";

const originLabels = {
  ai: "AI generation",
  local: "Local edit",
  import: "Imported PNG",
};

/** Where an image came from, then its edits: "Imported PNG · grid, scaled". */
export function originText(record: LibraryRecord) {
  const edits = editsText(record);
  // The last step is the first result of the Source.
  const label = originLabels[record.steps.at(-1)?.kind ?? record.origin];
  return edits === "" ? label : `${label} · ${edits}`;
}

export function candidateOriginLabel(
  item: Exclude<LibraryItem, { kind: "revision" }>,
  record?: LibraryRecord
) {
  return record === undefined
    ? originLabels[item.saved.origin]
    : originText(record);
}
