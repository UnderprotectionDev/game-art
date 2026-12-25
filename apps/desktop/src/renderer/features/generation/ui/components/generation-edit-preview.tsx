import type { GenerationSettings, Project } from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { useCallback } from "react";
import type { CSSProperties, RefCallback } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  fitScale,
  pixelZooms,
  ScaledImage,
  scaledSize,
  previewZoomLabel,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import type { PreviewZoom } from "../../../image-viewer/ui/preview-scale";
import type { ComposerReference } from "./generation-reference";
import { dimensions } from "./generation-settings-fields";
import { mattes } from "./generation-stage-preview";

interface Size {
  width: number;
  height: number;
}
interface ImageStyle extends CSSProperties {
  "--grid-columns": number;
  "--grid-rows": number;
}

function imageStyle(size: Size): ImageStyle {
  return {
    "--grid-columns": size.width,
    "--grid-rows": size.height,
  };
}

async function readImage(src: string, size: Size) {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (
    image.naturalWidth !== size.width ||
    image.naturalHeight !== size.height
  ) {
    throw new Error("Revision preview was resized");
  }
  return image;
}

function paintChanges(
  context: CanvasRenderingContext2D,
  before: HTMLImageElement,
  after: HTMLImageElement,
  { width, height }: Size
) {
  context.clearRect(0, 0, width, height);
  context.drawImage(before, 0, 0);
  const previous = context.getImageData(0, 0, width, height).data;
  context.clearRect(0, 0, width, height);
  context.drawImage(after, 0, 0);
  const overlay = context.getImageData(0, 0, width, height);
  const { data } = overlay;
  let changed = 0;
  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3] ?? 0;
    const priorAlpha = previous[index + 3] ?? 0;
    const sameColor =
      previous[index] === data[index] &&
      previous[index + 1] === data[index + 1] &&
      previous[index + 2] === data[index + 2];
    if (alpha !== priorAlpha || (alpha !== 0 && !sameColor)) {
      changed += 1;
      data.set([242, 179, 61, 255], index);
    } else {
      const gray = Math.round(
        ((data[index] ?? 0) + (data[index + 1] ?? 0) + (data[index + 2] ?? 0)) /
          4
      );
      data.set([gray, gray, gray, alpha], index);
    }
  }
  context.putImageData(overlay, 0, 0);
  return changed;
}

function ChangedPixels({
  before,
  after,
  size,
  scale,
  dpr,
  attachWell,
}: {
  before: string;
  after: string;
  size: Size;
  scale: number;
  dpr: number;
  attachWell: RefCallback<HTMLElement>;
}) {
  const comparison = useCreateStore<{ count?: number | null }>({});
  const count = useSelector(comparison, (state) => state.count);
  const { width, height } = size;
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      const context =
        canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
      let current = true;
      const bounds = { width, height };
      let images: [HTMLImageElement, HTMLImageElement] | undefined;
      const draw = () => {
        if (
          current &&
          images !== undefined &&
          context !== null &&
          !context.isContextLost()
        ) {
          const visiblePixels = paintChanges(context, ...images, bounds);
          comparison.setState(() => ({ count: visiblePixels }));
        }
      };
      if (context === null) {
        comparison.setState(() => ({ count: null }));
      } else {
        canvas?.addEventListener("contextrestored", draw);
        void Promise.all([readImage(before, bounds), readImage(after, bounds)])
          .then((decoded) => {
            images = decoded;
            draw();
            return null;
          })
          .catch(() => {
            if (current) {
              comparison.setState(() => ({ count: null }));
            }
          });
      }
      return () => {
        current = false;
        canvas?.removeEventListener("contextrestored", draw);
      };
    },
    [before, after, width, height, comparison]
  );
  let status = "Comparing…";
  if (count === null) {
    status = "Comparison unavailable";
  } else if (count !== undefined) {
    status = `${count} px changed`;
  }
  return (
    <div className="composer-revision-pane">
      <span className="composer-canvas-label">Changed pixels</span>
      <div
        className="composer-image-canvas composer-scaled-viewport"
        ref={attachWell}
      >
        <div
          className="composer-image-frame"
          style={scaledSize(size, scale, dpr)}
        >
          <canvas
            ref={attach}
            width={width}
            height={height}
            aria-hidden="true"
          />
        </div>
      </div>
      <output className="composer-edit-count">{status}</output>
    </div>
  );
}

