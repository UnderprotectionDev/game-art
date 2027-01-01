import type { ClipAsset, OpenedClip } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { FilmIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode, KeyboardEvent } from "react";

import { shortId } from "../../editor/ui/workspace/editor-env";
import {
  fitSourceScale,
  usePixelRatio,
} from "../../image-viewer/ui/preview-scale";
import { nameOnShelf } from "../../library/ui/asset-name";
import { VirtualTiles } from "../../library/ui/gallery-viewport";
import { pictureImage } from "../canvas/clip-painter";
import { clipTimeline } from "../store/clip-timeline";
import { approvedLabel } from "./approved-clip";
import { ClipCanvas } from "./clip-editor/clip-stage";
import { usePlaybackTicks } from "./clip-editor/use-clip-clock";
import { clipQuery, useOpenedClip } from "./clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "./clip-editor/use-clip-document";
import type { LibraryClip } from "./library-clips";

import "./library-clips.css";

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** One clip in a square box. It rests on its first frame until it plays. */
function ClipLoop({
  opened: {
    document: { base },
    pictures,
  },
  box,
  playing,
  label = "",
}: {
  opened: OpenedClip;
  box: number;
  playing: boolean;
  label?: string;
}) {
  const dpr = usePixelRatio();
  const [ms, setMs] = useState(0);
  const timeline = clipTimeline(base.frames);
  const moves = playing && timeline.playing.length > 1 && !reducedMotion();
  // Clips that play once repeat here too, so their motion can be seen.
  usePlaybackTicks(moves, (elapsed) => {
    setMs((current) => (current + elapsed) % timeline.lengthMs);
  });
  // Decoded ahead, so the first round doesn't blink.
  useEffect(() => {
    for (const { picture } of base.frames) {
      pictureImage(pictures, picture);
    }
  }, [base, pictures]);
  const frame = timeline.frameAt(moves ? ms : 0);
  return frame === undefined ? null : (
    <ClipCanvas
      layers={[{ frame }]}
      canvas={base.canvas}
      pictures={pictures}
      scale={fitSourceScale({ width: box, height: box }, base.canvas, dpr)}
      label={label}
    />
  );
}

/** "8 frames · 640 ms" */
function lengthText({ frames, lengthMs }: ClipAsset["active"]) {
  return `${frames} ${frames === 1 ? "frame" : "frames"} · ${lengthMs} ms`;
}

interface LibraryClipsProps {
  clips: ClipsQueryUtils;
  projectId: string;
}

function ClipTilePlaceholder({ failed }: { failed: boolean }) {
  return failed ? <small>Can’t be read</small> : <FilmIcon size={24} />;
}

/** A clip to pick. It plays while it is pointed at or picked. */
export function ClipTile({
  clips,
  projectId,
  clip,
  said,
  selected,
  disabled,
  onSelect,
  onOpen,
  ...tile
}: LibraryClipsProps & {
  clip: LibraryClip;
  /** The start of the name, when the shelf's title says it. */
  said?: readonly string[];
  selected: boolean;
  disabled?: boolean;
  tabIndex?: number;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onSelect: () => void;
  /** Left out where picking is all there is to do. */
  onOpen?: () => void;
}) {
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  // Approved tiles play the immutable Revision without opening an editor session.
  const { data, isError } = useQuery({
    ...clipQuery(clips, projectId, clip.target, clip.asset?.active.revisionId),
    enabled: disabled !== true && (selected || pointed || focused),
  });
  const shown = nameOnShelf(clip.name, said);
  return (
    <Button
      className="library-clip"
      variant="ghost"
      size={null}
      aria-pressed={selected}
      disabled={disabled}
      title={clip.name}
      onClick={onSelect}
      onDoubleClick={onOpen}
      tabIndex={tile.tabIndex}
      onKeyDown={(event) => {
        tile.onKeyDown?.(event);
        if (event.key === "Enter" && onOpen) {
          event.preventDefault();
          onOpen();
        }
      }}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      onPointerEnter={() => {
        setPointed(true);
      }}
      onPointerLeave={() => {
        setPointed(false);
      }}
    >
      <span className="library-clip-well" aria-hidden="true">
        {data ? (
          <ClipLoop opened={data} box={96} playing={selected || pointed} />
        ) : (
          <ClipTilePlaceholder failed={isError} />
        )}
      </span>
      {shown === clip.name ? (
        <strong>{clip.name}</strong>
      ) : (
        <>
          <strong aria-hidden="true">{shown}</strong>
          <span className="sr-only">{clip.name}</span>
        </>
      )}
      {clip.character !== undefined && (
        <em title={clip.character}>{clip.character}</em>
      )}
      <small>
        {clip.asset ? lengthText(clip.asset.active) : "Not approved yet"}
      </small>
    </Button>
  );
}

