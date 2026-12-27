import { Button } from "@gameartcraft/ui/components/button";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { initialClock } from "../../store/clip-clock-store";
import type { ClipClock } from "../../store/clip-clock-store";
import { stageScale } from "../../store/clip-editor-store";
import type { ClipMatte } from "../../store/clip-editor-store";
import { clipTimeline } from "../../store/clip-timeline";
import { initialSheet, pickRevision, zoomSheet } from "../../store/sheet-store";
import type { SheetRevision, SheetState } from "../../store/sheet-store";
import { useClipEditor } from "../clip-editor/clip-editor-env";
import { ClipEditorName, ClipZoom } from "../clip-editor/clip-editor-shell";
import { keepsSpace, zoomHotkeys } from "../clip-editor/clip-keys";
import {
  clipErrorMessage,
  spriteSheetQuery,
} from "../clip-editor/use-clip-document";
import { SheetProvider, sheetPictures, sheetTransport } from "./sheet-env";
import { SheetFailed } from "./sheet-failed";
import { SheetRail, SheetThumbnail } from "./sheet-rail";
import { SheetStage } from "./sheet-stage";
import { SheetStrip } from "./sheet-strip";
import { SheetTrueSize } from "./sheet-true-size";

import "./sprite-sheet.css";

const grounds = [
  ["checker", "Checker"],
  ["dark", "Dark"],
  ["light", "Light"],
  ["grass", "Grass"],
] as const satisfies readonly (readonly [ClipMatte, string])[];

function GroundChoice({ store }: { store: Store<SheetState> }) {
  const ground = useSelector(store, (state) => state.ground);
  return (
    <RadioGroup
      className="sheet-grounds"
      aria-label="Preview ground"
      value={ground}
      onValueChange={(next) => {
        const picked = grounds.find(([id]) => id === next);
        if (picked !== undefined) {
          store.setState((state) => ({ ...state, ground: picked[0] }));
        }
      }}
    >
      {grounds.map(([id, label]) => (
        <RadioGroupItem
          key={id}
          value={id}
          data-matte={id}
          aria-label={label}
          title={label}
        />
      ))}
    </RadioGroup>
  );
}

/** Zoom keys, and Space and the arrows while cells are on the stage. */
function useSheetShortcuts(
  surface: Store<HTMLElement | null>,
  {
    store,
    clock,
    scale,
    timeline,
  }: {
    store: Store<SheetState>;
    clock: Store<ClipClock>;
    scale: number;
    /** Missing while nothing is there to play. */
    timeline?: ReturnType<typeof clipTimeline>;
  }
) {
  const step = (by: 1 | -1) => (event: KeyboardEvent) => {
    if (timeline === undefined) {
      return;
    }
    event.preventDefault();
    const index = sheetTransport(clock, timeline).step(by);
    if (
      event.target instanceof Element &&
      event.target.closest("[data-cell]")
    ) {
      surface
        .get()
        ?.querySelector<HTMLElement>(`[data-cell="${index}"]`)
        ?.focus({ preventScroll: true });
    }
  };
  useHotkeys(
    [
      ...zoomHotkeys(scale, (zoom) => {
        zoomSheet(store, clock, zoom);
      }),
      {
        hotkey: clipShortcuts.previousCell,
        callback: step(-1),
        options: { preventDefault: false },
      },
      {
        hotkey: clipShortcuts.nextCell,
        callback: step(1),
        options: { preventDefault: false },
      },
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          // The cell that is already shown has no use for its own Space.
          const shown =
            event.target instanceof Element &&
            event.target.closest('[data-cell][aria-current="true"]') !== null;
          if (timeline === undefined || (keepsSpace(event) && !shown)) {
            return;
          }
          event.preventDefault();
          sheetTransport(clock, timeline).toggle();
        },
        options: { preventDefault: false, ignoreInputs: false },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.get()),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
}

/** The Revisions the open clip knows, for a sheet that isn't there. */
function knownRevisions(known: readonly (SheetRevision | null | undefined)[]) {
  const revisions = new Map<string, SheetRevision>();
  for (const each of known) {
    if (each) {
      revisions.set(each.revisionId, each);
    }
  }
  return [...revisions.values()].toSorted((a, b) => a.number - b.number);
}

/** The sheet of an approved clip: its real PNG as cells, on one pivot and at
 * true size. */
