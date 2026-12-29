import { Button } from "@gameartcraft/ui/components/button";
import { PencilIcon } from "lucide-react";
import type { ComponentProps } from "react";

import type { LibraryDetailActions } from "./library-detail";
import type { LibraryItem } from "./library-state";

export function RenameButton({
  item,
  onRename,
}: {
  item: LibraryItem;
  onRename: LibraryDetailActions["onRename"];
}) {
  if (item.kind !== "revision" || !onRename) {
    return null;
  }
  const { assetId } = item.entry.approvedRevision;
  return (
    <Button
      className="library-rename"
      variant="ghost"
      size="icon-sm"
      aria-label="Rename Asset"
      title="Rename Asset"
      onClick={() => {
        onRename({ assetId, name: item.name });
      }}
    >
      <PencilIcon aria-hidden="true" />
    </Button>
  );
}

/** A tileset isn't a character; every other approved image can be one. */
export function CharacterCardButton({
  entry,
  onOpen,
}: {
  entry: Extract<LibraryItem, { kind: "revision" }>["entry"];
  onOpen: LibraryDetailActions["onCharacterCard"];
}) {
  return entry.tileset === true || !onOpen ? null : (
    <Button
      variant="secondary"
      size="compact"
      onClick={() => {
        onOpen(entry);
      }}
    >
      Character card
    </Button>
  );
}

/** Takes a Candidate out of review, or brings it back. */
export function SetAsideButton({
  item,
  actions,
  variant = "secondary",
  size,
}: Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  item: LibraryItem;
  actions: LibraryDetailActions | undefined;
}) {
  const { changeSetAside } = actions ?? {};
  if (!changeSetAside || item.kind === "revision" || !item.waiting) {
    return null;
  }
  const { aside } = item;
  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => {
        changeSetAside([item.candidate.resultId], !aside);
      }}
    >
      {aside ? "Bring back" : "Set aside"}
    </Button>
  );
}
