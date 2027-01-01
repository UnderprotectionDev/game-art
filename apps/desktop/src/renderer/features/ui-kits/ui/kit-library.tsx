import { uiKitPieceSchema } from "@gameartcraft/contracts";
import type {
  GenerationJob,
  NineSliceSettings,
  Project,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQueries } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useNextStepFocus } from "../../../shortcuts";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { slotCandidate } from "../../jobs/ui/job-view-model";
import type { Candidate } from "../../jobs/ui/job-view-model";
import {
  aThirdLarger,
  defaultPanelWidth,
  marginWords,
} from "../store/nine-slice-store";
import type { SlicePiece } from "../store/nine-slice-store";
import scene from "./composer-scene.png";
import type { KitTarget } from "./kit-generate";
import {
  KitImage,
  KitInspectorSection,
  KitLayout,
  kitPieces,
  unfinishedPiece,
} from "./kit-layout";
import type { KitPicture, KitRow } from "./kit-layout";
import { slicePieceOf, useSavedMargins } from "./nine-slice/kit-margins";
import type { ApprovedPieces } from "./nine-slice/kit-margins";

export interface SavedKit {
  id: string;
  name: string;
  approved: Map<UiKitPiece, RevisionEntry>;
  plan: UiKitPiece[];
}

export function savedUiKits(records: Project["generationRecords"]) {
  const kits = new Map<string, SavedKit>();
  for (const entry of records) {
    const intent = entry.uiKit;
    if (!intent || !isRevisionEntry(entry) || entry.activeRevision === false) {
      continue;
    }
    const { kitId: id, name, piece, plannedPieces } = intent;
    const kit = kits.get(id) ?? { id, name, approved: new Map(), plan: [] };
    if (!kit.approved.has(piece)) {
      kit.approved.set(piece, entry);
    }
    if (plannedPieces && (piece === "ready" || kit.plan.length === 0)) {
      kit.plan = plannedPieces;
    }
    kits.set(id, kit);
  }
  for (const kit of kits.values()) {
    if (kit.plan.length === 0) {
      kit.plan = [...kit.approved.keys()];
    }
  }
  return kits;
}

export function UiKitLibraryLinks({
  kits,
  open,
}: {
  kits: ReadonlyMap<string, SavedKit>;
  open: (id: string) => void;
}) {
  if (kits.size === 0) {
    return null;
  }
  return (
    <nav className="library-sidebar-group" aria-label="UI kits">
      <div className="library-sidebar-heading">
        <p>UI kits</p>
      </div>
      {[...kits.values()].map((kit) => (
        <Button
          key={kit.id}
          variant="ghost"
          size={null}
          className="library-nav-row"
          onClick={() => {
            open(kit.id);
          }}
        >
          <span>{kit.name}</span>
          <small>
            {kit.approved.size}/{kit.plan.length}
          </small>
        </Button>
      ))}
    </nav>
  );
}

function revisionLabel(entry: RevisionEntry) {
  return `${shortId("A", entry.approvedRevision.assetId)} · ${shortId("R", entry.approvedRevision.revisionId)}`;
}

/** Everything Generate needs to draw one button state from the kept Ready. */
export function kitTarget(
  kit: SavedKit,
  piece: KitTarget["piece"],
  reference: RevisionEntry,
  pictures: ReadonlyMap<UiKitPiece, KitPicture>
): KitTarget {
  return {
    kitId: kit.id,
    name: kit.name,
    piece,
    plannedPieces: kit.plan,
    reference: {
      revisionId: reference.approvedRevision.revisionId,
      name: `Ready · ${revisionLabel(reference)}`,
      width: reference.revisionResult.width,
      height: reference.revisionResult.height,
      src: pictures.get("ready")?.src,
    },
    approved: Object.fromEntries(
      [...pictures].flatMap(([part, { src }]) =>
        src === undefined || src === "" ? [] : [[part, { src }]]
      )
    ),
  };
}

const states = ["ready", "waiting", "unavailable"] as const;

/** The largest whole-number zoom, up to `zoom`, that stays inside the box. */
function fitZoom(
  picture: KitPicture | undefined,
  zoom: number,
  width: number,
  height: number
) {
  return picture
    ? Math.max(
        1,
        Math.min(
          zoom,
          Math.floor(width / picture.width),
          Math.floor(height / picture.height)
        )
      )
    : zoom;
}

