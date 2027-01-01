import { useId, useRef } from "react";
import type { ReactNode } from "react";

import { useNextStepFocus } from "../../../../shortcuts";
import type { ActionStatus } from "../tileset-models";
import { TilesetsButton } from "./controls";

export function Inspector({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <aside className="tilesets-inspector" aria-label={title}>
      <header>
        <h2 title={title}>{title}</h2>
        <span>{note}</span>
      </header>
      {children}
    </aside>
  );
}

export function InspectorSection({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className={`tilesets-inspector-section ${className}`}
      aria-labelledby={id}
    >
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}

const checkMarks = {
  pass: { path: "M4 8.5l3 3 5-6.5", said: "Passed" },
  fail: { path: "M5 5l6 6M11 5l-6 6", said: "Failed" },
  look: {
    path: "M1.5 8C4 4 12 4 14.5 8 12 12 4 12 1.5 8zM8 7v2",
    said: "Your call",
  },
  wait: { path: "M5 8h6", said: "Not checked" },
} as const;

export interface Check {
  label: string;
  state: keyof typeof checkMarks;
  detail?: string;
  note?: string;
  action?: ReactNode;
}

export function CheckList({ checks }: { checks: readonly Check[] }) {
  return (
    <ul className="tilesets-checks">
      {checks.map(({ label, state, detail, note, action }) => (
        <li key={label} data-state={state}>
          <svg viewBox="0 0 16 16" width="16" height="18" aria-hidden="true">
            <path d={checkMarks[state].path} />
          </svg>
          <div>
            <p>
              <span>{label}</span>
              <span className="sr-only">: {checkMarks[state].said}. </span>
              {detail !== undefined && <span>{detail}</span>}
            </p>
            {note !== undefined && <p>{note}</p>}
          </div>
          {action}
        </li>
      ))}
    </ul>
  );
}

export function FactList({
  facts,
}: {
  facts: readonly { label: string; value: string }[];
}) {
  return (
    <dl className="tilesets-facts">
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd title={value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface FooterAction {
  label: string;
  handleClick: () => void;
  pending?: boolean;
  disabledReason?: string;
}

/** A button that starts a step. One step runs at a time. */
export function stepButton<A extends string>(
  status: ActionStatus<A>,
  onAction: (action: A) => void,
  action: A,
  label: string
): FooterAction {
  const pending = status.pending === action;
  return {
    label,
    pending,
    disabledReason:
      status.pending === undefined || pending
        ? undefined
        : "Wait for the current step to finish.",
    handleClick: () => {
      onAction(action);
    },
  };
}

/** Asks the AI for the candidate again. */
export function remakeButton(
  status: ActionStatus<string>,
  onRemake: (action: "remake") => void
): FooterAction {
  const button = stepButton(
    status,
    () => {
      onRemake("remake");
    },
    "remake",
    "Make this candidate again"
  );
  return {
    ...button,
    disabledReason: button.disabledReason ?? status.aiUnavailable,
  };
}

/** The buttons a screen ends with, and what pressing them does. */
export function InspectorFooter({
  primary,
  secondary,
  note,
  error,
  goesOn = false,
}: {
  primary?: FooterAction;
  secondary?: FooterAction | readonly FooterAction[];
  note?: string;
  error?: string;
  /** The step before this screen was a button that is gone. */
  goesOn?: boolean;
}) {
  const surface = useRef<HTMLElement>(null);
  useNextStepFocus(
    surface,
    goesOn && primary !== undefined && primary.disabledReason === undefined
  );
  return (
    <footer
      ref={surface}
      className="tilesets-inspector-footer"
      data-next-step=""
    >
      {primary && (
        <TilesetsButton
          tone="action"
          onClick={primary.handleClick}
          pending={primary.pending}
          disabledReason={primary.disabledReason}
        >
          {primary.label}
        </TilesetsButton>
      )}
      {(secondary === undefined ? [] : [secondary].flat()).map(
        ({ label, handleClick, pending, disabledReason }) => (
          <TilesetsButton
            key={label}
            onClick={handleClick}
            pending={pending}
            disabledReason={disabledReason}
          >
            {label}
          </TilesetsButton>
        )
      )}
      {error !== undefined && <p role="alert">{error}</p>}
      {note !== undefined && <p>{note}</p>}
    </footer>
  );
}