function RevisionPane({
  label,
  src,
  size,
  scale,
  dpr,
  hd,
  attachWell,
  matte,
  grid,
  message,
  emptyTarget,
  imageLabel,
}: {
  label: string;
  src?: string;
  size?: Size;
  scale: number;
  dpr: number;
  hd: boolean;
  attachWell: RefCallback<HTMLElement>;
  matte: string;
  grid: boolean;
  message?: string;
  emptyTarget?: string;
  imageLabel?: string;
}) {
  return (
    <div className="composer-revision-pane" data-matte={matte}>
      <span className="composer-canvas-label">{label}</span>
      <div
        className="composer-image-canvas composer-scaled-viewport"
        data-matte={matte}
        ref={attachWell}
      >
        {src !== undefined && size ? (
          <div className="composer-image-frame" style={imageStyle(size)}>
            <ScaledImage
              src={src}
              alt={imageLabel ?? label}
              size={size}
              scale={scale}
              dpr={dpr}
              hd={hd}
            />
            {grid && scale >= 1 && (
              <i aria-hidden="true" className="composer-pixel-grid" />
            )}
          </div>
        ) : (
          <div className="composer-revision-empty">
            {emptyTarget !== undefined && (
              <div className="composer-placeholder">{emptyTarget}</div>
            )}
            <p>{message}</p>
          </div>
        )}
      </div>
      {src !== undefined &&
        size &&
        !hd &&
        size.width <= 128 &&
        size.height <= 128 && (
          <div className="composer-edit-actual">
            <ScaledImage
              src={src}
              alt={`1:1 preview · ${label}`}
              size={size}
              scale={1}
              dpr={dpr}
              className="composer-edit-real-size"
            />
            <span>1×</span>
          </div>
        )}
    </div>
  );
}

function EditPreviewTools({
  view,
  update,
  canCompare,
  canInspect,
  fit,
  hd,
}: {
  view: EditView & { grid: boolean };
  update: (next: Partial<EditView>) => void;
  canCompare: boolean;
  canInspect: boolean;
  fit: number;
  hd: boolean;
}) {
  return (
    <Toolbar aria-label="Revision preview tools" className="composer-toolbar">
      <div className="composer-tool-segments">
        <ToolbarButton
          aria-pressed={!view.flip}
          disabled={!canCompare}
          onClick={() => {
            update({ flip: false });
          }}
        >
          Side by side
        </ToolbarButton>
        <ToolbarButton
          aria-pressed={view.flip}
          disabled={!canCompare}
          onClick={() => {
            update({ flip: true });
          }}
        >
          Flip
        </ToolbarButton>
        {view.flip && (
          <ToolbarButton
            aria-pressed={view.after}
            onClick={() => {
              update({ after: !view.after });
            }}
          >
            {view.after ? "Show before" : "Show after"}
          </ToolbarButton>
        )}
      </div>
      <div className="composer-toolbar-spacer" />
      <div className="composer-tool-segments">
        {([...pixelZooms.slice(1), "fit"] as const).map((zoom) => (
          <ToolbarButton
            key={zoom}
            aria-pressed={zoom === view.zoom}
            disabled={!canInspect || (hd && zoom !== "fit")}
            onClick={() => {
              update({ zoom });
            }}
          >
            {previewZoomLabel(zoom, fit, hd)}
          </ToolbarButton>
        ))}
      </div>
      <ToolbarButton
        className="composer-grid-toggle"
        aria-pressed={view.grid && !hd}
        disabled={!canInspect || hd}
        onClick={() => {
          update({ grid: !view.grid });
        }}
      >
        <span aria-hidden="true" /> Grid
      </ToolbarButton>
      <div className="composer-mattes">
        <span>Matte</span>
        {mattes.map(({ id, label }) => (
          <ToolbarButton
            key={id}
            className="composer-matte"
            data-matte={id}
            aria-label={label}
            aria-pressed={view.matte === id}
            disabled={!canInspect}
            onClick={() => {
              update({ matte: id });
            }}
          />
        ))}
      </div>
    </Toolbar>
  );
}

interface EditView {
  zoom: PreviewZoom;
  matte: string;
  grid?: boolean;
  flip: boolean;
  after: boolean;
}

function comparableSize(before: Size | undefined, after: Size | undefined) {
  return before &&
    after &&
    before.width === after.width &&
    before.height === after.height &&
    before.width <= 128 &&
    before.height <= 128
    ? before
    : undefined;
}

function ChangePane({
  before,
  after,
  size,
  ...presentation
}: {
  before?: string;
  after?: string;
  size?: Size;
  scale: number;
  dpr: number;
  attachWell: RefCallback<HTMLElement>;
}) {
  if (size === undefined || before === undefined || after === undefined) {
    return null;
  }
  return (
    <ChangedPixels
      before={before}
      after={after}
      size={size}
      {...presentation}
    />
  );
}

