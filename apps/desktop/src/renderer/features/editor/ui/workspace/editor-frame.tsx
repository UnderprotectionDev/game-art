import type { Candidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@gameartcraft/ui/components/tooltip";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import {
  Toggle as DockToggle,
  ToggleGroup as DockGroup,
} from "@ui-sdk/react/toggle";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar";
import { useCallback, useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

import { useDockVariant } from "#ux-audit";

import {
  ApprovalOnCanvas,
  ApprovalPlacement,
} from "../../../candidates/ui/approval-placement";
import {
  fitScale,
  selectTool,
  stepZoom,
  zoomLabel,
} from "../../store/editor-store";
import type {
  CompareMode,
  EditorStep,
  EditorTool,
  StageZoom,
} from "../../store/editor-store";
import { useChecks } from "./checks";
import {
  useEditorSaving,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { ActionButton, Notice } from "./inspector-kit";
import type { Tone } from "./inspector-kit";
import { StageCanvas } from "./stage-canvas";
import type { StageImage } from "./stage-canvas";
import {
  ArrowIcon,
  BackIcon,
  LockIcon,
  RedoIcon,
  ToolIcon,
  UndoIcon,
} from "./tool-icons";

export interface StageStatus {
  tone: Tone;
  title: string;
  detail: string;
  undo?: { label: string; disabled: boolean; onClick: () => void };
  redo?: { label: string; disabled: boolean; onClick: () => void };
}

interface StageMessage {
  role: "Before" | "After";
  caption: readonly string[];
  message: string;
  alert?: boolean;
}

export type StagePane = StageImage | StageMessage;

interface DraftChip {
  title: string;
  detail: string;
}

export interface TrueSizeImage {
  label: string;
  src: string;
  width: number;
  height: number;
  smooth?: boolean;
  /** Names the result wells when they sit beside `previous`. */
  resultLabel?: string;
  previous?: Omit<TrueSizeImage, "previous">;
}

export interface EditorFrameProps {
  tool: EditorTool;
  status: StageStatus;
  before?: StagePane;
  after: StagePane;
  inspector: ReactNode;
  /** Short state of the active tool under its dock label, e.g. "32×32". */
  dockHint?: string;
  draft?: DraftChip;
  /** Replaces the Approve action while an unsaved draft is open. */
  actions?: ReactNode;
  trueSize?: TrueSizeImage;
  unapplied?: boolean;
  notice?: ReactNode;
}

function isImage(pane: StagePane | undefined): pane is StageImage {
  return pane !== undefined && "src" in pane;
}

function ResultThumb({ result }: { result: Candidate }) {
  const png = useResultImage(result);
  return png.isSuccess ? (
    <img className="editor-chip-thumb" src={png.data} alt="" />
  ) : (
    <span className="editor-chip-thumb" />
  );
}

function SourceChip() {
  const { input } = useEditorEnv();
  const { png: source, sourceSize: size } = useSourceImage(input);
  return (
    <span className="editor-chip" data-kind="source">
      {source.isSuccess ? (
        <img className="editor-chip-thumb" src={source.data} alt="" />
      ) : (
        <span className="editor-chip-thumb" />
      )}
      <span>
        <b>{shortId("SRC", input.sourceId)}</b>
        <small>{size ? dims(size) : "Source"}</small>
      </span>
    </span>
  );
}

function inputDetail(kind: string, readOnly: boolean, size: string) {
  if (kind !== "revision") {
    return `input · ${size}`;
  }
  return readOnly ? `actual · ${size}` : "input · read-only";
}

function stepsTitle(resultId: string, count: number) {
  return `${shortId("C", resultId)} · ${count} ${count === 1 ? "step" : "steps"}`;
}

/** A disabled approval trigger that stays focusable and says why it is blocked. */
export function BlockedApprove({
  label,
  reason,
  size = "compact",
}: {
  label: string;
  reason: string;
  size?: "compact" | "default";
}) {
  const id = useId();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size={size}
            disabled
            focusableWhenDisabled
            aria-describedby={id}
          />
        }
      >
        {label}
        <span id={id} hidden>
          {reason}
        </span>
      </TooltipTrigger>
      <TooltipContent className="editor-tooltip">{reason}</TooltipContent>
    </Tooltip>
  );
}

