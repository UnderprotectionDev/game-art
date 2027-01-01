import type { LibraryRecord, WrittenPng } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@gameartcraft/ui/components/tabs";
import { plainPath } from "@gameartcraft/ui/lib/data-format";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  Columns2Icon,
  ImageOffIcon,
} from "lucide-react";
import { Fragment, useCallback, useState } from "react";
import type { ReactNode, Ref } from "react";

import { fileManager } from "../../../file-manager";
import type { CoreQueryUtils } from "../../../ipc/client";
import { useEscapeBack } from "../../../shared/escape-back";
import type { ApprovalBlock } from "../../candidates/ui/approval-panel";
import { aiEditReason } from "../../candidates/ui/approved-revision";
import { sizeBlock } from "../../candidates/ui/candidate-size";
import type { PngImportProps } from "../../candidates/ui/import-session";
import { decodeCanvasPixels } from "../../editor/canvas/pick-color";
import type { EditorTool } from "../../editor/store/editor-store";
import { stepZoom, zoomLabel } from "../../editor/store/editor-store";
import {
  usePixelStats,
  useSavedResultImage,
} from "../../editor/ui/workspace/editor-current";
import { dims, shortId } from "../../editor/ui/workspace/editor-env";
import { StageCanvas } from "../../editor/ui/workspace/stage-canvas";
import {
  hasUnreadableExportRecords,
  unrecordedExportLabel,
} from "../../exports/ui/export-data";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import {
  paletteColors,
  sampledColors,
} from "../../styles/ui/palette-from-image";
import type { PaletteSeed } from "../../styles/ui/palette-from-image";
import type { RenameTarget } from "./asset-rename";
import { AssetTagEditor } from "./asset-tags";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryPreview } from "./gallery-preview";
import { itemIsPixelArt } from "./gallery-shelf";
import {
  CharacterCardButton,
  DeliverToGodotButton,
  RenameButton,
  SetAsideButton,
} from "./item-actions";
import { comparisonZoom, useLibraryCamera } from "./library-camera";
import type { LibraryCamera } from "./library-camera";
import { openWorkLabel, usedInText } from "./library-candidates";
import { LibraryCard } from "./library-card";
import { candidateOriginLabel } from "./library-provenance";
import { RecordPanel } from "./library-record";
import type { ImportWork, LibraryItem } from "./library-state";
import type { ChangeSetAside } from "./set-aside";

export interface LibraryDetailActions {
  exports: CoreQueryUtils["exports"];
  editing: CoreQueryUtils["editing"];
  aiUnavailableReason?: string;
  onConnection: () => void;
  onAiEdit: (revisionId: string) => void;
  onReference: (revisionId: string) => void;
  onJob: (jobId: string) => void;
  /** The review of a generated result beside the others of its job. */
  jobReview?: (resultId: string) => (() => void) | undefined;
  /** `secondary` where the Godot delivery leads. */
  renderExport: (
    entry: RevisionItem["entry"],
    secondary?: boolean
  ) => ReactNode;
  /** The Godot delivery of an approved picture. */
  godot?: {
    /** The project has a Godot folder, so delivery is the next step. */
    connected: boolean;
    /** Names what goes there: the picture, its tileset or its UI kit. */
    label: (entry: RevisionItem["entry"]) => string;
    available?: (entry: RevisionItem["entry"]) => boolean;
    onDeliver: (entry: RevisionItem["entry"]) => void;
  };
  renderExportAgain: (
    entry: RevisionItem["entry"],
    previous: WrittenPng
  ) => ReactNode;
  /** The animations drawn from any of these Revisions. */
  renderAnimations?: (revisionIds: readonly string[]) => ReactNode;
  onReviewExport: (revisionId: string) => void;
  onExportReceipts: (revisionId: string) => void;
  onExport?: (entry: RevisionItem["entry"]) => void;
  onRename?: (target: RenameTarget) => void;
  /** Opens the character this Asset is. */
  onCharacterCard?: (entry: RevisionItem["entry"]) => void;
  onPalette?: (seed: PaletteSeed) => void;
  /** Results taken out of review. */
  setAside?: ReadonlySet<string>;
  changeSetAside?: ChangeSetAside;
}

function DetailImage({
  item,
  src,
  zoom,
  className,
  imageRef,
}: {
  item: LibraryItem;
  src: string;
  zoom: number | "fit";
  className?: string;
  imageRef?: Ref<HTMLImageElement>;
}) {
  const { width, height } = item.candidate;
  return (
    <img
      ref={imageRef}
      className={`library-detail-image ${className ?? ""}`}
      data-fit={zoom === "fit"}
      data-pixel={itemIsPixelArt(item)}
      alt={
        item.kind === "revision"
          ? "Approved Revision preview"
          : "Saved Candidate preview"
      }
      src={src}
      style={
        zoom === "fit"
          ? undefined
          : { width: width * zoom, height: height * zoom }
      }
    />
  );
}

function itemName(entry: LibraryItem) {
  return entry.kind === "revision"
    ? `R${entry.ordinal ?? 1}`
    : shortId("C", entry.candidate.resultId);
}

function ordinalOf(entry: LibraryItem) {
  return entry.kind === "revision" ? (entry.ordinal ?? 1) : 0;
}

function compareCaption(
  item: LibraryItem,
  exported: boolean,
  exportLabelFor: (revisionId: string) => string
) {
  if (item.kind !== "revision") {
    return shortId("C", item.candidate.resultId);
  }
  const exportLabel = exportLabelFor(item.entry.approvedRevision.revisionId);
  let state = "selected";
  if (exported) {
    state = "last exported";
  } else if (item.entry.activeRevision === true) {
    state = "active";
  }
  return [`R${item.ordinal ?? 1}`, state, exportLabel].join(" · ");
}

function PreviewCanvas({
  item,
  src,
  camera,
}: {
  item: LibraryItem;
  src: string;
  camera: LibraryCamera;
}) {
  return (
    <div
      ref={camera.attach}
      className="library-camera"
      role="application"
      aria-label="Canvas · Drag or use arrow keys to pan, scroll to zoom, 0 to fit, 1 for actual pixels"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard pan and zoom belong to this focusable canvas viewport.
      tabIndex={0}
    >
      <div style={{ transform: camera.transform }}>
        <StageCanvas
          image={{
            role: "After",
            caption: [],
            src,
            width: item.candidate.width,
            height: item.candidate.height,
            identity: item.candidate.resultId,
            smooth: !itemIsPixelArt(item),
            canvasLabel:
              item.kind === "revision"
                ? "Approved Revision preview"
                : "Saved Candidate preview",
          }}
          scale={camera.zoom === "actual" ? "actual" : camera.scale}
        />
      </div>
    </div>
  );
}

