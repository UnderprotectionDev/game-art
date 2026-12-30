import { uiKitPieceSchema } from "@gameartcraft/contracts";
import type {
  GenerationJob,
  Project,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQueries } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { slotCandidate } from "../../jobs/ui/job-view-model";
import scene from "./composer-scene.png";
import type { KitTarget } from "./kit-generate";
import {
  KitImage,
  KitInspectorSection,
  KitLayout,
  kitPieces,
} from "./kit-layout";
import type { KitPicture, KitRow } from "./kit-layout";

interface SavedKit {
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
      <p className="library-sidebar-title">UI kits</p>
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

const states = ["ready", "waiting", "unavailable"] as const;

function revisionLabel(entry: RevisionEntry) {
  return `${shortId("A", entry.approvedRevision.assetId)} · ${shortId("R", entry.approvedRevision.revisionId)}`;
}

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

function KitScene({
  pictures,
  rows,
  complete,
}: {
  pictures: ReadonlyMap<UiKitPiece, KitPicture>;
  rows: readonly KitRow[];
  complete: boolean;
}) {
  const panel = pictures.get("panel");
  return (
    <div className="kit-library-scene" data-complete={complete}>
      <img src={scene} alt="" className="kit-library-backdrop" />
      {!complete && (
        <div className="kit-library-scene-note">
          Proposal · Seen in a sample scene
        </div>
      )}
      <div className="kit-library-panels">
        {complete && panel && (
          <div className="kit-library-panel">
            <KitImage picture={panel} zoom={fitZoom(panel, 4, 192, 192)} />
            <span>Eşyalar</span>
          </div>
        )}
        {panel && (
          <div className="kit-library-panel">
            <KitImage
              picture={panel}
              zoom={fitZoom(panel, complete ? 4 : 3, 192, 192)}
            />
            {complete && <span>Görev eşyaları</span>}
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

function pieceStatus(approved: boolean, job: GenerationJob | undefined) {
  if (approved) {
    return { status: "Approved", tone: "approved" } as const;
  }
  if (job?.slots.some((slot) => slotCandidate(slot) !== undefined) === true) {
    return { status: "To review", tone: "review" } as const;
  }
  if (job?.canCancel === true) {
    return { status: "In Jobs", tone: "missing" } as const;
  }
  return { status: "Missing", tone: "missing" } as const;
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

/** A UI kit on its way to the Godot project. */
export interface KitPlace {
  kitId: string;
  name: string;
  /** The Asset of the kit's first approved picture. */
  assetId: string;
  /** Changes with every approval of one of its pictures. */
  approved: string;
  /** Back to the whole Library. */
  onLeave: () => void;
  /** Back to the kit. */
  onBack: () => void;
  /** What brings a picture without an approval further. */
  missing: (
    piece: UiKitPiece
  ) => { label: string; handleOpen: () => void } | undefined;
}

/** In the order of the contract, whichever was approved first. */
const firstApprovedOf = ({ approved }: SavedKit) =>
  uiKitPieceSchema.options.flatMap((piece) => approved.get(piece) ?? []).at(0);

/** The way from a missing picture to its approval. */
function nextStep(
  piece: UiKitPiece,
  job: GenerationJob | undefined,
  onReview: (id: string) => void,
  generate: (piece: KitTarget["piece"]) => (() => void) | undefined
): ReturnType<KitPlace["missing"]> {
  const { status } = pieceStatus(false, job);
  const name = kitPieces[piece];
  if (job && status !== "Missing") {
    return {
      label: status === "To review" ? `Review ${name}` : `Open ${name} in Jobs`,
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
  label: string;
  complete: boolean;
  needsReady: boolean;
  reference?: { revision: RevisionEntry; picture?: KitPicture };
  previewFailed: boolean;
  handleGenerate?: () => void;
  handleOpenAsset?: () => void;
  handleReview?: () => void;
  handleGodot: () => void;
}

function KitInspector({
  label,
  complete,
  needsReady,
  reference,
  previewFailed,
  handleGenerate,
  handleOpenAsset,
  handleReview,
  handleGodot,
}: KitInspectorProps) {
  let title = `${label} is missing`;
  let note = "Open Jobs to check the candidates for this piece.";
  if (complete) {
    title = "Ready to hand over";
    note = "The titles come from your game and are separate from the PNGs.";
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
    action = <Button onClick={handleReview}>Review in Jobs</Button>;
  }
  const godotAction = (
    <Button variant={complete ? "default" : "secondary"} onClick={handleGodot}>
      {complete ? "Go to Godot export" : "Asset manifest"}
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
      {previewFailed && (
        <p role="alert">An approved Revision preview could not be read.</p>
      )}
      <footer className="kit-inspector-footer">
        {complete && godotAction}
        {complete && (
          <p data-tone="warning">Check it in Godot. We cannot see it there.</p>
        )}
        {action}
        {!complete && godotAction}
      </footer>
    </>
  );
}

function kitHeading(
  name: string,
  label: string,
  complete: boolean,
  approved: boolean
) {
  if (complete) {
    return `${name} is complete`;
  }
  return approved ? `${name} · ${label}` : `${label} is still missing`;
}

export function UiKitLibrary({
  kit,
  assets,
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
  const jobsByPiece = latestPieceJobs(jobs, kit.id);
  const selection = useCreateStore<{ piece?: UiKitPiece }>({});
  const selected = useSelector(selection, (value) => value.piece);
  const remaining = kit.plan.filter((piece) => !kit.approved.has(piece));
  const complete = remaining.length === 0;
  const current = selected ?? remaining[0] ?? kit.plan[0];
  const label = current ? kitPieces[current] : "";
  const rows: KitRow[] = kit.plan.map((piece) => ({
    piece,
    ...pieceStatus(kit.approved.has(piece), jobsByPiece.get(piece)),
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
    const approved = Object.fromEntries(
      [...pictures].flatMap(([part, picture]) =>
        picture.src === undefined || picture.src === ""
          ? []
          : [[part, { src: picture.src }]]
      )
    );
    onGenerate({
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
      approved,
    });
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
            .map(([, { approvedRevision }]) => approvedRevision.revisionId)
            .join(" "),
          onLeave: onBack,
          onBack: () => {
            onGodot(false);
          },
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
      heading={kitHeading(kit.name, label, complete, picked !== undefined)}
      rows={rows}
      selected={complete ? selected : current}
      back={onBack}
      stage={<KitScene pictures={pictures} rows={rows} complete={complete} />}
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
                <span data-tone={row.tone}>{row.status}</span>
              </span>
            </Button>
          )
        );
      })}
      inspector={
        <KitInspector
          label={label}
          complete={complete}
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
  jobs,
  ...props
}: Omit<Parameters<typeof UiKitLibrary>[0], "kit" | "jobs"> & {
  kit?: SavedKit;
  hidden: boolean;
  jobs?: readonly GenerationJob[];
}) {
  return (
    kit && (
      <div hidden={hidden} className="library-surface">
        <UiKitLibrary {...props} key={kit.id} kit={kit} jobs={jobs ?? []} />
      </div>
    )
  );
}
