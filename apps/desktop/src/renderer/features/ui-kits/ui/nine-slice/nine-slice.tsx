import type {
  NineSliceMargins,
  SaveNineSliceInput,
} from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { ToggleGroup as DockGroup } from "@ui-sdk/react/toggle";
import { Toolbar } from "@ui-sdk/react/toolbar";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  acceptsShortcuts,
  editorShortcuts,
  toolShortcuts,
} from "../../../../shortcuts";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import type { EditorTool } from "../../../editor/store/editor-store";
import { useDraftBoundary } from "../../../editor/ui/workspace/draft-guard";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import {
  DockTile,
  pixelTools,
} from "../../../editor/ui/workspace/editor-frame";
import {
  clashes,
  initialNineSlice,
  smallestSize,
} from "../../store/nine-slice-store";
import type { NineSliceStore, SlicePiece } from "../../store/nine-slice-store";
import { approvedSlices, marginsOptions } from "./kit-margins";
import type { ApprovedPieces } from "./kit-margins";
import { MarginsInspector } from "./margins-inspector";
import {
  baseSettings,
  isEdited,
  NineSliceEnvProvider,
  shortRevision,
  useProposal,
  useNineSlice,
} from "./nine-slice-env";
import type { NineSliceEnv, SlicedPicture } from "./nine-slice-env";
import { SlicePreview, useTitleRows } from "./slice-preview";
import type { TitleRow } from "./slice-preview";
import { SliceSource } from "./slice-source";
import type { SourcePng } from "./slice-source";

import "../../../editor/ui/workspace/editor.css";
import "./nine-slice.css";

const pieceNames = { panel: "Panel", button: "Button" } as const;
const pieces = ["panel", "button"] as const;

type SliceTool = Exclude<EditorTool, "variant" | "hd">;

export interface NineSliceProps {
  kit: { id: string; name: string; approved: ApprovedPieces };
  uiKits: CoreQueryUtils["uiKits"];
  assets: Pick<CoreQueryUtils["assets"], "approvedRevisionPreview">;
  projectId: string;
  /** The piece the screen opens on. */
  piece: SlicePiece;
  onKit: () => void;
  onLibrary: () => void;
  /** Opens an approved picture in the image editor. */
  onTool: (entry: RevisionEntry, tool: EditorTool) => void;
}

interface Status {
  tone: "danger" | "warning" | "review" | "success";
  words: string;
}

/** What needs attention first: the margins, then a title, then the save. */
function useStatus(rows: readonly TitleRow[]): Status {
  const { settings, pictures, smallest, piece } = useNineSlice();
  const { edited, proposed, from } = useProposal();
  const [picture, ...others] = pictures;
  if (clashes(settings, smallest).length > 0) {
    return { tone: "danger", words: "Margins do not fit the PNG" };
  }
  const long =
    piece === "panel" ? rows.filter(({ over = 0 }) => over > 0).length : 0;
  if (long > 0) {
    return {
      tone: "warning",
      words: `Margins are fine, ${long === 1 ? "one title is" : "both titles are"} too long`,
    };
  }
  if (edited) {
    return { tone: "review", words: "Changes not saved" };
  }
  if (!proposed) {
    return { tone: "success", words: "Margins saved" };
  }
  return {
    tone: "review",
    words:
      from === undefined
        ? "Suggested margins, not saved"
        : `Margins from ${shortRevision(from)}, not saved for ${others.length > 0 ? "every state" : picture.revision}`,
  };
}

function StatusCapsule({ rows }: { rows: readonly TitleRow[] }) {
  const { tone, words } = useStatus(rows);
  return (
    <output className="nine-slice-status" aria-label="Margins status">
      <span className="nine-slice-dot" data-tone={tone} />
      {words}
    </output>
  );
}

