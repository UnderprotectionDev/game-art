import type { SpriteSheet } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@gameartcraft/ui/components/select";
import type { ReactNode } from "react";

import { dims } from "../../../editor/ui/workspace/editor-env";
import { BlockedApprove } from "../../../editor/ui/workspace/editor-frame";
import { paintCell } from "../../canvas/sheet-painter";
import {
  frameRanges,
  pendingFrame,
  pendingNote,
  sheetCells,
} from "../../store/sheet-cells";
import type { SheetRevision } from "../../store/sheet-store";
import { useClipEditor } from "../clip-editor/clip-editor-env";
import { ClipDot } from "../clip-editor/clip-editor-shell";
import { useSheet } from "./sheet-env";

interface Fact {
  label: string;
  value: string;
  title?: string;
}

function Facts({ rows }: { rows: readonly Fact[] }) {
  return (
    <dl className="sheet-facts">
      {rows.map(({ label, value, title }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd title={title}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function identityFacts({ track }: SpriteSheet): Fact[] {
  const { canvas, frames, root } = track;
  const { cells, gaps } = sheetCells(frames);
  const hidden = frameRanges(gaps.flatMap((gap) => gap.frames));
  return [
    { label: "Cells", value: `${cells.length} × ${dims(canvas, " px")}` },
    {
      label: "Order",
      value: frameRanges(cells.map(({ id }) => id)).join(", "),
    },
    {
      label: "Left out",
      value: hidden.length === 0 ? "none" : `${hidden.join(", ")}, hidden`,
    },
    { label: "Pivot", value: `${root.x}, ${root.y} in each` },
  ];
}

function fileFacts(sheet: SpriteSheet): Fact[] {
  if (sheet.failure !== null) {
    return [{ label: "PNG", value: "not prepared yet" }];
  }
  return [
    { label: "Name", value: sheet.file.name, title: sheet.file.path },
    { label: "Size", value: `${sheet.width} × ${sheet.height} px` },
    { label: "Colours", value: `${sheet.colours}, RGBA` },
    {
      label: "Edges",
      value: sheet.hardEdges
        ? "fully clear or solid"
        : "some pixels are partly clear",
    },
  ];
}

export function SheetThumbnail() {
  const { sheet, grid, painted } = useSheet();
  return (
    <canvas
      aria-hidden="true"
      {...sheet.track.canvas}
      ref={painted((canvas, image) => {
        paintCell(canvas, image, grid, 0);
      })}
    />
  );
}

function RevisionSelect({
  value,
  revisions,
  onPick,
}: {
  value: string;
  /** Oldest first; the last one is active. */
  revisions: readonly SheetRevision[];
  onPick: (revision: SheetRevision) => void;
}) {
  const { names } = useClipEditor();
  const active = revisions.at(-1);
  const label = (revision: SheetRevision) => (
    <span className="sheet-revision">
      <b>
        {names.asset}/R{revision.number}
      </b>
      {revision === active && <span> active</span>}
    </span>
  );
  const selected = revisions.find(({ revisionId }) => revisionId === value);
  return (
    <Select
      value={value}
      onValueChange={(id) => {
        const picked = revisions.find(({ revisionId }) => revisionId === id);
        if (picked !== undefined) {
          onPick(picked);
        }
      }}
    >
      <SelectTrigger className="sheet-revision-select" aria-label="Revision">
        {selected && label(selected)}
      </SelectTrigger>
      <SelectContent align="start" className="w-max min-w-(--anchor-width)">
        {revisions.toReversed().map((revision) => (
          <SelectItem key={revision.revisionId} value={revision.revisionId}>
            {label(revision)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function PendingEdit({
  sheet: { revisions },
  onOpenFrame,
}: {
  sheet: SpriteSheet;
  onOpenFrame: (frame: number) => void;
}) {
  const { changes, edit } = useClipEditor().document;
  if (changes.length === 0) {
    return null;
  }
  const active = revisions.at(-1)?.number ?? 0;
  const frame = pendingFrame(changes, edit);
  return (
    <section className="sheet-pending" aria-label="Not in this sheet">
      <h2>NOT IN THIS SHEET</h2>
      <p>
        <ClipDot tone="edit" />
        <b>
          Working edit · {changes.length}{" "}
          {changes.length === 1 ? "change" : "changes"}
        </b>
      </p>
      <p>
        {pendingNote(changes, {
          active: `R${active}`,
          next: `R${active + 1}`,
        })}
      </p>
      {frame !== undefined && (
        <Button
          variant="link"
          onClick={() => {
            onOpenFrame(frame);
          }}
        >
          Open F{frame} in the clip →
        </Button>
      )}
    </section>
  );
}

/** What the sheet is made from, its file, and where to go next. */
export function SheetRail({
  sheet,
  thumbnail,
  revision,
  revisions,
  onPick,
  onOpenFrame,
  onDeliver,
  onBack,
}: {
  /** Missing while it is packed and when it can't be read. */
  sheet?: SpriteSheet;
  thumbnail?: ReactNode;
  revision: SheetRevision;
  revisions: readonly SheetRevision[];
  onPick: (revision: SheetRevision) => void;
  onOpenFrame: (frame: number) => void;
  onDeliver: () => void;
  onBack: () => void;
}) {
  const { names } = useClipEditor();
  return (
    <aside className="sheet-rail" aria-label="Sheet details">
      <section aria-label="Clip">
        <div className="sheet-identity">
          <div>{thumbnail}</div>
          <div>
            <span className="sheet-approved">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M4 12l6 6L20 6" />
              </svg>
              Approved
            </span>
            <strong title={names.clip}>{names.clip}</strong>
            <RevisionSelect
              value={revision.revisionId}
              revisions={revisions}
              onPick={onPick}
            />
          </div>
        </div>
        {sheet && <Facts rows={identityFacts(sheet)} />}
        <p>
          Always built from an approved Revision. To change a frame, edit the
          clip.
        </p>
      </section>
      {sheet && (
        <>
          <section aria-label="File">
            <h2>FILE</h2>
            <Facts rows={fileFacts(sheet)} />
          </section>
          <PendingEdit sheet={sheet} onOpenFrame={onOpenFrame} />
        </>
      )}
      <footer>
        {sheet?.failure === null ? (
          <Button onClick={onDeliver}>Continue to Godot…</Button>
        ) : (
          <BlockedApprove
            size="default"
            label="Continue to Godot…"
            reason="The sheet has to be ready first."
          />
        )}
        <Button variant="secondary" onClick={onBack}>
          Back to clip
        </Button>
      </footer>
    </aside>
  );
}