function IdentityApproval({
  png,
  result,
  last,
  readOnly,
  actions,
}: {
  png: ReturnType<typeof useResultImage>;
  result: Candidate;
  last: EditorStep | undefined;
  readOnly: boolean;
  actions?: ReactNode;
}): ReactNode {
  const { identity, store, renderApproval, hd, target, correctionUnavailable } =
    useEditorEnv();
  const saving = useEditorSaving();
  if (saving) {
    return (
      <BlockedApprove
        label={`Keep ${shortId("C", result.resultId)}`}
        reason="Wait for the current save to finish."
      />
    );
  }
  if (actions !== undefined && actions !== null) {
    return actions;
  }
  if (readOnly) {
    if (correctionUnavailable?.kind === "replaced") {
      const { active } = correctionUnavailable;
      return (
        <BlockedApprove
          label="Edit locally"
          reason={`${active} is the active Revision. Open ${active} to edit.`}
        />
      );
    }
    return (
      <Button
        size="compact"
        onClick={() => {
          store.setState((state) => ({ ...state, readOnly: false }));
        }}
      >
        Edit locally
      </Button>
    );
  }
  if (last === undefined && identity.kind === "revision") {
    return (
      <BlockedApprove
        label="Keep"
        reason="Save a local edit as a Candidate before approval."
      />
    );
  }
  if (
    hd &&
    target !== undefined &&
    (result.width !== target.width || result.height !== target.height)
  ) {
    return (
      <BlockedApprove
        label={`Keep ${shortId("C", result.resultId)}`}
        reason="Prepare the selected HD Target Size before approval."
      />
    );
  }
  if (png.isSuccess) {
    return (
      <>
        {renderApproval(
          result,
          png.data,
          last?.tool === "variant" ? "variant" : "edit"
        )}
      </>
    );
  }
  return (
    <Button size="compact" disabled>
      Keep {shortId("C", result.resultId)}
    </Button>
  );
}

function CorrectionNotice() {
  const { store, correctionUnavailable } = useEditorEnv();
  const readOnly = useSelector(store, (state) => state.readOnly);
  if (correctionUnavailable === undefined) {
    return null;
  }
  const { revision } = correctionUnavailable;
  if (correctionUnavailable.kind === "replaced") {
    const { active, onOpenActive } = correctionUnavailable;
    return (
      <output>
        <Notice
          tone="warning"
          title={`${active} replaced ${revision}`}
          action={
            <ActionButton variant="secondary" onClick={onOpenActive}>
              Open {active}
            </ActionButton>
          }
        >
          Edits here can’t become a new Revision. Keep saves them as a separate
          Asset. Color variants still work.
        </Notice>
      </output>
    );
  }
  if (readOnly) {
    return null;
  }
  const { retrying, onRetry: handleRetry } = correctionUnavailable;
  return (
    <Notice
      tone="danger"
      role="alert"
      title={`Couldn’t read ${revision}`}
      action={
        <ActionButton
          variant="secondary"
          disabled={retrying}
          focusableWhenDisabled
          onClick={handleRetry}
        >
          Retry {revision}
        </ActionButton>
      }
    >
      Keep needs {revision} to compare with your edit. Your work here is kept.
    </Notice>
  );
}

/** A Revision opens read-only; once local editing starts the header says
 * what the edit makes instead of the stale "read-only". */