/** One save for each piece, so neither shows the other one's progress. */
function useSaveMargins(uiKits: CoreQueryUtils["uiKits"], projectId: string) {
  const queries = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async (input: SaveNineSliceInput) =>
      await uiKits.saveMargins.call(input),
    onSuccess: (saved, input) => {
      queries.setQueryData(
        marginsOptions(uiKits, projectId, input.revisionIds).queryKey,
        saved
      );
    },
    // The kit page asks about each Revision on its own, and a save that failed
    // can have written some of them.
    onSettled: async () => {
      await queries.invalidateQueries({ queryKey: uiKits.margins.key() });
    },
  });
}

function PieceBody({
  env,
  uiKits,
  projectId,
  save,
  png,
  header,
  dock,
  onKit,
}: {
  env: NineSliceEnv;
  uiKits: CoreQueryUtils["uiKits"];
  projectId: string;
  save: ReturnType<typeof useSaveMargins>;
  png: SourcePng;
  header: (status: ReactNode) => ReactNode;
  dock: ReactNode;
  onKit: () => void;
}) {
  const { piece, pictures, settings } = env;
  const titles = useTitleRows(env);
  const revisionIds = pictures.map(({ revisionId }) => revisionId);
  return (
    <NineSliceEnvProvider value={env}>
      {header(<StatusCapsule rows={titles.rows} />)}
      <div className="nine-slice-body">
        <div className="nine-slice-work">
          <div className="nine-slice-canvas">
            <SliceSource key={piece} png={png} />
            <SlicePreview
              key={`${piece} preview`}
              uiKits={uiKits}
              projectId={projectId}
              titles={titles}
            />
          </div>
          {dock}
        </div>
        <MarginsInspector
          saving={save.isPending}
          // Another change or another piece has not failed to save.
          error={save.variables?.settings === settings ? save.error : null}
          onSave={() => {
            save.mutate({ projectId, revisionIds, settings });
          }}
          onKit={onKit}
        />
      </div>
    </NineSliceEnvProvider>
  );
}

const sliceDock: string[] = ["nineSlice"];

function SliceDock({ onTool }: { onTool: (tool: SliceTool) => void }) {
  return (
    <Toolbar aria-label="Editor tools" className="editor-dock">
      <DockGroup
        aria-label="Local tools"
        className="editor-dock-group"
        value={sliceDock}
        deselectable={false}
        onValueChange={(next) => {
          const chosen = pixelTools.find(([tool]) => tool === next[0]);
          if (chosen) {
            onTool(chosen[0]);
          }
        }}
      >
        {pixelTools.map(([tool, label]) => (
          <DockTile
            key={tool}
            tool={tool}
            label={label}
            active={false}
            count={0}
          />
        ))}
        <DockTile tool="nineSlice" label="Nine-slice" active count={0} />
      </DockGroup>
    </Toolbar>
  );
}

