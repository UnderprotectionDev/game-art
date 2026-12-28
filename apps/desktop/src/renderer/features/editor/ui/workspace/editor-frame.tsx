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
import { Fragment, useCallback, useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

import { useDockVariant } from "#ux-audit";

import {
  ApprovalOnCanvas,
  ApprovalPlacement,
} from "../../../candidates/ui/approval-placement";
import {
  fitScale,
  hasUnsavedWork,
  prepareInGrid,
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
import { DamagedInspector, damagedStatus, isDamaged } from "./damaged-image";
import {
  useEditorCurrent,
  useEditorSaving,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv, useResultLabel } from "./editor-env";
import type { PendingChange } from "./editor-env";
import { ActionButton, Notice } from "./inspector-kit";
import type { Tone } from "./inspector-kit";
import { KeepChoice, KeepQuestion } from "./keep-choice";
import { StageCanvas } from "./stage-canvas";
import type { StageImage } from "./stage-canvas";
import { HistoryButtons, StepsChip, useShowStep } from "./step-history";
import type { HistoryAction } from "./step-history";
import { ArrowIcon, BackIcon, LockIcon, ToolIcon } from "./tool-icons";

export interface StageStatus {
  tone: Tone;
  title: string;
  detail: string;
  /** The tool's own draft history; without it Undo steps through saves. */
  undo?: HistoryAction;
  redo?: HistoryAction;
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
  /** `src` is smaller than this size and is drawn larger, pixel by pixel. */
  enlarged?: boolean;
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
  /** Set while the canvas shows anything but the current result, so Keep asks
   * which one to approve. */
  pending?: PendingChange;
  /** The After image is still on its way. */
  loading?: boolean;
  /** Both panes share the zoom that fits this size. */
  fitTo?: PaneSize;
  notice?: ReactNode;
}

function isImage(pane: StagePane | undefined): pane is StageImage {
  return pane !== undefined && "src" in pane;
}

function differentSizes(before: StagePane | undefined, after: StagePane) {
  return (
    isImage(before) &&
    isImage(after) &&
    (before.width !== after.width || before.height !== after.height)
  );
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
  const { input, store } = useEditorEnv();
  const { png: source, size } = useSourceImage(input);
  const shown = useSelector(
    store,
    (state) => state.compare === "before" && state.tool === "inspect"
  );
  return (
    <button
      type="button"
      className="editor-chip"
      data-kind="source"
      aria-pressed={shown}
      title={shown ? "Back to the result" : "Show the Source"}
      onClick={() => {
        store.setState((state) => {
          if (shown) {
            return { ...state, compare: "after" };
          }
          // Before in the other tools is the image they start from.
          const next = selectTool(state, "inspect");
          // A draft asks first and keeps its tool open.
          return next.tool === "inspect"
            ? { ...next, compare: "before" }
            : next;
        });
      }}
    >
      {source.isSuccess ? (
        <img className="editor-chip-thumb" src={source.data} alt="" />
      ) : (
        <span className="editor-chip-thumb" />
      )}
      <span>
        <b>{shortId("SRC", input.sourceId)}</b>
        <small>{size ? dims(size) : "Source"}</small>
      </span>
    </button>
  );
}

function inputDetail(kind: string, readOnly: boolean, size: string) {
  if (kind !== "revision") {
    return `input · ${size}`;
  }
  return readOnly ? `actual · ${size}` : "input · read-only";
}

function InputChip({ readOnly }: { readOnly: boolean }) {
  const { identity, input, store } = useEditorEnv();
  const current = useSelector(store, (state) => state.steps.length === 0);
  const { blocker, show } = useShowStep();
  return (
    <button
      type="button"
      className="editor-chip"
      data-kind="input"
      aria-current={current ? "step" : undefined}
      disabled={blocker !== undefined}
      title={blocker ?? "Show the opened image"}
      onClick={() => {
        show(0);
      }}
    >
      <ResultThumb result={input} />
      <span>
        <b>{identity.inputLabel}</b>
        <small>{inputDetail(identity.kind, readOnly, dims(input))}</small>
      </span>
    </button>
  );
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

/** The approved image itself has nothing to keep; only a preview has. */
function KeepRevision({
  result,
  pending,
}: {
  result: Candidate;
  pending: PendingChange | undefined;
}) {
  return pending?.kind === "preview" ? (
    <KeepQuestion result={result} pending={pending} approved />
  ) : (
    <BlockedApprove
      label="Keep"
      reason="Save a local edit as a Candidate before approval."
    />
  );
}

function IdentityApproval({
  active,
  png,
  result,
  last,
  readOnly,
  actions,
  pending,
  loading,
}: {
  active: boolean;
  png: ReturnType<typeof useResultImage>;
  result: Candidate;
  last: EditorStep | undefined;
  readOnly: boolean;
  actions?: ReactNode;
  pending: PendingChange | undefined;
  loading: boolean;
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
    const activeRevision =
      correctionUnavailable?.kind === "replaced"
        ? correctionUnavailable.active
        : "Another Revision";
    return (
      <BlockedApprove
        label="Edit locally"
        reason={`${activeRevision} is the active Revision. Open ${activeRevision} to edit.`}
      />
    );
  }
  if (last === undefined && identity.kind === "revision") {
    return <KeepRevision result={result} pending={pending} />;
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
  if (loading && pending === undefined) {
    return (
      <BlockedApprove
        label={`Keep ${shortId("C", result.resultId)}`}
        reason="Wait until the canvas shows the image."
      />
    );
  }
  if (png.isSuccess) {
    return (
      <KeepChoice
        result={result}
        pending={pending}
        loading={loading}
        active={active}
      >
        {(request): ReactNode =>
          renderApproval(
            result,
            png.data,
            last?.tool === "variant" ? "variant" : "edit",
            hd
              ? request
              : {
                  ...request,
                  // Grid opens on the needed size; nothing is saved yet.
                  onPrepare: async () => {
                    store.setState((state) => prepareInGrid(state, target));
                    return await Promise.resolve(
                      store.get().tool === "grid" && "elsewhere"
                    );
                  },
                }
          )
        }
      </KeepChoice>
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

/** Once local editing saves a step the header says what the edit made. */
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
  // A Revision keeps its status ("Active Revision") visible.
  return identity.kind === "revision"
    ? `${identity.subtitle} · ${ready}`
    : ready;
}

function IdentityBar({
  active,
  draft,
  actions,
  pending,
  loading,
}: {
  active: boolean;
  draft: DraftChip | undefined;
  actions: ReactNode;
  pending: PendingChange | undefined;
  loading: boolean;
}) {
  const env = useEditorEnv();
  const { identity, input, store, onBack } = env;
  const handleBack = () => {
    if (hasUnsavedWork(store.get())) {
      store.setState((state) => ({ ...state, leaveRequested: true }));
    } else {
      onBack(store.get().steps.at(-1)?.result);
    }
  };
  const staleLeave = useSelector(
    store,
    (state) => state.leaveRequested === true && !hasUnsavedWork(state)
  );
  useEffect(() => {
    if (staleLeave) {
      store.setState((state) => ({ ...state, leaveRequested: false }));
    }
  }, [staleLeave, store]);
  const steps = useSelector(store, (state) => state.steps);
  const history = useSelector(
    store,
    (state) => state.steps.length + state.undone.length > 0
  );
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
        <InputChip readOnly={readOnly} />
        {draft !== undefined && (
          <>
            <ArrowIcon />
            <span className="editor-chip" data-kind="draft">
              <span>
                <b>{draft.title}</b>
                <small>{draft.detail}</small>
              </span>
            </span>
          </>
        )}
        {draft === undefined && history && (
          <>
            <ArrowIcon />
            <StepsChip />
          </>
        )}
      </div>
      <div className="editor-identity-actions">
        <IdentityApproval
          active={active}
          png={png}
          result={result}
          last={last}
          readOnly={readOnly}
          actions={actions}
          pending={pending}
          loading={loading}
        />
      </div>
    </header>
  );
}

/** `resized`: Before and After have different sizes, so one zoom level does
 * not suit both. */
function CompareToggle({ resized }: { resized: boolean }) {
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
          store.setState((state) => ({
            ...state,
            compare: match[0],
            zoom:
              resized && (state.compare === "before") !== (mode === "before")
                ? "fit"
                : state.zoom,
          }));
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

function StatusCapsule({
  tool,
  status,
}: {
  tool: EditorTool;
  status: StageStatus;
}) {
  return (
    <div className="editor-capsule-lane">
      <output className="editor-capsule" aria-label="Editor status">
        <span className="editor-dot" data-tone={status.tone} />
        <span className="editor-capsule-text" title={status.detail}>
          <b>{status.title}</b>
          <small>{status.detail}</small>
        </span>
        <HistoryButtons tool={tool} undo={status.undo} redo={status.redo} />
      </output>
    </div>
  );
}

function scaleCaption(scale: number | "actual") {
  if (scale === "actual") {
    return "1:1";
  }
  return scale < 1 ? `fit ${zoomLabel(scale)}` : zoomLabel(scale);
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

/** CSS pixels per image pixel, before a pane's own magnification. A pane that
 * follows an image of another size shows the same area at the same size. */
function paneScale(
  zoom: StageZoom,
  pane: PaneSize,
  image: { width: number; height: number },
  follows?: { width: number; height: number },
  fitTo?: PaneSize
): number | "actual" {
  if (zoom === "actual") {
    return "actual";
  }
  if (fitTo !== undefined) {
    return zoom === "fit" ? fitScale(pane, fitTo) : zoom;
  }
  if (zoom === "fit") {
    return fitScale(pane, image);
  }
  return follows === undefined
    ? zoom
    : (zoom * Math.max(follows.width, follows.height)) /
        Math.max(image.width, image.height);
}

function PaneView({
  pane,
  scale,
  readout,
}: {
  pane: StagePane;
  scale: number | "actual";
  readout: number | "actual";
}) {
  const { store, focus } = useEditorEnv();
  const facts = [
    ...pane.caption,
    ...(isImage(pane) ? [scaleCaption(scale), ...(pane.tail ?? [])] : []),
  ];
  return (
    <section
      className="editor-pane"
      aria-label={`${pane.role} image`}
      data-role={pane.role}
    >
      <div className="editor-pane-label">
        <b>{pane.role}</b>
        <span>
          {facts.map((fact, index) => (
            <Fragment key={fact}>
              {index > 0 && " · "}
              {/* The only place where the label may take a second line. */}
              <wbr />
              {fact}
            </Fragment>
          ))}
        </span>
      </div>
      {isImage(pane) ? (
        <StageCanvas
          image={pane}
          scale={scale}
          pan={{
            focus,
            onZoom: (direction) => {
              const from = readout === "actual" ? 1 : readout;
              const zoom = stepZoom(from, direction);
              store.setState((state) => ({ ...state, zoom }));
              return zoom !== from;
            },
          }}
        />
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
          aria-label="Image background"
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
                  width={image.width}
                  height={image.height}
                />
              </span>
              <figcaption>1:1 center</figcaption>
            </figure>
            <figure data-kind="whole">
              <span className="editor-true-well">
                <img
                  src={image.src}
                  alt="Whole, scaled to fit"
                  data-enlarged={image.enlarged === true || undefined}
                />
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
            {(longest <= 64 ? [1, 2] : [1]).map((scale) => (
              <figure
                key={scale}
                data-tall={
                  (scale > 1 && image.height * scale > 100) || undefined
                }
              >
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
  readout,
}: {
  before: StagePane | undefined;
  after: StagePane;
  split: boolean;
  beforeScale: number | "actual";
  afterScale: number | "actual";
  readout: number | "actual";
}) {
  if (before === undefined) {
    return <PaneView pane={after} scale={afterScale} readout={readout} />;
  }
  if (split) {
    return (
      <>
        <PaneView pane={before} scale={beforeScale} readout={readout} />
        <PaneView pane={after} scale={afterScale} readout={readout} />
      </>
    );
  }
  return <PaneView pane={before} scale={beforeScale} readout={readout} />;
}

/** Tools that cannot start from a damaged image and do not say so themselves. */
const toolTitles: Partial<Record<EditorTool, string>> = {
  grid: "Pixel grid",
  cutout: "Remove background",
  alpha: "Alpha threshold",
  palette: "Palette",
  scale: "Integer scale",
  eraser: "Eraser",
  variant: "Color variant",
};

/** Replaces the settings of a tool whose image cannot be read. */
function useReadableTool({
  tool,
  status,
  inspector,
}: Pick<EditorFrameProps, "tool" | "status" | "inspector">) {
  const { result } = useEditorCurrent();
  const image = useResultImage(result);
  const resultLabel = useResultLabel(result);
  const title = toolTitles[tool];
  return title === undefined || !isDamaged(image)
    ? { damaged: false, status, inspector }
    : {
        damaged: true,
        status: damagedStatus(resultLabel),
        inspector: (
          <DamagedInspector title={title} result={result} image={image} />
        ),
      };
}

function SideExtras({
  hidden,
  notice,
  trueSize,
}: Pick<EditorFrameProps, "notice" | "trueSize"> & { hidden: boolean }) {
  return hidden ? null : (
    <>
      {notice}
      {trueSize !== undefined && <TrueSize image={trueSize} />}
    </>
  );
}

export function EditorFrame({
  before,
  after,
  dockHint,
  draft,
  actions,
  trueSize,
  pending,
  loading = false,
  fitTo,
  notice,
  ...props
}: EditorFrameProps) {
  const { tool } = props;
  const outlet = useRef<HTMLDivElement>(null);
  const { store, pendingChanges } = useEditorEnv();
  const { damaged, status, inspector } = useReadableTool(props);
  useEffect(() => {
    pendingChanges.setState((changes) =>
      changes[tool] === pending ? changes : { ...changes, [tool]: pending }
    );
  }, [pending, pendingChanges, tool]);
  const active = useSelector(store, (state) => state.tool === tool);
  const compare = useSelector(store, (state) => state.compare);
  const zoom = useSelector(store, (state) => state.zoom);
  const matte = useSelector(store, (state) => state.matte);
  const { size, measure } = useStageSize();
  const split = compare === "split" && before !== undefined;
  const pane = split
    ? { width: Math.floor((size.width - 1) / 2), height: size.height }
    : size;
  const afterScale = isImage(after)
    ? paneScale(zoom, pane, after, undefined, fitTo)
    : 1;
  const beforeScale = isImage(before)
    ? paneScale(
        zoom,
        pane,
        before,
        split && isImage(after) ? after : undefined,
        fitTo
      )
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
          unapplied: !showBefore && pending !== undefined,
        }}
      >
        <div className="editor-frame" data-tool={tool}>
          <IdentityBar
            active={active}
            draft={draft}
            actions={actions}
            pending={pending}
            loading={loading}
          />
          <div className="editor-viewbar">
            <CompareToggle resized={differentSizes(before, after)} />
            <StatusCapsule tool={tool} status={status} />
            <ZoomControls readout={readout} />
          </div>
          <div className="editor-stage">
            <fieldset
              ref={measure}
              className="editor-canvas"
              data-split={split}
              data-matte={matte}
              aria-label="Canvas"
            >
              <CanvasPanes
                before={split || showBefore ? before : undefined}
                after={after}
                split={split}
                beforeScale={beforeScale}
                afterScale={afterScale}
                readout={readout}
              />
            </fieldset>
            <ToolDock hint={dockHint} />
            <div className="editor-side">
              <CorrectionNotice />
              <div className="editor-inspector approval-host">
                {inspector}
                <div className="approval-outlet" ref={outlet} />
              </div>
              <SideExtras
                hidden={damaged}
                notice={notice}
                trueSize={trueSizeImage}
              />
            </div>
          </div>
        </div>
      </ApprovalOnCanvas>
    </ApprovalPlacement>
  );
}