function identitySubtitle(
  identity: { kind?: string; subtitle: string },
  readOnly: boolean,
  /** The prepared result Candidate once saved steps exist. */
  prepared?: string
) {
  if (readOnly || prepared === undefined) {
    return identity.subtitle;
  }
  const ready = `Result ${shortId("C", prepared)} saved`;
  // A Revision keeps its status ("Active Revision · read-only") visible.
  return identity.kind === "revision"
    ? `${identity.subtitle} · ${ready}`
    : ready;
}

function IdentityBar({
  draft,
  actions,
}: {
  draft?: DraftChip;
  actions?: ReactNode;
}) {
  const env = useEditorEnv();
  const { identity, input, store, onBack } = env;
  const handleBack = () => {
    if ((store.get().drafts ?? []).length > 0) {
      store.setState((state) => ({ ...state, leaveRequested: true }));
    } else {
      onBack();
    }
  };
  const staleLeave = useSelector(
    store,
    (state) =>
      state.leaveRequested === true && (state.drafts ?? []).length === 0
  );
  useEffect(() => {
    if (staleLeave) {
      store.setState((state) => ({ ...state, leaveRequested: false }));
    }
  }, [staleLeave, store]);
  const steps = useSelector(store, (state) => state.steps);
  const readOnly = useSelector(store, (state) => state.readOnly);
  const result = steps.at(-1)?.result ?? input;
  const png = useResultImage(result);
  const last = steps.at(-1);
  const [root, ...trail] = identity.breadcrumb.split(" › ");
  return (
    <header className="editor-identity">
      <div className="editor-identity-text">
        <nav aria-label="Editor location" className="editor-breadcrumb">
          <Button
            variant="ghost"
            className="editor-breadcrumb-root"
            title={`Back to ${root ?? ""}`}
            onClick={handleBack}
          >
            <BackIcon />
            {root}
          </Button>
          {trail.map((part) => (
            <span key={part} title={part}>
              {" "}
              › {part}
            </span>
          ))}
        </nav>
        <div className="editor-title">
          <h1 tabIndex={-1} title={identity.title}>
            {identity.title}
          </h1>
          <span>
            {identitySubtitle(
              identity,
              readOnly,
              result.resultId === input.resultId ? undefined : result.resultId
            )}
          </span>
        </div>
      </div>
      <div className="editor-lineage" aria-label="Lineage">
        <SourceChip />
        <ArrowIcon />
        <span className="editor-chip" data-kind="input">
          <ResultThumb result={input} />
          <span>
            <b>{identity.inputLabel}</b>
            <small>{inputDetail(identity.kind, readOnly, dims(input))}</small>
          </span>
        </span>
        {(draft !== undefined || last !== undefined) && (
          <>
            <ArrowIcon />
            <span className="editor-chip" data-kind="draft">
              <span>
                <b>
                  {draft?.title ?? stepsTitle(result.resultId, steps.length)}
                </b>
                <small>{draft?.detail ?? `${last?.label ?? ""} · saved`}</small>
              </span>
            </span>
          </>
        )}
      </div>
      <div className="editor-identity-actions">
        <IdentityApproval
          png={png}
          result={result}
          last={last}
          readOnly={readOnly}
          actions={actions}
        />
      </div>
    </header>
  );
}

