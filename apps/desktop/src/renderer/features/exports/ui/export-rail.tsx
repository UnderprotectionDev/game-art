import type {
  ExportHistoryEntry,
  PreparedPng,
  WrittenPng,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@gameartcraft/ui/components/select";
import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";
import { BanIcon, CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import {
  fileName,
  folderName,
  revisionLabel,
  revisionTrail,
} from "./export-data";
import { exportFileName } from "./export-flow";
import { ExportArt } from "./export-preview";
import type { ExportFrame } from "./export-preview";

export type RailTone = "success" | "data" | "danger" | "warning" | "info";
type Fact = [name: string, content: ReactNode, emphasis?: boolean];

function clockLabel(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function receiptTime(timestamp: string, now = new Date()) {
  const date = new Date(timestamp);
  const clock = clockLabel(timestamp);
  if (date.toDateString() === now.toDateString()) {
    return `today ${clock}`;
  }
  const day = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
  return `${day} · ${clock}`;
}

function ExportFacts({
  facts,
  className,
}: {
  facts: Fact[];
  className?: string;
}) {
  return (
    <dl className={`export-facts ${className ?? ""}`}>
      {facts.map(([name, content, emphasis]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd data-emphasis={emphasis === true ? "true" : undefined}>
            {content ?? "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SavePath({
  path,
  fallback,
}: {
  path?: string;
  fallback?: string;
}) {
  return (
    <div
      className="export-save-path"
      title={path === undefined ? undefined : plainPath(path)}
    >
      <strong>{path === undefined ? fallback : fileName(path)}</strong>
      <span>
        {path === undefined
          ? "Choose a destination"
          : formatPath(folderName(path), 64)}
      </span>
    </div>
  );
}

export function PathStatus({
  tone,
  children,
}: {
  tone?: RailTone;
  children: ReactNode;
}) {
  return (
    <output className="export-path-status" data-tone={tone}>
      <i aria-hidden="true" />
      {children}
    </output>
  );
}

function InfoGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 11v8" />
      <path d="M12 5h.01" />
    </svg>
  );
}

function RailNote({
  tone,
  title,
  children,
  role,
}: {
  tone: "info" | "danger";
  title: string;
  children: ReactNode;
  role?: "alert";
}) {
  return (
    <Card className="export-note" data-tone={tone} role={role}>
      <CardContent>
        <span className="export-note-icon">
          {tone === "danger" ? <BanIcon aria-hidden="true" /> : <InfoGlyph />}
        </span>
        <div>
          <strong>{title}</strong>
          <p>{children}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export interface HistoryDraft {
  description: string;
  time: string;
}

export function ExportHistoryList({
  history,
  path,
  selectedId,
  revisions,
  onSelect,
  draft,
  currentTone = "success",
}: {
  history: ExportHistoryEntry[];
  path: string;
  selectedId?: string;
  revisions: RevisionEntry[];
  onSelect: (id: string) => void;
  draft?: HistoryDraft;
  currentTone?: RailTone;
}) {
  const [copyStatus, setCopyStatus] = useState<{
    path: string;
    message: string;
  }>();
  const [same, other] = [
    history.filter(({ receipt }) => receipt.path === path),
    history.filter(({ receipt }) => receipt.path !== path),
  ];
  const renderEntry = ({
    receipt,
    replacedByExportId,
    orderUnknown,
  }: ExportHistoryEntry) => {
    const id = shortId("E", receipt.exportId);
    const description = `${revisionLabel(revisions, receipt.revision.revisionId)} · ${sizeLabel(receipt.actualSize).replace(/ px$/u, "")}`;
    const current = !orderUnknown && replacedByExportId === null;
    let status = current ? receiptTime(receipt.exportedAt) : "Previous";
    if (orderUnknown) {
      status = "Order unknown";
    }
    return (
      <Button
        className="export-history-entry"
        key={receipt.exportId}
        variant="ghost"
        size="sm"
        aria-current={receipt.exportId === selectedId ? "true" : undefined}
        onClick={() => {
          onSelect(receipt.exportId);
        }}
        title={plainPath(receipt.path)}
      >
        <span className="sr-only">View receipt </span>
        <i data-tone={current ? currentTone : undefined} aria-hidden="true" />
        <strong>{id}</strong>
        <span>{description}</span>
        <small>{status}</small>
      </Button>
    );
  };
  async function copyPath() {
    try {
      await navigator.clipboard.writeText(plainPath(path));
      setCopyStatus({ path, message: "Path copied" });
    } catch {
      setCopyStatus({ path, message: "Path could not be copied" });
    }
  }
  return (
    <section className="export-history">
      <header>
        <h2>Writes to this path</h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void copyPath();
          }}
        >
          Copy path
        </Button>
      </header>
      {copyStatus?.path === path && <output>{copyStatus.message}</output>}
      {draft !== undefined && (
        <p className="export-history-draft">
          <i aria-hidden="true" />
          <strong>—</strong>
          <span>{draft.description}</span>
          <small>{draft.time}</small>
        </p>
      )}
      {same.map(renderEntry)}
      {other.length > 0 && (
        <details>
          <summary>Other destinations ({other.length})</summary>
          {other.map(renderEntry)}
        </details>
      )}
      <p>
        Only writes made from GameArtCraft are listed. The folder is not
        watched.
      </p>
    </section>
  );
}

function RevisionSelect({
  assetId,
  value,
  revisions,
  disabled,
  onRevision,
}: {
  assetId: string;
  value: string;
  revisions: RevisionEntry[];
  disabled: boolean;
  onRevision: (id: string) => void;
}) {
  const label = (item: RevisionEntry) => (
    <>
      <b>
        {shortId("A", assetId)}/
        {revisionLabel(revisions, item.approvedRevision.revisionId)}
      </b>
      {item.activeRevision === true && <span>active</span>}
    </>
  );
  const selected = revisions.find(
    ({ approvedRevision }) => approvedRevision.revisionId === value
  );
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(id) => {
        if (typeof id === "string") {
          onRevision(id);
        }
      }}
    >
      <SelectTrigger
        className="export-revision-select"
        aria-label="Approved Revision"
      >
        {selected ? (
          label(selected)
        ) : (
          <b>
            {shortId("A", assetId)}/{revisionLabel(revisions, value)}
          </b>
        )}
      </SelectTrigger>
      <SelectContent className="export-revision-options" align="start">
        {revisions.map((item) => (
          <SelectItem
            key={item.approvedRevision.revisionId}
            value={item.approvedRevision.revisionId}
          >
            {label(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function formatLabel(frame: ExportFrame) {
  if (frame.facts === undefined) {
    return "PNG · RGBA";
  }
  return `PNG · RGBA ${frame.facts.reducedPrecision === true ? 16 : 8}-bit`;
}

function lockLabel(preparation: PreparedPng, revision: string) {
  if (preparation.palette) {
    return `${preparation.palette.name} · applied in ${revision}`;
  }
  return preparation.hd ? "Off · HD artwork" : "Off";
}

function ExportDiagnostic({
  revisionId,
  error,
}: {
  revisionId: string;
  error: string;
}) {
  const [message, setMessage] = useState<string>();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Revision ${revisionId} · ${error}`);
      setMessage("Diagnostic copied.");
    } catch {
      setMessage("Could not copy diagnostic.");
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <code title={revisionId}>{shortId("R", revisionId)}</code>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          void copy();
        }}
      >
        Copy diagnostic
      </Button>
      {message !== undefined && <output>{message}</output>}
    </div>
  );
}

function ReceiptPreview({
  entry,
  revision,
  writing,
  error,
  verificationFailed,
}: {
  entry: RevisionEntry;
  revision: string;
  writing: boolean;
  error?: string;
  verificationFailed: boolean;
}) {
  const { approvedRevision } = entry;
  if (error !== undefined) {
    return (
      <section className="export-receipt-placeholder" data-failed="true">
        <header>
          <h2>No receipt</h2>
          <small>
            {verificationFailed ? "Validation failed" : "Export failed"}
          </small>
        </header>
        <RailNote
          tone="danger"
          role="alert"
          title={
            verificationFailed ? "PNG validation failed" : "PNG export failed"
          }
        >
          {verificationFailed
            ? `No Export receipt was issued. ${revision} is unchanged. ${error}`
            : `${error} No Export receipt was issued.`}
        </RailNote>
        <ExportDiagnostic
          key={`${approvedRevision.revisionId}/${error}`}
          revisionId={approvedRevision.revisionId}
          error={error}
        />
      </section>
    );
  }
  return (
    <section className="export-receipt-placeholder">
      <header>
        <h2>Receipt</h2>
        <small>
          {writing ? "Awaiting written file" : "filled from the written file"}
        </small>
      </header>
      <ExportFacts
        facts={[
          [
            "Export",
            <span key="export" className="export-receipt-pending">
              <span className="export-receipt-bar" data-size="id" />
              <small>next ID</small>
            </span>,
          ],
          ["From", revisionTrail(approvedRevision, revision), true],
          [
            "Read back",
            <span key="size" className="export-receipt-pending">
              <span className="export-receipt-bar" data-size="width" />
              <small>×</small>
              <span className="export-receipt-bar" data-size="height" />
            </span>,
          ],
          [
            "SHA-256",
            <span key="hash" className="export-receipt-bar" data-size="hash" />,
          ],
        ]}
      />
    </section>
  );
}

/** The destination, kept in the footer beside the action that writes it. */
export function SaveAs({
  entry,
  destination,
  pathStatus,
  pathTone,
  busy,
  onChoose,
}: {
  entry: RevisionEntry;
  destination?: string;
  pathStatus: string;
  pathTone?: RailTone;
  busy: boolean;
  onChoose: () => void;
}) {
  return (
    <section className="export-save" aria-label="Save as">
      <h2>Save as</h2>
      <div>
        <SavePath
          path={destination}
          fallback={exportFileName(
            entry.assetName,
            entry.approvedRevision.revisionId
          )}
        />
        <Button variant="secondary" disabled={busy} onClick={onChoose}>
          Choose…
        </Button>
      </div>
      <PathStatus tone={pathTone}>{pathStatus}</PathStatus>
    </section>
  );
}

export function PrepareRail({
  children,
  entry,
  name,
  frame,
  preparation,
  revision,
  revisions,
  onRevision,
  writing,
  error,
  verificationFailed,
  busy,
  onRetry,
}: {
  children: ReactNode;
  entry: RevisionEntry;
  name: string;
  frame: ExportFrame;
  preparation?: PreparedPng;
  revision: string;
  revisions: RevisionEntry[];
  onRevision: (id: string) => void;
  writing: boolean;
  error?: string;
  verificationFailed: boolean;
  busy: boolean;
  onRetry?: () => void;
}) {
  const { approvedRevision } = entry;
  const showReceiptFirst = writing || error !== undefined || verificationFailed;
  const receipt = (
    <ReceiptPreview
      entry={entry}
      revision={revision}
      writing={writing}
      error={error}
      verificationFailed={verificationFailed}
    />
  );
  return (
    <>
      <section className="export-prepare-identity">
        <div className="export-identity">
          <div>
            <ExportArt frame={frame} />
          </div>
          <div>
            <Badge variant="success">
              <CheckIcon />
              Approved
            </Badge>
            <h2 title={name}>{name}</h2>
            <RevisionSelect
              assetId={approvedRevision.assetId}
              value={approvedRevision.revisionId}
              revisions={revisions}
              disabled={busy}
              onRevision={onRevision}
            />
          </div>
        </div>
        <ExportFacts
          facts={[
            [
              "Source",
              <>
                {shortId("SRC", approvedRevision.sourceId)}
                <span className="export-source-size">
                  {preparation === undefined
                    ? "—"
                    : sizeLabel(preparation.sourceSize)}
                </span>
              </>,
            ],
            [
              "Target",
              preparation?.targetSize &&
                `${sizeLabel(preparation.targetSize)} · ${revision}`,
            ],
            [
              "Actual",
              `${sizeLabel(frame.size)}${typeof preparation?.blockFactor === "number" ? ` · ${frame.size.width / preparation.blockFactor} px grid ×${preparation.blockFactor}` : ""}`,
              true,
            ],
            ["Lock", preparation && lockLabel(preparation, revision)],
            ["Format", formatLabel(frame)],
          ]}
        />
        <p>
          Only approved Revisions export. Need a change? Edit locally first;
          Export writes {revision} exactly as shown.
        </p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry Revision preview
          </Button>
        )}
      </section>
      {showReceiptFirst && receipt}
      {children}
      {!showReceiptFirst && receipt}
    </>
  );
}

export function ComparisonRail({
  previous,
  orderUnknown,
  revision,
  previousRevision,
  active,
  replacing,
  destinationExists,
  history,
}: {
  previous: WrittenPng;
  orderUnknown: boolean;
  revision: string;
  previousRevision: string;
  active: boolean;
  replacing: boolean;
  destinationExists: boolean;
  history: ReactNode;
}) {
  const id = shortId("E", previous.exportId);
  let title = `${id} · ${orderUnknown ? "recorded" : "previous"} delivery`;
  const writeLabel = orderUnknown ? "Recorded as" : "Last written as";
  let status = `${writeLabel} ${id} (${previousRevision}) · ${sizeLabel(previous.actualSize)}`;
  let tone: RailTone = "info";
  if (replacing) {
    title = destinationExists
      ? `Replace ${fileName(previous.path)}?`
      : `Write ${fileName(previous.path)}?`;
    status = destinationExists
      ? "Existing file · replacement selected"
      : "The previous path currently has no PNG.";
    tone = "warning";
  }
  return (
    <>
      <section className="export-comparison-context">
        <h2>{title}</h2>
        <SavePath path={previous.path} />
        <PathStatus tone={tone}>{status}</PathStatus>
        <RailNote
          tone="info"
          title={
            replacing
              ? `${revision} did not update the PNG`
              : `${revision} is ${active ? "now active" : "selected"}`
          }
        >
          {replacing
            ? `${id} is the last known write. Only an explicit replacement updates this path.`
            : `${id} remains bound to ${previousRevision}. Approval does not write a PNG.`}
        </RailNote>
      </section>
      {history}
    </>
  );
}

function contextCopy({
  receipt,
  frame,
  revision,
  reopened,
  matchesBytes,
  replacementId,
}: {
  receipt: WrittenPng;
  frame: ExportFrame;
  revision: string;
  reopened: boolean;
  matchesBytes: boolean;
  replacementId: string | null;
}) {
  const id = shortId("E", receipt.exportId);
  if (reopened) {
    if (!matchesBytes) {
      return [
        "Current file decoded",
        "The file has changed since export. The receipt describes the earlier write.",
      ];
    }
    return [
      "Current file decoded",
      replacementId === null
        ? `Current bytes match ${id}’s recorded hash. Actual size comes from the newly decoded file.`
        : "Current bytes match this recorded hash. This receipt remains historical.",
    ];
  }
  if (replacementId !== null) {
    const replacement = shortId("E", replacementId);
    return [
      `Replaced by ${replacement}`,
      `This receipt remains bound to ${revision}. Open PNG reads the current bytes at the same path.`,
    ];
  }
  const clock = clockLabel(receipt.exportedAt);
  return [
    "A record of this write",
    frame.hd
      ? `Checks describe this write at ${clock}. Open PNG decodes the current bytes, not the receipt.`
      : `Checks describe ${fileName(receipt.path)} at ${clock}. Open PNG decodes the file as it is on disk now.`,
  ];
}

export function ReceiptRail({
  entry,
  frame,
  history,
  revision,
  reopened,
  matchesBytes,
  replacementId,
}: {
  entry: ExportHistoryEntry;
  frame: ExportFrame;
  history: ReactNode;
  revision: string;
  reopened: boolean;
  matchesBytes: boolean;
  replacementId: string | null;
}) {
  const { receipt } = entry;
  const id = shortId("E", receipt.exportId);
  const historical = replacementId !== null;
  const [contextHeading, context] = contextCopy({
    receipt,
    frame,
    revision,
    reopened,
    matchesBytes,
    replacementId,
  });
  return (
    <>
      <section className="export-receipt">
        <header className="export-receipt-heading">
          <h2>{historical ? `${id} · historical` : `${id} delivered`}</h2>
          <time
            dateTime={receipt.exportedAt}
            title={new Date(receipt.exportedAt).toLocaleString()}
          >
            {receiptTime(receipt.exportedAt)}
          </time>
        </header>
        <div className="export-identity">
          <div>
            <ExportArt frame={frame} />
          </div>
          <div>
            <Badge variant="success">
              <CheckIcon />
              {historical ? "Verified at write" : "Written and verified"}
            </Badge>
            <strong>{fileName(receipt.path)}</strong>
            <small title={plainPath(receipt.path)}>
              {formatPath(folderName(receipt.path), 64)}
            </small>
          </div>
        </div>
        <ExportFacts
          facts={[
            ["Export", id, true],
            ["From", revisionTrail(receipt.revision, revision)],
            ...(receipt.resPath === undefined
              ? []
              : [["Godot", receipt.resPath, true] satisfies Fact]),
            ["Source size", sizeLabel(receipt.sourceSize)],
            [
              "Target size",
              receipt.targetSize && sizeLabel(receipt.targetSize),
            ],
            ["Read back", `${sizeLabel(receipt.actualSize)} · RGBA`, true],
            [
              "SHA-256",
              <span key="sha" title={receipt.revision.sha256}>
                {receipt.revision.sha256.slice(0, 6)} …{" "}
                {receipt.revision.sha256.slice(-6)}
              </span>,
            ],
          ]}
        />
      </section>
      <section className="export-receipt-context">
        <h2>{contextHeading}</h2>
        <p>{context}</p>
      </section>
      {history}
    </>
  );
}
