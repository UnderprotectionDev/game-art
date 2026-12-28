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
import { aiEditReason } from "../../candidates/ui/approved-revision";
import { useSavedResultImage } from "../../editor/ui/workspace/editor-current";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { BlockedApprove } from "../../editor/ui/workspace/editor-frame";
import {
  hasUnreadableExportRecords,
  unrecordedExportLabel,
} from "../../exports/ui/export-data";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import { AssetTagEditor } from "./asset-tags";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryPreview } from "./gallery-preview";
import { itemIsPixelArt } from "./gallery-shelf";
import { RenameButton, SetAsideButton } from "./item-actions";
import type { LibraryDetailActions } from "./library-detail";
import { candidateOriginLabel } from "./library-provenance";
import type { LibraryItem } from "./library-state";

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
  onOpen,
}: {
  kind: "Asset" | "Candidate";
  chip: string;
  tone: "warning" | "success" | "review" | "muted" | "danger";
  title: string;
  id?: string;
  status?: string;
  rename?: ReactNode;
  onOpen: () => void;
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
            {" "}
            <span className="whitespace-nowrap">
              · {id}
              {rename}
            </span>
          </>
        )}
      </h2>
      {status !== undefined && <span className="sr-only">{status}</span>}
      <Button size="compact" variant="secondary" onClick={onOpen}>
        {kind === "Asset" ? "Open Asset" : "Open"}
        <ArrowUpRightIcon aria-hidden="true" />
      </Button>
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
              <code>{issue.code}</code>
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
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
  tone?: "muted" | "success";
}) {
  return (
    <div data-mono={mono} data-tone={tone}>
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
  const label = {
    ai: parent ? "AI edit" : "AI generation",
    local: parent ? "Local fix" : "Local edit",
    import: "Imported PNG",
  }[record.origin];
  if (!parent) {
    return label;
  }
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
  const steps = record?.steps.map((step) => shortId("C", step.result.resultId));
  const path = [
    shortId("SRC", record?.source.sourceId ?? candidate.sourceId),
    ...(steps ?? [shortId("C", candidate.resultId)]),
  ];
  return (
    <Button
      variant="ghost"
      size={null}
      className="library-inspector-lineage"
      onClick={onRecord}
    >
      <ChevronRightIcon aria-hidden="true" />
      {/* The strip keeps the Source and the two latest steps; the Record
          shows the full chain. */}
      <span title={path.join(" › ")}>
        {[path[0], ...path.slice(1).slice(-2)].join(" › ")}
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
  onEdit: () => void;
  renderApproval?: (candidate: Candidate, png: string) => ReactNode;
  /** Read-only tools for a previous Revision (view active, saved variants). */
  renderPrevious?: () => ReactNode;
  approved: boolean;
  awaitingTarget: boolean;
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
          <DetailRow label="Made with">{made ?? "…"}</DetailRow>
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
  return (
    <footer className="library-inspector-footer">
      {actions && data.src !== undefined ? (
        actions.renderExport(item.entry)
      ) : (
        <Button disabled>Export PNG…</Button>
      )}
      {data.src !== undefined &&
        saved?.orderUnknown === false &&
        saved?.replacedByExportId === null &&
        actions?.renderExportAgain(item.entry, saved.receipt)}
      <div>
        <Button
          variant="quiet"
          disabled={!active || data.src === undefined}
          onClick={handleEdit}
        >
          Edit locally
        </Button>
        <Button
          variant="quiet"
          disabled={!active || data.src === undefined || aiReason !== undefined}
          title={aiReason}
          onClick={() => {
            actions?.onAiEdit(revisionId);
          }}
        >
          AI edit…
        </Button>
        <Button
          variant="quiet"
          disabled={!actions || data.src === undefined}
          onClick={() => {
            actions?.onReviewExport(revisionId);
          }}
        >
          Review export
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

function reviewBlockedReason(sourceOnly: boolean, awaitingTarget: boolean) {
  if (sourceOnly) {
    return "Edit this Source into a Candidate before approval.";
  }
  if (awaitingTarget) {
    return "Apply the Target Size first.";
  }
  return "Reading image…";
}

function CandidateReviewAction({
  data,
  canApprove,
  blockedReason,
  candidate,
  renderApproval,
}: {
  data: ReturnType<typeof useInspectorData>;
  canApprove: boolean;
  blockedReason: string;
  candidate: Candidate;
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
  return canApprove && data.src !== undefined ? (
    renderApproval?.(candidate, data.src)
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

function candidateChip(approved: boolean, aside: boolean) {
  if (approved) {
    return "Approved";
  }
  return aside ? "Set aside" : "Approval pending";
}

function candidateNote(approved: boolean, awaitingTarget: boolean) {
  if (approved) {
    return "Approved as a new Revision";
  }
  return awaitingTarget
    ? "Apply the selected Target Size first. Then this Candidate can be reviewed."
    : "This Candidate can still be reviewed";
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
          className="max-w-full"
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

function CandidateInspector({
  item,
  revisions,
  catalog,
  projectId,
  actions,
  handlers,
}: {
  item: Exclude<LibraryItem, { kind: "revision" }>;
  revisions: RevisionItem[];
  catalog: Catalog;
  projectId: string;
  actions?: LibraryDetailActions;
  handlers: InspectorActions;
}) {
  const data = useInspectorData(item, catalog, projectId, actions);
  const { candidate } = item;
  const target =
    data.record?.steps[0].targetSize ??
    (item.kind === "saved" ? item.saved.targetSize : undefined);
  const sourceOnly = item.kind === "saved" && item.saved.sourceOnly === true;
  const isSource = data.record?.source.imagePath === candidate.imagePath;
  const prepareTarget = handlers.awaitingTarget && !data.missing;
  // Stays mounted after approval: the open dialog shows its saved result and
  // the trigger then reads Approved.
  const canApprove =
    !sourceOnly && !handlers.awaitingTarget && data.src !== undefined;
  const handleRecord = () => {
    handlers.onRecord();
  };
  const handleEdit = () => {
    handlers.onEdit();
  };
  const handleOpen = () => {
    handlers.onOpen();
  };
  return (
    <>
      <div className="library-inspector-body">
        <InspectorHead
          kind="Candidate"
          chip={
            data.issue?.status ??
            candidateChip(handlers.approved, item.aside === true)
          }
          tone={candidateInspectorTone(
            handlers.approved,
            data.missing,
            item.aside === true
          )}
          title={item.name}
          onOpen={handleOpen}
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
            <DetailRow label="Origin" mono={false}>
              {candidateOriginLabel(item, data.record)}
            </DetailRow>
            {target && <DetailRow label="Target">{px(target)}</DetailRow>}
            <DetailRow
              label={isSource ? "Source pixels" : "Saved result pixels"}
            >
              {px(candidate)}
              {candidate.hasAlpha && " · alpha"}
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
        <p className="library-inspector-note">
          {candidateNote(handlers.approved, handlers.awaitingTarget)}
        </p>
      </div>
      <footer className="library-inspector-footer">
        <CandidateReviewAction
          data={data}
          canApprove={canApprove}
          blockedReason={reviewBlockedReason(
            sourceOnly,
            handlers.awaitingTarget
          )}
          candidate={candidate}
          renderApproval={handlers.renderApproval}
        />
        <div>
          <Button
            variant={prepareTarget ? "default" : "quiet"}
            disabled={data.src === undefined && !data.missing}
            onClick={handleEdit}
          >
            {prepareTarget ? "Prepare target size" : "Open in Editor"}
          </Button>
          <SetAsideButton item={item} actions={actions} variant="quiet" />
        </div>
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