export function SpriteSheet({
  assetId,
  active,
  from,
  onLeave,
  onBack,
  onOpenFrame,
}: {
  assetId: string;
  active: SheetRevision;
  from: "Library" | "Jobs";
  /** Leaves the clip for the view it was opened from. */
  onLeave: () => void;
  /** Returns to the clip. */
  onBack: () => void;
  onOpenFrame: (frame: number) => void;
}) {
  const { clips, projectId, document, names } = useClipEditor();
  const surface = useCreateStore<HTMLElement | null>(null);
  const attachSurface = useCallback(
    (node: HTMLElement | null) => {
      surface.setState(() => node);
      return () => {
        surface.setState(() => null);
      };
    },
    [surface]
  );
  const store = useCreateStore<SheetState>(initialSheet);
  const clock = useCreateStore<ClipClock>(initialClock);
  const { picked, zoom, stageZoom, stage } = useSelector(store);
  // By its id, so a new approval never meets an older sheet.
  const revision = picked ?? active;
  const query = useQuery(
    spriteSheetQuery(clips, {
      projectId,
      assetId,
      revisionId: revision.revisionId,
    })
  );
  const { isFetching, refetch } = query;
  // Refetch errors retain the last data, including any earlier write failure.
  const sheet = query.isError ? undefined : query.data;
  const content = useMemo(() => {
    if (sheet === undefined) {
      return null;
    }
    const timeline = clipTimeline(sheet.track.frames);
    return {
      sheet,
      pictures: sheetPictures(sheet),
      timeline,
      grid: { count: timeline.playing.length, cell: sheet.track.canvas },
    };
  }, [sheet]);
  const written = sheet?.failure === null;
  const dpr = usePixelRatio();
  const scale = stageScale(
    { zoom: stageZoom, stage },
    (sheet?.track ?? document.base).canvas,
    dpr,
    { width: 0, height: 0 }
  );
  const actual = zoom === "actual";
  useSheetShortcuts(surface, {
    store,
    clock,
    scale,
    timeline: written && !actual ? content?.timeline : undefined,
  });
  const retry = async () => {
    const { data, isError } = await refetch();
    // The button goes away with the failure it was on.
    if (!isError && data?.failure === null) {
      surface.get()?.querySelector("h1")?.focus({ preventScroll: true });
    }
  };
  const name = `R${revision.number}`;

  let main: ReactNode;
  if (sheet === undefined) {
    main = (
      <div className="clip-editor-message">
        {query.isError ? (
          <div role="alert">
            <h2>This sheet can’t be made</h2>
            <p>
              {clipErrorMessage(query.error, "The clip can’t be read.")} Its
              files stay as they are.
            </p>
            <Button
              variant="secondary"
              size="compact"
              disabled={isFetching}
              focusableWhenDisabled
              onClick={() => {
                void retry();
              }}
            >
              Try again
            </Button>
          </div>
        ) : (
          <output>Making the sheet…</output>
        )}
      </div>
    );
  } else if (sheet.failure !== null) {
    main = (
      <SheetFailed
        {...{ sheet, projectId }}
        failure={sheet.failure}
        revision={name}
        retrying={isFetching}
        onRetry={() => {
          void retry();
        }}
      />
    );
  } else if (actual) {
    main = <SheetTrueSize sheet={sheet} />;
  } else {
    main = (
      <>
        <SheetStage scale={scale} />
        <SheetStrip revision={name} />
      </>
    );
  }
  return (
    <SheetProvider value={content && { ...content, store, clock }}>
      <section
        ref={attachSurface}
        className="clip-editor sprite-sheet"
        aria-label="Sprite sheet"
      >
        <div className="sheet-main">
          <div className="sheet-heading">
            <ClipEditorName
              trail={[from, names.character, names.clip, "Sprite sheet"]}
              onBack={onLeave}
              title={names.title}
              subtitle={`Sprite sheet from ${name}`}
            />
            {written && (
              <>
                {!actual && <GroundChoice store={store} />}
                <ClipZoom
                  zoom={zoom}
                  scale={scale}
                  onZoom={(next) => {
                    zoomSheet(store, clock, next);
                  }}
                />
              </>
            )}
          </div>
          {main}
        </div>
        <SheetRail
          {...{ sheet, revision, onOpenFrame, onBack }}
          thumbnail={sheet && <SheetThumbnail />}
          revisions={
            sheet?.revisions ??
            knownRevisions([picked, document.previous?.revision, active])
          }
          onPick={(next) => {
            pickRevision(store, clock, next);
          }}
        />
      </section>
    </SheetProvider>
  );
}
