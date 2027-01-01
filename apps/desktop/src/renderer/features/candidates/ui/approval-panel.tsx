import type { Candidate, Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { DialogClose, DialogTitle } from "@gameartcraft/ui/components/dialog";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  FileX,
  Layers2,
  LockKeyhole,
  SquarePlus,
  X,
} from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { usePixelStats } from "../../editor/ui/workspace/editor-current";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { scaledSize, usePixelRatio } from "../../image-viewer/ui/preview-scale";
import type { PreparedSelection } from "./prepared-selection";

type Size = Pick<Candidate, "width" | "height">;

export type SavedApproval = NonNullable<
  Project["generationRecords"][number]["approvedRevision"]
>;

export interface CorrectionParent {
  identity: SavedApproval;
  png: string;
  size?: Size;
  label?: string;
}

export interface ApprovalBlock {
  title: string;
  detail: string;
  stale?: boolean;
  canPrepare?: boolean;
  /** The saved image is fine; only its size still has to be settled. */
  kind?: "size" | "answers";
  prepareLabel?: string;
}

/** Whether the blocked image is ready now; "elsewhere" when another view took
 * over, so the panel closes. */
export type PrepareResult = boolean | "elsewhere";

interface Raster {
  png?: string;
  size: Size;
}

const dimensions = ({ width, height }: Size) => `${width} × ${height} px`;

function RasterPreview({
  image,
  alt,
  scale,
}: {
  image: Raster;
  alt: string;
  scale: number;
}) {
  const { png, size } = image;
  const dpr = usePixelRatio();
  return (
    <div className="approval-raster">
      {png === undefined ? (
        <FileX aria-hidden="true" />
      ) : (
        <img
          src={png}
          alt={alt}
          style={{
            ...scaledSize(size, scale, dpr),
            imageRendering:
              Math.max(size.width, size.height) <= 128 ? "pixelated" : "auto",
          }}
        />
      )}
    </div>
  );
}

/** The largest whole scale the card's frame holds, up to 3×. */
function frameScale({ width, height }: Raster["size"], dpr: number) {
  return Math.max(
    1,
    Math.floor(Math.min(3 * dpr, (106 * dpr) / Math.max(width, height)))
  );
}

function ResultPreview({
  image,
  stale = false,
  title = "Prepared result",
}: {
  image: Raster;
  stale?: boolean;
  title?: string;
}) {
  const dpr = usePixelRatio();
  const longest = Math.max(image.size.width, image.size.height);
  const available = image.png !== undefined;
  const scale = frameScale(image.size, dpr);
  return (
    <div className="approval-result">
      <RasterPreview image={image} alt="Candidate to approve" scale={scale} />
      <div>
        <strong>
          {stale && available ? "Previous preview" : null}
          {!stale && available ? title : null}
          {available ? null : "PNG missing"}
        </strong>
        <p className="approval-mono">
          {available ? "" : "Expected "}
          {stale && available ? "Out of date" : dimensions(image.size)}
          {available && longest <= 106 * dpr ? ` · ${scale}×` : ""}
        </p>
        {available && longest <= 64 && (
          <div className="approval-actual">
            <img
              src={image.png}
              alt=""
              style={scaledSize(image.size, 1, dpr)}
            />
            <span>1:1</span>
          </div>
        )}
      </div>
    </div>
  );
}