/** Asks before margins that were never saved are lost. */
function LeaveDialog({
  store,
  unsaved,
  saving,
}: {
  store: NineSliceStore;
  unsaved: readonly SlicePiece[];
  saving: boolean;
}) {
  const boundary = useDraftBoundary();
  const leave = useSelector(store, (state) => state.leave);
  const dirty = unsaved.length > 0;
  useLayoutEffect(
    () =>
      dirty
        ? boundary.register((proceed) => {
            store.setState((state) => ({ ...state, leave: proceed }));
          }, "library")
        : undefined,
    [boundary, dirty, store]
  );
  const close = useCallback(() => {
    store.setState((state) => ({ ...state, leave: undefined }));
  }, [store]);
  // A save that finishes while the question is open leaves nothing to discard.
  useEffect(() => {
    if (leave !== undefined && !dirty) {
      close();
      leave();
    }
  }, [close, dirty, leave]);
  return (
    <AlertDialog
      open={leave !== undefined && dirty}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving the margins?</AlertDialogTitle>
          <AlertDialogDescription>
            Your changes to the{" "}
            {unsaved.map((piece) => pieceNames[piece]).join(" and ")} margins
            are not saved. Leaving discards them. The approved PNGs do not
            change.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            disabled={saving}
            onClick={() => {
              close();
              leave?.();
            }}
          >
            Discard changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function subtitle(
  piece: SlicePiece,
  [first, ...others]: NineSliceEnv["pictures"]
) {
  if (piece === "panel") {
    return `${first.label}, approved`;
  }
  return others.length === 0
    ? "1 state, approved"
    : `${others.length + 1} states, approved`;
}

function useSliceStore(piece: SlicePiece) {
  const store: NineSliceStore = useCreateStore(initialNineSlice(piece));
  useEffect(
    () => () => {
      const { drag, ownFont } = store.get();
      drag?.stop();
      if (ownFont) {
        document.fonts.delete(ownFont.face);
      }
    },
    [store]
  );
  return store;
}

function useSlicedPictures(
  approved: ApprovedPieces,
  piece: SlicePiece,
  margins: NineSliceMargins | undefined
) {
  return useMemo(
    () =>
      approvedSlices(approved, piece).flatMap(
        ({ name, entry }): SlicedPicture[] => {
          const { assetId, revisionId } = entry.approvedRevision;
          const size =
            margins?.pictures.find((item) => item.revisionId === revisionId) ??
            entry.revisionResult;
          const revision = shortRevision(revisionId);
          return [
            {
              revisionId,
              revision,
              label: `${shortId("A", assetId)} · ${revision}`,
              name,
              width: size.width,
              height: size.height,
            },
          ];
        }
      ),
    [approved, piece, margins]
  );
}

/** Margins for the approved pictures of one kit, next to what they do to the
 * same PNG at the game's sizes. */
export function NineSlice({
  kit,
  uiKits,
  assets,
  projectId,
  piece: opened,
  onKit,
  onLibrary,
  onTool,
}: NineSliceProps) {
  const store = useSliceStore(opened);
  const drafts = useDraftBoundary();
  const root = useRef<HTMLElement>(null);
  const slices = {
    panel: approvedSlices(kit.approved, "panel"),
    button: approvedSlices(kit.approved, "button"),
  };
  const asked = useSelector(store, (state) => state.piece);
  const other = asked === "panel" ? "button" : "panel";
  const piece = slices[asked].length > 0 ? asked : other;
  const ids = (of: SlicePiece) =>
    slices[of].map(({ entry }) => entry.approvedRevision.revisionId);
  const margins = {
    panel: useQuery(marginsOptions(uiKits, projectId, ids("panel"))),
    button: useQuery(marginsOptions(uiKits, projectId, ids("button"))),
  };
  const edits = useSelector(store, (state) => state.edits);
  const saves = {
    panel: useSaveMargins(uiKits, projectId),
    button: useSaveMargins(uiKits, projectId),
  };
  const { data, error, isError, refetch } = margins[piece];
  const first = slices[piece].at(0);
  const png = useQuery({
    ...assets.approvedRevisionPreview.queryOptions({
      input: {
        projectId,
        revisionId: first?.entry.approvedRevision.revisionId ?? "",
      },
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
    }),
    enabled: first !== undefined,
  });
  const showPiece = (chosen: SlicePiece) => {
    store.setState((state) => ({ ...state, piece: chosen, typing: undefined }));
  };
  const rest = piece === "panel" ? "button" : "panel";
  const next =
    slices[rest].length > 0 && margins[rest].data?.saved === null
      ? {
          name: pieceNames[rest],
          handleOpen: () => {
            showPiece(rest);
          },
        }
      : undefined;
  const pictures = useSlicedPictures(kit.approved, piece, data);
  const shown = pictures.at(0);
  const others = pictures.slice(1);
  const smallest = useMemo(() => smallestSize(pictures), [pictures]);
  const leave = (proceed: () => void) => {
    drafts.request(proceed, "library");
  };
  const handleKit = () => {
    leave(onKit);
  };
  const openTool = (tool: SliceTool) => {
    if (first) {
      onTool(first.entry, tool);
    }
  };
  useHotkeys(
    [
      ...pixelTools.map(([tool]) => ({
        hotkey: toolShortcuts[tool],
        callback: () => {
          openTool(tool);
        },
      })),
      { hotkey: editorShortcuts.back, callback: handleKit },
    ],
    {
      enabled: () => acceptsShortcuts(root.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
  const header = (status: ReactNode) => (
    <header className="nine-slice-header">
      <div className="nine-slice-identity">
        <nav aria-label="Editor location" className="editor-breadcrumb">
          <Button
            variant="ghost"
            className="editor-breadcrumb-root"
            title="Back to Library"
            onClick={() => {
              leave(onLibrary);
            }}
          >
            <span aria-hidden="true">‹ </span>
            Library
          </Button>
          <span aria-hidden="true" className="editor-breadcrumb-step">
            {" › "}
          </span>
          <Button
            variant="ghost"
            className="editor-breadcrumb-root editor-breadcrumb-name"
            title={`Back to ${kit.name}`}
            onClick={handleKit}
          >
            <span className="truncate">{kit.name}</span>
          </Button>
          <span className="editor-breadcrumb-step"> › {pieceNames[piece]}</span>
        </nav>
        <div className="nine-slice-heading">
          <h1>Nine-slice</h1>
          {shown && <span>{subtitle(piece, [shown, ...others])}</span>}
        </div>
      </div>
      <ToggleGroup
        aria-label="Kit piece"
        value={[piece]}
        onValueChange={(picked: unknown[]) => {
          const chosen = pieces.find((item) => item === picked[0]);
          if (chosen) {
            showPiece(chosen);
          }
        }}
      >
        {pieces.map((item) => (
          <Toggle
            key={item}
            value={item}
            disabled={slices[item].length === 0}
            title={
              slices[item].length === 0
                ? `Approve the ${item === "panel" ? "panel" : "Ready button"} first`
                : undefined
            }
          >
            {pieceNames[item]}
          </Toggle>
        ))}
      </ToggleGroup>
      <div className="nine-slice-status-lane">{status}</div>
    </header>
  );
  const body =
    data !== undefined && shown !== undefined ? (
      <PieceBody
        env={{
          store,
          piece,
          kitName: kit.name,
          next,
          margins: data,
          pictures: [shown, ...others],
          smallest,
          settings: edits[piece] ?? baseSettings(data),
        }}
        uiKits={uiKits}
        projectId={projectId}
        save={saves[piece]}
        png={png}
        header={header}
        dock={<SliceDock onTool={openTool} />}
        onKit={handleKit}
      />
    ) : (
      <>
        {header(null)}
        <div className="nine-slice-message">
          {isError ? (
            <div className="editor-notice" data-tone="danger" role="alert">
              <strong>The margins could not be read</strong>
              <p>{error.message}</p>
              <Button
                size="compact"
                variant="secondary"
                onClick={() => {
                  void refetch();
                }}
              >
                Try again
              </Button>
            </div>
          ) : (
            <output>Reading the margins…</output>
          )}
        </div>
      </>
    );
  return (
    <section ref={root} className="nine-slice" aria-label="Nine-slice">
      {body}
      <LeaveDialog
        store={store}
        unsaved={pieces.filter((item) =>
          isEdited(edits[item], margins[item].data)
        )}
        saving={pieces.some((item) => saves[item].isPending)}
      />
    </section>
  );
}

/** The Nine-slice page of an open kit. */
export function NineSliceSurface({
  kit,
  piece,
  hidden,
  ...props
}: Omit<NineSliceProps, "kit" | "piece"> & {
  kit?: NineSliceProps["kit"];
  piece?: SlicePiece;
  hidden: boolean;
}) {
  return (
    kit &&
    piece && (
      <div hidden={hidden} className="library-surface">
        <NineSlice {...props} key={kit.id} kit={kit} piece={piece} />
      </div>
    )
  );
}