function ComparedRevision({
  item,
  src,
  caption,
  zoom,
  actual,
  fitState,
}: {
  fitState: LibraryCamera["comparisonFit"][number];
  item: LibraryItem;
  src: string;
  caption: ReactNode;
  zoom: number | "fit";
  actual: boolean;
}) {
  const { width, height } = item.candidate;
  const dpr = usePixelRatio();
  const [fitZoom, setFitZoom] = fitState;
  const measure = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image || zoom !== "fit") {
        return () => {
          /* No observer attached. */
        };
      }
      const observer = new ResizeObserver(([entry]) => {
        if (entry !== undefined && entry.contentRect.width > 0) {
          setFitZoom(
            Math.min(
              entry.contentRect.width / width,
              entry.contentRect.height / height
            )
          );
        }
      });
      observer.observe(image);
      return () => {
        observer.disconnect();
        setFitZoom(undefined);
      };
    },
    [zoom, width, height, setFitZoom]
  );
  const fit =
    fitZoom === undefined
      ? "Fit"
      : `Fit · ${Number((fitZoom * dpr).toFixed(2))}×`;
  let displayedZoom = zoom === "fit" ? fit : zoomLabel(zoom, dpr);
  if (actual) {
    displayedZoom = "1:1";
  }
  return (
    <figure>
      <figcaption>{caption}</figcaption>
      <div className="library-preview-scroll">
        <DetailImage item={item} src={src} zoom={zoom} imageRef={measure} />
      </div>
      <small>
        {dims(item.candidate)} · {displayedZoom}
      </small>
    </figure>
  );
}

