import type {
  Candidate,
  ExportHistoryEntry,
  LibraryRecord,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { fileManager } from "../../../file-manager";
import type { CoreQueryUtils } from "../../../ipc/client";
import type { ApprovalBlock } from "../../candidates/ui/approval-panel";
import { aiEditReason } from "../../candidates/ui/approved-revision";
import { sizeBlock } from "../../candidates/ui/candidate-size";
import type { PngImportProps } from "../../candidates/ui/import-session";
import { useSavedResultImage } from "../../editor/ui/workspace/editor-current";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { BlockedApprove } from "../../editor/ui/workspace/editor-frame";
import {
  hasUnreadableExportRecords,
  unrecordedExportLabel,
} from "../../exports/ui/export-data";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import { AssetTagEditor } from "./asset-tags";
import { RemoveCandidate } from "./candidate-removal";
import type { CandidateRemoval } from "./candidate-removal";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryPreview } from "./gallery-preview";
import { itemIsPixelArt } from "./gallery-shelf";
import {
  CharacterCardButton,
  DeliverToGodotButton,
  RenameButton,
  SetAsideButton,
} from "./item-actions";
import { openWorkLabel, stepLabel, usedInText } from "./library-candidates";
import type { LibraryDetailActions } from "./library-detail";
import { candidateOriginLabel, originText } from "./library-provenance";
import type { CandidateItem, ImportWork, LibraryItem } from "./library-state";

type Catalog = CoreQueryUtils["library"];
type RevisionItem = Extract<LibraryItem, { kind: "revision" }>;

function px(size: { width: number; height: number }) {
  return `${size.width} × ${size.height} px`;
}

/** The largest whole scale that fits the preview well. */
function previewScale(size: { width: number; height: number }) {
  return Math.min(4, Math.floor(Math.min(150 / size.width, 140 / size.height)));
}

function InspectorHead({
  kind,
  chip,
  tone,
  title,
  id,
  status,
  rename,
  character,
  onOpen,
}: {
  kind: "Asset" | "Candidate";
  chip: string;
  tone: "warning" | "success" | "review" | "muted" | "danger";
  title: string;
  id?: string;
  status?: string;
  rename?: ReactNode;
  character?: ReactNode;
  /** Candidates leave it out; their footer holds the next step. */
  onOpen?: () => void;
}) {
  return (
    <header className="library-inspector-head">
      <div>
        <p data-kind={kind}>{kind}</p>
        <span className="library-inspector-chip" data-tone={tone}>
          <i aria-hidden="true" />
          {chip}
        </span>
      </div>
      <h2>
        {title}
        {id !== undefined && (
          <>
            {"\u00A0· "}
            <span className="whitespace-nowrap">
              {id}
              {rename}
            </span>
          </>
        )}
      </h2>
      {status !== undefined && <span className="sr-only">{status}</span>}
      {onOpen && (
        <span className="library-inspector-open">
          <Button size="compact" variant="secondary" onClick={onOpen}>
            Open Asset
            <ArrowUpRightIcon aria-hidden="true" />
          </Button>
          {character}
        </span>
      )}
    </header>
  );
}

