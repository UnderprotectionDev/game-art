import { Button } from "@gameartcraft/ui/components/button";

import { useDelivery } from "./delivery-env";
import type { FileOnDisk, NextFile } from "./delivery-kind";
import type { LedgerRow } from "./delivery-parts";
import { count, everyFile, filePair, ledgerPath } from "./delivery-words";

type FilesOnDisk = ReadonlyMap<string, FileOnDisk>;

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
  file: NextFile,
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
  files: FilesOnDisk,
  set: { pictures: readonly NextFile[]; resource: NextFile }
) {
  // The resource first: it is the file people edit in Godot.
  const changed = [set.resource, ...set.pictures]
    .map(({ name }) => ({ name, state: files.get(name) ?? "same" }))
    .filter(({ state }) => state !== "same");
  const missing = changed.every(({ state }) => state === "missing");
  const [{ name }] = changed;
  const many = changed.length;
  if (many > 1) {
    const all = many === files.size ? everyFile(many) : count(many, "file");
    return {
      changed: many,
      missing,
      file:
        changed[0].name === set.resource.name
          ? filePair({ resource: changed[0], pictures: changed.slice(1) })
          : `${many} PNGs`,
      heading: missing ? `${all} are missing` : `${all} changed`,
      summary: missing
        ? `${all} are not there any more`
        : `${many === files.size ? "The" : many} files are not the ones we wrote`,
      note: `${many} files are not the ones we wrote`,
    };
  }
  return {
    changed: many,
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
  file: NextFile,
  files: FilesOnDisk,
  { last, wrote, now }: { last: string; wrote: string; now?: string }
): LedgerRow {
  const row = { name: ledgerPath(file) };
  const state = files.get(file.name) ?? "same";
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
