import type { GenerationSettings, Project } from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { useCallback } from "react";
import type { CSSProperties } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { ComposerReference } from "./generation-reference";
import { dimensions } from "./generation-settings-fields";
import { mattes } from "./generation-stage-preview";

interface Size {
  width: number;
  height: number;
}
interface ImageStyle extends CSSProperties {
  "--preview-width": string;
  "--preview-ratio": number;
  "--grid-columns": number;
  "--grid-rows": number;
}

function imageStyle(size: Size, zoom: number): ImageStyle {
  return {
    "--preview-width": `${size.width * zoom}px`,
    "--preview-ratio": size.width / size.height,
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
  zoom,
}: {
  before: string;
  after: string;
  size: Size;
  zoom: number;
}) {
  const comparison = useCreateStore<{ count?: number | null }>({});
  const count = useSelector(comparison, (state) => state.count);
  const { width, height } = size;
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      const context =
        canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
      let current = true;
      const announce = (visiblePixels: number | null) => {
        if (current) {
          comparison.setState(() => ({ count: visiblePixels }));
        }
      };
      const bounds = { width, height };
      if (context === null) {
        announce(null);
      } else {
        void Promise.all([readImage(before, bounds), readImage(after, bounds)])
          .then(([previous, next]) => {
            if (current) {
              announce(paintChanges(context, previous, next, bounds));
            }
            return null;
          })
          .catch(() => {
            announce(null);
          });
      }
      return () => {
        current = false;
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
    <div className="composer-image-canvas composer-changed">
      <span className="composer-canvas-label">Changed pixels</span>
      <div className="composer-image-frame" style={imageStyle(size, zoom)}>
        <canvas ref={attach} width={width} height={height} aria-hidden="true" />
      </div>
      <output className="composer-edit-count">{status}</output>
    </div>
  );
}

function RevisionPane({
  label,
  src,
  size,
  zoom,
  matte,
  grid,
  message,
  emptyTarget,
  imageLabel,
}: {
  label: string;
  src?: string;
  size?: Size;
  zoom: number;
  matte: string;
  grid: boolean;
  message?: string;
  emptyTarget?: string;
  imageLabel?: string;
}) {
  return (
    <div className="composer-image-canvas" data-matte={matte}>
      <span className="composer-canvas-label">{label}</span>
      {src !== undefined && size ? (
        <>
          <div className="composer-image-frame" style={imageStyle(size, zoom)}>
            <img src={src} alt={imageLabel ?? label} />
            {grid && <i aria-hidden="true" className="composer-pixel-grid" />}
          </div>
          {size.width <= 128 && size.height <= 128 && (
            <div className="composer-edit-real-size">
              <img src={src} alt="" width={size.width} height={size.height} />
              <span>1×</span>
            </div>
          )}
        </>
      ) : (
        <>
          {emptyTarget !== undefined && (
            <div className="composer-placeholder">{emptyTarget}</div>
          )}
          <p>{message}</p>
        </>
      )}
    </div>
  );
}

function EditPreviewTools({
  view,
  update,
  canCompare,
  canInspect,
}: {
  view: EditView & { grid: boolean };
  update: (next: Partial<EditView>) => void;
  canCompare: boolean;
  canInspect: boolean;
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
        {[4, 8, 12].map((zoom) => (
          <ToolbarButton
            key={zoom}
            aria-pressed={zoom === view.zoom}
            disabled={!canInspect}
            onClick={() => {
              update({ zoom });
            }}
          >
            {zoom}×
          </ToolbarButton>
        ))}
      </div>
      <ToolbarButton
        className="composer-grid-toggle"
        aria-pressed={view.grid}
        disabled={!canInspect}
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
  zoom: number;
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

function RevisionCanvases({
  source,
  target,
  view,
  flip,
  after,
  afterSize,
  afterName,
}: {
  source?: ComposerReference;
  target: GenerationSettings["targetSize"];
  view: EditView & { grid: boolean };
  flip: boolean;
  after?: string;
  afterSize?: Size;
  afterName?: string | null;
}) {
  const size = comparableSize(source?.size, afterSize);
  const before = source?.data;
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
          zoom={view.zoom}
          matte={view.matte}
          grid={view.grid}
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
          zoom={view.zoom}
          matte={after === undefined ? "dark" : view.matte}
          grid={view.grid}
          emptyTarget={after === undefined ? dimensions(target) : undefined}
          message={
            afterSize === undefined
              ? "Candidate preview unavailable"
              : "Saved Revision preview unavailable"
          }
        />
      )}
      {!flip && size && before !== undefined && after !== undefined && (
        <ChangedPixels
          before={before}
          after={after}
          size={size}
          zoom={view.zoom}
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

export function EditRevisionPreview({
  source,
  target,
  jobs,
  projectId,
  generationRecords,
}: {
  source?: ComposerReference;
  target: GenerationSettings["targetSize"];
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">;
  projectId: string;
  generationRecords: Project["generationRecords"];
}) {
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
  const store = useCreateStore<EditView>({
    zoom: 8,
    matte: "checker",
    flip: false,
    after: false,
  });
  const preference = useSelector(store);
  const canInspect = source?.data !== undefined;
  const canCompare = canInspect && preview.isSuccess;
  const view = { ...preference, grid: preference.grid ?? canCompare };
  const flip = canCompare && view.flip;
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
      />
      <RevisionCanvases
        source={source}
        target={target}
        view={view}
        flip={flip}
        after={preview.data}
        afterSize={next?.revisionResult}
        afterName={savedRevisionName(next, generationRecords, source?.name)}
      />
    </>
  );
}