function PreviewIssue({
  item,
  issue,
  retrying,
  onRetry,
  onShowFolder,
  onRecord,
}: {
  item: LibraryItem;
  issue: NonNullable<ReturnType<typeof galleryMediaIssue>>;
  retrying: boolean;
  onRetry: () => void;
  onShowFolder?: () => void;
  onRecord: () => void;
}) {
  return (
    <div className="library-image-error" role="alert">
      <ImageOffIcon aria-hidden="true" />
      <h2>{issue.title}</h2>
      <p className="wrap-anywhere">
        {issue.detail} <code>{item.candidate.imagePath}</code>
      </p>
      <p>Other Revisions and the Generation Record are still available.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          size="sm"
          disabled={retrying}
          focusableWhenDisabled
          onClick={onRetry}
        >
          {retrying ? "Reading image…" : "Retry image"}
        </Button>
        {onShowFolder && (
          <Button variant="secondary" size="sm" onClick={onShowFolder}>
            Show project in {fileManager}
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onRecord}>
          Open Record
        </Button>
      </div>
    </div>
  );
}

function PreviewBody({
  item,
  src,
  camera,
  comparison,
  loading,
  issue,
  retrying,
  target,
  exportLabelFor,
  onRetry,
  onShowFolder,
  onRecord,
}: {
  exportLabelFor: (revisionId: string) => string;
  item: LibraryItem;
  src?: string;
  camera: LibraryCamera;
  target?: { width: number; height: number } | null;
  comparison?: { item: LibraryItem; src: string; exported: boolean };
  loading: boolean;
  issue?: ReturnType<typeof galleryMediaIssue>;
  retrying: boolean;
  onRetry: () => void;
  onShowFolder?: () => void;
  onRecord: () => void;
}) {
  const dpr = usePixelRatio();
  const { zoom, scale } = camera;
  const compareZoom = zoom === "fit" ? "fit" : scale;
  const readout = zoom === "actual" ? "1:1" : zoomLabel(scale, dpr);
  return (
    <section className="library-detail-stage" aria-label="Image preview">
      {comparison === undefined && (
        <div className="library-stage-label">
          <strong>
            {item.kind === "revision"
              ? `R${item.ordinal ?? 1}`
              : shortId("C", item.candidate.resultId)}
          </strong>{" "}
          {[
            item.kind === "revision"
              ? `${shortId("A", item.entry.approvedRevision.assetId)}/R${item.ordinal ?? 1}`
              : undefined,
            target ? `target ${dims(target)}` : undefined,
            `${issue ? "saved actual" : "actual"} ${dims(item.candidate)}`,
            readout,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      )}
      {loading && <output>Reading saved image…</output>}
      {issue && (
        <PreviewIssue
          item={item}
          issue={issue}
          retrying={retrying}
          onRetry={onRetry}
          onShowFolder={onShowFolder}
          onRecord={onRecord}
        />
      )}
      {src !== undefined &&
        (comparison ? (
          <div className="library-comparison">
            <header>
              <h2>Compare revisions</h2>
              <small>
                {comparison.exported
                  ? "Last exported"
                  : itemName(comparison.item)}{" "}
                vs{" "}
                {item.kind === "revision" && item.entry.activeRevision === true
                  ? "active"
                  : "selected"}
              </small>
            </header>
            <div className="library-compare-grid">
              {[comparison, { item, src, exported: false }].map(
                (side, index) => (
                  <ComparedRevision
                    key={side.item.candidate.resultId}
                    fitState={camera.comparisonFit[index === 0 ? 0 : 1]}
                    item={side.item}
                    src={side.src}
                    caption={compareCaption(
                      side.item,
                      side.exported,
                      exportLabelFor
                    )}
                    zoom={compareZoom}
                    actual={zoom === "actual"}
                  />
                )
              )}
            </div>
            <small>
              {zoom === "fit" ? "Fit each image" : `Same ${readout} scale`}
              {dims(comparison.item.candidate) === dims(item.candidate)
                ? "."
                : " · Pixel difference unavailable across different dimensions."}
            </small>
          </div>
        ) : (
          <PreviewCanvas item={item} src={src} camera={camera} />
        ))}
    </section>
  );
}

interface IdentityProps {
  item: LibraryItem;
  target?: { width: number; height: number } | null;
  missing: boolean;
  parentLabel?: string;
  originLabel?: string;
}

function RevisionIdentityRows({
  item,
  parentLabel,
  originLabel,
}: {
  item: RevisionItem;
  parentLabel?: string;
  originLabel?: string;
}) {
  const { correctionParent } = item.entry;
  return (
    <>
      <dt>Revision</dt>
      <dd>
        {`R${item.ordinal ?? 1} · ${item.entry.activeRevision === true ? "active" : "previous"}`}
      </dd>
      {!correctionParent && (
        <>
          <dt>Parent</dt>
          <dd>None · first Revision</dd>
        </>
      )}
      {correctionParent && (
        <>
          <dt>Corrects</dt>
          <dd>
            {shortId("A", item.entry.approvedRevision.assetId)} /{" "}
            {parentLabel ?? shortId("R", correctionParent.revisionId)}
          </dd>
        </>
      )}
      {item.entry.approvedCandidateResultId !== undefined && (
        <>
          <dt>Made from</dt>
          <dd>
            {shortId("C", item.entry.approvedCandidateResultId)}
            {originLabel !== undefined && ` · ${originLabel}`}
          </dd>
        </>
      )}
    </>
  );
}

function CandidateIdentityRows({
  item,
  origin,
  target,
}: {
  item: Exclude<LibraryItem, { kind: "revision" }>;
  origin?: string;
  target?: { width: number; height: number } | null;
}) {
  return (
    <>
      <dt>Candidate</dt>
      <dd>{shortId("C", item.candidate.resultId)}</dd>
      <dt>Origin</dt>
      <dd>{origin}</dd>
      <dt>Target size</dt>
      <dd>{target ? dims(target, " px") : "Not recorded"}</dd>
    </>
  );
}

function IdentityFields({
  item,
  target,
  missing,
  parentLabel,
  originLabel,
}: IdentityProps) {
  const { candidate } = item;
  return (
    <dl className="library-details">
      {item.kind === "revision" ? (
        <RevisionIdentityRows
          item={item}
          parentLabel={parentLabel}
          originLabel={originLabel}
        />
      ) : (
        <CandidateIdentityRows
          item={item}
          origin={originLabel}
          target={target}
        />
      )}
      {(item.kind !== "revision" || missing) && (
        <>
          <dt>{missing ? "Saved actual" : "Actual size"}</dt>
          <dd>
            {dims(candidate, " px")}
            {candidate.hasAlpha && " · alpha"}
          </dd>
        </>
      )}
    </dl>
  );
}

function DetailIdentity({
  item,
  target,
  missing,
  latestExport,
  parentLabel,
  originLabel,
  children,
}: IdentityProps & {
  latestExport?: ReactNode;
  children: ReactNode;
}) {
  const { candidate } = item;
  const revision = item.kind === "revision";
  return (
    <LibraryCard
      title={revision ? "Revision" : "Candidate"}
      status={revision ? "immutable" : "unapproved"}
    >
      <div className="library-card-section">
        <h3>Identity</h3>
        <IdentityFields
          item={item}
          target={target}
          missing={missing}
          parentLabel={parentLabel}
          originLabel={originLabel}
        />
      </div>
      <div className="library-card-section">
        <h3>{revision ? "Exports" : "Source"}</h3>
        {revision ? (
          latestExport
        ) : (
          <>
            <dl className="library-details">
              <dt>Source</dt>
              <dd>{shortId("SRC", candidate.sourceId)}</dd>
            </dl>
            <div className="library-detail-preserved">
              <strong>Preserved copy in project</strong>
              <p title={candidate.imagePath}>{candidate.imagePath}</p>
            </div>
          </>
        )}
      </div>
      <div className="library-card-section library-card-actions">
        {children}
      </div>
    </LibraryCard>
  );
}

function trueSizeStatus(
  item: LibraryItem,
  first: LibraryItem,
  second: LibraryItem,
  compared: boolean
) {
  if (compared) {
    return `${itemName(first)} vs ${itemName(second)} · 1:1`;
  }
  return item.kind === "revision"
    ? dims(item.candidate)
    : `${itemName(item)} · ${dims(item.candidate)}`;
}

function trueSizeNote(resized: boolean, hasAlpha: boolean) {
  if (resized) {
    return "Different sizes";
  }
  return hasAlpha ? "Alpha present" : "Opaque";
}

function TrueSize({
  item,
  src,
  comparison,
}: {
  item: LibraryItem;
  src?: string;
  comparison?: { item: LibraryItem; src: string };
}) {
  const dpr = usePixelRatio();
  const [matte, setMatte] = useState("checker");
  const pixel = itemIsPixelArt(item);
  const olderFirst =
    comparison === undefined || ordinalOf(comparison.item) <= ordinalOf(item);
  const ordered = [
    comparison
      ? { ...comparison, zoom: 1, label: `${itemName(comparison.item)} · 1×` }
      : { item, src, zoom: 1, label: pixel ? "1×" : "1:1 crop" },
    pixel || comparison
      ? {
          item,
          src,
          zoom: comparison ? 1 : 2,
          label: comparison ? `${itemName(item)} · 1×` : "2×",
        }
      : { item, src, zoom: "fit" as const, label: "Fit" },
  ];
  const samples = olderFirst ? ordered : ordered.toReversed();
  const [first, second] = samples;
  const resized =
    comparison !== undefined &&
    dims(comparison.item.candidate) !== dims(item.candidate);
  return (
    <LibraryCard
      className="library-card-compact"
      title="True size"
      status={trueSizeStatus(
        item,
        first.item,
        second.item,
        comparison !== undefined
      )}
    >
      <div className="library-card-section">
        <div className="library-matte-controls" aria-label="Preview background">
          {["checker", "dark", "light", "grass"].map((color) => (
            <Button
              key={color}
              variant="ghost"
              size={null}
              aria-label={`${color} background`}
              aria-pressed={matte === color}
              disabled={src === undefined}
              data-matte={color}
              onClick={() => {
                setMatte(color);
              }}
            />
          ))}
        </div>
        <div className="library-true-size">
          {samples.map((sample) => (
            <figure key={sample.label}>
              <div data-matte={matte}>
                {sample.src !== undefined && (
                  <DetailImage
                    item={sample.item}
                    src={sample.src}
                    zoom={sample.zoom === "fit" ? "fit" : sample.zoom / dpr}
                  />
                )}
              </div>
              <figcaption>
                {sample.label}
                {sample.zoom !== "fit" &&
                !sample.label.includes("crop") &&
                ((sample.item.candidate.width * sample.zoom) / dpr > 74 ||
                  (sample.item.candidate.height * sample.zoom) / dpr > 70)
                  ? " · crop"
                  : ""}
              </figcaption>
            </figure>
          ))}
          <small>
            {resized && comparison !== undefined
              ? `${Math.max(first.item.candidate.width, first.item.candidate.height)} → ${Math.max(second.item.candidate.width, second.item.candidate.height)} px`
              : dims(item.candidate, " px")}
            <br />
            {trueSizeNote(resized, item.candidate.hasAlpha)}
          </small>
        </div>
      </div>
    </LibraryCard>
  );
}

interface DetailProps {
  item: LibraryItem;
  catalog: CoreQueryUtils["library"];
  jobs?: Pick<CoreQueryUtils["jobs"], "list">;
  projectId: string;
  initialTab?: "record";
  actions?: LibraryDetailActions;
  revisions: LibraryItem[];
  onBack: () => void;
  shelf?: { name: string; open: () => void };
  tagOptions?: readonly string[];
  onRevision: (item: LibraryItem) => void;
  related: LibraryItem[];
  onEdit: (initialTool?: EditorTool) => void;
  renderSelection: () => ReactNode;
  renderApproval?: PngImportProps["renderCandidateApproval"];
  approved: boolean;
  onShowFolder?: () => void;
  onOpenWork: (work: ImportWork) => void;
}

type RevisionItem = Extract<LibraryItem, { kind: "revision" }>;

function RevisionChip({
  item,
  catalog,
  projectId,
  current,
  exportLabel,
  onClick,
}: {
  item: RevisionItem;
  catalog: CoreQueryUtils["library"];
  projectId: string;
  current: boolean;
  exportLabel: string;
  onClick: () => void;
}) {
  const preview = useGalleryPreview(
    catalog,
    projectId,
    item.candidate.resultId
  );
  return (
    <Button variant="ghost" size="sm" aria-pressed={current} onClick={onClick}>
      {preview.isSuccess && (
        <img alt="" src={preview.data} data-pixel={itemIsPixelArt(item)} />
      )}
      <span>
        <strong>
          R{item.ordinal ?? 1}
          {item.entry.activeRevision === true ? " · active" : ""}
        </strong>
        <small>{exportLabel}</small>
      </span>
    </Button>
  );
}

function DetailDock({
  item,
  catalog,
  projectId,
  revisions,
  onRevision,
  canCompare,
  compareLabel,
  comparing,
  onCompare,
  exportLabelFor,
}: Pick<
  DetailProps,
  "item" | "catalog" | "projectId" | "revisions" | "onRevision"
> & {
  canCompare: boolean;
  compareLabel: string;
  comparing: boolean;
  onCompare: () => void;
  exportLabelFor: (revisionId: string) => string;
}) {
  return (
    <div className="library-detail-dock">
      {item.kind === "revision" ? (
        <>
          {revisions.map(
            (entry, index) =>
              entry.kind === "revision" && (
                <Fragment key={entry.candidate.resultId}>
                  {index > 0 && (
                    <ArrowRightIcon
                      className="library-dock-arrow"
                      aria-hidden="true"
                    />
                  )}
                  <RevisionChip
                    item={entry}
                    catalog={catalog}
                    projectId={projectId}
                    current={
                      entry.candidate.resultId === item.candidate.resultId
                    }
                    exportLabel={exportLabelFor(
                      entry.entry.approvedRevision.revisionId
                    )}
                    onClick={() => {
                      onRevision(entry);
                    }}
                  />
                </Fragment>
              )
          )}
          {/* One Revision has nothing to be compared with. */}
          {revisions.length > 1 && (
            <Button
              className="library-dock-compare"
              variant="ghost"
              size={null}
              disabled={!canCompare}
              aria-pressed={comparing}
              aria-label={comparing ? "Close compare" : compareLabel}
              onClick={onCompare}
            >
              <Columns2Icon />
              {comparing ? "Close compare" : "Compare"}
            </Button>
          )}
        </>
      ) : (
        <small>
          {shortId("SRC", item.candidate.sourceId)} · Original →{" "}
          {shortId("C", item.candidate.resultId)} · Candidate
        </small>
      )}
    </div>
  );
}

function useRevisionComparison({
  item,
  actions,
  catalog,
  projectId,
  revisions,
}: DetailProps) {
  const { candidate } = item;
  const revision =
    item.kind === "revision" ? item.entry.approvedRevision : undefined;
  const history = useQuery(
    actions && revision
      ? actions.exports.list.queryOptions({
          input: { projectId, assetId: revision.assetId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["library-detail", "no-export-history"], enabled: false }
  );
  const entries = history.data?.entries;
  const hasIssues = (history.data?.issues.length ?? 0) > 0;
  const unreadable = hasUnreadableExportRecords(history.data?.issues);
  const latest = entries?.at(0);
  const latestRevisionId = latest?.receipt.revision.revisionId;
  const otherRevisions = revisions.filter(
    (entry) => entry.candidate.resultId !== candidate.resultId
  );
  const exported =
    latest?.orderUnknown === true
      ? undefined
      : otherRevisions.find(
          (entry) =>
            entry.kind === "revision" &&
            entry.entry.approvedRevision.revisionId === latestRevisionId
        );
  const baseline = exported ?? otherRevisions.at(0);
  const baselinePreview = useSavedResultImage(
    baseline?.candidate ?? candidate,
    {
      catalog,
      projectId,
      editing: actions?.editing,
    },
    baseline !== undefined
  );
  return {
    latest,
    hasIssues,
    unreadable,
    savedExport: entries?.find(
      (entry) => entry.receipt.revision.revisionId === revision?.revisionId
    ),
    canCompare: baseline !== undefined,
    exportLabelFor: (revisionId: string) => {
      const entry = entries?.find(
        ({ receipt }) => receipt.revision.revisionId === revisionId
      );
      return entry
        ? shortId("E", entry.receipt.exportId)
        : unrecordedExportLabel(unreadable);
    },
    exportedRevision: revisions.find(
      (entry) =>
        entry.kind === "revision" &&
        entry.entry.approvedRevision.revisionId === latestRevisionId
    ),
    pair:
      baseline && baselinePreview.isSuccess
        ? {
            item: baseline,
            src: baselinePreview.data,
            exported: exported !== undefined,
          }
        : undefined,
  };
}

function detailProvenance(
  props: DetailProps,
  record: LibraryRecord | undefined
) {
  const { item } = props;
  const parent =
    item.kind === "revision" ? item.entry.correctionParent : undefined;
  const parentRevision = props.revisions.find(
    (entry) =>
      entry.kind === "revision" &&
      entry.entry.approvedRevision.revisionId === parent?.revisionId
  );
  const stepLabel = {
    ai: parent ? "AI edit" : "AI generation",
    local: parent ? "local fix" : "local edit",
    import: "imported PNG",
  } as const;
  return {
    parentLabel:
      parentRevision?.kind === "revision"
        ? `R${parentRevision.ordinal ?? 1}`
        : undefined,
    originLabel:
      item.kind === "revision"
        ? record && stepLabel[record.origin]
        : candidateOriginLabel(item, record),
  };
}

function useDetailMedia(props: DetailProps) {
  const { item, catalog, projectId, actions } = props;
  const { candidate } = item;
  const pixel = itemIsPixelArt(item);
  const record = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const hdResizeResultId =
    record.data?.steps[0].local?.operation === "hdResize"
      ? candidate.resultId
      : undefined;
  const preview = useSavedResultImage(candidate, {
    catalog,
    projectId,
    editing: actions?.editing,
    hdResizeResultId,
  });
  const target =
    record.data?.steps[0].targetSize ??
    (item.kind === "revision" ? undefined : item.saved.targetSize);
  const comparison = useRevisionComparison(props);
  const provenance = detailProvenance(props, record.data);
  return {
    ...comparison,
    ...provenance,
    preview,
    src:
      preview.isFetchedAfterMount && preview.isSuccess
        ? preview.data
        : undefined,
    missing: preview.isFetchedAfterMount && preview.isError,
    issue:
      preview.isFetchedAfterMount && preview.isError
        ? galleryMediaIssue(preview.error)
        : undefined,
    pixel,
    target,
    recorded: record.isSuccess,
    pending: record.data?.pendingPreparation,
  };
}

type DetailMedia = ReturnType<typeof useDetailMedia>;

function ViewingStatus({
  item,
  revisions,
}: {
  item: LibraryItem;
  revisions: LibraryItem[];
}) {
  if (item.kind !== "revision") {
    return (
      <>
        <i aria-hidden="true" data-candidate="true" />
        <span>
          <b>Viewing Candidate · {shortId("C", item.candidate.resultId)}</b>
          <small>
            {item.kind === "import"
              ? "Imported source preserved"
              : "not approved · no Revision yet"}
          </small>
        </span>
      </>
    );
  }
  const active = item.entry.activeRevision === true;
  const others = revisions
    .filter(
      (entry): entry is RevisionItem =>
        entry.kind === "revision" &&
        entry.candidate.resultId !== item.candidate.resultId
    )
    .map((entry) => `R${entry.ordinal ?? 1}`);
  const activeOther = revisions.find(
    (entry) => entry.kind === "revision" && entry.entry.activeRevision === true
  );
  let detail = `${activeOther?.kind === "revision" ? `R${activeOther.ordinal ?? 1}` : "Another Revision"} remains active · read-only`;
  if (active) {
    detail =
      others.length > 0
        ? `${others.join(", ")} preserved · read-only`
        : "immutable · read-only";
  }
  return (
    <>
      <i aria-hidden="true" data-active={active} />
      <span>
        <b>
          Viewing R{item.ordinal ?? 1} ·{" "}
          {active ? "active Revision" : "previous"}
        </b>
        <small>{detail}</small>
      </span>
    </>
  );
}

interface Comparison {
  from: LibraryItem;
  to: LibraryItem;
  exported: boolean;
}

function CompareStatus({ from, to, exported }: Comparison) {
  return (
    <>
      <i aria-hidden="true" />
      <span>
        <b>{exported ? "Compare · last exported" : "Compare revisions"}</b>
        <small>
          {itemName(from)} → {itemName(to)} ·{" "}
          {dims(from.candidate) === dims(to.candidate)
            ? "same dimensions"
            : "different dimensions"}
        </small>
      </span>
    </>
  );
}

function zoomStatus(
  missing: boolean,
  compare: Comparison | undefined,
  item: LibraryItem,
  revisions: LibraryItem[]
) {
  if (missing) {
    return "Media unavailable";
  }
  return compare ? (
    <CompareStatus {...compare} />
  ) : (
    <ViewingStatus item={item} revisions={revisions} />
  );
}

function DetailZoom({
  item,
  compare,
  revisions,
  missing,
  available,
  camera,
}: {
  item: LibraryItem;
  compare?: Comparison;
  revisions: LibraryItem[];
  missing: boolean;
  available: boolean;
  camera: LibraryCamera;
}) {
  const dpr = usePixelRatio();
  const { zoom, scale, setZoom } = camera;
  const compareFits = compare !== undefined && zoom === "fit";
  const [[left], [right]] = camera.comparisonFit;
  const nextScale = (direction: 1 | -1) => {
    if (!compareFits) {
      return stepZoom(scale, direction, dpr);
    }
    return left === undefined || right === undefined
      ? undefined
      : comparisonZoom(left, right, direction, dpr);
  };
  const smaller = nextScale(-1);
  const larger = nextScale(1);
  let amount = zoom === "actual" ? "1:1" : zoomLabel(scale, dpr);
  if (compareFits) {
    amount = "Fit";
  }
  return (
    <div className="library-view-controls">
      <strong data-missing={missing}>
        {zoomStatus(missing, compare, item, revisions)}
      </strong>
      <div aria-label="Preview zoom" className="library-view-zoom">
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={zoom === "actual"}
          disabled={!available}
          onClick={() => {
            setZoom("actual");
          }}
        >
          1:1
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={zoom === "fit"}
          disabled={!available}
          onClick={() => {
            setZoom("fit");
          }}
        >
          Fit
        </Button>
        <span className="library-view-zoom-divider" aria-hidden="true" />
        <Button
          size="sm"
          variant="ghost"
          aria-label="Zoom out"
          disabled={
            !available ||
            smaller === undefined ||
            (!compareFits && smaller === scale)
          }
          onClick={() => {
            if (smaller !== undefined) {
              setZoom(smaller);
            }
          }}
        >
          −
        </Button>
        <small data-active={zoom !== "fit"}>{amount}</small>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Zoom in"
          disabled={
            !available ||
            larger === undefined ||
            (!compareFits && larger === scale)
          }
          onClick={() => {
            if (larger !== undefined) {
              setZoom(larger);
            }
          }}
        >
          +
        </Button>
      </div>
    </div>
  );
}

function RevisionActions({
  item,
  props,
  media,
}: {
  item: RevisionItem;
  props: DetailProps;
  media: DetailMedia;
}): ReactNode {
  const { actions, onEdit, onShowFolder, renderSelection } = props;
  if (!actions) {
    return renderSelection();
  }
  const { revisionId } = item.entry.approvedRevision;
  const active = item.entry.activeRevision === true;
  const ready = media.src !== undefined;
  const aiDisabled = !ready || actions.aiUnavailableReason !== undefined;
  const editable = active && item.entry.tileset !== true;
  return (
    <>
      {media.pixel && active && (
        <Button
          variant="secondary"
          size="compact"
          disabled={!ready}
          onClick={() => {
            onEdit("variant");
          }}
        >
          Create variant
        </Button>
      )}
      {active && (
        <Button
          variant="secondary"
          size="compact"
          disabled={aiDisabled || !editable}
          onClick={() => {
            actions.onAiEdit(revisionId);
          }}
        >
          AI Edit
        </Button>
      )}
      <Button
        className="library-card-minor"
        variant="secondary"
        size="compact"
        disabled={aiDisabled}
        onClick={() => {
          actions.onReference(revisionId);
        }}
      >
        Use as reference
      </Button>
      {onShowFolder && (
        <Button
          className="library-card-minor"
          variant="secondary"
          size="compact"
          onClick={onShowFolder}
        >
          Show in {fileManager}
        </Button>
      )}
      {ready && active && !editable && (
        <div className="library-ai-notice library-card-wide">
          <p>{aiEditReason(item.entry)}</p>
        </div>
      )}
      {ready && actions.aiUnavailableReason !== undefined && (
        <div className="library-ai-notice library-card-wide">
          <p>
            {editable ? "AI Edit and references wait" : "References wait"} for
            Codex. {actions.aiUnavailableReason}
          </p>
          <Button
            size="compact"
            variant="link"
            onClick={() => {
              actions.onConnection();
            }}
          >
            AI Connection ↗
          </Button>
        </div>
      )}
    </>
  );
}

/** A used import is finished work, not something waiting for approval. */
function candidateState(item: LibraryItem) {
  if (item.kind !== "revision" && item.aside) {
    return "Set aside";
  }
  return item.kind === "import" && (!item.waiting || item.work !== undefined)
    ? usedInText(item)
    : "Approval pending";
}

/** An import's newest result; its own approval keeps the dialog mounted. */
function unfinishedWork(item: LibraryItem, approved: boolean) {
  return item.kind === "import" && item.work?.kind === "result" && !approved
    ? item.work
    : undefined;
}

function CandidateWork({
  work,
  block,
  onOpenWork,
  onEdit,
}: {
  work?: Extract<ImportWork, { kind: "result" }>;
  /** The size step the shown image still needs. */
  block?: ApprovalBlock;
  onOpenWork: DetailProps["onOpenWork"];
  onEdit: DetailProps["onEdit"];
}) {
  return (
    <>
      {work && (
        <Button
          className="library-card-wide"
          onClick={() => {
            onOpenWork(work);
          }}
        >
          {openWorkLabel(work)}
        </Button>
      )}
      {block && (
        <Button
          className="library-card-wide"
          variant={work ? "secondary" : "default"}
          onClick={() => {
            onEdit();
          }}
        >
          {work ? "Edit original" : block.prepareLabel}
        </Button>
      )}
    </>
  );
}

function CandidateActions({
  props,
  media,
}: {
  props: DetailProps;
  media: DetailMedia;
}) {
  const { item, approved, onEdit, onOpenWork, onShowFolder, renderApproval } =
    props;
  const { pending, recorded, src } = media;
  const sourceOnly = item.kind !== "revision" && item.saved.sourceOnly === true;
  const waiting = item.kind !== "revision" && item.waiting;
  const work = unfinishedWork(item, approved);
  const block =
    pending && !approved && !sourceOnly
      ? sizeBlock(item.candidate, pending)
      : undefined;
  // Stays mounted after approval, like the inspector's approval dialog.
  const canApprove = !sourceOnly && recorded;
  const status = approved ? "Approved as Revision" : candidateState(item);
  return (
    <>
      <div className="library-card-wide library-candidate-status">
        <strong>{status}</strong>
        {!approved && waiting && !work && (
          <p>
            {block?.detail ??
              "Review before approving. Export is available only after approval."}
          </p>
        )}
      </div>
      <CandidateWork
        work={work}
        block={src === undefined ? undefined : block}
        onOpenWork={onOpenWork}
        onEdit={onEdit}
      />
      {canApprove &&
        !work &&
        !block &&
        src !== undefined &&
        renderApproval?.(item.candidate, src)}
      {onShowFolder && (
        <Button
          className="library-card-wide"
          variant="quiet"
          size="compact"
          onClick={onShowFolder}
        >
          Show project in {fileManager}
        </Button>
      )}
    </>
  );
}

function RevisionPalette({
  src,
  label,
  name,
  onPalette,
}: {
  src?: string;
  label: string;
  name: string;
  onPalette?: (seed: PaletteSeed) => void;
}) {
  const { data, isError } = usePixelStats(src);
  const count = data?.colors.size;
  let status = isError ? "Unavailable" : "Loading…";
  if (count !== undefined) {
    status = `${count} ${count === 1 ? "color" : "colors"}`;
  }
  const colors = [...(data?.colors ?? [])]
    .toSorted(([, first], [, second]) => second - first)
    .slice(0, 16);
  return (
    <LibraryCard
      className="library-card-compact"
      title="Palette"
      status={status}
    >
      <div className="library-card-section">
        <div
          className="library-palette"
          aria-label="Most frequent image colors"
        >
          {colors.map(([color, pixels]) => (
            <span
              key={color}
              title={`${color} · ${pixels} px`}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <div className="library-palette-footer">
          <small className="library-palette-caption">Most used · {label}</small>
          {onPalette && data && colors.length > 0 && (
            <Button
              variant="link"
              size={null}
              onClick={() => {
                onPalette({ name, colors: paletteColors(data.colors) });
              }}
            >
              New palette…
            </Button>
          )}
        </div>
      </div>
    </LibraryCard>
  );
}

/** An HD image has too many colours to list; its palette is made on request. */
function HdPalette({
  src,
  name,
  onPalette,
}: {
  src: string;
  name: string;
  onPalette: (seed: PaletteSeed) => void;
}) {
  const read = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const pixels = await decodeCanvasPixels(src);
      const colors = pixels ? paletteColors(sampledColors(pixels)) : [];
      if (colors.length === 0) {
        throw new Error("No visible colors");
      }
      return colors;
    },
    onSuccess: (colors) => {
      onPalette({ name, colors });
    },
  });
  return (
    <LibraryCard className="library-card-compact" title="Palette">
      <div className="library-card-section">
        <div className="library-palette-footer">
          <small className="library-palette-caption">
            {read.isError
              ? "The colors could not be read."
              : "Main image colors"}
          </small>
          <Button
            variant="link"
            size={null}
            disabled={read.isPending}
            focusableWhenDisabled
            onClick={() => {
              read.mutate();
            }}
          >
            {read.isPending ? "Reading colors…" : "New palette…"}
          </Button>
        </div>
      </div>
    </LibraryCard>
  );
}

function DetailPalette({
  pixel,
  ...props
}: Parameters<typeof RevisionPalette>[0] & { pixel: boolean }) {
  const { src, name, onPalette } = props;
  if (pixel) {
    return <RevisionPalette {...props} />;
  }
  return src !== undefined && onPalette ? (
    <HdPalette src={src} name={name} onPalette={onPalette} />
  ) : null;
}

function ExportSummary({
  item,
  latest,
  savedExport,
  unreadable,
  hasIssues,
  actions,
  src,
  ordinal,
  exportedOrdinal,
}: {
  item: LibraryItem;
  latest: DetailMedia["latest"];
  savedExport: DetailMedia["savedExport"];
  unreadable: boolean;
  hasIssues: boolean;
  actions?: LibraryDetailActions;
  src: string | undefined;
  ordinal: string;
  exportedOrdinal: string;
}) {
  const shown = savedExport ?? latest;
  const shortPath = shown?.receipt.path.split(/[\\/]/u).slice(-3).join("/");
  const showReceipts = latest !== undefined || hasIssues;
  return (
    <div className="library-detail-export-summary">
      <strong data-exported={savedExport !== undefined}>
        {savedExport
          ? `${shortId("E", savedExport.receipt.exportId)} · ${ordinal} · ${dims(item.candidate)}`
          : `${ordinal} ${unrecordedExportLabel(unreadable)}`}
      </strong>
      {shown && (
        <p title={plainPath(shown.receipt.path)}>
          {savedExport === undefined &&
            `${shown.orderUnknown ? "Recorded export" : "Last export"} ${shortId("E", shown.receipt.exportId)} · ${exportedOrdinal} → `}
          {shortPath}
          {shown.orderUnknown && " · order unknown"}
          {shown.replacedByExportId !== null && " · replaced at destination"}
        </p>
      )}
      {item.kind === "revision" &&
        actions &&
        (src !== undefined || hasIssues) && (
          <>
            {src !== undefined &&
              savedExport?.orderUnknown === false &&
              savedExport?.replacedByExportId === null &&
              actions.renderExportAgain(item.entry, savedExport.receipt)}
            <div>
              {showReceipts && (
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => {
                    actions.onExportReceipts(
                      item.entry.approvedRevision.revisionId
                    );
                  }}
                >
                  Export receipts
                </Button>
              )}
              <Button
                variant="quiet"
                size="compact"
                disabled={src === undefined}
                title="Check the PNG, its size and its name before it is exported"
                onClick={() => {
                  actions.onReviewExport(
                    item.entry.approvedRevision.revisionId
                  );
                }}
              >
                Review export
              </Button>
            </div>
          </>
        )}
    </div>
  );
}

function DetailInspector({
  props,
  media,
  onRecord,
}: {
  props: DetailProps;
  media: DetailMedia;
  onRecord: () => void;
}) {
  const { item, actions } = props;
  const { latest, savedExport, target, missing, src, pair } = media;
  const ordinal =
    item.kind === "revision" ? `R${item.ordinal ?? 1}` : "Revision";
  const exportedOrdinal =
    media.exportedRevision?.kind === "revision"
      ? `R${media.exportedRevision.ordinal ?? 1}`
      : ordinal;
  const exportSummary = (
    <ExportSummary
      item={item}
      latest={latest}
      savedExport={savedExport}
      unreadable={media.unreadable}
      hasIssues={media.hasIssues}
      actions={actions}
      src={src}
      ordinal={ordinal}
      exportedOrdinal={exportedOrdinal}
    />
  );
  return (
    <aside className="library-detail-aside" aria-label="Result inspector">
      {item.kind === "revision" &&
        actions?.renderAnimations?.(
          props.revisions.flatMap((revision) =>
            revision.kind === "revision"
              ? [revision.entry.approvedRevision.revisionId]
              : []
          )
        )}
      <DetailIdentity
        item={item}
        target={target}
        missing={missing}
        latestExport={exportSummary}
        parentLabel={media.parentLabel}
        originLabel={media.originLabel}
      >
        {item.kind === "revision" ? (
          <RevisionActions item={item} props={props} media={media} />
        ) : (
          <CandidateActions props={props} media={media} />
        )}
      </DetailIdentity>
      {!missing && item.kind === "revision" && (
        <DetailPalette
          pixel={media.pixel}
          src={src}
          label={`R${item.ordinal ?? 1}`}
          name={item.name}
          onPalette={actions?.onPalette}
        />
      )}
      {!missing && <TrueSize item={item} src={src} comparison={pair} />}
      {missing && (
        <LibraryCard title="Recovery" status={media.issue?.status}>
          <div className="library-card-section space-y-2">
            <p>The saved identity and Generation Record are retained.</p>
            <Button variant="secondary" size="sm" onClick={onRecord}>
              Open Record
            </Button>
          </div>
        </LibraryCard>
      )}
    </aside>
  );
}

function DetailPreview({
  props,
  media,
  onRecord,
}: {
  props: DetailProps;
  media: DetailMedia;
  onRecord: () => void;
}) {
  const { item, catalog, projectId, revisions, onRevision, onShowFolder } =
    props;
  const { src, missing, preview, pair, canCompare } = media;
  const { width, height } = item.candidate;
  const camera = useLibraryCamera({ width, height }, !itemIsPixelArt(item));
  const [compareRequested, setCompareRequested] = useState(false);
  const comparing = compareRequested && canCompare;
  return (
    <>
      <DetailZoom
        item={item}
        compare={
          comparing && pair
            ? {
                from: pair.item,
                to: item,
                exported: pair.exported,
              }
            : undefined
        }
        revisions={revisions}
        missing={missing}
        available={src !== undefined}
        camera={camera}
      />
      <div className="library-detail-grid">
        <div className="library-detail-center">
          <PreviewBody
            item={item}
            src={src}
            camera={camera}
            comparison={comparing ? pair : undefined}
            loading={!preview.isFetchedAfterMount}
            issue={media.issue}
            retrying={preview.isFetching}
            target={media.target}
            exportLabelFor={media.exportLabelFor}
            onRetry={() => {
              void preview.refetch();
            }}
            onRecord={onRecord}
            onShowFolder={onShowFolder}
          />
          <DetailDock
            item={item}
            catalog={catalog}
            projectId={projectId}
            revisions={revisions.toReversed()}
            onRevision={onRevision}
            canCompare={canCompare && src !== undefined && pair !== undefined}
            compareLabel={
              pair && !pair.exported
                ? `Compare with ${itemName(pair.item)}`
                : "Compare last exported"
            }
            exportLabelFor={media.exportLabelFor}
            comparing={comparing}
            onCompare={() => {
              setCompareRequested(!comparing);
            }}
          />
        </div>
        <DetailInspector props={props} media={media} onRecord={onRecord} />
      </div>
    </>
  );
}

function DetailHeaderActions({
  props,
  ready,
}: {
  props: DetailProps;
  ready: boolean;
}) {
  const { item, actions, onEdit } = props;
  const handleEdit = () => {
    onEdit();
  };
  if (item.kind !== "revision") {
    return (
      <>
        <SetAsideButton item={item} actions={actions} size="compact" />
        <Button
          variant="secondary"
          size="compact"
          disabled={!ready}
          onClick={handleEdit}
        >
          Open in Editor
        </Button>
      </>
    );
  }
  return (
    <>
      <CharacterCardButton
        entry={item.entry}
        onOpen={actions?.onCharacterCard}
      />
      {item.entry.activeRevision === true && (
        <Button
          variant="secondary"
          size="compact"
          disabled={!ready}
          onClick={handleEdit}
        >
          Edit locally
        </Button>
      )}
      {/* A disabled stand-in keeps Edit locally in place until the image is read. */}
      {actions &&
        (ready ? (
          actions.renderExport(item.entry, actions.godot?.connected)
        ) : (
          <Button
            size="compact"
            variant={
              actions.godot?.connected === true ? "secondary" : "default"
            }
            disabled
          >
            Export PNG…
          </Button>
        ))}
      {actions?.godot && (
        <DeliverToGodotButton
          godot={actions.godot}
          entry={item.entry}
          size="compact"
          variant={actions.godot.connected ? "default" : "secondary"}
          disabled={!ready}
        />
      )}
    </>
  );
}

function candidateStatus({ item, approved }: DetailProps) {
  if (approved) {
    return "Approved";
  }
  return candidateState(item);
}

function DetailHeader({
  props,
  tab,
  ready,
  onReview,
}: {
  props: DetailProps;
  tab: "preview" | "record";
  ready: boolean;
  onReview: () => void;
}) {
  const { item, catalog, projectId, onBack, revisions, shelf, actions } = props;
  const thumbnail = useGalleryPreview(
    catalog,
    projectId,
    item.candidate.resultId
  );
  const activeEntry = revisions.find(
    (entry) => entry.kind === "revision" && entry.entry.activeRevision === true
  );
  const activeOrdinal =
    activeEntry?.kind === "revision" ? (activeEntry.ordinal ?? 1) : undefined;
  const revision =
    item.kind === "revision" ? item.entry.approvedRevision : undefined;
  const label = revision
    ? shortId("A", revision.assetId)
    : shortId("C", item.candidate.resultId);
  return (
    <header className="library-detail-heading">
      <div>
        <nav className="library-detail-breadcrumb" aria-label="Breadcrumb">
          <Button
            className="library-detail-back"
            variant="ghost"
            size={null}
            onClick={onBack}
          >
            <ArrowLeftIcon aria-hidden="true" size={14} />
            Library
          </Button>
          {shelf !== undefined && (
            <>
              <span aria-hidden="true">›</span>
              <Button
                className="library-detail-back"
                variant="ghost"
                size={null}
                onClick={() => {
                  shelf.open();
                }}
              >
                {shelf.name}
              </Button>
            </>
          )}
          {item.kind !== "revision" && (
            <>
              <span aria-hidden="true">›</span>
              <span>Candidates</span>
            </>
          )}
          <span aria-hidden="true">›</span>
          <span aria-current="page">{item.name}</span>
        </nav>
        <div className="library-detail-title">
          <h1>
            {item.name} · {label}
          </h1>
          <RenameButton item={item} onRename={actions?.onRename} />
          <span>
            {item.kind === "revision"
              ? [
                  `${revisions.length} ${revisions.length === 1 ? "Revision" : "Revisions"}`,
                  `R${activeOrdinal ?? item.ordinal ?? 1} active`,
                ].join(" · ")
              : candidateStatus(props)}
          </span>
          {item.kind === "revision" && (
            <AssetTagEditor
              catalog={catalog}
              projectId={projectId}
              assetId={item.entry.approvedRevision.assetId}
              tags={item.tags}
              tagOptions={props.tagOptions}
              inline
              subtitle={`${label} · ${item.name} · across Revisions`}
            />
          )}
        </div>
      </div>
      <span className="library-detail-source">
        <span>
          <b>{shortId("SRC", item.candidate.sourceId)}</b>
          <small>Source</small>
        </span>
        <ArrowRightIcon aria-hidden="true" />
        <span>
          {thumbnail.isSuccess && (
            <img
              alt=""
              src={thumbnail.data}
              data-pixel={itemIsPixelArt(item)}
            />
          )}
          <span>
            <b>
              {item.kind === "revision"
                ? `${label} / R${item.ordinal ?? 1}`
                : label}
            </b>
            <small>actual · {dims(item.candidate)}</small>
          </span>
        </span>
      </span>
      <div className="library-detail-header-actions">
        <DetailHeaderActions props={props} ready={ready} />
        {tab === "record" && item.kind !== "revision" && !props.approved && (
          <Button size="compact" onClick={onReview}>
            Review candidate
          </Button>
        )}
      </div>
    </header>
  );
}

export function LibraryDetail(props: DetailProps) {
  const {
    item,
    catalog,
    projectId,
    initialTab,
    actions,
    related,
    onRevision,
    onShowFolder,
  } = props;
  useEscapeBack(".library-detail", props.onBack);
  const [tab, setTab] = useState<"preview" | "record">(initialTab ?? "preview");
  const media = useDetailMedia(props);
  return (
    <section
      className="library-detail"
      aria-label={
        item.kind === "revision" ? "Asset detail" : "Candidate detail"
      }
    >
      <DetailHeader
        props={props}
        tab={tab}
        ready={media.src !== undefined}
        onReview={() => {
          setTab("preview");
        }}
      />
      <Tabs
        value={tab}
        onValueChange={(value: unknown) => {
          if (value === "preview" || value === "record") {
            setTab(value);
          }
        }}
      >
        <TabsList aria-label="Result details">
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="record">Record</TabsTrigger>
        </TabsList>
        <TabsContent value="preview" keepMounted>
          <DetailPreview
            key={item.candidate.resultId}
            props={props}
            media={media}
            onRecord={() => {
              setTab("record");
            }}
          />
        </TabsContent>
        <TabsContent value="record">
          <RecordPanel
            catalog={catalog}
            jobs={props.jobs}
            projectId={projectId}
            resultId={item.candidate.resultId}
            expanded
            onJob={actions?.onJob}
            onShowFolder={onShowFolder}
            onPreview={() => {
              setTab("preview");
            }}
            onRelated={(revisionId) => {
              const match = related.find(
                (entry) =>
                  entry.kind === "revision" &&
                  entry.entry.approvedRevision.revisionId === revisionId
              );
              if (match) {
                onRevision(match);
              }
            }}
            relatedRevisionIds={related.flatMap((entry) =>
              entry.kind === "revision"
                ? [entry.entry.approvedRevision.revisionId]
                : []
            )}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
