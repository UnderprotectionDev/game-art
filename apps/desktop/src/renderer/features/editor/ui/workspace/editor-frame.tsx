import { jobErrors } from "@gameartcraft/contracts";
import type { Candidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@gameartcraft/ui/components/tooltip";
import { useFormatForDisplay, useHotkeys } from "@tanstack/react-hotkeys";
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
import type { ReactNode, RefObject } from "react";

import { useDockVariant } from "#ux-audit";

import {
  acceptsShortcuts,
  ariaShortcut,
  editorShortcuts,
  toolShortcuts,
} from "../../../../shortcuts";
import {
  ApprovalOnCanvas,
  ApprovalPlacement,
} from "../../../candidates/ui/approval-placement";
import { manualGrid } from "../../../image-viewer/store/grid-settings";
import {
  scaledSize,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";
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
  EditorState,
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
import { panStyle, useStageViewport } from "./stage-viewport";
import {
  HistoryButtons,
  StepsChip,
  useHistoryActions,
  useShowStep,
} from "./step-history";
import type { HistoryAction, HistoryActions } from "./step-history";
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

function inputDetail(kind: string, size: string) {
  return `${kind === "revision" ? "actual" : "input"} · ${size}`;
}

function InputChip() {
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
        <small>{inputDetail(identity.kind, dims(input))}</small>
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
  if (readOnly) {
    return `${identity.subtitle} · read-only`;
  }
  if (prepared === undefined) {
    return identity.subtitle;
  }
  const ready = `Result ${shortId("C", prepared)} saved`;
  // A Revision keeps its status ("Active Revision") visible.
  return identity.kind === "revision"
    ? `${identity.subtitle} · ${ready}`
    : ready;
}

/** Unsaved work asks before the editor closes. */
function leaveEditor({ store, onBack }: ReturnType<typeof useEditorEnv>) {
  if (hasUnsavedWork(store.get())) {
    store.setState((state) => ({ ...state, leaveRequested: true }));
  } else {
    onBack(store.get().steps.at(-1)?.result);
  }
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
  const { identity, input, store } = env;
  const handleBack = () => {
    leaveEditor(env);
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
        <InputChip />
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
function withCompare(
  state: EditorState,
  compare: CompareMode,
  resized: boolean
): EditorState {
  return {
    ...state,
    compare,
    zoom:
      resized && (state.compare === "before") !== (compare === "before")
        ? "fit"
        : state.zoom,
  };
}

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
          store.setState((state) => withCompare(state, match[0], resized));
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

export function StatusCapsule({
  history,
  status,
}: {
  history: HistoryActions;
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
        <HistoryButtons {...history} />
      </output>
    </div>
  );
}

function cssScale(scale: number | "actual", dpr: number) {
  return scale === "actual" ? 1 / dpr : scale;
}

function scaleCaption(scale: number | "actual", factor: number, dpr: number) {
  if (factor !== 1) {
    const input = zoomLabel(cssScale(scale, dpr) * factor, dpr);
    const output = scale === "actual" ? "1:1" : zoomLabel(scale, dpr);
    return `Input ${input} · Output ${output}`;
  }
  return scale === "actual" ? "1:1" : zoomLabel(scale, dpr);
}

function ZoomControls({ readout }: { readout: number | "actual" }) {
  const { store } = useEditorEnv();
  const display = useFormatForDisplay();
  const zoom = useSelector(store, (state) => state.zoom);
  const set = (next: typeof zoom) => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  const dpr = usePixelRatio();
  const base = cssScale(readout, dpr);
  return (
    <Toolbar aria-label="Zoom" className="editor-zoom">
      <ToolbarButton
        data-zoom="actual"
        title={`Actual pixels ${display(editorShortcuts.actual)}`}
        aria-pressed={zoom === "actual"}
        onClick={() => {
          set("actual");
        }}
      >
        1:1
      </ToolbarButton>
      <ToolbarButton
        title={`Fit ${display(editorShortcuts.fit)}`}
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
        title={`Zoom out ${display(editorShortcuts.zoomOut)}`}
        onClick={() => {
          set(stepZoom(base, -1, dpr) * dpr);
        }}
      >
        −
      </ToolbarButton>
      <output aria-label="Zoom level" className="editor-zoom-readout">
        {zoomLabel(readout, dpr)}
      </output>
      <ToolbarButton
        aria-label="Zoom in"
        title={`Zoom in ${display(editorShortcuts.zoomIn)}`}
        onClick={() => {
          set(stepZoom(base, 1, dpr) * dpr);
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
  image: { width: number; height: number; smooth?: boolean },
  dpr: number,
  {
    after,
    split = false,
    fitTo,
  }: {
    after?: { width: number; height: number; smooth?: boolean };
    split?: boolean;
    fitTo?: PaneSize;
  } = {}
): number | "actual" {
  if (zoom === "actual") {
    return "actual";
  }
  if (zoom === "fit") {
    const target =
      after !== undefined &&
      after.width === image.width &&
      after.height === image.height
        ? after
        : image;
    return fitScale(pane, fitTo ?? image, dpr, target.smooth);
  }
  const css = zoom / dpr;
  return !split || after === undefined || fitTo !== undefined
    ? css
    : (css * Math.max(after.width, after.height)) /
        Math.max(image.width, image.height);
}

/** The image's size at the zoom scale; a Scale preview stands for a larger
 * image than the one it draws. */
function stageSize({ width, height, zoomFactor = 1 }: StageImage) {
  return { width: width * zoomFactor, height: height * zoomFactor };
}

/** Tools that draw on the image or drag its grid keep the primary button. */
function isPannable(pane: StagePane) {
  return (
    isImage(pane) &&
    pane.interactive !== true &&
    (pane.overlay === undefined ||
      manualGrid(pane.overlay.store.get()) === null)
  );
}

function PaneView({
  pane,
  scale,
  size,
}: {
  pane: StagePane;
  scale: number | "actual";
  size: PaneSize;
}) {
  const { store } = useEditorEnv();
  const pan = useSelector(store, (state) => state.pan);
  const dpr = usePixelRatio();
  const shown = cssScale(scale, dpr);
  const image = isImage(pane) ? stageSize(pane) : undefined;
  const overflows =
    image !== undefined &&
    (image.width * shown > size.width || image.height * shown > size.height);
  const facts = [
    ...pane.caption,
    ...(isImage(pane)
      ? [scaleCaption(scale, pane.zoomFactor ?? 1, dpr), ...(pane.tail ?? [])]
      : []),
  ];
  return (
    <section
      className="editor-pane"
      aria-label={`${pane.role} image`}
      data-role={pane.role}
      data-pannable={isPannable(pane)}
      data-overflows={overflows}
      style={image && panStyle(pan, image, shown, size)}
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

export const pixelTools = [
  ["inspect", "Inspect"],
  ["grid", "Grid"],
  ["scale", "Scale"],
  ["cutout", "Cutout"],
  ["alpha", "Alpha"],
  ["palette", "Palette"],
  ["eraser", "Eraser"],
] as const satisfies readonly (readonly [EditorTool, string])[];
const hdTools: readonly (readonly [EditorTool, string])[] = [
  ["inspect", "Inspect"],
  ["hd", "HD size"],
  ["cutout", "Cutout"],
  ["alpha", "Alpha"],
  ["eraser", "Eraser"],
];

export function DockTile({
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
  tool: EditorTool | "nineSlice";
  label: string;
  hint?: string;
  active: boolean;
  count: number;
  review?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  reason?: string;
}) {
  const display = useFormatForDisplay();
  const inert = disabled === true || dimmed === true;
  const tile = (
    <DockToggle
      value={tool}
      aria-keyshortcuts={inert ? undefined : ariaShortcut(toolShortcuts[tool])}
      className="editor-tile"
      data-dimmed={dimmed}
      disabled={inert}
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
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="editor-tile-wrap" />}>
        {tile}
      </TooltipTrigger>
      {reason === undefined ? (
        <TooltipContent>
          {label} <Kbd>{display(toolShortcuts[tool])}</Kbd>
        </TooltipContent>
      ) : (
        <TooltipContent className="editor-tooltip">{reason}</TooltipContent>
      )}
    </Tooltip>
  );
}

function aiEditBlock(
  tileset: boolean,
  revision: boolean,
  active: boolean,
  unavailable: string | undefined,
  inputLabel: string
) {
  if (tileset) {
    return {
      title: "AI edit is off for tilesets",
      reason: jobErrors.TILESET_EDIT_UNAVAILABLE.message,
    };
  }
  if (!revision) {
    return {
      title: "AI edit works on Revisions",
      reason: `${inputLabel} is a Candidate. Approve it, then edit the Revision.`,
    };
  }
  if (!active) {
    return {
      title: "AI edit starts from the active Revision",
      reason: `A newer Revision replaced ${inputLabel}. Open that one to use AI edit.`,
    };
  }
  return unavailable === undefined
    ? undefined
    : {
        title: "AI edit needs Codex",
        reason: `${unavailable} Local tools keep working.`,
      };
}

export function AiEditTile({
  disabled,
  block,
  onClick,
}: {
  disabled: boolean;
  block?: { title: string; reason: string };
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
  if (block === undefined) {
    return button;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="editor-tile-wrap" />}>
        {button}
      </TooltipTrigger>
      <TooltipContent className="editor-tooltip">
        <b>{block.title}</b>
        <span>{block.reason}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** Leaves for the kit's margins, so it never stays pressed. */
function NineSliceTile({ onClick }: { onClick: () => void }) {
  const display = useFormatForDisplay();
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="editor-tile-wrap" />}>
        <ToolbarButton
          className="editor-tile"
          aria-keyshortcuts={ariaShortcut(toolShortcuts.nineSlice)}
          onClick={onClick}
        >
          <ToolIcon tool="nineSlice" />
          <span className="editor-tile-label">Nine-slice</span>
        </ToolbarButton>
      </TooltipTrigger>
      <TooltipContent>
        Nine-slice <Kbd>{display(toolShortcuts.nineSlice)}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/** The tools this image offers, for the dock and for the keyboard. */
function useEditorTools() {
  const { store, hd, hdDelivery, identity } = useEditorEnv();
  const readOnly = useSelector(store, (state) => state.readOnly);
  const revision = identity.kind === "revision";
  const hdRevision = revision && hdDelivery !== undefined;
  const tools: readonly (readonly [EditorTool, string])[] = hd
    ? hdTools
    : pixelTools;
  const localTools = hdRevision ? [...tools, ["grid", "Grid"] as const] : tools;
  const canVariant = revision && (!hd || hdRevision);
  const choose = (chosen: string | undefined) => {
    const match = [...localTools, ["variant", "Variant"] as const].find(
      ([id]) => id === chosen
    );
    if (match === undefined) {
      return;
    }
    store.setState((state) =>
      selectTool(
        match[0] === "variant" ? { ...state, readOnly: false } : state,
        match[0]
      )
    );
  };
  const available = (id: EditorTool) =>
    id === "variant"
      ? canVariant
      : localTools.some(([tool]) => tool === id) &&
        (!readOnly || id === "inspect");
  return { localTools, canVariant, readOnly, revision, choose, available };
}

function ToolDock({ hint }: { hint?: string }) {
  const {
    store,
    identity,
    onAiEdit,
    onNineSlice,
    aiUnavailableReason,
    tileset,
  } = useEditorEnv();
  const { localTools, canVariant, readOnly, revision, choose } =
    useEditorTools();
  const tool = useSelector(store, (state) => state.tool);
  const steps = useSelector(store, (state) => state.steps);
  const aiBlock = aiEditBlock(
    tileset === true,
    revision,
    onAiEdit !== undefined,
    aiUnavailableReason,
    identity.inputLabel
  );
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
          choose(typeof chosen === "string" ? chosen : undefined);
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
      {onNineSlice && <NineSliceTile onClick={onNineSlice} />}
      <AiEditTile
        disabled={aiBlock !== undefined}
        block={aiBlock}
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
  const dpr = usePixelRatio();
  const { store, hd } = useEditorEnv();
  const matte = useSelector(store, (state) => state.matte);
  const longest = Math.max(image.width, image.height);
  const previousEdge = image.previous
    ? Math.max(image.previous.width, image.previous.height) / dpr
    : 0;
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
                  style={scaledSize(image, 1, dpr)}
                  src={image.src}
                  alt="Center crop at 1:1"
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
              <figcaption>whole · fit</figcaption>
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
                    style={scaledSize(image.previous, 1, dpr)}
                  />
                </span>
                <figcaption>
                  {image.previous.label} · 1×
                  {previousEdge > 128 ? " · center crop" : ""}
                </figcaption>
              </figure>
            )}
            {/* A 2× copy of a sprite over 64 px would crowd the inspector
                out of the side column; 1:1 is the true size that matters. */}
            {(longest <= 64 && previousEdge <= 64 ? [1, 2] : [1]).map(
              (scale) => (
                <figure
                  key={scale}
                  data-tall={
                    (scale > 1 && image.height * scale > 100 * dpr) || undefined
                  }
                >
                  <span className="editor-true-well">
                    <img
                      src={image.src}
                      alt={`${scale}× preview`}
                      style={scaledSize(image, scale, dpr)}
                    />
                  </span>
                  <figcaption>
                    {image.previous
                      ? `${image.resultLabel ?? "Result"} · ${scale}×`
                      : `${scale}×`}
                  </figcaption>
                </figure>
              )
            )}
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
  size,
}: {
  size: PaneSize;
  before: StagePane | undefined;
  after: StagePane;
  split: boolean;
  beforeScale: number | "actual";
  afterScale: number | "actual";
}) {
  if (before === undefined) {
    return <PaneView pane={after} scale={afterScale} size={size} />;
  }
  if (split) {
    return (
      <>
        <PaneView pane={before} scale={beforeScale} size={size} />
        <PaneView pane={after} scale={afterScale} size={size} />
      </>
    );
  }
  return <PaneView pane={before} scale={beforeScale} size={size} />;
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
}: Pick<EditorFrameProps, "tool" | "status" | "inspector">): Pick<
  EditorFrameProps,
  "status" | "inspector"
> & { damaged: boolean } {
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

const allTools = [...new Set([...pixelTools, ...hdTools].map(([id]) => id))];

function useEditorHotkeys(
  frame: RefObject<HTMLElement | null>,
  { undo, redo }: HistoryActions,
  readout: number | "actual",
  resized: boolean
) {
  const env = useEditorEnv();
  const { store } = env;
  const { choose, available } = useEditorTools();
  const enabled = () => acceptsShortcuts(frame.current);
  const zoomBy = (direction: 1 | -1) => {
    store.setState((state) => ({
      ...state,
      zoom:
        stepZoom(
          cssScale(readout, window.devicePixelRatio),
          direction,
          window.devicePixelRatio
        ) * window.devicePixelRatio,
    }));
  };
  const show = (compare: CompareMode) => {
    store.setState((state) =>
      withCompare(state, state.compare === compare ? "after" : compare, resized)
    );
  };
  useHotkeys(
    [
      ...allTools.map((id) => ({
        hotkey: toolShortcuts[id],
        callback: () => {
          choose(id);
        },
        options: { enabled: () => available(id) && enabled() },
      })),
      {
        hotkey: toolShortcuts.nineSlice,
        callback: () => {
          env.onNineSlice?.();
        },
        options: { enabled: () => env.onNineSlice !== undefined && enabled() },
      },
      {
        hotkey: editorShortcuts.undo,
        callback: undo.handleClick,
        options: { enabled: () => !undo.disabled && enabled() },
      },
      {
        hotkey: editorShortcuts.redo,
        callback: redo.handleClick,
        options: { enabled: () => !redo.disabled && enabled() },
      },
      {
        hotkey: editorShortcuts.zoomIn,
        callback: () => {
          zoomBy(1);
        },
      },
      {
        hotkey: editorShortcuts.zoomInShifted,
        callback: () => {
          zoomBy(1);
        },
      },
      {
        hotkey: editorShortcuts.zoomOut,
        callback: () => {
          zoomBy(-1);
        },
      },
      {
        hotkey: editorShortcuts.fit,
        callback: () => {
          store.setState((state) => ({ ...state, zoom: "fit" }));
        },
      },
      {
        hotkey: editorShortcuts.actual,
        callback: () => {
          store.setState((state) => ({ ...state, zoom: "actual" }));
        },
      },
      {
        hotkey: editorShortcuts.before,
        callback: () => {
          show("before");
        },
      },
      {
        hotkey: editorShortcuts.split,
        callback: () => {
          show("split");
        },
      },
      {
        hotkey: editorShortcuts.back,
        callback: () => {
          leaveEditor(env);
        },
      },
    ],
    {
      enabled,
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      // Every visited tool stays mounted; only the shown one is enabled.
      conflictBehavior: "allow",
    }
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
  const dpr = usePixelRatio();
  const afterScale = isImage(after)
    ? paneScale(zoom, pane, after, dpr, { fitTo })
    : 1;
  const beforeScale = isImage(before)
    ? paneScale(zoom, pane, before, dpr, {
        after: isImage(after) ? after : undefined,
        split,
        fitTo,
      })
    : 1;
  const showBefore = compare === "before" && before !== undefined;
  const readout = showBefore ? beforeScale : afterScale;
  const frame = useRef<HTMLDivElement>(null);
  const history = useHistoryActions(status);
  useEditorHotkeys(frame, history, readout, differentSizes(before, after));
  const zoomed = showBefore ? before : after;
  const attach = useStageViewport({
    image: isImage(zoomed) ? stageSize(zoomed) : undefined,
    pane,
    scale: cssScale(readout, dpr),
  });
  const stage = useCallback(
    (element: HTMLElement | null) => {
      const stopMeasuring = measure(element);
      const detach = attach(element);
      return () => {
        stopMeasuring();
        detach();
      };
    },
    [measure, attach]
  );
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
        <div ref={frame} className="editor-frame" data-tool={tool}>
          <IdentityBar
            active={active}
            draft={draft}
            actions={actions}
            pending={pending}
            loading={loading}
          />
          <div className="editor-viewbar">
            <CompareToggle resized={differentSizes(before, after)} />
            <StatusCapsule history={history} status={status} />
            <ZoomControls readout={readout} />
          </div>
          <div className="editor-stage">
            <fieldset
              ref={stage}
              className="editor-canvas"
              data-split={split}
              data-matte={matte}
              aria-label="Canvas"
              aria-description="Scroll to zoom, drag or use arrow keys to pan."
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard pan belongs to this focusable canvas viewport.
              tabIndex={0}
            >
              <CanvasPanes
                before={split || showBefore ? before : undefined}
                after={after}
                split={split}
                beforeScale={beforeScale}
                afterScale={afterScale}
                size={pane}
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
