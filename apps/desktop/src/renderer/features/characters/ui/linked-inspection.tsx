import type { LibraryRecord } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { CheckIcon, PlusIcon } from "lucide-react";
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
import type { LinkRequest } from "./link-dialog";

/** The palette the image was last locked or remapped to. A later recolour or
 * hand edit may have left it. */
function paletteName(record: LibraryRecord) {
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
    ? palette.name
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
  const palette = record && paletteName(record);
  let origin = isError ? "Can’t be read" : "…";
  if (record) {
    origin = originText(record);
  }
  const rows = [
    ["Real size", `${width} × ${height}`],
    [linkKinds[link.kind].note, link.note],
    ["Palette", palette],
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

function Unlink({
  assetId,
  name,
  onUnlinked,
}: {
  assetId: string;
  name: string;
  onUnlinked: () => void;
}) {
  const { projectId, model } = useCharacter();
  const { unlink } = useCharacterLinks();
  const handleUnlink = async () => {
    try {
      // This button leaves with its link, and mutate() drops the callbacks of
      // a component that is gone.
      await unlink.mutateAsync({
        projectId,
        assetId: model.subject.assetId,
        linkedAssetId: assetId,
      });
      onUnlinked();
    } catch {
      // The message below comes from unlink.error.
    }
  };
  return (
    <>
      <Button
        size="compact"
        variant="quiet"
        aria-label={`Unlink ${name}`}
        disabled={unlink.isPending}
        focusableWhenDisabled
        onClick={() => {
          void handleUnlink();
        }}
      >
        {unlink.isPending ? "Unlinking…" : "Unlink"}
      </Button>
      {unlink.error && (
        <p role="alert">{characterErrorMessage(unlink.error)}</p>
      )}
    </>
  );
}

function SelectedAsset({
  linked: { link, asset },
  onEditLink,
  onOpenAsset,
  onUnlinked,
}: {
  linked: CharacterLinked;
  onEditLink: () => void;
  onOpenAsset: (entry: RevisionEntry) => void;
  onUnlinked: () => void;
}) {
  const { subject } = useCharacter().model;
  const name = asset?.name ?? shortId("A", link.assetId);
  const unlink = (
    <Unlink assetId={link.assetId} name={name} onUnlinked={onUnlinked} />
  );
  if (asset === undefined) {
    return (
      <aside className="character-aside" aria-label="Selected Asset">
        <div>
          <h2>{name}</h2>
          <p role="alert">
            This Asset’s record can’t be read right now. The link is kept, and
            the Asset comes back once its files are readable.
          </p>
          <div className="character-link-actions">{unlink}</div>
        </div>
      </aside>
    );
  }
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
              />
            </span>
            <figcaption>On its own</figcaption>
          </figure>
          <figure>
            <span className="character-well">
              <CharacterPicture
                entry={subject.entry}
                box={{ width: 140, height: 140 }}
              />
            </span>
            <figcaption title={subject.name}>On {subject.name}</figcaption>
          </figure>
        </div>
        <p className="character-approved">
          <CheckIcon aria-hidden="true" />
          Approved
        </p>
        <Facts link={link} asset={asset} />
        <div className="character-link-actions">
          <Button size="compact" variant="quiet" onClick={onEditLink}>
            Edit link
          </Button>
          {unlink}
        </div>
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
            box={{ width: 224, height: 224 }}
            maxScale={7}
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
export function focusPicked() {
  requestAnimationFrame(() => {
    const target =
      document.querySelector<HTMLElement>(
        '.character-tile[aria-pressed="true"]'
      ) ??
      document.querySelector<HTMLElement>(
        ".character-inspection header button"
      );
    target?.focus();
  });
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
                box={{ width: 288, height: 440 }}
                alt={subject.name}
              />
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
          onUnlinked={focusPicked}
        />
      )}
    </>
  );
}