function CompareToggle() {
  const { store } = useEditorEnv();
  const compare = useSelector(store, (state) => state.compare);
  const options: readonly (readonly [CompareMode, string])[] = [
    ["before", "Before"],
    ["after", "After"],
    ["split", "Split"],
  ];
  return (
    <ToggleGroup
      aria-label="Compare"
      className="editor-compare"
      value={[compare]}
      onValueChange={(next: unknown[]) => {
        const [mode] = next;
        const match = options.find(([option]) => option === mode);
        if (match !== undefined) {
          store.setState((state) => ({ ...state, compare: match[0] }));
        }
      }}
    >
      {options.map(([mode, label]) => (
        <Toggle key={mode} value={mode}>
          {label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

function StatusCapsule({ status }: { status: StageStatus }) {
  return (
    <div className="editor-capsule-lane">
      <output className="editor-capsule" aria-label="Editor status">
        <span className="editor-dot" data-tone={status.tone} />
        <span className="editor-capsule-text">
          <b>{status.title}</b>
          <small>{status.detail}</small>
        </span>
        <span className="editor-capsule-history">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={status.undo?.label ?? "Undo"}
            disabled={status.undo?.disabled ?? true}
            onClick={status.undo?.onClick}
          >
            <UndoIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={status.redo?.label ?? "Redo"}
            disabled={status.redo?.disabled ?? true}
            onClick={status.redo?.onClick}
          >
            <RedoIcon />
          </Button>
        </span>
      </output>
    </div>
  );
}

function scaleCaption(scale: number | "actual", factor: number) {
  if (scale === "actual") {
    return "1:1";
  }
  return scale < 1 ? `fit ${zoomLabel(scale)}` : zoomLabel(scale / factor);
}

function ZoomControls({ readout }: { readout: number | "actual" }) {
  const { store } = useEditorEnv();
  const zoom = useSelector(store, (state) => state.zoom);
  const set = (next: typeof zoom) => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  const base = readout === "actual" ? 1 : readout;
  return (
    <Toolbar aria-label="Zoom" className="editor-zoom">
      <ToolbarButton
        data-zoom="actual"
        aria-pressed={zoom === "actual"}
        onClick={() => {
          set("actual");
        }}
      >
        1:1
      </ToolbarButton>
      <ToolbarButton
        aria-pressed={zoom === "fit"}
        onClick={() => {
          set("fit");
        }}
      >
        Fit
      </ToolbarButton>
      <ToolbarSeparator />
      <ToolbarButton
        aria-label="Zoom out"
        onClick={() => {
          set(stepZoom(base, -1));
        }}
      >
        −
      </ToolbarButton>
      <output aria-label="Zoom level" className="editor-zoom-readout">
        {zoomLabel(readout)}
      </output>
      <ToolbarButton
        aria-label="Zoom in"
        onClick={() => {
          set(stepZoom(base, 1));
        }}
      >
        +
      </ToolbarButton>
    </Toolbar>
  );
}

interface PaneSize {
  width: number;
  height: number;
}

function useStageSize() {
  const size = useCreateStore<PaneSize>({ width: 0, height: 0 });
  const measure = useCallback(
    (element: HTMLElement | null) => {
      if (element === null) {
        return () => {
          /* Nothing measured. */
        };
      }
      const update = () => {
        const next = {
          width: element.clientWidth,
          height: element.clientHeight,
        };
        const previous = size.get();
        if (previous.width !== next.width || previous.height !== next.height) {
          size.setState(() => next);
        }
      };
      update();
      const observer = new ResizeObserver(update);
      observer.observe(element);
      return () => {
        observer.disconnect();
      };
    },
    [size]
  );
  return { size: useSelector(size), measure };
}

function paneScale(
  zoom: StageZoom,
  pane: PaneSize,
  image: { width: number; height: number },
  follows?: { width: number; height: number }
): number | "actual" {
  if (zoom === "actual") {
    return "actual";
  }
  if (
    zoom === "fit" ||
    (follows !== undefined &&
      (follows.width !== image.width || follows.height !== image.height))
  ) {
    return fitScale(pane, image);
  }
  return zoom;
}

function PaneView({
  pane,
  scale,
}: {
  pane: StagePane;
  scale: number | "actual";
}) {
  const facts = [
    ...pane.caption,
    ...(isImage(pane)
      ? [scaleCaption(scale, pane.zoomFactor ?? 1), ...(pane.tail ?? [])]
      : []),
  ];
  return (
    <section
      className="editor-pane"
      aria-label={`${pane.role} image`}
      data-role={pane.role}
    >
      <div className="editor-pane-label">
        <b>{pane.role}</b>
        <span>{facts.join(" · ")}</span>
      </div>
      {isImage(pane) ? (
        <StageCanvas image={pane} scale={scale} />
      ) : (
        <p
          className="editor-pane-message"
          role={pane.alert === true ? "alert" : undefined}
        >
          {pane.message}
        </p>
      )}
    </section>
  );
}

const pixelTools: readonly (readonly [EditorTool, string])[] = [
  ["inspect", "Inspect"],
  ["grid", "Grid"],
  ["scale", "Scale"],
  ["cutout", "Cutout"],
  ["alpha", "Alpha"],
  ["palette", "Palette"],
  ["eraser", "Eraser"],
];
const hdTools: readonly (readonly [EditorTool, string])[] = [
  ["inspect", "Inspect"],
  ["hd", "HD size"],
  ["cutout", "Cutout"],
  ["alpha", "Alpha"],
  ["eraser", "Eraser"],
];

function DockTile({
  tool,
  label,
  hint,
  active,
  count,
  review,
  disabled,
  dimmed,
  reason,
}: {
  tool: EditorTool;
  label: string;
  hint?: string;
  active: boolean;
  count: number;
  review?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  reason?: string;
}) {
  const tile = (
    <DockToggle
      value={tool}
      className="editor-tile"
      data-dimmed={dimmed}
      disabled={disabled === true || dimmed === true}
      focusableWhenDisabled={disabled === true || dimmed === true}
    >
      <ToolIcon tool={tool} />
      <span className="editor-tile-label">{label}</span>
      {active && hint !== undefined && (
        <span className="editor-tile-hint" aria-hidden="true">
          {hint}
        </span>
      )}
      {count > 0 && disabled !== true && (
        <span className="editor-tile-count" aria-hidden="true">
          {count}
        </span>
      )}
      {count === 0 && review === true && !active && disabled !== true && (
        <span className="editor-tile-review" aria-hidden="true" />
      )}
      {disabled === true && dimmed !== true && (
        <span className="editor-tile-lock">
          <LockIcon />
        </span>
      )}
    </DockToggle>
  );
  if (reason === undefined) {
    return tile;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="editor-tile-wrap" />}>
        {tile}
      </TooltipTrigger>
      <TooltipContent className="editor-tooltip">{reason}</TooltipContent>
    </Tooltip>
  );
}

function aiEditReason(revision: boolean, online: boolean, inputLabel: string) {
  if (!revision) {
    return `${inputLabel} is a Candidate. Approve it, then edit the Revision.`;
  }
  return online
    ? undefined
    : "AI Edit is unavailable offline. Local tools keep working.";
}

function AiEditTile({
  disabled,
  reason,
  onClick,
}: {
  disabled: boolean;
  reason?: string;
  onClick?: () => void;
}) {
  const button = (
    <ToolbarButton
      className="editor-tile"
      data-ai="true"
      disabled={disabled}
      focusableWhenDisabled
      onClick={onClick}
    >
      <ToolIcon tool="ai" />
      <span className="editor-tile-label">AI edit</span>
      {disabled && (
        <span className="editor-tile-lock">
          <LockIcon />
        </span>
      )}
    </ToolbarButton>
  );
  if (reason === undefined) {
    return button;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="editor-tile-wrap" />}>
        {button}
      </TooltipTrigger>
      <TooltipContent className="editor-tooltip">
        <b>AI edit works on Revisions</b>
        <span>{reason}</span>
      </TooltipContent>
    </Tooltip>
  );
}

function ToolDock({ hint }: { hint?: string }) {
  const { store, hd, hdDelivery, identity, onAiEdit, online } = useEditorEnv();
  const tool = useSelector(store, (state) => state.tool);
  const steps = useSelector(store, (state) => state.steps);
  const readOnly = useSelector(store, (state) => state.readOnly);
  const revision = identity.kind === "revision";
  const hdRevision = revision && hdDelivery !== undefined;
  const tools = hd ? hdTools : pixelTools;
  const localTools = hdRevision ? [...tools, ["grid", "Grid"] as const] : tools;
  const canVariant = revision && (!hd || hdRevision);
  const aiReason = aiEditReason(revision, online, identity.inputLabel);
  const count = (id: EditorTool) =>
    steps.filter((step) => step.tool === id).length;
  const { rows } = useChecks();
  const review = new Set(rows.flatMap((row) => row.tool ?? []));
  const variant = useDockVariant();
  return (
    <Toolbar
      aria-label="Editor tools"
      className="editor-dock"
      data-variant={variant}
    >
      <DockGroup
        aria-label="Local tools"
        className="editor-dock-group"
        value={[tool]}
        deselectable={false}
        onValueChange={(next) => {
          const [chosen] = next;
          const all = [...localTools, ["variant", "Variant"] as const];
          const match = all.find(([id]) => id === chosen);
          if (match !== undefined) {
            store.setState((state) =>
              selectTool(
                match[0] === "variant" ? { ...state, readOnly: false } : state,
                match[0]
              )
            );
          }
        }}
      >
        {localTools.map(([id, label]) => (
          <DockTile
            key={id}
            tool={id}
            label={label}
            hint={hint}
            active={tool === id}
            count={count(id)}
            review={review.has(id)}
            dimmed={readOnly && id !== "inspect"}
          />
        ))}
        <ToolbarSeparator className="editor-dock-separator" />
        <DockTile
          tool="variant"
          label="Variant"
          hint={hint}
          active={tool === "variant"}
          count={count("variant")}
          disabled={!canVariant}
          reason={
            canVariant
              ? undefined
              : "Color variants start from an approved Revision."
          }
        />
      </DockGroup>
      <AiEditTile
        disabled={aiReason !== undefined || onAiEdit === undefined}
        reason={aiReason}
        onClick={onAiEdit}
      />
    </Toolbar>
  );
}

const mattes = [
  ["checker", "Checkerboard"],
  ["dark", "Dark"],
  ["light", "Light"],
  ["grass", "Grass"],
] as const;

function TrueSize({ image }: { image: TrueSizeImage }) {
  const { store, hd } = useEditorEnv();
  const matte = useSelector(store, (state) => state.matte);
  const longest = Math.max(image.width, image.height);
  return (
    <section className="editor-true-size" aria-label="True size">
      <header>
        <h2>True size</h2>
        <span>{image.label}</span>
        <ToggleGroup
          aria-label="True size background"
          className="editor-mattes"
          value={[matte]}
          onValueChange={(next: unknown[]) => {
            const [chosen] = next;
            const match = mattes.find(([id]) => id === chosen);
            if (match !== undefined) {
              store.setState((state) => ({ ...state, matte: match[0] }));
            }
          }}
        >
          {mattes.map(([id, label]) => (
            <Toggle key={id} value={id} aria-label={label} data-matte={id} />
          ))}
        </ToggleGroup>
      </header>
      <div
        className="editor-true-size-row"
        data-matte={matte}
        data-compare={image.previous !== undefined || undefined}
      >
        {hd || longest > 128 ? (
          <>
            <figure data-kind="crop">
              <span className="editor-true-well">
                <img
                  className="editor-true-crop"
                  src={image.src}
                  alt="Center crop at 1:1"
                />
              </span>
              <figcaption>1:1 · center crop</figcaption>
            </figure>
            <figure data-kind="whole">
              <span className="editor-true-well">
                <img src={image.src} alt="Whole, scaled to fit" />
              </span>
              <figcaption>
                whole · {Math.round((112 / longest) * 100)}%
              </figcaption>
            </figure>
          </>
        ) : (
          <>
            {image.previous && (
              <figure>
                <span className="editor-true-well">
                  <img
                    src={image.previous.src}
                    alt="Previous result at 1:1"
                    width={image.previous.width}
                    height={image.previous.height}
                  />
                </span>
                <figcaption>{image.previous.label} · 1×</figcaption>
              </figure>
            )}
            {/* A 2× copy of a sprite over 64 px would crowd the inspector
                out of the side column; 1:1 is the true size that matters. */}
            {(longest <= 64
              ? [1, image.previous && longest <= 40 ? 3 : 2]
              : [1]
            ).map((scale) => (
              <figure key={scale}>
                <span className="editor-true-well">
                  <img
                    src={image.src}
                    alt={`${scale}× preview`}
                    width={image.width * scale}
                    height={image.height * scale}
                  />
                </span>
                <figcaption>
                  {image.previous
                    ? `${image.resultLabel ?? "Result"} · ${scale}×`
                    : `${scale}×`}
                </figcaption>
              </figure>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function CanvasPanes({
  before,
  after,
  split,
  beforeScale,
  afterScale,
}: {
  before: StagePane | undefined;
  after: StagePane;
  split: boolean;
  beforeScale: number | "actual";
  afterScale: number | "actual";
}) {
  if (before === undefined) {
    return <PaneView pane={after} scale={afterScale} />;
  }
  if (split) {
    return (
      <>
        <PaneView pane={before} scale={beforeScale} />
        <PaneView pane={after} scale={afterScale} />
      </>
    );
  }
  return <PaneView pane={before} scale={beforeScale} />;
}

export function EditorFrame({
  tool,
  status,
  before,
  after,
  inspector,
  dockHint,
  draft,
  actions,
  trueSize,
  unapplied = false,
  notice,
}: EditorFrameProps) {
  const outlet = useRef<HTMLDivElement>(null);
  const { store } = useEditorEnv();
  const compare = useSelector(store, (state) => state.compare);
  const zoom = useSelector(store, (state) => state.zoom);
  const { size, measure } = useStageSize();
  const split = compare === "split" && before !== undefined;
  const pane = split
    ? { width: Math.floor((size.width - 1) / 2), height: size.height }
    : size;
  const afterScale = isImage(after) ? paneScale(zoom, pane, after) : 1;
  const beforeScale = isImage(before)
    ? paneScale(zoom, pane, before, isImage(after) ? after : undefined)
    : 1;
  const showBefore = compare === "before" && before !== undefined;
  const readout = showBefore ? beforeScale : afterScale;
  const trueSizeImage =
    trueSize ??
    (isImage(after)
      ? {
          label: `After · ${dims(after)}`,
          src: after.src,
          width: after.width,
          height: after.height,
        }
      : undefined);
  return (
    <ApprovalPlacement value={outlet}>
      <ApprovalOnCanvas
        value={{
          png: !showBefore && isImage(after) ? after.src : undefined,
          unapplied: !showBefore && unapplied,
        }}
      >
        <div className="editor-frame" data-tool={tool}>
          <IdentityBar draft={draft} actions={actions} />
          <div className="editor-viewbar">
            <CompareToggle />
            <StatusCapsule status={status} />
            <ZoomControls readout={readout} />
          </div>
          <div className="editor-stage">
            <fieldset
              ref={measure}
              className="editor-canvas"
              data-split={split}
              aria-label="Canvas"
            >
              <CanvasPanes
                before={split || showBefore ? before : undefined}
                after={after}
                split={split}
                beforeScale={beforeScale}
                afterScale={afterScale}
              />
            </fieldset>
            <ToolDock hint={dockHint} />
            <div className="editor-side">
              <CorrectionNotice />
              <div className="editor-inspector approval-host">
                {inspector}
                <div className="approval-outlet" ref={outlet} />
              </div>
              {notice}
              {trueSizeImage !== undefined && (
                <TrueSize image={trueSizeImage} />
              )}
            </div>
          </div>
        </div>
      </ApprovalOnCanvas>
    </ApprovalPlacement>
  );
}