/** The panel as the game draws it, at the two widths of the sample scene. */
function useScenePanels(
  uiKits: Pick<CoreQueryUtils["uiKits"], "drawNineSlice">,
  projectId: string,
  approved: ApprovedPieces,
  settings: NineSliceSettings | null,
  complete: boolean
) {
  const panel = complete ? approved.get("panel") : undefined;
  const draws =
    panel && settings
      ? (["narrow", "wide"] as const).map((row) => ({
          projectId,
          revisionId: panel.approvedRevision.revisionId,
          settings,
          width: defaultPanelWidth(row, panel.revisionResult, settings),
          height: aThirdLarger(panel.revisionResult.height),
        }))
      : [];
  const drawings = useQueries({
    queries: draws.map((input) =>
      uiKits.drawNineSlice.queryOptions({
        input,
        networkMode: "always",
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
      })
    ),
  });
  const [narrow, wide] = drawings.map(({ data }) => data);
  return {
    failed: drawings.some(({ isError }) => isError),
    panels:
      narrow && wide
        ? [narrow, wide].map(({ image, width, height }) => ({
            src: image,
            width,
            height,
          }))
        : undefined,
  };
}

function SceneTag() {
  return <span className="kit-tag">Proposal · Seen in a sample scene</span>;
}

/** In the pixels of the panel. The longer title still fits the wide panel. */
const sampleTitleSize = 13;

/** Both sliced panels and their titles keep one pixel size, also where the
 * scene is too narrow for the whole zoom. A title starts at the margin, as
 * Nine-slice shows it. */
function slicedSize(
  panel: KitPicture | undefined,
  widest: KitPicture | undefined,
  zoom: number | undefined,
  settings: NineSliceSettings | null
) {
  return panel && widest && settings && zoom !== undefined
    ? {
        width: `min(${panel.width * zoom}px, ${(panel.width / widest.width) * 49}%)`,
        title: {
          left: `${(settings.left / panel.width) * 100}cqw`,
          fontSize: `${(sampleTitleSize / panel.width) * 100}cqw`,
        },
      }
    : undefined;
}

