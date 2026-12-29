import type { CharacterLink, LibraryRecord } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { CheckIcon, EllipsisIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { originText } from "../../library/ui/library-provenance";
import {
  characterErrorMessage,
  moveByRow,
  useCharacter,
  useCharacterLinks,
} from "./character-env";
import { linkKinds } from "./character-model";
import type { CharacterAsset, CharacterLinked } from "./character-model";
import { CharacterPicture } from "./character-picture";
import type { Side } from "./character-picture";
import type { LinkRequest } from "./link-dialog";

/** The palette the image was last locked or remapped to. A later recolour or
 * hand edit may have left it. */
function paletteStep(record: LibraryRecord) {
  const last = record.steps.find(
    ({ local }) =>
      local !== null &&
      ["paletteLock", "paletteRemap", "colorVariant", "manualCleanup"].includes(
        local.operation
      )
  );
  const palette =
    last?.local?.operation.startsWith("palette") === true
      ? last.local.parameters.palette
      : undefined;
  return typeof palette === "object" &&
    palette !== null &&
    "name" in palette &&
    typeof palette.name === "string"
    ? { name: palette.name, step: last }
    : undefined;
}

function Facts({ link, asset }: CharacterLinked & { asset: CharacterAsset }) {
  const { orpc, projectId } = useCharacter();
  const { resultId, width, height } = asset.entry.revisionResult;
  const { data: record, isError } = useQuery(
    orpc.library.record.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const palette = record && paletteStep(record);
  let origin = isError ? "Can’t be read" : "…";
  if (record) {
    // The palette has its own row, so it isn't named again as an edit.
    const [latest, ...older] = record.steps.filter(
      (step) => step !== palette?.step
    );
    origin = originText(
      latest === undefined ? record : { ...record, steps: [latest, ...older] }
    );
  }
  const rows = [
    ["Real size", `${width} × ${height}`],
    [linkKinds[link.kind].note, link.note],
    ["Palette", palette?.name],
    ["Came from", origin],
  ] as const;
  return (
    <dl>
      {rows.map(
        ([label, value]) =>
          value !== undefined && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          )
      )}
    </dl>
  );
}

/** Where the character holds it, for someone who faces the character: their
 * right hand is on the left of the picture. */
function heldSide({ kind, note = "" }: CharacterLink): Side | undefined {
  if (kind !== "equipment") {
    return undefined;
  }
  if (/\bright\b/iu.test(note)) {
    return "left";
  }
  return /\bleft\b/iu.test(note) ? "right" : undefined;
}

function useUnlink(assetId: string) {
  const { projectId, model } = useCharacter();
  const { unlink } = useCharacterLinks();
  return {
    pending: unlink.isPending,
    error: unlink.error && (
      <p className="character-link-error" role="alert">
        {characterErrorMessage(unlink.error)}
      </p>
    ),
    handleUnlink: () => {
      unlink.mutate({
        projectId,
        assetId: model.subject.assetId,
        linkedAssetId: assetId,
      });
    },
  };
}

function LinkOptions({
  name,
  pending,
  onEditLink,
  onUnlink,
}: {
  name: string;
  pending: boolean;
  onEditLink: () => void;
  onUnlink: () => void;
}) {
  // The menu hands the focus back first, so what opens next can take it.
  const chosen = useRef<() => void>(undefined);
  return (
    <DropdownMenu
      onOpenChangeComplete={(open) => {
        if (!open) {
          chosen.current?.();
          chosen.current = undefined;
        }
      }}
    >
      <DropdownMenuTrigger
        render={<Button variant="ghost" size={null} />}
        className="character-link-options"
        aria-label={`Link options for ${name}`}
        title="Link options"
        disabled={pending}
      >
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => {
            chosen.current = onEditLink;
          }}
        >
          Edit link
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            chosen.current = onUnlink;
          }}
        >
          Unlink
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SelectedAsset({
  linked: { link, asset },
  onEditLink,
  onOpenAsset,
}: {
  linked: CharacterLinked;
  onEditLink: () => void;
  onOpenAsset: (entry: RevisionEntry) => void;
}) {
  const { subject } = useCharacter().model;
  const name = asset?.name ?? shortId("A", link.assetId);
  const unlink = useUnlink(link.assetId);
  if (asset === undefined) {
    return (
      <aside className="character-aside" aria-label="Selected Asset">
        <div>
          <h2>{name}</h2>
          <p role="alert">
            This Asset’s record can’t be read right now. The link is kept, and
            the Asset comes back once its files are readable.
          </p>
          <div>
            <Button
              size="compact"
              variant="quiet"
              aria-label={`Unlink ${name}`}
              disabled={unlink.pending}
              focusableWhenDisabled
              onClick={unlink.handleUnlink}
            >
              {unlink.pending ? "Unlinking…" : "Unlink"}
            </Button>
          </div>
          {unlink.error}
        </div>
      </aside>
    );
  }
  const side = heldSide(link);
  const inHand = side !== undefined && /\bhand\b/iu.test(link.note ?? "");
  return (
    <aside className="character-aside" aria-label="Selected Asset">
      <div>
        <header>
          <h2 title={name}>{name}</h2>
          <small>{asset.label}</small>
        </header>
        <div className="character-pair">
          <figure>
            <span className="character-well">
              <CharacterPicture
                entry={asset.entry}
                box={{ width: 124, height: 132 }}
                maxScale={4.4}
                fit="drawn"
              />
            </span>
            <figcaption>On its own</figcaption>
          </figure>
          <figure>
            <span className="character-well">
              <CharacterPicture
                entry={subject.entry}
                box={
                  side
                    ? { width: 132, height: 150 }
                    : { width: 140, height: 140 }
                }
                fit={side ?? "drawn"}
              />
            </span>
            <figcaption title={subject.name}>
              {inHand ? "In hand" : `On ${subject.name}`}
            </figcaption>
          </figure>
        </div>
        <div className="character-approved">
          <CheckIcon aria-hidden="true" />
          <span>Approved</span>
          <LinkOptions
            name={name}
            pending={unlink.pending}
            onEditLink={onEditLink}
            onUnlink={unlink.handleUnlink}
          />
        </div>
        {unlink.error}
        <Facts link={link} asset={asset} />
      </div>
      <footer>
        <Button
          className="character-button"
          variant="secondary"
          size="compact"
          onClick={() => {
            onOpenAsset(asset.entry);
          }}
        >
          <span className="truncate">Open {name}</span>
        </Button>
        <p>
          {name} keeps its own versions. Changing it does not change{" "}
          {subject.name}.
        </p>
      </footer>
    </aside>
  );
}

