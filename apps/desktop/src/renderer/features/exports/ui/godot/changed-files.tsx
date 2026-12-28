import { Button } from "@gameartcraft/ui/components/button";

import { useDelivery } from "./delivery-env";
import type { DeliveryView, Disk } from "./delivery-kind";
import type { LedgerRow } from "./delivery-parts";
import { filePair, ledgerPath } from "./delivery-words";

type EditedFiles = Pick<
  Extract<Disk, { kind: "edited" }>,
  "picture" | "resource"
>;

export function CancelButton() {
  const { onBack } = useDelivery().place;
  return (
    <Button variant="secondary" onClick={onBack}>
      Cancel
    </Button>
  );
}

/** What a delivery does to one file that is still as we left it. */
export function nextRow(
  file: DeliveryView["picture"],
  [now, after]: readonly [now: string, after: string]
): LedgerRow {
  const same = file.before === "same";
  return {
    name: ledgerPath(file),
    cells: [now, same ? "Not written · already right" : after],
    kind: same ? "same" : "changes",
  };
}

/** Says which files aren't the ones we wrote. */
export function editedWords(
  { picture, resource }: EditedFiles,
  view: DeliveryView
) {
  // The resource first: it is the file people edit in Godot.
  const changed = [
    { name: view.resource.name, state: resource },
    { name: view.picture.name, state: picture },
  ].filter(({ state }) => state !== "same");
  const missing = changed.every(({ state }) => state === "missing");
  const [{ name }] = changed;
  if (changed.length === 2) {
    return {
      changed: changed.length,
      missing,
      file: filePair(view),
      heading: missing ? "Both files are missing" : "Both files changed",
      summary: missing
        ? "Both files are not there any more"
        : "The files are not the ones we wrote",
      note: "2 files are not the ones we wrote",
    };
  }
  return {
    changed: changed.length,
    missing,
    file: name,
    heading: missing ? `${name} is missing` : `${name} was edited`,
    summary: missing
      ? `${name} is not there any more`
      : `${name} is not the file we wrote`,
    note: "1 file is not the one we wrote",
  };
}

/** One of our files, as we wrote it and as it is now. */
export function checkedRow(
  file: { resPath: string },
  state: EditedFiles["picture"],
  { last, wrote, now }: { last: string; wrote: string; now?: string }
): LedgerRow {
  const row = { name: ledgerPath(file) };
  if (state === "same") {
    return { ...row, cells: [wrote, `Same as ${last}`], kind: "same" };
  }
  return state === "missing"
    ? { ...row, cells: [wrote, "Nothing"], kind: "old", label: "Missing" }
    : {
        ...row,
        cells: [wrote, now ?? "Not the file we wrote"],
        kind: "old",
        label: "Edited",
      };
}