function InspectorPreview({
  item,
  src,
  issue,
  reading,
}: {
  item: LibraryItem;
  src?: string;
  issue?: ReturnType<typeof galleryMediaIssue>;
  reading: boolean;
}) {
  const { width, height } = item.candidate;
  const pixel = itemIsPixelArt(item);
  const dpr = usePixelRatio();
  const scale = previewScale(item.candidate);
  const levels: (number | "fit")[] = ["fit"];
  if (scale >= 1) {
    levels.push(1);
  }
  if (pixel && scale >= 2) {
    levels.push(scale);
  }
  const [zoom, setZoom] = useState<number | "fit">(
    pixel ? (levels.at(-1) ?? "fit") : "fit"
  );
  const style =
    zoom === "fit"
      ? undefined
      : { width: (width * zoom) / dpr, height: (height * zoom) / dpr };
  return (
    <fieldset
      className="library-inspector-preview m-0 min-w-0 p-0"
      aria-label="Selected result preview"
    >
      {src === undefined ? (
        <output
          className="library-inspector-preview-empty"
          data-missing={issue !== undefined}
        >
          {reading || !issue ? (
            "Reading saved image…"
          ) : (
            <>
              <strong>{issue.title}</strong>
              <span>{issue.detail}</span>
              <small
                className="max-w-full truncate"
                title={item.candidate.imagePath}
              >
                {item.candidate.imagePath}
              </small>
            </>
          )}
        </output>
      ) : (
        <>
          <span className="library-inspector-stage">
            <img
              src={src}
              alt={
                item.kind === "revision"
                  ? "Approved Revision preview"
                  : "Saved Candidate preview"
              }
              data-pixel={pixel}
              data-fit={zoom === "fit"}
              style={style}
            />
          </span>
          {zoom !== 1 && width <= 40 && height <= 40 && (
            <span className="library-inspector-inset" aria-hidden="true">
              <img
                src={src}
                alt=""
                data-pixel={pixel}
                style={{ width: width / dpr, height: height / dpr }}
              />
              <small>1×</small>
            </span>
          )}
          <span className="library-inspector-zoom" aria-label="Preview zoom">
            {levels.map((level) => (
              <Button
                key={level}
                variant="ghost"
                size={null}
                aria-pressed={zoom === level}
                onClick={() => {
                  setZoom(level);
                }}
              >
                {level === "fit" ? "Fit" : `${level}×`}
              </Button>
            ))}
          </span>
        </>
      )}
    </fieldset>
  );
}