function Tile({
  linked: { link, asset },
  picked,
  onPick,
}: {
  linked: CharacterLinked;
  picked: boolean;
  onPick: () => void;
}) {
  const name = asset?.name ?? shortId("A", link.assetId);
  const kind = linkKinds[link.kind].label;
  return (
    <ToolbarButton
      className="character-tile"
      render={<Button variant="ghost" size={null} />}
      aria-pressed={picked}
      onClick={onPick}
    >
      <span className="character-well">
        {asset ? (
          <CharacterPicture
            entry={asset.entry}
            box={{ width: 224, height: 204 }}
            maxScale={7}
            fit="drawn"
          />
        ) : (
          <span className="character-picture-missing">Can’t be read</span>
        )}
      </span>
      <span>
        <b title={name}>{name}</b> <small>{asset?.label}</small>
      </span>{" "}
      <span title={link.note}>{link.note ?? kind}</span>
    </ToolbarButton>
  );
}

/** Moves the focus to the picked tile, or to Link an Asset without one. */
function focusTile() {
  const target =
    document.querySelector<HTMLElement>(
      '.character-tile[aria-pressed="true"]'
    ) ??
    document.querySelector<HTMLElement>(".character-inspection header button");
  target?.focus();
}

/** The same, once the inspection is on screen. */
export function focusPicked() {
  requestAnimationFrame(focusTile);
}

/** An unlinked Asset takes its tile and buttons with it. When one of them had
 * the focus, the next picked tile gets it. */
function useFocusAfterUnlink(pickedId: string | undefined) {
  const previous = useRef(pickedId);
  useEffect(() => {
    if (
      previous.current !== pickedId &&
      document.activeElement === document.body
    ) {
      focusTile();
    }
    previous.current = pickedId;
  }, [pickedId]);
}

/** Linked Assets next to the character, with the picked one up close. */
export function LinkedInspection({
  title,
  links,
  empty,
  pickedId,
  onPick,
  onLink,
  onOpenAsset,
  notices,
}: {
  title: string;
  links: readonly CharacterLinked[];
  empty?: { title: string; text: string };
  pickedId?: string;
  onPick: (assetId: string) => void;
  /** Missing while the card can't take links. */
  onLink?: (request: LinkRequest) => void;
  onOpenAsset: (entry: RevisionEntry) => void;
  notices: ReactNode;
}) {
  const { model } = useCharacter();
  const { subject } = model;
  const picked =
    links.find(({ link }) => link.assetId === pickedId) ?? links.at(0);
  useFocusAfterUnlink(picked?.link.assetId);
  return (
    <>
      <div className="character-inspection">
        <header>
          <div>
            <h2>{title}</h2>
            {links.length > 0 && <p>Pick one to see it up close.</p>}
          </div>
          <Button
            className="character-button"
            variant="secondary"
            size="compact"
            disabled={onLink === undefined}
            onClick={() => {
              onLink?.({});
            }}
          >
            <PlusIcon aria-hidden="true" />
            Link an Asset
          </Button>
        </header>
        {notices}
        <div>
          <figure className="character-hero">
            <span className="character-well">
              <CharacterPicture
                entry={subject.entry}
                box={{ width: 262, height: 440 }}
                maxScale={4.6}
                fit="drawn"
                alt={subject.name}
              />
              <span className="character-hero-label" aria-hidden="true">
                <span>{subject.name}</span>
              </span>
            </span>
            <figcaption>
              <b title={subject.name}>{subject.name}</b>
              <small>{subject.label}</small>
            </figcaption>
          </figure>
          {links.length > 0 ? (
            <Toolbar
              className="character-tiles"
              aria-label={title}
              onKeyDown={moveByRow}
            >
              {links.map((linked) => (
                <Tile
                  key={linked.link.assetId}
                  linked={linked}
                  picked={linked === picked}
                  onPick={() => {
                    onPick(linked.link.assetId);
                    // In small windows the picked Asset stands below the tiles.
                    requestAnimationFrame(() => {
                      document
                        .querySelector(
                          ".character-inspection ~ .character-aside"
                        )
                        ?.scrollIntoView({ block: "nearest" });
                    });
                  }}
                />
              ))}
            </Toolbar>
          ) : (
            model.card === "read" && (
              <div className="character-nothing">
                <h3>{empty?.title}</h3>
                <p>{empty?.text}</p>
              </div>
            )
          )}
        </div>
      </div>
      {picked && (
        <SelectedAsset
          key={picked.link.assetId}
          linked={picked}
          onEditLink={() => {
            onLink?.({ edit: picked.link });
          }}
          onOpenAsset={onOpenAsset}
        />
      )}
    </>
  );
}