function CorrectionPreview({
  parent,
  image,
  label,
}: {
  parent: CorrectionParent;
  image: Raster;
  label: string;
}) {
  const dpr = usePixelRatio();
  const parentSize = parent.size;
  const longest = Math.max(
    parentSize?.width ?? 0,
    parentSize?.height ?? 0,
    image.size.width,
    image.size.height
  );
  const sameScale = parentSize !== undefined && longest <= 128 * dpr;
  const scale = sameScale
    ? Math.max(1, Math.floor(Math.min(4 * dpr, (130 * dpr) / longest)))
    : 1;
  return (
    <>
      <div className="approval-compare">
        <figure>
          <RasterPreview
            image={{ png: parent.png, size: parentSize ?? image.size }}
            alt="Previous approved Revision"
            scale={scale}
          />
          <figcaption>
            <strong>{parent.label ?? "Previous approved Revision"}</strong>
            {parentSize && <span>{dimensions(parentSize)}</span>}
          </figcaption>
        </figure>
        <figure>
          <RasterPreview
            image={image}
            alt="Candidate to approve"
            scale={scale}
          />
          <figcaption>
            <strong>{label} · proposed</strong>
            <span>{dimensions(image.size)}</span>
          </figcaption>
        </figure>
      </div>
      <p className="approval-compare-note">
        {sameScale
          ? `Both shown at ${scale}× to compare their size.`
          : "Previews fit to frame."}
      </p>
    </>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return <dl className="approval-facts">{children}</dl>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ApprovalNotice({
  title,
  children,
  tone,
  footer,
}: {
  title: string;
  children: ReactNode;
  tone: "warning" | "error";
  footer?: ReactNode;
}) {
  const Icon = tone === "warning" ? AlertTriangle : AlertCircle;
  return (
    <div
      className="approval-notice"
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      <span className="approval-tile">
        <Icon aria-hidden="true" />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
        {footer}
      </div>
    </div>
  );
}

function approvalTitle(label: string, saved: boolean) {
  return saved ? `${label} approved` : `Approve ${label}`;
}

export function ApprovalHeading({
  action,
  label,
  location,
  focus,
  saved,
  pending,
}: {
  action: string;
  label: string;
  location?: string;
  focus: RefObject<HTMLHeadingElement | null>;
  saved: boolean;
  pending: boolean;
}) {
  const title = pending ? `Saving ${label}` : approvalTitle(label, saved);
  return (
    <header className="approval-heading">
      <DialogTitle ref={focus} tabIndex={-1}>
        <span className="sr-only">{action}</span>
        <span aria-hidden="true">{title}</span>
      </DialogTitle>
      {location !== undefined && (
        <span className="approval-mono">{location}</span>
      )}
      {saved && (
        <DialogClose
          render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}
        >
          <X aria-hidden="true" />
        </DialogClose>
      )}
    </header>
  );
}

/** A picture that already has its sprite size is kept pixel for pixel. */
function keepsSize({
  inputCandidate,
  settings: { targetSize },
}: NonNullable<PreparedSelection["preview"]>) {
  return (
    inputCandidate.width === targetSize.width &&
    inputCandidate.height === targetSize.height
  );
}

function gridUncertain(preview: NonNullable<PreparedSelection["preview"]>) {
  return (
    !keepsSize(preview) &&
    !preview.gridDetectionSkipped &&
    preview.settings.detectedGrid === null &&
    preview.settings.manualGrid === null
  );
}

function binaryAlpha(transparent: number) {
  return transparent > 0 ? "Binary alpha" : "Opaque";
}

function PixelFacts({
  image,
  hasAlpha,
  saved,
  stale,
}: {
  image: Raster;
  hasAlpha: boolean;
  saved: boolean;
  stale: boolean;
}) {
  const stats = usePixelStats(
    Math.max(image.size.width, image.size.height) <= 128 ? image.png : undefined
  );
  if (image.png === undefined) {
    return "Not checked";
  }
  if (stale) {
    return "Recheck needed";
  }
  if (stats.data === undefined) {
    return hasAlpha ? "PNG · alpha present" : "PNG · opaque";
  }
  const { transparent, partial, opaque, colors } = stats.data;
  const count = `${colors.size} ${colors.size === 1 ? "color" : "colors"}`;
  if (partial > 0 && opaque === 0) {
    return `No fully opaque pixels · ${count}`;
  }
  if (saved) {
    return count;
  }
  const alpha = partial > 0 ? "Partial alpha" : binaryAlpha(transparent);
  return `${alpha} · ${count}`;
}

function gridDescription(preview: PreparedSelection["preview"]) {
  if (gridUncertain(preview)) {
    return "Uncertain";
  }
  if (preview.settings.manualGrid !== null) {
    return "Manual";
  }
  return preview.gridDetectionSkipped || keepsSize(preview)
    ? "Already at target size"
    : "No warning";
}

function ReceiptIdentity({
  saved,
  image,
  assetName,
  tags,
}: {
  saved: SavedApproval;
  image?: Raster;
  assetName?: string;
  tags: string[];
}) {
  const dpr = usePixelRatio();
  return (
    <div className="approval-result">
      {image && (
        <RasterPreview
          image={image}
          alt="Approved Revision"
          scale={frameScale(image.size, dpr)}
        />
      )}
      <div className="approval-receipt">
        <output className="sr-only">Approval saved</output>
        <Badge variant="success">
          <Check aria-hidden="true" />
          Approved
        </Badge>
        <strong title={saved.assetId} className="approval-receipt-asset">
          {assetName ?? `Asset ${shortId("A", saved.assetId)}`}
        </strong>
        <p
          title={saved.revisionId}
          className="approval-receipt-revision approval-mono"
        >
          {shortId("A", saved.assetId)}/{shortId("R", saved.revisionId)} ·
          active
        </p>
        {tags.length > 0 && (
          <ul className="library-tag-row" aria-label="Saved tags">
            {tags.map((tag) => (
              <li key={tag} className="library-tag-chip" title={tag}>
                <span className="truncate">{tag}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PreflightFacts({
  candidate,
  image,
  selection,
  correction,
  reference,
  saved,
  blocked,
  stale,
  contextOnly,
}: {
  candidate: Candidate;
  image: Raster;
  selection?: PreparedSelection;
  correction?: CorrectionParent;
  reference?: string;
  saved: boolean;
  blocked: boolean;
  stale: boolean;
  contextOnly: boolean;
}) {
  const preview = selection?.preview;
  const source = preview?.source;
  const hasAlpha = preview?.hasTransparency ?? candidate.hasAlpha;
  return (
    <Facts>
      {contextOnly && <Fact label="Prepared">{dimensions(image.size)}</Fact>}
      {saved && <Fact label="Saved to">Library · Approved Assets</Fact>}
      <Fact label="Source">
        <span title={candidate.sourceId}>
          {shortId("SRC", candidate.sourceId)}
        </span>
        {source && !saved && ` · ${dimensions(source)}`}
        {saved && " · kept"}
      </Fact>
      <Fact label="Pixels">
        {saved && `${dimensions(image.size)} · `}
        <PixelFacts
          image={image}
          hasAlpha={hasAlpha}
          saved={saved}
          stale={stale}
        />
      </Fact>
      {correction && !saved && (
        <Fact label="Parent">
          <span title={correction.identity.assetId}>
            {shortId("A", correction.identity.assetId)}
          </span>
          {" · "}
          <span title={correction.identity.revisionId}>
            {shortId("R", correction.identity.revisionId)}
          </span>
        </Fact>
      )}
      {reference !== undefined && (
        <Fact label="Reference">
          <span className="approval-reference" title={reference}>
            {shortId("R", reference)} · source Asset
          </span>
        </Fact>
      )}
      {saved && <Fact label="Export">Not exported yet</Fact>}
      {preview && !saved && !blocked && (
        <Fact label="Grid">
          <span data-tone={gridUncertain(preview) ? "warning" : undefined}>
            {gridDescription(preview)}
          </span>
        </Fact>
      )}
    </Facts>
  );
}

export function ApprovalPreflight({
  candidate,
  image,
  label,
  selection,
  correction,
  reference,
  saved,
  blocked,
  staleReceipt,
  contextOnly = false,
  assetName,
  tags,
}: {
  candidate: Candidate;
  image: Raster;
  label: string;
  selection?: PreparedSelection;
  correction?: CorrectionParent;
  reference?: string;
  saved?: SavedApproval;
  blocked?: ApprovalBlock;
  staleReceipt: boolean;
  contextOnly?: boolean;
  assetName?: string;
  tags: string[];
}) {
  return (
    <section
      className="approval-section approval-preflight"
      aria-label={saved ? "Approval receipt" : "Prepared result"}
    >
      {saved && (
        <ReceiptIdentity
          saved={saved}
          assetName={assetName}
          tags={tags}
          image={staleReceipt ? undefined : image}
        />
      )}
      {!saved &&
        !contextOnly &&
        (correction ? (
          <CorrectionPreview parent={correction} image={image} label={label} />
        ) : (
          <ResultPreview
            image={image}
            stale={blocked?.stale === true}
            title={blocked?.kind === "size" ? "Current image" : undefined}
          />
        ))}
      {staleReceipt ? (
        <p>
          The approved Revision uses a different prepared result. Open the Asset
          to inspect it.
        </p>
      ) : (
        <PreflightFacts
          candidate={candidate}
          image={image}
          selection={selection}
          correction={correction}
          reference={reference}
          saved={saved !== undefined}
          blocked={blocked !== undefined}
          stale={blocked?.stale === true}
          contextOnly={contextOnly && saved === undefined}
        />
      )}
    </section>
  );
}

function outcomeDetails(
  correction: CorrectionParent | undefined,
  variant: boolean
) {
  if (correction) {
    return {
      icon: Layers2,
      title: `New Revision of ${shortId("A", correction.identity.assetId)}`,
      detail: "The new Revision becomes active.",
    };
  }
  return variant
    ? {
        icon: Copy,
        title: "Separate Asset · Revision 1",
        detail: "The source Asset keeps its active Revision.",
      }
    : {
        icon: SquarePlus,
        title: "New Asset · Revision 1",
        detail: "Goes to Library · Approved Assets",
      };
}
export function ApprovalOutcome({
  correction,
  variant,
  footer,
}: {
  correction?: CorrectionParent;
  variant: boolean;
  footer?: ReactNode;
}) {
  const { icon: Icon, title, detail } = outcomeDetails(correction, variant);
  return (
    <>
      <div className="approval-outcome">
        <span className="approval-tile">
          <Icon aria-hidden="true" />
        </span>
        <div>
          <strong>{title}</strong>
          <p>{detail}</p>
        </div>
      </div>
      {correction && (
        <p className="approval-export-note">
          <LockKeyhole aria-hidden="true" />
          <span>
            {footer ??
              "Existing exports stay bound to their original Revision."}
          </span>
        </p>
      )}
    </>
  );
}

export { gridUncertain };
