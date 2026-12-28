import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Fragment, useId } from "react";
import type { ReactNode } from "react";

import { ariaShortcut, editorShortcuts } from "../../../../shortcuts";
import { stepZoom, zoomLabel } from "../../../editor/store/editor-store";
import type { StageZoom } from "../../../editor/store/editor-store";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import type { ClipMode } from "../../store/clip-editor-store";

import "./clip-editor.css";

export type ClipTone =
  | "approved"
  | "active"
  | "kept"
  | "edit"
  | "review"
  | "choice"
  | "danger";

export function ClipDot({ tone }: { tone: ClipTone }) {
  return <span className="clip-dot" data-tone={tone} aria-hidden="true" />;
}

export interface ClipChip {
  tone: ClipTone;
  title: string;
  detail: string;
}

/** A new surface starts at its name, for keyboards and screen readers. */
function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus({ preventScroll: true });
}

interface ClipPlace {
  /** The first part leads back. */
  trail: readonly [root: string, ...parts: string[]];
  onBack: () => void;
  title: string;
  subtitle: string;
}

/** Breadcrumb over the name of the surface, which takes the focus. */
export function ClipEditorName({ trail, onBack, title, subtitle }: ClipPlace) {
  const [root, ...parts] = trail;
  return (
    <div className="clip-editor-name">
      <nav aria-label="Clip location" className="clip-editor-trail">
        <Button variant="ghost" title={`Back to ${root}`} onClick={onBack}>
          ‹ {root}
        </Button>
        {parts.map((part) => (
          <span key={part}> › {part}</span>
        ))}
      </nav>
      <div>
        <h1 tabIndex={-1} title={title} ref={focusHeading}>
          {title}
        </h1>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}

/** Breadcrumb, name, where the clip comes from and becomes, main action. */
export function ClipEditorHeader({
  chips,
  primary,
  ...place
}: ClipPlace & {
  chips?: readonly [from: ClipChip, to: ClipChip];
  primary?: ReactNode;
}) {
  return (
    <header className="clip-editor-header">
      <ClipEditorName {...place} />
      {chips && (
        <fieldset className="clip-editor-flow" aria-label="Clip state">
          {chips.map(({ tone, title: name, detail }, index) => (
            <Fragment key={name}>
              {index > 0 && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              )}
              <span className="clip-editor-chip">
                <ClipDot tone={tone} />
                <span>
                  <b>{name}</b>
                  <small>{detail}</small>
                </span>
              </span>
            </Fragment>
          ))}
        </fieldset>
      )}
      {primary !== undefined && (
        <div className="clip-editor-primary">{primary}</div>
      )}
    </header>
  );
}

const modes = [
  ["timeline", "Timeline"],
  ["loop", "Loop"],
  ["align", "Align"],
] as const satisfies readonly (readonly [ClipMode, string])[];

/** Mode switch, status bar in the middle, zoom on the right. */
export function ClipModeRow({
  mode,
  onMode,
  disabledReason,
  bar,
  zoom,
}: {
  mode: ClipMode;
  onMode?: (mode: ClipMode) => void;
  /** Says why the other modes are closed, and closes them. */
  disabledReason?: string;
  bar?: ReactNode;
  zoom?: ReactNode;
}) {
  const reasonId = useId();
  const closed = disabledReason !== undefined;
  return (
    <div className="clip-mode-row">
      <div>
        <ToggleGroup
          aria-label="Clip editor mode"
          value={[mode]}
          onValueChange={(next: unknown[]) => {
            // A press on the active mode leaves the approval review for it.
            const picked = modes.find(([id]) => id === (next[0] ?? mode));
            if (picked !== undefined && !closed) {
              onMode?.(picked[0]);
            }
          }}
        >
          {modes.map(([id, label]) => (
            <ToggleGroupItem
              key={id}
              value={id}
              aria-disabled={closed && id !== mode ? true : undefined}
              aria-describedby={closed && id !== mode ? reasonId : undefined}
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {closed && (
          <p id={reasonId} className="clip-mode-reason" title={disabledReason}>
            {disabledReason}
          </p>
        )}
      </div>
      <div>{bar}</div>
      <div>{zoom}</div>
    </div>
  );
}

export function ClipStatusBar({
  tone,
  title,
  detail,
  alert = false,
  children,
}: {
  tone: ClipTone;
  title: string;
  detail: string;
  alert?: boolean;
  /** Actions at the end of the bar. */
  children?: ReactNode;
}) {
  return (
    <section className="clip-status-bar" aria-label="Clip changes">
      <ClipDot tone={tone} />
      <div role={alert ? "alert" : "status"} title={detail}>
        <b>{title}</b>
        <small>{detail}</small>
      </div>
      {children}
    </section>
  );
}

/** Device pixels for the next zoom step from the scale on screen. */
export function zoomStep(scale: number, direction: 1 | -1, dpr: number) {
  return stepZoom(scale / dpr, direction, dpr) * dpr;
}

export function ClipZoom({
  zoom,
  scale,
  onZoom: set,
}: {
  zoom: StageZoom;
  /** Device pixels for one picture pixel now. */
  scale: number;
  onZoom: (zoom: StageZoom) => void;
}) {
  const dpr = usePixelRatio();
  return (
    <fieldset className="clip-zoom" aria-label="Zoom">
      <Button
        variant="ghost"
        aria-label="Actual pixels"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.actual)}
        aria-pressed={zoom === "actual"}
        onClick={() => {
          set("actual");
        }}
      >
        1:1
      </Button>
      <Button
        variant="ghost"
        aria-label="Fit to the stage"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.fit)}
        aria-pressed={zoom === "fit"}
        onClick={() => {
          set("fit");
        }}
      >
        Fit
      </Button>
      <Button
        variant="ghost"
        aria-label="Zoom out"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.zoomOut)}
        onClick={() => {
          set(zoomStep(scale, -1, dpr));
        }}
      >
        −
      </Button>
      <output aria-label="Zoom level">{zoomLabel(scale / dpr, dpr)}</output>
      <Button
        variant="ghost"
        aria-label="Zoom in"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.zoomIn)}
        onClick={() => {
          set(zoomStep(scale, 1, dpr));
        }}
      >
        +
      </Button>
    </fieldset>
  );
}

/** Stage over the bottom panel, inspector cards beside them. */
export function ClipEditorLayout({
  stage,
  panel,
  inspector,
}: {
  stage: ReactNode;
  panel: ReactNode;
  inspector: ReactNode;
}) {
  return (
    <div className="clip-editor-body">
      <div className="clip-editor-work">
        {stage}
        {panel}
      </div>
      <div className="clip-editor-side">{inspector}</div>
    </div>
  );
}