function RevisionCanvases({
  source,
  target,
  view,
  flip,
  after,
  afterSize,
  afterName,
  scale,
  dpr,
  hd,
  attachWell,
}: {
  source?: ComposerReference;
  target: GenerationSettings["targetSize"];
  view: EditView & { grid: boolean };
  flip: boolean;
  after?: string;
  afterSize?: Size;
  afterName?: string | null;
  scale: number;
  dpr: number;
  hd: boolean;
  attachWell: RefCallback<HTMLElement>;
}) {
  const size = hd ? undefined : comparableSize(source?.size, afterSize);
  const before = source?.data;
  const grid = view.grid && !hd;
  const beforeLabel = source
    ? `Before · ${source.name} · approved · read-only`
    : "Before";
  const afterLabel =
    after === undefined
      ? "After · Not sent"
      : `After · ${afterName ?? "existing Revision"} · saved`;
  return (
    <div className="composer-edit-canvases">
      {(!flip || !view.after) && (
        <RevisionPane
          label={beforeLabel}
          imageLabel="Approved Source Revision"
          src={before}
          size={source?.size}
          scale={scale}
          dpr={dpr}
          attachWell={attachWell}
          matte={view.matte}
          hd={hd}
          grid={grid}
          message={
            source?.unavailable === true
              ? "Source Revision unavailable"
              : "Choose an approved Revision"
          }
        />
      )}
      {(!flip || view.after) && (
        <RevisionPane
          label={afterLabel}
          imageLabel="After · saved Revision"
          src={after}
          size={afterSize}
          scale={scale}
          dpr={dpr}
          attachWell={attachWell}
          matte={after === undefined ? "dark" : view.matte}
          hd={hd}
          grid={grid}
          emptyTarget={after === undefined ? dimensions(target) : undefined}
          message={
            afterSize === undefined
              ? "The edited image appears here after you generate"
              : "Saved Revision preview unavailable"
          }
        />
      )}
      {!flip && (
        <ChangePane
          before={before}
          after={after}
          size={size}
          scale={scale}
          dpr={dpr}
          attachWell={attachWell}
        />
      )}
    </div>
  );
}

function savedRevisionName(
  record: Project["generationRecords"][number] | undefined,
  records: Project["generationRecords"],
  assetName: string | undefined
) {
  if (record === undefined || assetName === undefined) {
    return null;
  }
  const ancestors = new Map(
    records.map((entry) => [
      entry.approvedRevision?.revisionId,
      entry.correctionParent?.revisionId,
    ])
  );
  const visited = new Set<string>();
  let revision = record.approvedRevision?.revisionId;
  while (revision !== undefined && !visited.has(revision)) {
    visited.add(revision);
    revision = ancestors.get(revision);
  }
  return `${assetName} R${visited.size}`;
}

function useSavedRevision(
  source: ComposerReference | undefined,
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">,
  projectId: string,
  generationRecords: Project["generationRecords"]
) {
  const next = generationRecords.find(
    (record) =>
      source !== undefined &&
      record.correctionParent?.revisionId === source.revisionId
  );
  const revisionId = next?.approvedRevision?.revisionId;
  const preview = useQuery(
    revisionId === undefined
      ? { queryKey: ["composer", "no-saved-correction"], queryFn: skipToken }
      : jobs.referencePreview.queryOptions({
          input: { projectId, revisionId },
          retry: false,
          networkMode: "always",
        })
  );
  return {
    after: preview.data,
    afterSize: preview.isSuccess ? next?.revisionResult : undefined,
    afterName: savedRevisionName(next, generationRecords, source?.name),
  };
}

function comparisonBounds(
  before: Size | undefined,
  after: Size | undefined
): Size {
  return {
    width: Math.max(before?.width ?? 1, after?.width ?? 1),
    height: Math.max(before?.height ?? 1, after?.height ?? 1),
  };
}

export function EditRevisionPreview({
  source,
  target,
  jobs,
  projectId,
  generationRecords,
  hd,
}: {
  source?: ComposerReference;
  target: GenerationSettings["targetSize"];
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">;
  projectId: string;
  generationRecords: Project["generationRecords"];
  hd: boolean;
}) {
  const { after, afterSize, afterName } = useSavedRevision(
    source,
    jobs,
    projectId,
    generationRecords
  );
  const store = useCreateStore<EditView>({
    zoom: "fit",
    matte: "checker",
    flip: false,
    after: false,
  });
  const preference = useSelector(store);
  const canInspect = source?.data !== undefined;
  const canCompare = canInspect && after !== undefined;
  const view = {
    ...preference,
    zoom: hd ? ("fit" as const) : preference.zoom,
    grid: preference.grid ?? canCompare,
  };
  const flip = canCompare && view.flip;
  const { attach, box, dpr } = usePreviewBox();
  const size = comparisonBounds(source?.size, afterSize);
  const fit = canInspect ? fitScale(box, size, dpr, hd) : 1;
  const scale = view.zoom === "fit" ? fit : view.zoom;
  const update = (nextView: Partial<EditView>) => {
    store.setState((state) => ({ ...state, ...nextView }));
  };
  return (
    <>
      <EditPreviewTools
        view={view}
        update={update}
        canCompare={canCompare}
        canInspect={canInspect}
        fit={fit}
        hd={hd}
      />
      <RevisionCanvases
        source={source}
        target={target}
        view={view}
        flip={flip}
        after={after}
        afterSize={afterSize}
        scale={scale}
        dpr={dpr}
        hd={hd}
        attachWell={attach}
        afterName={afterName}
      />
    </>
  );
}
