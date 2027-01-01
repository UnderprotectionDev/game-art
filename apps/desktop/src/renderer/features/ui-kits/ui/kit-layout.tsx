import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useRef } from "react";
import type { ReactNode } from "react";

import { ApprovalPlacement } from "../../candidates/ui/approval-placement";
import { pieceLabel } from "./composer-model";

import "./kit-layout.css";

export const kitPieces = pieceLabel;

export type KitPiece = keyof typeof kitPieces;
export interface KitPicture {
  src?: string;
  width: number;
  height: number;
}

export function KitImage({
  picture,
  zoom = 1,
  alt = "",
}: {
  picture?: KitPicture;
  zoom?: number;
  alt?: string;
}) {
  return picture?.src === undefined ? null : (
    <img
      className="kit-pixel-image"
      src={picture.src}
      alt={alt}
      width={picture.width * zoom}
      height={picture.height * zoom}
      draggable={false}
    />
  );
}

export function KitInspectorSection({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section className="kit-inspector-section">
      <header>
        <h2>{title}</h2>
        {detail !== undefined && <code>{detail}</code>}
      </header>
      {children}
    </section>
  );
}

export interface KitRow {
  piece: KitPiece;
  status: string;
  tone?: "review" | "approved" | "missing" | "failed";
  picture?: ReactNode;
  open?: () => void;
}

/** Where the job of a piece stands while it has no picture to review. */
export function unfinishedPiece(
  job: GenerationJob
): Pick<KitRow, "status" | "tone"> {
  if (job.canCancel) {
    return { status: job.paused ? "Not sent yet" : "Drawing", tone: "missing" };
  }
  const has = (...statuses: GenerationJob["slots"][number]["status"][]) =>
    job.slots.some(({ status }) => statuses.includes(status));
  if (has("failed", "preparationFailed")) {
    return { status: "Failed · can be retried", tone: "failed" };
  }
  return has("unknown")
    ? { status: "Outcome unknown", tone: "failed" }
    : { status: "Cancelled", tone: "missing" };
}

function KitRailRow({ row, selected }: { row: KitRow; selected: boolean }) {
  const contents = (
    <>
      <span className="kit-rail-image">{row.picture}</span>
      <span className="kit-row-copy">
        <strong>{kitPieces[row.piece]}</strong>
        <span data-tone={row.tone}>{row.status}</span>
      </span>
    </>
  );
  return row.open ? (
    <Button
      variant="ghost"
      className="kit-rail-row"
      aria-pressed={selected}
      onClick={() => {
        row.open?.();
      }}
    >
      {contents}
    </Button>
  ) : (
    <div className="kit-rail-row" data-selected={selected}>
      {contents}
    </div>
  );
}

export function KitLayout({
  name,
  crumb,
  heading,
  headEnd,
  place,
  rows,
  selected,
  back,
  stage,
  tray,
  trayTitle,
  trayNote,
  inspector,
}: {
  name: string;
  crumb: string;
  heading: string;
  /** Opposite the heading. */
  headEnd?: ReactNode;
  place: "jobs" | "library";
  rows: readonly KitRow[];
  selected?: KitPiece;
  back: () => void;
  stage: ReactNode;
  tray: ReactNode;
  trayTitle: string;
  trayNote: string;
  inspector: ReactNode;
}) {
  const approved = rows.filter(({ tone }) => tone === "approved").length;
  const approval = useRef<HTMLDivElement>(null);
  return (
    <div className="kit-layout">
      <aside aria-label="Kit pieces" className="kit-rail">
        <header className="kit-rail-heading">
          <Button
            variant="ghost"
            size="compact"
            onClick={back}
            className="kit-library-back"
            aria-label={place === "jobs" ? "All Jobs" : undefined}
          >
            {place === "jobs" ? "‹ All jobs" : "‹ All Assets"}
          </Button>
          <code>{place === "jobs" ? "1 kit" : "UI kit"}</code>
        </header>
        <div className="kit-rail-card">
          <div className="kit-progress">
            <div>
              <h2>{name}</h2>
              <span>
                {approved} of {rows.length} approved
              </span>
            </div>
            <ol aria-hidden="true">
              {rows.map(({ piece, tone }) => (
                <li key={piece} data-approved={tone === "approved"} />
              ))}
            </ol>
          </div>
          {rows.map((row) => (
            <KitRailRow
              key={row.piece}
              row={row}
              selected={row.piece === selected}
            />
          ))}
        </div>
      </aside>
      <section className="kit-centre">
        <header className="kit-review-heading">
          <div>
            <code>{crumb}</code>
            <h1>{heading}</h1>
          </div>
          {headEnd}
        </header>
        <div className="kit-stage">{stage}</div>
        <header className="kit-tray-heading">
          <h2>{trayTitle}</h2>
          <span>{trayNote}</span>
        </header>
        <div className="kit-tray">{tray}</div>
      </section>
      <aside aria-label="Kit inspector" className="kit-inspector approval-host">
        <ApprovalPlacement value={approval}>{inspector}</ApprovalPlacement>
        <div className="approval-outlet" ref={approval} />
      </aside>
    </div>
  );
}
