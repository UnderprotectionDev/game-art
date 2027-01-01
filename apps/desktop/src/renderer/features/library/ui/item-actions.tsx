import { Button } from "@gameartcraft/ui/components/button";
import { PencilIcon } from "lucide-react";
import type { ComponentProps } from "react";

import type { RenameTarget } from "./asset-rename";
import type { LibraryDetailActions } from "./library-detail";
import type { LibraryItem } from "./library-state";

export function RenameAssetButton({
  target,
  onRename,
}: {
  target: RenameTarget;
  onRename: (target: RenameTarget) => void;
}) {
  return (
    <Button
      className="library-rename"
      variant="ghost"
      size="icon-sm"
      aria-label="Rename Asset"
      title="Rename Asset"
      onClick={() => {
        onRename(target);
      }}
    >
      <PencilIcon aria-hidden="true" />
    </Button>
  );
}

export function RenameButton({
  item,
  onRename,
}: {
  item: LibraryItem;
  onRename: LibraryDetailActions["onRename"];
}) {
  return item.kind !== "revision" || !onRename ? null : (
    <RenameAssetButton
      target={{
        assetId: item.entry.approvedRevision.assetId,
        name: item.name,
      }}
      onRename={onRename}
    />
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

export function DeliverToGodotButton({
  godot,
  entry,
  ...props
}: Pick<ComponentProps<typeof Button>, "variant" | "size" | "disabled"> & {
  godot: NonNullable<LibraryDetailActions["godot"]>;
  entry: Extract<LibraryItem, { kind: "revision" }>["entry"];
}) {
  return (
    <Button
      {...props}
      disabled={props.disabled === true || godot.available?.(entry) === false}
      onClick={() => {
        godot.onDeliver(entry);
      }}
    >
      {godot.label(entry)}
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