/** Clips on one Library shelf. They take as many rows as they need. */
export function LibraryClipShelf({
  name,
  said,
  items,
  selectedId,
  tabStop,
  onTileKeyDown,
  onSelect,
  onOpen,
  ...source
}: LibraryClipsProps & {
  name: string;
  said?: readonly string[];
  items: readonly LibraryClip[];
  selectedId: string | undefined;
  /** Nothing in the Library is selected, so every tile can be tabbed to. */
  tabStop: boolean;
  onTileKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onSelect: (clip: LibraryClip) => void;
  onOpen: (clip: LibraryClip) => void;
}) {
  return (
    <section className="library-clip-shelf" aria-label={name}>
      <div className="library-shelf-title">
        <h3>
          <span>{name}</span> <small>{items.length}</small>
        </h3>
      </div>
      <VirtualTiles
        selectedId={selectedId}
        rowsForWidth={(width) => {
          const columns = Math.max(1, Math.floor((width + 6) / 146));
          return Array.from(
            { length: Math.ceil(items.length / columns) },
            (_, row) => {
              const rowItems = items.slice(row * columns, (row + 1) * columns);
              return {
                key: rowItems[0].id,
                clipIds: rowItems.map(({ id }) => id),
                height: 192,
                items: [],
                measured: true,
                render: () => (
                  <div
                    className="library-clip-grid"
                    style={{
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    }}
                  >
                    {rowItems.map((clip) => (
                      <ClipTile
                        key={clip.id}
                        {...source}
                        clip={clip}
                        said={said}
                        selected={clip.id === selectedId}
                        tabIndex={tabStop || clip.id === selectedId ? 0 : -1}
                        onKeyDown={onTileKeyDown}
                        onSelect={() => {
                          onSelect(clip);
                        }}
                        onOpen={() => {
                          onOpen(clip);
                        }}
                      />
                    ))}
                  </div>
                ),
              };
            }
          );
        }}
      />
    </section>
  );
}

export interface LibraryClipActions {
  /** Opens an approved clip in the clip editor, or a new one in its review. */
  onOpen: (clip: LibraryClip) => void;
  onSheet: (clip: LibraryClip) => void;
  onGodot: (clip: LibraryClip) => void;
}

function ClipFacts({
  clip: { asset, kind },
  character,
}: {
  clip: LibraryClip;
  character: ReactNode;
}) {
  return (
    <section className="library-inspector-details">
      <h3 className="library-inspector-heading">Details</h3>
      <dl>
        {asset && (
          <>
            <div data-mono="true">
              <dt>Plays</dt>
              <dd>{lengthText(asset.active)}</dd>
            </div>
            <div data-mono="true">
              <dt>Approved</dt>
              <dd>{approvedLabel(asset)}</dd>
            </div>
          </>
        )}
        {kind === "animation" && (
          <div>
            <dt>Character</dt>
            <dd>{character ?? "Not in the Library"}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function clipChip({ asset }: LibraryClip) {
  if (asset === undefined) {
    return { tone: "review", text: "Waiting for approval" };
  }
  return asset.edited
    ? { tone: "warning", text: "Edited since approval" }
    : { tone: "success", text: `R${asset.active.number} approved` };
}

/** The selected clip, playing, with what can be done with it next. */
export function LibraryClipInspector({
  clips,
  projectId,
  clip,
  character,
  rename,
  actions: { onOpen, onSheet, onGodot },
}: LibraryClipsProps & {
  clip: LibraryClip;
  /** Leads to the character the clip is drawn from. */
  character?: ReactNode;
  rename?: ReactNode;
  actions: LibraryClipActions;
}) {
  const { data, isError } = useOpenedClip(clips, projectId, clip.target);
  const chip = clipChip(clip);
  const handleOpen = () => {
    onOpen(clip);
  };
  return (
    <aside className="library-inspector" aria-label="Selected clip">
      <div className="library-inspector-content">
        <div className="library-inspector-body">
          <header className="library-inspector-head">
            <div>
              <p data-kind={clip.asset ? "Asset" : "Candidate"}>
                {clip.kind === "effect" ? "Effect" : "Animation"}
              </p>
              <span className="library-inspector-chip" data-tone={chip.tone}>
                <i aria-hidden="true" />
                {chip.text}
              </span>
            </div>
            <h2>
              {clip.name}
              {clip.asset && (
                <span className="whitespace-nowrap">
                  {" "}
                  · {shortId("A", clip.asset.assetId)}
                  {rename}
                </span>
              )}
            </h2>
          </header>
          <div className="library-inspector-preview library-clip-preview">
            {data ? (
              <ClipLoop
                opened={data}
                box={176}
                playing
                label={`${clip.name}, playing`}
              />
            ) : (
              <output className="library-inspector-preview-empty">
                {isError ? "This clip can’t be read." : "Reading saved clip…"}
              </output>
            )}
          </div>
          <ClipFacts clip={clip} character={character} />
        </div>
        <footer className="library-inspector-footer">
          {clip.asset ? (
            <>
              <Button
                disabled={isError}
                onClick={() => {
                  onGodot(clip);
                }}
              >
                Deliver to Godot…
              </Button>
              <div>
                <Button variant="quiet" onClick={handleOpen}>
                  Edit clip
                </Button>
                <Button
                  variant="quiet"
                  disabled={isError}
                  onClick={() => {
                    onSheet(clip);
                  }}
                >
                  Sprite sheet
                </Button>
              </div>
            </>
          ) : (
            <Button onClick={handleOpen}>Review clip</Button>
          )}
        </footer>
      </div>
    </aside>
  );
}