function RevisionChip({
  item,
  catalog,
  projectId,
  current,
  exportLabel,
  onClick,
}: {
  item: RevisionItem;
  catalog: Catalog;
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
  const active = item.entry.activeRevision === true;
  const missing = preview.isFetchedAfterMount && preview.isError;
  return (
    <Button
      variant="ghost"
      size={null}
      aria-pressed={current}
      onClick={onClick}
    >
      {preview.isSuccess ? (
        <img alt="" src={preview.data} data-pixel={itemIsPixelArt(item)} />
      ) : (
        <span className="library-inspector-thumb" data-missing={missing}>
          {missing && "!"}
        </span>
      )}
      <span>
        <strong>
          R{item.ordinal ?? 1}
          {active && " · active"}
        </strong>
        <small>{missing ? "media missing" : exportLabel}</small>
      </span>
    </Button>
  );
}

function DetailRow({
  label,
  children,
  mono = true,
  tone,
  wrap = false,
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
  /** Long words take another line instead of being cut. */
  wrap?: boolean;
  tone?: "muted" | "success";
}) {
  return (
    <div data-mono={mono} data-tone={tone} data-wrap={wrap || undefined}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function madeWith(
  record: LibraryRecord | undefined,
  item: RevisionItem,
  revisions: RevisionItem[]
) {
  if (record === undefined) {
    return null;
  }
  const parent = item.entry.correctionParent;
  if (!parent) {
    return originText(record);
  }
  const label = {
    ai: "AI edit",
    local: "Local fix",
    import: "Imported PNG",
  }[record.origin];
  const source = revisions.find(
    (entry) => entry.entry.approvedRevision.revisionId === parent.revisionId
  );
  return `${label} · from ${source ? `R${source.ordinal ?? 1}` : shortId("R", parent.revisionId)}`;
}

function Lineage({
  record,
  candidate,
  onRecord,
}: {
  record?: LibraryRecord;
  candidate: Candidate;
  onRecord: () => void;
}) {
  // Records list the selected result first; the strip reads oldest to newest.
  const steps = record?.steps
    .map((step) =>
      // Approval copies the Candidate, so that step goes by its Revision.
      step.revision
        ? shortId("R", step.revision.revisionId)
        : shortId("C", step.result.resultId)
    )
    .toReversed() ?? [shortId("C", candidate.resultId)];
  const source = shortId("SRC", record?.source.sourceId ?? candidate.sourceId);
  const shown = steps.length > 1 ? ["…", ...steps.slice(-1)] : steps;
  return (
    <Button
      variant="ghost"
      size={null}
      className="library-inspector-lineage"
      onClick={onRecord}
    >
      <ChevronRightIcon aria-hidden="true" />
      {/* The strip has room for the Source and the newest step; the Record
          shows every step. */}
      <span title={[source, ...steps].join(" › ")}>
        {[source, ...shown].join(" › ")}
      </span>
      <small>Record</small>
    </Button>
  );
}

function useInspectorData(
  item: LibraryItem,
  catalog: Catalog,
  projectId: string,
  actions?: LibraryDetailActions
) {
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
    editing: pixel ? undefined : actions?.editing,
    hdResizeResultId,
  });
  const assetId =
    item.kind === "revision" ? item.entry.approvedRevision.assetId : undefined;
  const history = useQuery(
    actions && assetId !== undefined
      ? actions.exports.list.queryOptions({
          input: { projectId, assetId },
          networkMode: "always",
          retry: false,
        })
      : {
          queryKey: ["library-inspector", "no-export-history"],
          enabled: false,
        }
  );
  const missing = preview.isFetchedAfterMount && preview.isError;
  return {
    record: record.data,
    recordPending: record.isPending,
    src:
      preview.isFetchedAfterMount && preview.isSuccess
        ? preview.data
        : undefined,
    missing,
    reading: preview.isFetching,
    issue: missing ? galleryMediaIssue(preview.error) : undefined,
    retry: () => {
      void preview.refetch();
    },
    exports: history.data?.entries ?? [],
    hasExportIssues: (history.data?.issues.length ?? 0) > 0,
    unreadable: hasUnreadableExportRecords(history.data?.issues),
  };
}

export interface InspectorActions {
  onOpen: () => void;
  onRecord: () => void;
  onRevision: (item: LibraryItem) => void;
  /** Opens the editor on the selected result, or on another one. */
  onEdit: (item?: LibraryItem) => void;
  renderApproval?: PngImportProps["renderCandidateApproval"];
  removal?: CandidateRemoval;
  /** What Remove takes away; undefined when the result has to stay. */
  removable?: string[];
  /** Candidates made from it, newest first. */
  results: CandidateItem[];
  /** Shows a Candidate as the selected card of its view. */
  onSelect: (item: CandidateItem) => void;
  onOpenWork: (work: ImportWork) => void;
  /** Read-only tools for a previous Revision (view active, saved variants). */
  renderPrevious?: () => ReactNode;
  approved: boolean;
  /** Shows the project folder, where a missing image can be restored. */
  onReveal?: () => void;
}

function latestRevisionExport(
  exports: ExportHistoryEntry[],
  revisionId: string
) {
  return exports.find(
    ({ receipt }) => receipt.revision.revisionId === revisionId
  );
}

function assetTone(missing: boolean, exported: boolean) {
  if (missing) {
    return "danger";
  }
  return exported ? "success" : "warning";
}

function AssetDetails({
  item,
  revisions,
  data,
  onRecord,
}: {
  item: RevisionItem;
  revisions: RevisionItem[];
  data: ReturnType<typeof useInspectorData>;
  onRecord: () => void;
}) {
  const saved = latestRevisionExport(
    data.exports,
    item.entry.approvedRevision.revisionId
  );
  const latest = saved ?? (data.unreadable ? undefined : data.exports.at(0));
  const latestRevision = revisions.find(
    (entry) =>
      entry.entry.approvedRevision.revisionId ===
      latest?.receipt.revision.revisionId
  );
  let exportDescription = data.unreadable
    ? "May be unreadable"
    : "Not exported";
  if (latest) {
    exportDescription = [
      latestRevision ? `R${latestRevision.ordinal ?? 1}` : null,
      shortId("E", latest.receipt.exportId),
      latest.receipt.path.split(/[\\/]/u).at(-1),
      latest.orderUnknown ? "Order unknown" : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const made = madeWith(data.record, item, revisions);
  return (
    <section className="library-inspector-details">
      <h3 className="library-inspector-heading">Details</h3>
      <dl>
        <DetailRow label={data.missing ? "Saved actual" : "Actual"}>
          {px(item.candidate)}
        </DetailRow>
        {/* Hold the row while the record loads, so Lineage and Tags stay put. */}
        {(made !== null || data.recordPending) && (
          <DetailRow label="Made with" wrap>
            {made ?? "…"}
          </DetailRow>
        )}
        <DetailRow
          label={
            latest?.orderUnknown === true ||
            (latest === undefined && data.unreadable)
              ? "Export receipt"
              : "Last export"
          }
          tone="muted"
        >
          {exportDescription}
        </DetailRow>
      </dl>
      <Lineage
        record={data.record}
        candidate={item.candidate}
        onRecord={onRecord}
      />
    </section>
  );
}

/** The delivery that leads, then the other one: Godot leads once connected. */
function deliveryActions(
  item: RevisionItem,
  actions: LibraryDetailActions | undefined,
  unread: boolean
) {
  const godot = actions?.godot;
  const delivers = godot?.connected === true;
  const png =
    actions && !unread ? (
      actions.renderExport(item.entry, delivers)
    ) : (
      <Button variant={delivers ? "quiet" : "default"} disabled>
        Export PNG…
      </Button>
    );
  const deliver = godot && (
    <DeliverToGodotButton
      godot={godot}
      entry={item.entry}
      variant={delivers ? "default" : "quiet"}
      disabled={unread}
    />
  );
  return delivers ? [deliver, png] : [png, deliver];
}

function AssetFooter({
  item,
  data,
  actions,
  handlers,
  active,
  receiptAction,
}: {
  item: RevisionItem;
  data: ReturnType<typeof useInspectorData>;
  actions?: LibraryDetailActions;
  handlers: InspectorActions;
  active: boolean;
  receiptAction: ReactNode;
}) {
  const { revisionId } = item.entry.approvedRevision;
  const saved = latestRevisionExport(data.exports, revisionId);
  const aiReason = aiEditReason(item.entry, actions?.aiUnavailableReason);
  const handleRetry = () => {
    data.retry();
  };
  const handleReveal = () => {
    handlers.onReveal?.();
  };
  const handleRecord = () => {
    handlers.onRecord();
  };
  const handleEdit = () => {
    handlers.onEdit();
  };
  if (data.missing) {
    return (
      <footer className="library-inspector-footer">
        <Button
          onClick={handleRetry}
          disabled={data.reading}
          focusableWhenDisabled
        >
          {data.reading ? "Reading image…" : "Retry image"}
        </Button>
        <div>
          {handlers.onReveal && (
            <Button variant="quiet" onClick={handleReveal}>
              Show in {fileManager}
            </Button>
          )}
          <Button variant="quiet" onClick={handleRecord}>
            Open Record
          </Button>
        </div>
        {receiptAction}
      </footer>
    );
  }
  const unread = data.src === undefined;
  const [lead, other] = deliveryActions(item, actions, unread);
  return (
    <footer className="library-inspector-footer">
      {lead}
      {actions?.godot?.connected !== true &&
        !unread &&
        saved?.orderUnknown === false &&
        saved?.replacedByExportId === null &&
        actions?.renderExportAgain(item.entry, saved.receipt)}
      <div>
        {other}
        <Button
          variant="quiet"
          disabled={!actions || unread}
          title="Check the PNG, its size and its name before it is exported"
          onClick={() => {
            actions?.onReviewExport(revisionId);
          }}
        >
          Review export
        </Button>
      </div>
      <div>
        <Button
          variant="quiet"
          disabled={!active || unread}
          onClick={handleEdit}
        >
          Edit locally
        </Button>
        <Button
          variant="quiet"
          disabled={!active || unread || aiReason !== undefined}
          title={aiReason}
          onClick={() => {
            actions?.onAiEdit(revisionId);
          }}
        >
          AI edit…
        </Button>
      </div>
      {receiptAction}
    </footer>
  );
}

function AssetInspector({
  item,
  revisions,
  tagOptions,
  catalog,
  projectId,
  actions,
  handlers,
}: {
  item: RevisionItem;
  revisions: RevisionItem[];
  tagOptions?: readonly string[];
  catalog: Catalog;
  projectId: string;
  actions?: LibraryDetailActions;
  handlers: InspectorActions;
}) {
  const data = useInspectorData(item, catalog, projectId, actions);
  const { revisionId, assetId } = item.entry.approvedRevision;
  const ordinal = `R${item.ordinal ?? 1}`;
  const exportOf = (id: string) =>
    latestRevisionExport(data.exports, id)?.receipt.exportId;
  const exported = exportOf(revisionId) !== undefined;
  const receiptAction = actions && data.hasExportIssues && (
    <Button
      variant="quiet"
      onClick={() => {
        actions.onExportReceipts(revisionId);
      }}
    >
      Export receipts
    </Button>
  );
  const active = item.entry.activeRevision === true;
  const handleRecord = () => {
    handlers.onRecord();
  };
  const handleOpen = () => {
    handlers.onOpen();
  };
  const head = (
    <InspectorHead
      kind="Asset"
      chip={
        data.issue?.status ??
        `${ordinal} ${exported ? "exported" : unrecordedExportLabel(data.unreadable)}`
      }
      tone={assetTone(data.missing, exported)}
      title={item.name}
      id={shortId("A", assetId)}
      status={active ? "Active Revision" : "Previous Revision"}
      rename={<RenameButton item={item} onRename={actions?.onRename} />}
      character={
        <CharacterCardButton
          entry={item.entry}
          onOpen={actions?.onCharacterCard}
        />
      }
      onOpen={handleOpen}
    />
  );
  if (!active && handlers.renderPrevious) {
    // Previous Revisions keep their read-only recovery tools.
    return (
      <div className="library-inspector-body">
        {head}
        {handlers.renderPrevious()}
        {receiptAction}
      </div>
    );
  }
  return (
    <article
      className="library-inspector-asset"
      aria-label={`Revision ${revisionId}`}
    >
      <div className="library-inspector-body">
        {head}
        <InspectorPreview
          item={item}
          src={data.src}
          issue={data.issue}
          reading={data.reading}
        />
        <section className="library-inspector-revisions">
          <h3 className="library-inspector-heading">
            Revisions
            <small>{revisions.length} · newest first</small>
          </h3>
          <div>
            {revisions.map((entry) => {
              const exportId = exportOf(
                entry.entry.approvedRevision.revisionId
              );
              return (
                <RevisionChip
                  key={entry.candidate.resultId}
                  item={entry}
                  catalog={catalog}
                  projectId={projectId}
                  current={entry.candidate.resultId === item.candidate.resultId}
                  exportLabel={
                    exportId === undefined
                      ? unrecordedExportLabel(data.unreadable)
                      : shortId("E", exportId)
                  }
                  onClick={() => {
                    handlers.onRevision(entry);
                  }}
                />
              );
            })}
          </div>
        </section>
        {actions?.renderAnimations?.(
          revisions.map(({ entry }) => entry.approvedRevision.revisionId)
        )}
        <AssetDetails
          item={item}
          revisions={revisions}
          data={data}
          onRecord={handleRecord}
        />
        <AssetTagEditor
          catalog={catalog}
          projectId={projectId}
          assetId={assetId}
          tags={item.tags}
          tagOptions={tagOptions}
          subtitle={`${shortId("A", assetId)} · ${item.name} · across Revisions`}
        />
      </div>
      <AssetFooter
        item={item}
        data={data}
        actions={actions}
        handlers={handlers}
        active={active}
        receiptAction={receiptAction}
      />
    </article>
  );
}

function reviewBlockedReason(sourceOnly: boolean) {
  return sourceOnly
    ? "Edit this Source into a Candidate before approval."
    : "Reading image…";
}

function StepRow({
  step,
  catalog,
  projectId,
  onOpen,
}: {
  step: CandidateItem;
  catalog: Catalog;
  projectId: string;
  onOpen: () => void;
}) {
  const preview = useGalleryPreview(
    catalog,
    projectId,
    step.candidate.resultId
  );
  return (
    <Button
      variant="ghost"
      size={null}
      title={step.candidate.resultId}
      onClick={onOpen}
    >
      {preview.isSuccess ? (
        <img alt="" src={preview.data} data-pixel={itemIsPixelArt(step)} />
      ) : (
        <span className="library-inspector-thumb" />
      )}
      <span>{stepLabel(step.saved)}</span>
      <small>{shortId("C", step.candidate.resultId)}</small>
    </Button>
  );
}

/** Results this one was made from. They are still saved, just out of the way. */
function EarlierSteps({
  item,
  catalog,
  projectId,
  onOpen,
}: {
  item: CandidateItem;
  catalog: Catalog;
  projectId: string;
  onOpen: InspectorActions["onRevision"];
}) {
  if (item.earlier.length === 0) {
    return null;
  }
  return (
    <section
      className="library-inspector-details library-inspector-steps"
      aria-label="Earlier steps"
    >
      <h3 className="library-inspector-heading">
        Earlier steps ({item.earlier.length})
      </h3>
      {item.earlier.map((step) => (
        <StepRow
          key={step.candidate.resultId}
          step={step}
          catalog={catalog}
          projectId={projectId}
          onOpen={() => {
            onOpen(step);
          }}
        />
      ))}
    </section>
  );
}

/** What an import has become so far, newest first. */
function ImportResults({
  results,
  catalog,
  projectId,
  onSelect,
}: {
  results: CandidateItem[];
  catalog: Catalog;
  projectId: string;
  onSelect: (item: CandidateItem) => void;
}) {
  if (results.length === 0) {
    return null;
  }
  return (
    <section
      className="library-inspector-details library-inspector-steps"
      aria-label="Made from this PNG"
    >
      <h3 className="library-inspector-heading">
        Made from this PNG ({results.length})
      </h3>
      {results.map((result) => (
        <StepRow
          key={result.candidate.resultId}
          step={result}
          catalog={catalog}
          projectId={projectId}
          onOpen={() => {
            onSelect(result);
          }}
        />
      ))}
    </section>
  );
}

function CandidateReviewAction({
  data,
  canApprove,
  blockedReason,
  candidate,
  block,
  work,
  onOpenWork,
  onPrepare,
  renderApproval,
}: {
  work?: ImportWork;
  onOpenWork: (work: ImportWork) => void;
  data: ReturnType<typeof useInspectorData>;
  canApprove: boolean;
  blockedReason: string;
  candidate: Candidate;
  block?: ApprovalBlock;
  onPrepare: () => void;
  renderApproval: InspectorActions["renderApproval"];
}): ReactNode {
  if (data.missing) {
    const handleRetry = () => {
      data.retry();
    };
    return (
      <Button
        onClick={handleRetry}
        disabled={data.reading}
        focusableWhenDisabled
      >
        {data.reading ? "Reading image…" : "Retry image"}
      </Button>
    );
  }
  if (work) {
    return (
      <Button
        className="library-inspector-open-work"
        title={openWorkLabel(work)}
        onClick={() => {
          onOpenWork(work);
        }}
      >
        <span>{openWorkLabel(work)}</span>
      </Button>
    );
  }
  if (block && data.src !== undefined) {
    return <Button onClick={onPrepare}>{block.prepareLabel}</Button>;
  }
  return canApprove && data.src !== undefined ? (
    renderApproval?.(candidate, data.src, async () => {
      onPrepare();
      // The editor replaces the Library, so the panel closes.
      return await Promise.resolve("elsewhere" as const);
    })
  ) : (
    <BlockedApprove
      size="default"
      label="Review candidate"
      reason={blockedReason}
    />
  );
}

function candidateInspectorTone(
  approved: boolean,
  missing: boolean,
  aside: boolean
) {
  if (missing) {
    return "danger";
  }
  if (approved) {
    return "success";
  }
  return aside ? "muted" : "review";
}

function candidateChip(item: CandidateItem, approved: boolean, sized: boolean) {
  if (approved) {
    return "Approved";
  }
  if (item.aside) {
    return "Set aside";
  }
  if (!item.waiting) {
    return "In use";
  }
  if (item.work !== undefined) {
    return "In progress";
  }
  return sized ? "Needs a size" : "Approval pending";
}

function candidateNote(
  item: CandidateItem,
  approved: boolean,
  block: ApprovalBlock | undefined
) {
  if (item.kind === "import" && item.usedIn !== undefined) {
    return `${usedInText(item)}. The original stays here.`;
  }
  if (approved) {
    return "Approved as a new Revision";
  }
  return item.work === undefined ? block?.detail : undefined;
}

/** Work made from an import that is not the approval of the import itself. */
function continuedWork({ work, candidate }: CandidateItem) {
  return work?.kind === "asset" &&
    work.entry.approvedCandidateResultId === candidate.resultId
    ? undefined
    : work;
}

/** The next work of an import, unless its file cannot be read: then the import
 * is the way on, and the damaged result stays in the list above. */
function useReadableWork(
  item: CandidateItem,
  catalog: Catalog,
  projectId: string
) {
  const work = continuedWork(item);
  const image = useGalleryPreview(
    catalog,
    projectId,
    work?.kind === "asset"
      ? work.entry.resultId
      : (work?.saved.result.resultId ?? item.candidate.resultId)
  );
  return image.isFetchedAfterMount && image.isError ? undefined : work;
}

/** Results that keep a waiting import or Candidate from being removed. */
function blockingResults(
  item: CandidateItem,
  { removable, results }: InspectorActions
) {
  return item.waiting && removable === undefined ? results : [];
}

function CandidateNote({ note }: { note?: string }) {
  return note === undefined ? null : (
    <p className="library-inspector-note">{note}</p>
  );
}

/** Says why there is no Remove and leads to what has to go first. */
function RemoveResultsFirst({
  madeFrom,
  results,
  onSelect,
}: {
  madeFrom: "PNG" | "result";
  results: CandidateItem[];
  onSelect: (item: CandidateItem) => void;
}) {
  const newest = results.at(0);
  if (newest === undefined) {
    return null;
  }
  const one = results.length === 1;
  return (
    <p className="library-inspector-note library-inspector-remove-first">
      {one
        ? `${madeFrom === "PNG" ? "A" : "Another"} result was made from this ${madeFrom}, so it can’t be removed yet.`
        : `${results.length} results were made from this ${madeFrom}, so it can’t be removed yet.`}{" "}
      <Button
        variant="link"
        size={null}
        onClick={() => {
          onSelect(newest);
        }}
      >
        {one
          ? "Remove its result first"
          : `Remove its ${results.length} results first`}
      </Button>
    </p>
  );
}

function SourceApprovals({
  revisions,
  handleRevision,
}: {
  revisions: RevisionItem[];
  handleRevision: InspectorActions["onRevision"];
}) {
  if (revisions.length === 0) {
    return null;
  }
  return (
    <section
      className="library-inspector-details"
      aria-label="Approvals from this Source"
    >
      <h3 className="library-inspector-heading">Approved from this Source</h3>
      {revisions.map((item) => (
        <Button
          key={item.candidate.resultId}
          variant="link"
          title={item.name}
          className="library-inspector-approval max-w-full"
          onClick={() => {
            handleRevision(item);
          }}
        >
          <span className="truncate">{item.name}</span>
          <span className="shrink-0">
            · {shortId("A", item.entry.approvedRevision.assetId)}/R
            {item.ordinal ?? 1}
          </span>
        </Button>
      ))}
    </section>
  );
}

function CandidateFooterRow({
  item,
  continued,
  damaged,
  disabled,
  actions,
  handlers: { onEdit, removal, removable },
}: {
  item: CandidateItem;
  actions?: LibraryDetailActions;
  /** The footer's main action opens newer work made from this import. */
  continued: boolean;
  damaged: boolean;
  disabled: boolean;
  handlers: InspectorActions;
}) {
  // A damaged result cannot be edited, but its import can make it again.
  const original = damaged
    ? item.earlier.find((step) => step.kind === "import")
    : undefined;
  const handleEdit = () => {
    onEdit(original);
  };
  const handleReview = item.waiting
    ? actions?.jobReview?.(item.candidate.resultId)
    : undefined;
  return (
    <>
      <div>
        <Button variant="quiet" disabled={disabled} onClick={handleEdit}>
          {continued || original ? "Edit original" : "Open in Editor"}
        </Button>
        <SetAsideButton item={item} actions={actions} variant="quiet" />
        {removal && removable && (
          <RemoveCandidate
            item={item}
            resultIds={removable}
            removal={removal}
          />
        )}
      </div>
      {handleReview && (
        <Button variant="quiet" onClick={handleReview}>
          Compare in Jobs
        </Button>
      )}
    </>
  );
}

function CandidateInspector({
  item,
  revisions,
  catalog,
  projectId,
  actions,
  handlers,
}: {
  item: CandidateItem;
  revisions: RevisionItem[];
  catalog: Catalog;
  projectId: string;
  actions?: LibraryDetailActions;
  handlers: InspectorActions;
}) {
  const data = useInspectorData(item, catalog, projectId, actions);
  const { candidate } = item;
  const target = data.record?.steps[0].targetSize ?? item.saved.targetSize;
  const sourceOnly = item.saved.sourceOnly === true;
  const isSource = data.record?.source.imagePath === candidate.imagePath;
  const pending = data.record?.pendingPreparation;
  const block =
    pending && !handlers.approved && !sourceOnly
      ? sizeBlock(candidate, pending)
      : undefined;
  const work = useReadableWork(item, catalog, projectId);
  // Stays mounted after approval: the open dialog shows its saved result and
  // the trigger then reads Approved.
  // An unreadable record still renders approval, which explains it and retries.
  const canApprove =
    !sourceOnly && !data.recordPending && data.src !== undefined;
  const handleRecord = () => {
    handlers.onRecord();
  };
  const handleEdit = () => {
    handlers.onEdit();
  };
  const handleSelect = (result: CandidateItem) => {
    handlers.onSelect(result);
  };
  const handleWork = (next: ImportWork) => {
    handlers.onOpenWork(next);
  };
  const handleStep = (step: LibraryItem) => {
    handlers.onRevision(step);
  };
  return (
    <>
      <div className="library-inspector-body">
        <InspectorHead
          kind="Candidate"
          chip={
            data.issue?.status ??
            candidateChip(item, handlers.approved, block !== undefined)
          }
          tone={candidateInspectorTone(
            handlers.approved || !item.waiting,
            data.missing,
            item.aside
          )}
          title={item.name}
        />
        <InspectorPreview
          item={item}
          src={data.src}
          issue={data.issue}
          reading={data.reading}
        />
        <section className="library-inspector-details">
          <h3 className="library-inspector-heading">
            Details · {shortId("C", candidate.resultId)}
          </h3>
          <dl>
            <DetailRow label="Source">
              {shortId("SRC", candidate.sourceId)}
            </DetailRow>
            <DetailRow label="Origin" mono={false} wrap>
              {candidateOriginLabel(item, data.record)}
            </DetailRow>
            {target && <DetailRow label="Target">{px(target)}</DetailRow>}
            <DetailRow label={isSource ? "Source pixels" : "Saved pixels"}>
              {candidate.width} × {candidate.height}
              {candidate.hasAlpha ? " · alpha" : " px"}
            </DetailRow>
            {item.kind === "import" && (
              <DetailRow label="Source copy" tone="success">
                Preserved
              </DetailRow>
            )}
          </dl>
          <Lineage
            record={data.record}
            candidate={candidate}
            onRecord={handleRecord}
          />
        </section>
        <SourceApprovals
          revisions={revisions}
          handleRevision={handlers.onRevision}
        />
        <ImportResults
          results={item.kind === "import" ? handlers.results : []}
          catalog={catalog}
          projectId={projectId}
          onSelect={handleSelect}
        />
        <EarlierSteps
          item={item}
          catalog={catalog}
          projectId={projectId}
          onOpen={handleStep}
        />
        <CandidateNote note={candidateNote(item, handlers.approved, block)} />
      </div>
      <footer className="library-inspector-footer">
        <CandidateReviewAction
          data={data}
          canApprove={canApprove}
          blockedReason={reviewBlockedReason(sourceOnly)}
          candidate={candidate}
          block={block}
          work={work}
          onOpenWork={handleWork}
          onPrepare={handleEdit}
          renderApproval={handlers.renderApproval}
        />
        <CandidateFooterRow
          item={item}
          continued={work !== undefined}
          damaged={data.missing}
          disabled={data.src === undefined && !data.missing}
          actions={actions}
          handlers={handlers}
        />
        <RemoveResultsFirst
          madeFrom={item.kind === "import" ? "PNG" : "result"}
          results={blockingResults(item, handlers)}
          onSelect={handleSelect}
        />
      </footer>
    </>
  );
}

export function LibraryInspector({
  item,
  revisions,
  tagOptions,
  catalog,
  projectId,
  actions,
  handlers,
  onInteract,
}: {
  item?: LibraryItem;
  revisions: RevisionItem[];
  tagOptions?: readonly string[];
  catalog: Catalog;
  projectId: string;
  actions?: LibraryDetailActions;
  handlers: InspectorActions;
  onInteract: () => void;
}) {
  return (
    <aside className="library-inspector" aria-label="Selected result">
      {item ? (
        <div
          className="library-inspector-content"
          key={item.candidate.resultId}
          // Approval removes the Candidate from its shelf. Pin it first, so the
          // open dialog and its result stay mounted.
          onClickCapture={onInteract}
        >
          {item.kind === "revision" ? (
            <AssetInspector
              item={item}
              revisions={revisions}
              tagOptions={tagOptions}
              catalog={catalog}
              projectId={projectId}
              actions={actions}
              handlers={handlers}
            />
          ) : (
            <CandidateInspector
              item={item}
              revisions={revisions}
              catalog={catalog}
              projectId={projectId}
              actions={actions}
              handlers={handlers}
            />
          )}
        </div>
      ) : (
        <p className="library-inspector-empty">
          Select a result to inspect its image and Source details.
        </p>
      )}
    </aside>
  );
}
