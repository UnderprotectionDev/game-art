import type {
  ExportHistoryIssue,
  PngExportError,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import { fileManager } from "../../../file-manager";
import { acceptsShortcuts, editorShortcuts } from "../../../shortcuts";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import { assetDisplayName } from "../../library/ui/asset-name";
import {
  assetRevisions,
  fileName,
  revisionLabel,
  timeLabel,
} from "./export-data";
import type { ExportIntent } from "./export-data";
import { ExportEvidence } from "./export-evidence";
import { useExportFlow } from "./export-flow";
import type { ExportFlow, WorkspaceProps } from "./export-flow";
import { ComparisonLedger, ExportLedger } from "./export-ledger";
import { useExportMedia } from "./export-media";
import type { ExportMedia } from "./export-media";
import { ExportPreview } from "./export-preview";
import {
  ComparisonRail,
  ExportHistoryList,
  formatLabel,
  PrepareRail,
  SaveAs,
  ReceiptRail,
} from "./export-rail";
import type { RailTone } from "./export-rail";
import { GodotDeliverySection } from "./godot-delivery";

interface SurfaceProps {
  props: WorkspaceProps;
  revisions: RevisionEntry[];
  flow: ExportFlow;
  media: ExportMedia;
}
type BenchProps = Omit<SurfaceProps, "props">;

function Phases({
  writing,
  receipt,
  verificationFailed,
  writeFailed,
}: Pick<
  ExportFlow,
  "writing" | "receipt" | "verificationFailed" | "writeFailed"
>) {
  const status = ["current", "waiting", "waiting"];
  if (writing) {
    status.splice(0, 2, "done", "writing");
  } else if (receipt) {
    status.fill("done");
  } else if (verificationFailed) {
    status.splice(0, 3, "done", "done", "failed");
  } else if (writeFailed) {
    status.splice(0, 2, "done", "failed");
  }
  return (
    <ol className="export-phases" aria-label="Export progress">
      {["Prepare", "Write", "Verify"].map((step, index) => {
        const state = status[index];
        let number: ReactNode = index + 1;
        if (state === "done") {
          number = <CheckIcon />;
        } else if (state === "failed") {
          number = "!";
        }
        return (
          <li
            key={step}
            data-state={state}
            aria-current={
              state === "current" || state === "writing" ? "step" : undefined
            }
          >
            <span aria-hidden="true">{number}</span>
            {step}
          </li>
        );
      })}
    </ol>
  );
}

/** Whether the rail was opened to deliver to Godot, not to save a PNG. */
function godotLeads({ intent }: WorkspaceProps, flow: ExportFlow) {
  return (
    intent.kind === "godot" &&
    !flow.writing &&
    flow.error === undefined &&
    flow.destination === undefined
  );
}

function headingText({ props, revisions, flow, media }: SurfaceProps) {
  const {
    receipt,
    replacementId,
    comparison,
    writing,
    error,
    verificationFailed,
    path,
  } = flow;
  const { frame, revision, idLabel } = media;
  const size = sizeLabel(frame.size);
  if (flow.file.opened && receipt) {
    return [
      "Reopened PNG",
      `${fileName(receipt.receipt.path)} · decoded now · actual ${size}`,
    ];
  }
  if (receipt && replacementId !== null) {
    return [
      "Historical receipt",
      `${idLabel ?? ""} · replaced by ${shortId("E", replacementId)} at the same path`,
    ];
  }
  if (receipt) {
    return [
      "Decoded from disk",
      `${fileName(receipt.receipt.path)} · read back ${timeLabel(receipt.receipt.exportedAt)}`,
    ];
  }
  if (comparison) {
    const previous = comparison.receipt;
    const id = shortId("E", previous.exportId);
    const previousRevision = revisionLabel(
      revisions,
      previous.revision.revisionId
    );
    if (flow.replacing) {
      return [
        "Replace PNG",
        `Previous delivery ${id} · ${previousRevision} · nothing written yet`,
      ];
    }
    return [
      comparison.orderUnknown ? "Recorded export" : "Previous export",
      `${revision} ${props.entry.activeRevision === true ? "active" : "selected"} · ${id} still belongs to ${previousRevision}`,
    ];
  }
  if (writing) {
    return ["Writing PNG", `Prepared ${revision} · writing to selected path`];
  }
  if (error !== undefined) {
    return [
      verificationFailed ? "Validation failed" : "Export failed",
      path === undefined
        ? `Prepared ${revision}`
        : `${fileName(path)}${verificationFailed ? " · PNG could not be verified" : ""}`,
    ];
  }
  return [
    godotLeads(props, flow) ? "Deliver to Godot" : "Export PNG",
    `Prepared ${revision} · actual ${size} · nothing written yet`,
  ];
}

function ExportHeading({ props, flow, media, revisions }: SurfaceProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [heading, summary] = headingText({ props, flow, media, revisions });
  useEffect(() => {
    if (heading !== undefined) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [heading]);
  return (
    <header className="export-heading">
      <div>
        <nav aria-label="Export breadcrumb">
          <Button
            variant="ghost"
            size="sm"
            disabled={flow.busy}
            onClick={props.onBack}
          >
            Library
          </Button>
          <span aria-hidden="true">›</span>
          <span
            className="export-crumb-name"
            title={assetDisplayName(props.entry)}
          >
            {assetDisplayName(props.entry)}
          </span>
          <span aria-hidden="true">›</span>
          <span>
            {shortId("A", props.entry.approvedRevision.assetId)}/
            {media.revision}
          </span>
          <span aria-hidden="true">›</span>
          {media.idLabel === undefined ? (
            <span>{flow.comparison ? "Re-export" : "Export"}</span>
          ) : (
            <>
              <span>Exports</span>
              <span aria-hidden="true">›</span>
              <span>{media.idLabel}</span>
            </>
          )}
        </nav>
        <div>
          <h1 ref={ref} tabIndex={-1}>
            {heading}
          </h1>
          <p aria-live="polite">{summary}</p>
        </div>
      </div>
      <Phases
        writing={flow.writing}
        receipt={flow.receipt}
        verificationFailed={flow.verificationFailed}
        writeFailed={flow.writeFailed}
      />
    </header>
  );
}

function Ledger({ revisions, flow, media }: BenchProps) {
  if (flow.comparison) {
    return (
      <ComparisonLedger
        previous={flow.comparison.receipt}
        preparation={media.preparation}
        previousPreparation={media.baseline.preparation}
        before={revisionLabel(
          revisions,
          flow.comparison.receipt.revision.revisionId
        )}
        after={media.revision}
        replacing={flow.replacing}
        active={revisions.some(
          (entry) =>
            entry.activeRevision === true &&
            revisionLabel(revisions, entry.approvedRevision.revisionId) ===
              media.revision
        )}
      />
    );
  }
  return (
    <ExportLedger
      preparation={media.recorded}
      receipt={flow.receipt?.receipt}
      facts={media.ledgerFacts}
      writing={flow.writing}
      verificationFailed={flow.verificationFailed}
      writeFailed={flow.writeFailed}
      receiptFailed={flow.writeErrorCode === "RECEIPT_UNCERTAIN"}
      historical={flow.replacementId !== null}
      reopened={flow.file.opened !== undefined}
      showRecordedLenses={flow.file.opened === undefined || media.matches}
      onLens={(lens) => {
        flow.setLens(lens);
      }}
    />
  );
}

function ReceiptIssues({ issues }: { issues?: ExportHistoryIssue[] }) {
  if (issues === undefined || issues.length === 0) {
    return null;
  }
  const unreadable = new Set<string>();
  const waiting = new Set<string>();
  for (const { file, reason } of issues) {
    (reason === "DESTINATION_UNCONFIRMED" ? waiting : unreadable).add(file);
  }
  return (
    <output
      className="export-feedback block wrap-anywhere"
      aria-label="Export receipt issues"
    >
      {unreadable.size > 0 && (
        <>
          <span className="block">
            Unreadable export records were left unchanged.
          </span>
          {[...unreadable].map((file) => (
            <code className="block" key={file}>
              {file}
            </code>
          ))}
        </>
      )}
      {waiting.size > 0 && (
        <>
          <span className="mt-2 block first:mt-0">
            Each pending export completes when its destination folder is
            accessible again and the written PNG can be verified.
          </span>
          {[...waiting].map((file) => (
            <code className="block" key={file}>
              {file}
            </code>
          ))}
        </>
      )}
    </output>
  );
}

function ExportBench({ props, flow, media, revisions }: SurfaceProps) {
  const { frame, baseline } = media;
  const reopened = flow.file.opened !== undefined;
  const comparing = flow.comparison !== undefined;
  const historical = flow.replacementId !== null;
  const previous = comparing ? baseline.frame : undefined;
  return (
    <div className="export-bench">
      <ExportHeading
        props={props}
        flow={flow}
        media={media}
        revisions={revisions}
      />
      <ReceiptIssues issues={flow.history.data?.issues} />
      {flow.history.isError && (
        <p className="export-feedback" role="alert">
          Could not load export receipts.{" "}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void flow.history.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      )}
      {media.problem && !reopened && (
        <p className="export-feedback" role="alert">
          The approved Revision preview or preparation is unavailable.
        </p>
      )}
      <div className="export-inspection">
        <ExportPreview
          key={`${frame.identity}-${media.idLabel ?? ""}-${comparing}-${reopened}-${frame.hd}`}
          frame={frame}
          previous={previous}
          reopened={reopened}
          historical={historical}
          lens={media.lens}
          onLens={(lens) => {
            flow.setLens(lens);
          }}
          blockFactor={media.blockFactor}
          palette={media.palette}
          footer={media.footer}
        />
        <ExportEvidence
          frame={frame}
          previous={previous}
          historicalReplacement={
            !reopened && historical ? baseline.frame : undefined
          }
          matches={media.matches}
          recorded={flow.receipt !== undefined}
          reopened={reopened}
          exportLabel={media.idLabel}
          revision={media.revision}
          preparation={media.preparation}
          onLens={(lens) => {
            flow.setLens(lens);
          }}
        />
      </div>
      <Ledger revisions={revisions} flow={flow} media={media} />
    </div>
  );
}

function pathStatus(flow: ExportFlow, format: string): [string, RailTone?] {
  if (flow.writing) {
    return [
      `Writing ${flow.path === undefined ? "PNG" : fileName(flow.path)} · please wait`,
      "data",
    ];
  }
  // A failure is reported once, in the rail's No receipt section.
  if (flow.destination) {
    return flow.destination.replacesExisting
      ? ["Existing file · replacement selected", "warning"]
      : [`New file · ${format}`, "success"];
  }
  return ["PNG · native Save dialog"];
}

function RevisionGodotDelivery({
  props,
  revisions,
  flow,
  media,
}: SurfaceProps) {
  return (
    <GodotDeliverySection
      orpc={props.orpc}
      input={{
        projectId: props.project.id,
        revisionId: props.entry.approvedRevision.revisionId,
      }}
      revision={media.revision}
      revisions={revisions}
      frame={media.frame}
      chooseGodotRoot={props.chooseGodotRoot}
      kit={props.kit}
      repeats={props.repeats}
      leads={godotLeads(props, flow)}
      disabled={flow.busy || !media.ready}
      onDelivered={(exportId) => {
        flow.navigate({ kind: "receipt", exportId });
      }}
    />
  );
}

function RailDetails({
  props,
  revisions,
  flow,
  media,
  onRevision,
}: SurfaceProps & { onRevision: (id: string) => void }) {
  const { receipt, comparison } = flow;
  const path = (receipt ?? comparison)?.receipt.path;
  const draft = comparison && {
    description: `${media.revision} · ${sizeLabel(props.entry.revisionResult)}`,
    time: flow.replacing ? "on replace" : "Not written",
  };
  let currentTone: RailTone = "success";
  if (comparison) {
    currentTone = flow.replacing ? "warning" : "info";
  }
  const history = path !== undefined && (
    <ExportHistoryList
      history={flow.receipts}
      path={path}
      selectedId={receipt?.receipt.exportId}
      revisions={revisions}
      draft={draft}
      currentTone={currentTone}
      onSelect={(id) => {
        flow.navigate({ kind: "receipt", exportId: id });
      }}
    />
  );
  if (receipt) {
    return (
      <ReceiptRail
        entry={receipt}
        frame={media.frame}
        history={history}
        revision={media.revision}
        reopened={flow.file.opened !== undefined}
        matchesBytes={flow.file.opened?.matchesWrittenPng === true}
        replacementId={flow.replacementId}
      />
    );
  }
  if (comparison) {
    return (
      <ComparisonRail
        previous={comparison.receipt}
        orderUnknown={comparison.orderUnknown}
        revision={media.revision}
        previousRevision={revisionLabel(
          revisions,
          comparison.receipt.revision.revisionId
        )}
        active={props.entry.activeRevision === true}
        replacing={flow.replacing}
        destinationExists={flow.destination?.replacesExisting === true}
        history={history}
      />
    );
  }
  return (
    <PrepareRail
      entry={props.entry}
      name={assetDisplayName(props.entry)}
      frame={media.frame}
      preparation={media.preparation}
      revision={media.revision}
      revisions={revisions}
      onRevision={onRevision}
      writing={flow.writing}
      error={flow.error}
      verificationFailed={flow.verificationFailed}
      busy={flow.busy}
      onRetry={media.problem ? media.retry : undefined}
    >
      {!godotLeads(props, flow) && (
        <RevisionGodotDelivery
          props={props}
          flow={flow}
          media={media}
          revisions={revisions}
        />
      )}
    </PrepareRail>
  );
}

function ReceiptActions({
  props,
  flow,
  media,
}: Omit<SurfaceProps, "revisions">) {
  const { file, replacementId, surface } = flow;
  let primary = replacementId === null ? "Open PNG at 1:1" : "Open current PNG";
  if (file.opened) {
    primary =
      surface.kind === "history" &&
      flow.receipt?.orderUnknown !== true &&
      flow.receipt?.receipt.revision.revisionId !==
        props.entry.approvedRevision.revisionId
        ? "Back to previous export"
        : "Back to receipt";
  } else if (file.reading) {
    primary = "Reading exported PNG…";
  }
  const preserved =
    replacementId !== null && !file.opened ? media.entry : undefined;
  // A finished delivery ends here, so the way back leads.
  const finished =
    surface.kind === "receipt" && replacementId === null && !file.opened;
  return (
    <>
      {finished && <Button onClick={props.onBack}>Back to asset</Button>}
      <Button
        variant={finished ? "secondary" : "default"}
        disabled={file.reading}
        onClick={file.opened ? flow.returnToReceipt : flow.openFile}
      >
        {primary}
      </Button>
      {preserved ? (
        <Button
          variant="secondary"
          onClick={() => {
            props.onViewRevision(preserved);
          }}
        >
          View preserved {media.revision}
        </Button>
      ) : (
        <Button
          variant="secondary"
          disabled={file.revealing}
          onClick={() => {
            file.reveal();
          }}
        >
          Show in {fileManager}
        </Button>
      )}
    </>
  );
}

function ComparisonActions({
  props,
  flow,
  media,
}: Omit<SurfaceProps, "revisions">) {
  const { comparison, destination } = flow;
  if (!comparison) {
    return null;
  }
  const previous = comparison.receipt;
  if (flow.replacing && destination) {
    return (
      <>
        <Button
          disabled={flow.busy || !media.ready}
          onClick={() => {
            flow.save();
          }}
        >
          {destination.replacesExisting ? "Replace" : "Write"}{" "}
          {fileName(destination.path)}
        </Button>
        <Button
          variant="secondary"
          disabled={flow.busy}
          onClick={() => {
            flow.selectPath({ action: "choose" });
          }}
        >
          Save as new file…
        </Button>
        <Button
          variant="secondary"
          disabled={flow.busy}
          onClick={() => {
            flow.navigate({ kind: "history" });
          }}
        >
          Cancel
        </Button>
        <p title={plainPath(destination.path)}>
          {destination.replacesExisting ? "Replaces" : "Writes"}{" "}
          {formatPath(destination.path, 64)}. Cancel leaves{" "}
          {fileName(destination.path)} untouched.
        </p>
      </>
    );
  }
  const reexport = () => {
    if (!comparison.orderUnknown && comparison.replacedByExportId === null) {
      flow.selectPath({
        action: "previous",
        previousExportId: previous.exportId,
      });
    } else {
      flow.navigate({ kind: "prepare" });
    }
  };
  return (
    <>
      <Button disabled={flow.busy || !media.ready} onClick={reexport}>
        Re-export {media.revision}…
      </Button>
      <Button
        variant="secondary"
        disabled={flow.file.reading || flow.busy}
        onClick={() => {
          flow.openFile();
        }}
      >
        Open current PNG
      </Button>
      <Button variant="secondary" disabled={flow.busy} onClick={props.onBack}>
        Back to asset
      </Button>
      <p>Choose a destination and confirm before replacing an existing file.</p>
    </>
  );
}

const retryNotes: Record<PngExportError, string> = {
  PROJECT_REQUIRED: "Open the project before retrying.",
  DESTINATION_REQUIRED: "Choose a save location before retrying.",
  INVALID_DESTINATION: "Choose a different file when the Save dialog reopens.",
  INVALID_DESTINATION_EXTENSION:
    "Use a filename ending in .png when the Save dialog reopens.",
  DESTINATION_FOLDER_MISSING:
    "Choose an existing folder when the Save dialog reopens.",
  DESTINATION_INSIDE_PROJECT:
    "Choose a location outside the project folder when the Save dialog reopens.",
  DESTINATION_PERMISSION_DENIED:
    "Choose a writable folder when the Save dialog reopens.",
  DESTINATION_CHANGED: "Choose the file again to confirm the replacement.",
  INVALID_REVISION_PNG:
    "Select another Revision or edit the asset and approve a new Revision.",
  REVISION_UNAVAILABLE: "Return to the asset and select an available Revision.",
  WRITE_FAILED:
    "Retry opens the Save dialog so you can choose another location.",
  UNSUPPORTED_DESTINATION:
    "Choose a folder on a different volume when the Save dialog reopens.",
  VALIDATION_FAILED:
    "Choose a save location to write and verify the PNG again.",
  RECEIPT_UNAVAILABLE:
    "Check the project's png-exports folder before retrying.",
  RECEIPT_PERMISSION_DENIED:
    "Check the project's write access before retrying.",
  RECEIPT_UNCERTAIN:
    "Check the destination and export receipts before retrying.",
};

function PrepareActions({
  props,
  flow,
  media,
}: Omit<SurfaceProps, "revisions">) {
  const invalidRevision = flow.writeErrorCode === "INVALID_REVISION_PNG";
  const disabled =
    invalidRevision || flow.busy || !media.ready || flow.history.isPending;
  const saveButton = useRef<HTMLButtonElement>(null);
  const shortcut = useShortcutHint("mod+enter");
  useShortcut(disabled ? null : "mod+enter", flow.save, {
    description: "Export PNG",
    when: () => saveButton.current?.closest("[inert], [hidden]") === null,
  });
  const label =
    invalidRevision || flow.error === undefined ? "Export PNG" : "Retry export";
  let note =
    "Writes one file, then decodes it from disk and fills the verification ledger.";
  if (flow.writing) {
    note =
      "Writing the PNG. Validation will begin once the file is written. Keep the project open.";
  } else if (flow.retryPath !== undefined) {
    note = `Retry writes ${fileName(flow.retryPath)} again and verifies the newly written bytes.`;
  } else if (flow.error !== undefined) {
    note =
      flow.writeErrorCode === undefined
        ? "Retry opens the Save dialog again."
        : retryNotes[flow.writeErrorCode];
  }
  const [status, tone] = pathStatus(flow, formatLabel(media.frame));
  return (
    <>
      <SaveAs
        entry={props.entry}
        destination={flow.path}
        pathStatus={status}
        pathTone={tone}
        busy={flow.busy || invalidRevision}
        onChoose={() => {
          flow.selectPath({ action: "choose" });
        }}
      />
      <p>{note}</p>
      <Button
        ref={saveButton}
        aria-keyshortcuts={shortcut.ariaKeyshortcuts}
        aria-busy={flow.writing}
        disabled={disabled}
        onClick={() => {
          flow.save();
        }}
      >
        {flow.writing ? (
          <>
            <Spinner />
            Writing PNG…
          </>
        ) : (
          label
        )}
      </Button>
      <Button variant="secondary" disabled={flow.busy} onClick={props.onBack}>
        Cancel
      </Button>
    </>
  );
}

function GodotActions(surface: SurfaceProps) {
  const { props, flow, media } = surface;
  return (
    <>
      <RevisionGodotDelivery {...surface} />
      <Button
        variant="secondary"
        disabled={flow.busy || !media.ready || flow.history.isPending}
        onClick={() => {
          flow.save();
        }}
      >
        Export PNG…
      </Button>
      <Button variant="secondary" disabled={flow.busy} onClick={props.onBack}>
        Cancel
      </Button>
    </>
  );
}

function ExportActions(surface: SurfaceProps) {
  const { props, flow, media } = surface;
  let actions = godotLeads(props, flow) ? (
    <GodotActions {...surface} />
  ) : (
    <PrepareActions props={props} flow={flow} media={media} />
  );
  if (flow.receipt) {
    actions = <ReceiptActions props={props} flow={flow} media={media} />;
  } else if (flow.comparison) {
    actions = <ComparisonActions props={props} flow={flow} media={media} />;
  }
  return (
    <div className="export-actions">
      {flow.file.reopenError !== undefined && (
        <p role="alert">{flow.file.reopenError}</p>
      )}
      {flow.file.revealFailed && (
        <p role="alert">Could not show the PNG at this path.</p>
      )}
      {flow.comparison !== undefined &&
        !flow.receipt &&
        flow.error !== undefined && <p role="alert">{flow.error}</p>}
      {actions}
    </div>
  );
}

function SelectedExport({
  revisions,
  onRevision,
  ...props
}: WorkspaceProps & {
  revisions: RevisionEntry[];
  onRevision: (id: string) => void;
}) {
  const flow = useExportFlow(
    props,
    revisionLabel(revisions, props.entry.approvedRevision.revisionId)
  );
  const media = useExportMedia(props, revisions, flow);
  const justWritten =
    flow.written !== undefined &&
    flow.written.exportId === flow.receipt?.receipt.exportId &&
    flow.replacementId === null &&
    flow.file.opened === undefined &&
    flow.file.reopenError === undefined;
  const surface = useRef<HTMLElement>(null);
  useHotkey(editorShortcuts.back, props.onBack, {
    enabled: () => !flow.busy && acceptsShortcuts(surface.current),
    ignoreInputs: true,
  });
  return (
    <section
      ref={surface}
      className="export-workspace"
      aria-label="PNG export"
      data-just-written={justWritten || undefined}
    >
      <ExportBench
        props={props}
        flow={flow}
        media={media}
        revisions={revisions}
      />
      <aside className="export-rail" aria-label="PNG delivery">
        <div className="export-rail-details">
          <RailDetails
            props={props}
            flow={flow}
            media={media}
            revisions={revisions}
            onRevision={onRevision}
          />
        </div>
        <ExportActions
          props={props}
          flow={flow}
          media={media}
          revisions={revisions}
        />
      </aside>
    </section>
  );
}

export function ExportWorkspace({
  orpc,
  project,
  entry,
  ...props
}: WorkspaceProps) {
  const revisions = assetRevisions(
    project.generationRecords,
    entry.approvedRevision.assetId
  );
  const [shown, setShown] = useState<{
    revisionId: string;
    intent: ExportIntent;
  }>({ revisionId: entry.approvedRevision.revisionId, intent: props.intent });
  const selected =
    revisions.find(
      ({ approvedRevision }) => approvedRevision.revisionId === shown.revisionId
    ) ?? entry;
  return (
    <SelectedExport
      key={selected.approvedRevision.revisionId}
      orpc={orpc}
      project={project}
      entry={selected}
      revisions={revisions}
      {...props}
      intent={shown.intent}
      onRevision={(revisionId) => {
        setShown(({ intent }) => ({
          revisionId,
          intent: intent.kind === "godot" ? intent : { kind: "prepare" },
        }));
      }}
    />
  );
}
