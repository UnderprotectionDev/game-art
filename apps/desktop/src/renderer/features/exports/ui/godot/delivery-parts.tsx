import { Button } from "@gameartcraft/ui/components/button";
import { cn } from "@gameartcraft/ui/lib/utils";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";

import "./delivery-parts.css";

/** The parts every screen of Paper's 13 · Godot Delivery is made of. */

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus({ preventScroll: true });
}

const fileName = /(?<name>[\w./-]+\.(?:png|tres|json))(?!\w)/u;

/** A name that may break after its joins, not inside a word. */
export function BreakableName({ name }: { name: string }) {
  return name.split(/(?<=[_/(])|(?=\.)/u).map((part, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- The parts of one name never move.
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/** Text with its file names set apart. The UI font pulls the dot of
 * "walk.tres" into the "k". */
export function FileText({ text }: { text: string }) {
  return text.split(fileName).map((part, index) =>
    index % 2 === 1 ? (
      // oxlint-disable-next-line react/no-array-index-key -- The parts of one text never move.
      <span key={index} className="godot-file-name">
        <BreakableName name={part} />
      </span>
    ) : (
      // oxlint-disable-next-line react/no-array-index-key -- The parts of one text never move.
      <Fragment key={index}>{part}</Fragment>
    )
  );
}

export function DeliveryScreen({
  label,
  trail,
  onLeave,
  onBack,
  title,
  focusKey = title,
  summary,
  viewer,
  evidence,
  ledger,
  rail,
}: {
  label: string;
  /** The first part leads back. */
  trail: readonly [root: string, ...parts: string[]];
  onLeave: () => void;
  /** Makes the second part lead back too. */
  onBack?: () => void;
  title: string;
  focusKey?: string;
  summary: string;
  viewer: ReactNode;
  evidence: ReactNode;
  ledger: ReactNode;
  rail: ReactNode;
}) {
  const [root, ...parts] = trail;
  return (
    <section className="godot-screen" aria-label={label}>
      <div className="godot-bench">
        <header className="godot-heading">
          <nav aria-label="Delivery location">
            <Button variant="ghost" title={`Back to ${root}`} onClick={onLeave}>
              {root}
            </Button>
            {parts.map((part, index) => (
              <span key={part}>
                {" › "}
                {index === 0 && onBack !== undefined ? (
                  <Button
                    variant="ghost"
                    title={`Back to ${part}`}
                    onClick={onBack}
                  >
                    {part}
                  </Button>
                ) : (
                  part
                )}
              </span>
            ))}
          </nav>
          <div>
            {/* A new state starts at its name, for keyboards and readers. */}
            <h1 key={focusKey} tabIndex={-1} ref={focusHeading}>
              {title}
            </h1>
            <output>
              <FileText text={summary} />
            </output>
          </div>
        </header>
        <div className="godot-inspector">
          {viewer}
          <div className="godot-evidence">{evidence}</div>
        </div>
        {ledger}
      </div>
      <aside className="godot-rail" aria-label="Delivery">
        {rail}
      </aside>
    </section>
  );
}

/** The frame around the picture side. `toolbar` holds a title or tabs. */
export function ViewerPanel({
  label,
  toolbar,
  hint,
  controls,
  children,
}: {
  label: string;
  toolbar: ReactNode;
  hint?: string;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="godot-viewer" aria-label={label}>
      <header>
        {toolbar}
        <span>{hint}</span>
        {controls}
      </header>
      <div className="godot-stage">{children}</div>
    </section>
  );
}

/** The last tile fills what is left. */
export function EvidenceTile({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="godot-tile" aria-label={title}>
      <header>
        <h2>{title}</h2>
        {note !== undefined && <span>{note}</span>}
      </header>
      {children}
    </section>
  );
}

const results = {
  pass: ["Pass", "m5 12.5 4.5 4.5L19 7.5"],
  changes: ["Changes", "M7 17 17 7M7 7h10v10"],
  new: ["New file", "M12 5v14M5 12h14"],
  same: ["Same", "M5 9h14M5 15h14"],
  old: ["Still old", "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18"],
  fail: ["Fail", "M7 7l10 10M17 7 7 17"],
  pending: ["Pending", "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18"],
  unseen: ["Not seen", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12h8"],
} as const;
export type ResultKind = keyof typeof results;

export function ResultBadge({
  kind,
  label,
}: {
  kind: ResultKind;
  label?: string;
}) {
  const [fallback, glyph] = results[kind];
  return (
    <span className="godot-badge" data-kind={kind}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={glyph} />
      </svg>
      {label ?? fallback}
    </span>
  );
}

export interface LedgerRow {
  /** Names the row; a file name, a path or plain words. */
  name: string;
  /** The columns between the name and the result. */
  cells: readonly string[];
  kind: ResultKind;
  label?: string;
  /** Asks for the result in place of the badge. */
  choice?: ReactNode;
  /** Something the delivery leaves alone or can't see. */
  quiet?: boolean;
}

const isPath = (name: string) => /[._/]/u.test(name.replace(/^…/u, ""));

/** As many rows as fit in the ledger. */
const roomForRows = 5;
const rowHeight = 44;
const headHeight = 35;

/** One character of a path, and the widest the names may get for them. */
const pathCharacter = 9;
const widestName = 350;

/** Wide enough for the longest path, which names the file at its end. */
function widthForNames(rows: readonly LedgerRow[], least: number) {
  const paths = rows.map(({ name }) => (isPath(name) ? name.length : 0));
  const longest = Math.ceil(Math.max(0, ...paths) * pathCharacter);
  return Math.max(least, Math.min(widestName, longest));
}

/** Scrolls the ledger alone, never the page around it. */
function keepInView(row: HTMLTableRowElement | null) {
  const rows = row?.closest(".godot-ledger-rows");
  if (row && rows) {
    rows.scrollTop = row.offsetTop - headHeight - rowHeight;
  }
}

function LedgerRowCells({
  row: { name, cells, kind, label, choice, quiet = false },
  columns,
  decorative,
  follow = false,
}: {
  row: LedgerRow;
  columns: readonly string[];
  /** Stands for rows that a screen reader finds in the table. */
  decorative?: boolean;
  /** Keeps this row in view. */
  follow?: boolean;
}) {
  return (
    <tr
      data-kind={kind}
      data-quiet={quiet || undefined}
      aria-hidden={decorative}
      ref={follow ? keepInView : undefined}
    >
      <th scope="row" title={name} data-path={isPath(name) || undefined}>
        <bdi>{name}</bdi>
      </th>
      {cells.map((cell, index) => (
        <td
          key={columns[index + 1]}
          title={cell}
          data-path={cell.startsWith("res://") || undefined}
        >
          {cell.startsWith("res://") ? <bdi>{cell}</bdi> : cell}
        </td>
      ))}
      <td>{choice ?? <ResultBadge kind={kind} label={label} />}</td>
    </tr>
  );
}

/** More files than fit. The ones that don't are summed up until the user
 * scrolls, and what isn't a file of the delivery stays at the foot. */
function split(
  rows: readonly LedgerRow[],
  scrolls: boolean,
  more: ((hidden: readonly LedgerRow[]) => LedgerRow) | undefined
): {
  files: readonly LedgerRow[];
  foot: readonly LedgerRow[];
  more?: LedgerRow;
} {
  if (!scrolls) {
    return { files: rows, foot: [] };
  }
  const last =
    rows.findLastIndex(({ quiet, name }) => quiet !== true || isPath(name)) + 1;
  // At least three files show, so only what is left of the room stays.
  const stays = Math.max(1, roomForRows - Math.min(last, 3) - 1);
  const foot = rows.slice(last, last + stays);
  const files = [...rows.slice(0, last), ...rows.slice(last + stays)];
  const hidden = files.slice(roomForRows - foot.length - 1);
  return { files, foot, more: hidden.length > 0 ? more?.(hidden) : undefined };
}

export function DeliveryLedger({
  title,
  description,
  count,
  stopped = false,
  columns,
  nameWidth = 230,
  secondWidth,
  thirdWidth,
  resultWidth = 160,
  rows,
  more,
  follow,
}: {
  title: string;
  description: string;
  count: string;
  stopped?: boolean;
  /** One name for each column, the result included. */
  columns: readonly string[];
  nameWidth?: number;
  /** Fixes the column after the name; the columns share the room without. */
  secondWidth?: number;
  /** Fixes the column after that one. */
  thirdWidth?: number;
  resultWidth?: number;
  rows: readonly LedgerRow[];
  /** Sums up the files that don't fit. */
  more?: (hidden: readonly LedgerRow[]) => LedgerRow;
  /** The name of the row to keep in view. */
  follow?: string;
}) {
  const [atTop, setAtTop] = useState(true);
  const scrolls = rows.length > roomForRows;
  const parts = split(rows, scrolls, more);
  return (
    <section
      className="godot-ledger"
      aria-label={title}
      data-stopped={stopped || undefined}
    >
      <header>
        <h2>{title}</h2>
        <p>{description}</p>
        <span>{count}</span>
      </header>
      <div
        className="godot-ledger-rows"
        {...(scrolls && {
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Arrow keys scroll the rows.
          tabIndex: 0,
          role: "group",
          "aria-label": `${title}, all rows`,
          onScroll: ({ currentTarget }) => {
            setAtTop(currentTarget.scrollTop === 0);
          },
        })}
      >
        <table>
          <colgroup>
            <col style={{ width: 16 + widthForNames(rows, nameWidth) + 12 }} />
            {columns.slice(1, -1).map((column, index) => {
              const width = [secondWidth, thirdWidth].at(index);
              return (
                <col
                  key={column}
                  style={
                    width === undefined ? undefined : { width: width + 12 }
                  }
                />
              );
            })}
            <col style={{ width: resultWidth + 16 }} />
          </colgroup>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {parts.files.map((row) => (
              <LedgerRowCells
                key={row.name}
                {...{ row, columns }}
                follow={row.name === follow}
              />
            ))}
          </tbody>
          {scrolls && (
            <tfoot>
              {parts.more && atTop && (
                <LedgerRowCells decorative row={parts.more} columns={columns} />
              )}
              {parts.foot.map((row) => (
                <LedgerRowCells key={row.name} {...{ row, columns }} />
              ))}
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

/** `heading` names the state; `overline` names a list below it. */
export function RailSection({
  heading,
  overline,
  grow = false,
  children,
}: {
  heading?: string;
  overline?: string;
  grow?: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      className="godot-rail-section"
      aria-label={heading ?? overline}
      data-grow={grow || undefined}
      data-list={overline === undefined ? undefined : true}
    >
      {heading !== undefined && (
        <h2>
          <FileText text={heading} />
        </h2>
      )}
      {overline !== undefined && <h3>{overline}</h3>}
      {children}
    </section>
  );
}

/** The buttons at the foot of the rail, and one line under them. */
export function RailActions({
  note,
  children,
}: {
  note?: string;
  children: ReactNode;
}) {
  return (
    <footer className="godot-rail-actions">
      {children}
      {note !== undefined && <p>{note}</p>}
    </footer>
  );
}

export type RailTone = "neutral" | "success" | "warning" | "danger" | "info";

export function PathWell({
  file,
  folder,
  status,
  tone = "neutral",
}: {
  file: string;
  folder: string;
  status?: string;
  tone?: RailTone;
}) {
  return (
    <div className="godot-path" data-tone={tone}>
      <div>
        <strong title={file}>{file}</strong>
        <span title={folder}>{folder}</span>
      </div>
      {status !== undefined && (
        <p>
          <i aria-hidden="true" />
          <span>
            <FileText text={status} />
          </span>
        </p>
      )}
    </div>
  );
}

/** Keeps the place of the path while no folder is chosen. */
export function EmptyPathWell({ children }: { children: ReactNode }) {
  return <p className="godot-path-empty">{children}</p>;
}

const noteGlyphs = {
  info: "M12 11v8M12 5h.01",
  warning: "M12 5v8M12 19h.01",
  danger: "M12 5v8M12 19h.01",
} as const;

export function RailNote({
  title,
  tone = "info",
  children,
}: {
  title: string;
  tone?: keyof typeof noteGlyphs;
  children: string;
}) {
  return (
    <div
      className="godot-note"
      data-tone={tone}
      role={tone === "danger" ? "alert" : undefined}
    >
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={noteGlyphs[tone]} />
        </svg>
      </span>
      <div>
        <strong>
          <FileText text={title} />
        </strong>
        <p>
          <FileText text={children} />
        </p>
      </div>
    </div>
  );
}

export interface Fact {
  label: string;
  value: string;
  tone?: "info";
}

export function FactRows({ rows }: { rows: readonly Fact[] }) {
  return (
    <dl className="godot-facts">
      {rows.map(({ label, value, tone }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd data-tone={tone}>
            {value.split(/(?<=\/)/u).map((part, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- The parts of one path never move.
              <Fragment key={index}>
                {part}
                <wbr />
              </Fragment>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The frame of evidence we can't see ourselves. */
export function DashedBox({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("godot-dashed", className)}>{children}</div>;
}