function KitScene({
  pictures,
  rows,
  complete,
  sliced,
  settings,
}: {
  /** Both panels with their margins, once they are saved and drawn. */
  sliced?: readonly KitPicture[];
  settings: NineSliceSettings | null;
  pictures: ReadonlyMap<UiKitPiece, KitPicture>;
  rows: readonly KitRow[];
  complete: boolean;
}) {
  const panel = pictures.get("panel");
  const [narrow = panel, wide = panel] = sliced ?? [];
  // Both panels keep one pixel size.
  const slicedZoom = sliced && fitZoom(wide, 3, 336, 192);
  const narrowSize = slicedSize(narrow, wide, slicedZoom, settings);
  const wideSize = slicedSize(wide, wide, slicedZoom, settings);
  return (
    <div
      className="kit-library-scene"
      data-complete={complete}
      data-sliced={sliced !== undefined}
    >
      <img src={scene} alt="" className="kit-library-backdrop" />
      {!complete && (
        <div className="kit-library-scene-note">
          <SceneTag />
        </div>
      )}
      <div className="kit-library-panels">
        {complete && narrow && (
          <div
            className="kit-library-panel"
            style={{ width: narrowSize?.width }}
          >
            <KitImage
              picture={narrow}
              zoom={slicedZoom ?? fitZoom(narrow, 4, 192, 192)}
            />
            <span style={narrowSize?.title}>Eşyalar</span>
          </div>
        )}
        {wide && (
          <div className="kit-library-panel" style={{ width: wideSize?.width }}>
            <KitImage
              picture={wide}
              zoom={slicedZoom ?? fitZoom(wide, complete ? 4 : 3, 192, 192)}
            />
            {complete && <span style={wideSize?.title}>Görev eşyaları</span>}
          </div>
        )}
        <KitImage
          picture={pictures.get("frame")}
          zoom={fitZoom(pictures.get("frame"), 3, 144, 144)}
        />
      </div>
      <div className="kit-library-states">
        {states.map((piece) => {
          const row = rows.find((item) => item.piece === piece);
          if (!row) {
            return null;
          }
          return (
            <div
              key={piece}
              className="kit-library-state"
              data-picture={pictures.has(piece)}
            >
              {pictures.has(piece) ? (
                <KitImage
                  picture={pictures.get(piece)}
                  zoom={fitZoom(pictures.get(piece), 3, 240, 80)}
                  alt={`Approved ${kitPieces[piece]}`}
                />
              ) : (
                <>
                  <strong>{kitPieces[piece]}</strong>
                  <span>
                    {row.status === "Missing" ? "Not drawn yet" : row.status}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function pieceStatus(
  approved: boolean,
  job: GenerationJob | undefined,
  sliced = false
) {
  if (approved) {
    return {
      status: sliced ? "Approved, sliced" : "Approved",
      tone: "approved",
    } as const;
  }
  if (job?.slots.some((slot) => slotCandidate(slot) !== undefined) === true) {
    return { status: "To review", tone: "review" } as const;
  }
  const unfinished = job && unfinishedPiece(job);
  return unfinished === undefined || unfinished.status === "Cancelled"
    ? ({ status: "Missing", tone: "missing" } as const)
    : unfinished;
}

function latestPieceJobs(jobs: readonly GenerationJob[], kitId: string) {
  const pieces = new Map<UiKitPiece, GenerationJob>();
  for (const job of jobs) {
    const intent = job.request.uiKit;
    if (intent?.kitId === kitId && !pieces.has(intent.piece)) {
      pieces.set(intent.piece, job);
    }
  }
  return pieces;
}

function MarginsSection({
  approved,
  saved,
  selected,
  onOpen,
}: {
  approved: ApprovedPieces;
  saved: ReturnType<typeof useSavedMargins>;
  selected?: UiKitPiece;
  onOpen: (piece: SlicePiece) => void;
}) {
  const words = (settings: NineSliceSettings | null) => {
    if (settings) {
      return marginWords(settings);
    }
    if (saved.failed) {
      return "Not read";
    }
    return saved.pending ? "Reading…" : "Not set yet";
  };
  const rows = [
    ...(approved.has("panel") ? [["Panel", saved.panel] as const] : []),
    ...(saved.states > 0
      ? [
          [
            `Button, ${saved.states} ${saved.states === 1 ? "state" : "states"}`,
            saved.button,
          ] as const,
        ]
      : []),
  ];
  if (rows.length === 0) {
    return null;
  }
  return (
    <KitInspectorSection title="Margins" detail="px in the PNG">
      <dl className="kit-library-margins">
        {rows.map(([name, settings]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{words(settings)}</dd>
          </div>
        ))}
      </dl>
      {saved.failed && (
        <p role="alert">
          The saved margins could not be read. Check the project files.
        </p>
      )}
      <Button
        size="compact"
        variant="secondary"
        className="kit-library-slice"
        onClick={() => {
          onOpen(
            (selected && slicePieceOf(selected)) ??
              (approved.has("panel") ? "panel" : "button")
          );
        }}
      >
        Open Nine-slice
      </Button>
    </KitInspectorSection>
  );
}

/** A picture that waits for its review. */
export interface KitCandidate {
  jobId: string;
  result: Candidate;
}

/** The picture a review would approve. None while there is a choice. */
function onlyCandidate(job: GenerationJob | undefined): KitCandidate | null {
  const results = job?.slots.flatMap((slot) => slotCandidate(slot) ?? []) ?? [];
  const [result] = results;
  return job && results.length === 1 ? { jobId: job.id, result } : null;
}

/** A UI kit on its way to the Godot project. */
export interface KitPlace {
  kitId: string;
  name: string;
  /** The Asset of the kit's first approved picture. */
  assetId: string;
  /** Changes with every approval of one of its pictures, and when their
   * margins are saved. */
  approved: string;
  /** Back to the whole Library. */
  onLeave: () => void;
  /** Back to the kit. */
  onBack: () => void;
  /** What brings a picture without an approval further. */
  missing: (
    piece: UiKitPiece
  ) => { label: string; handleOpen: () => void } | undefined;
  /** The picture of a piece that only waits for its review. */
  candidate: (piece: UiKitPiece) => KitCandidate | null;
  /** Shows the margins of the panel or the button. */
  onNineSlice: (piece: SlicePiece) => void;
}

/** In the order of the contract, whichever was approved first. */
const firstApprovedOf = ({ approved }: SavedKit) =>
  uiKitPieceSchema.options.flatMap((piece) => approved.get(piece) ?? []).at(0);

/** The way from a missing picture to its approval. */
/** What a piece without an approval needs, from where its job stands. */
function jobWords(
  label: string,
  { status, tone }: Pick<KitRow, "status" | "tone">
) {
  if (tone === "review") {
    return {
      title: `${label} is ready to review`,
      note: "Look at the candidate in Jobs, then approve it.",
      action: `Review ${label}`,
    };
  }
  if (tone === "failed") {
    return {
      title: `${label} has no picture yet`,
      note: "Its last request did not finish. Opening the job sends nothing.",
      action: `Open ${label} to retry…`,
    };
  }
  return {
    title: `${label} is missing`,
    note:
      status === "Drawing"
        ? "It is being drawn now. Jobs shows when it is ready."
        : "Its job in Jobs made no picture.",
    action: `Open ${label} in Jobs`,
  };
}

function nextStep(
  piece: UiKitPiece,
  job: GenerationJob | undefined,
  onReview: (id: string) => void,
  generate: (piece: KitTarget["piece"]) => (() => void) | undefined
): ReturnType<KitPlace["missing"]> {
  const state = pieceStatus(false, job);
  const name = kitPieces[piece];
  if (job && state.status !== "Missing") {
    return {
      label: jobWords(name, state).action,
      handleOpen: () => {
        onReview(job.id);
      },
    };
  }
  const handleOpen =
    piece === "waiting" || piece === "unavailable"
      ? generate(piece)
      : undefined;
  return handleOpen && { label: `Generate ${name}`, handleOpen };
}

interface KitInspectorProps {
  margins?: ReactNode;
  sceneFailed: boolean;
  label: string;
  /** Where the job of this piece stands. */
  status: Pick<KitRow, "status" | "tone">;
  complete: boolean;
  needsReady: boolean;
  reference?: { revision: RevisionEntry; picture?: KitPicture };
  previewFailed: boolean;
  handleGenerate?: () => void;
  handleOpenAsset?: () => void;
  handleReview?: () => void;
  handleGodot: () => void;
  /** The saved margins are known, and with them the next step. */
  settled: boolean;
  /** The piece whose margins are not set yet. */
  unset?: SlicePiece;
  onNineSlice: (piece: SlicePiece) => void;
}

/** The first piece that still has no margins to stretch by. */
function unsetPiece(
  approved: ApprovedPieces,
  saved: ReturnType<typeof useSavedMargins>
): SlicePiece | undefined {
  if (saved.pending || saved.failed) {
    return undefined;
  }
  if (approved.has("panel") && saved.panel === null) {
    return "panel";
  }
  return saved.states > 0 && saved.button === null ? "button" : undefined;
}

/** The next step of a kit whose pictures are all approved. */
function CompleteActions({
  unset,
  onNineSlice,
  children,
}: Pick<KitInspectorProps, "unset" | "onNineSlice"> & { children: ReactNode }) {
  return (
    <>
      {unset !== undefined && (
        <Button
          onClick={() => {
            onNineSlice(unset);
          }}
        >
          Set {unset} margins
        </Button>
      )}
      {children}
      {unset === undefined && (
        <p data-tone="warning">Check it in Godot. We cannot see it there.</p>
      )}
    </>
  );
}

function completeWords(unset: SlicePiece | undefined) {
  return unset === undefined
    ? {
        title: "Ready to hand over",
        note: "The titles come from your game. They are not in the PNGs.",
      }
    : {
        title: "One step left",
        note: "Set the margins, so Godot knows which part may stretch.",
      };
}

function KitInspector({
  margins,
  sceneFailed,
  label,
  status,
  complete,
  needsReady,
  reference,
  previewFailed,
  handleGenerate,
  handleOpenAsset,
  handleReview,
  handleGodot,
  settled,
  unset,
  onNineSlice,
}: KitInspectorProps) {
  const steps = useRef<HTMLElement>(null);
  useNextStepFocus(steps, settled);
  const words = jobWords(label, status);
  let { title, note } = words;
  if (complete) {
    ({ title, note } = completeWords(unset));
  } else if (handleOpenAsset) {
    title = `${label} is approved`;
    note = "This picture has its own approved Asset and Revision.";
  } else if (handleGenerate) {
    note =
      "You can make only this picture. The approved pictures stay as you kept them.";
  } else if (needsReady) {
    note = "Approve Ready before drawing this button state.";
  }

  let action;
  if (handleGenerate) {
    action = (
      <>
        <Button onClick={handleGenerate}>Generate {label}</Button>
        <p>Opens Generate with only this picture.</p>
      </>
    );
  } else if (handleOpenAsset) {
    action = (
      <Button variant="secondary" onClick={handleOpenAsset}>
        Open {label} Asset
      </Button>
    );
  } else if (handleReview) {
    action = <Button onClick={handleReview}>{words.action}</Button>;
  }
  const godotAction = (
    <Button
      variant={complete && !unset ? "default" : "secondary"}
      onClick={handleGodot}
    >
      {complete ? "Deliver to Godot…" : "Asset manifest"}
    </Button>
  );

  return (
    <>
      <KitInspectorSection
        title={title}
        detail={
          reference &&
          `${reference.revision.revisionResult.width} × ${reference.revision.revisionResult.height} px`
        }
      >
        <p>{note}</p>
      </KitInspectorSection>
      {reference && (
        <KitInspectorSection title="It will follow">
          <div className="kit-library-reference">
            <KitImage picture={reference.picture} />
            <div>
              <strong>Ready</strong>
              <br />
              <code>{revisionLabel(reference.revision)}</code>
            </div>
          </div>
          <p>Same outline and same frame.</p>
        </KitInspectorSection>
      )}
      {margins}
      {previewFailed && (
        <p role="alert">An approved Revision preview could not be read.</p>
      )}
      {sceneFailed && (
        <p role="alert">The sliced panels could not be drawn for the scene.</p>
      )}
      <footer ref={steps} className="kit-inspector-footer">
        {complete && (
          <CompleteActions unset={unset} onNineSlice={onNineSlice}>
            {godotAction}
          </CompleteActions>
        )}
        {action}
        {!complete && godotAction}
      </footer>
    </>
  );
}

function kitHead(
  name: string,
  label: string,
  complete: boolean,
  approved: boolean,
  reviewable: boolean
) {
  if (complete) {
    return { heading: `${name} is complete`, headEnd: <SceneTag /> };
  }
  if (approved) {
    return { heading: `${name} · ${label}` };
  }
  return {
    heading: reviewable
      ? `${label} is ready to review`
      : `${label} is still missing`,
  };
}

export function UiKitLibrary({
  kit,
  assets,
  uiKits,
  onNineSlice,
  projectId,
  jobs,
  onBack,
  onReview,
  onGenerate,
  onAsset,
  godotOpen,
  onGodot,
  renderGodot,
}: {
  kit: SavedKit;
  assets: Pick<CoreQueryUtils["assets"], "approvedRevisionPreview">;
  uiKits: Pick<CoreQueryUtils["uiKits"], "margins" | "drawNineSlice">;
  onNineSlice: (piece: SlicePiece) => void;
  projectId: string;
  jobs: readonly GenerationJob[];
  onBack: () => void;
  onReview: (id: string) => void;
  onGenerate: (target: KitTarget) => void;
  onAsset: (entry: RevisionEntry) => void;
  /** Shows the kit's Godot delivery in place of the kit. */
  godotOpen: boolean;
  onGodot: (open: boolean) => void;
  renderGodot: (place: KitPlace) => ReactNode;
}) {
  const entries = [...kit.approved];
  const urls = useQueries({
    queries: entries.map(([, entry]) =>
      assets.approvedRevisionPreview.queryOptions({
        input: { projectId, revisionId: entry.approvedRevision.revisionId },
        networkMode: "always",
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
      })
    ),
  });
  const pictures = new Map(
    entries.map(([piece, entry], index) => [
      piece,
      { ...entry.revisionResult, src: urls[index]?.data },
    ])
  );
  const saved = useSavedMargins(uiKits, projectId, kit.approved);
  const remaining = kit.plan.filter((piece) => !kit.approved.has(piece));
  const complete = remaining.length === 0;
  const scenePanels = useScenePanels(
    uiKits,
    projectId,
    kit.approved,
    saved.panel,
    complete
  );
  const jobsByPiece = latestPieceJobs(jobs, kit.id);
  const selection = useCreateStore<{ piece?: UiKitPiece }>({});
  const selected = useSelector(selection, (value) => value.piece);
  const current = selected ?? remaining[0] ?? kit.plan[0];
  const label = current ? kitPieces[current] : "";
  const rows: KitRow[] = kit.plan.map((piece) => ({
    piece,
    ...pieceStatus(
      kit.approved.has(piece),
      jobsByPiece.get(piece),
      (saved.byPiece.get(piece)?.saved ?? null) !== null
    ),
    picture: <KitImage picture={pictures.get(piece)} />,
    open: () => {
      selection.setState(() => ({ piece }));
    },
  }));
  const stateTarget =
    current === "waiting" || current === "unavailable" ? current : undefined;
  const ready = kit.approved.get("ready");
  const picked = current && kit.approved.get(current);
  const activeJob = current ? jobsByPiece.get(current) : undefined;
  const generate = (piece: KitTarget["piece"], reference: RevisionEntry) => {
    onGenerate(kitTarget(kit, piece, reference, pictures));
  };
  const readyPicture = pictures.get("ready");
  const stateReference =
    stateTarget && ready && !picked
      ? { revision: ready, picture: readyPicture }
      : undefined;
  const firstApproved = firstApprovedOf(kit);
  if (godotOpen && firstApproved) {
    return (
      <>
        {renderGodot({
          kitId: kit.id,
          name: kit.name,
          assetId: firstApproved.approvedRevision.assetId,
          approved: entries
            .map(([piece, { approvedRevision }]) =>
              JSON.stringify([
                approvedRevision.revisionId,
                saved.byPiece.get(piece)?.saved,
              ])
            )
            .join(" "),
          onLeave: onBack,
          onBack: () => {
            onGodot(false);
          },
          onNineSlice,
          candidate: (piece) => onlyCandidate(jobsByPiece.get(piece)),
          missing: (piece) =>
            nextStep(piece, jobsByPiece.get(piece), onReview, (target) =>
              ready
                ? () => {
                    generate(target, ready);
                  }
                : undefined
            ),
        })}
      </>
    );
  }
  return (
    <KitLayout
      name={kit.name}
      place="library"
      crumb={`Library › ${kit.name}`}
      {...kitHead(
        kit.name,
        label,
        complete,
        picked !== undefined,
        pieceStatus(false, activeJob).tone === "review"
      )}
      rows={rows}
      selected={complete ? selected : current}
      back={onBack}
      stage={
        <KitScene
          pictures={pictures}
          rows={rows}
          complete={complete}
          sliced={scenePanels.panels}
          settings={saved.panel}
        />
      }
      trayTitle="Button states"
      trayNote="Each picture is approved on its own"
      tray={states.map((piece) => {
        const row = rows.find((item) => item.piece === piece);
        const entry = kit.approved.get(piece);
        return (
          row && (
            <Button
              key={piece}
              variant="ghost"
              className="kit-tray-card"
              aria-pressed={piece === current}
              onClick={() => {
                row.open?.();
              }}
            >
              <KitImage picture={pictures.get(piece)} />
              <span className="kit-row-copy">
                <strong>{kitPieces[piece]}</strong>
                {entry && <code>{revisionLabel(entry)}</code>}
                <span data-tone={row.tone}>
                  {entry ? "Approved" : row.status}
                </span>
              </span>
            </Button>
          )
        );
      })}
      inspector={
        <KitInspector
          margins={
            <MarginsSection
              approved={kit.approved}
              saved={saved}
              selected={selected}
              onOpen={onNineSlice}
            />
          }
          sceneFailed={scenePanels.failed}
          label={label}
          status={pieceStatus(picked !== undefined, activeJob)}
          complete={complete}
          settled={!saved.pending}
          unset={unsetPiece(kit.approved, saved)}
          onNineSlice={onNineSlice}
          needsReady={stateTarget !== undefined && ready === undefined}
          reference={stateReference}
          previewFailed={urls.some(({ isError }) => isError)}
          handleGenerate={
            stateTarget &&
            stateReference &&
            pieceStatus(false, activeJob).status === "Missing"
              ? () => {
                  generate(stateTarget, stateReference.revision);
                }
              : undefined
          }
          handleOpenAsset={
            picked
              ? () => {
                  onAsset(picked);
                }
              : undefined
          }
          handleReview={
            activeJob
              ? () => {
                  onReview(activeJob.id);
                }
              : undefined
          }
          handleGodot={() => {
            onGodot(true);
          }}
        />
      }
    />
  );
}

export function UiKitLibrarySurface({
  kit,
  hidden,
  slice,
  jobs,
  ...props
}: Omit<Parameters<typeof UiKitLibrary>[0], "kit" | "jobs"> & {
  kit?: SavedKit;
  hidden: boolean;
  /** The piece whose margins cover this page. */
  slice?: SlicePiece;
  jobs?: readonly GenerationJob[];
}) {
  return (
    kit && (
      <div hidden={hidden || slice !== undefined} className="library-surface">
        <UiKitLibrary {...props} key={kit.id} kit={kit} jobs={jobs ?? []} />
      </div>
    )
  );
}
