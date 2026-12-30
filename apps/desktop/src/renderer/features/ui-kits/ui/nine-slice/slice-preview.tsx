import { NINE_SLICE_MAX_SIZE } from "@gameartcraft/contracts";
import type { DrawNineSliceInput } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useMemo } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { useSettledPreviewInput } from "../../../editor/ui/workspace/use-settled-preview-input";
import { loadTitleFont, titleWidth } from "../../canvas/title-width";
import {
  aThirdLarger,
  clashes,
  defaultPanelWidth,
  fittingZoom,
  heldSettings,
  zoomWords,
} from "../../store/nine-slice-store";
import type { PanelRow } from "../../store/nine-slice-store";
import { FontMenu } from "./font-menu";
import {
  baseSettings,
  narrowest,
  useNineSlice,
  useSetWidth,
  useSliceDrag,
  useSliceState,
} from "./nine-slice-env";
import type { NineSliceEnv } from "./nine-slice-env";
import { PixelField } from "./pixel-field";

type DrawQuery = Pick<CoreQueryUtils["uiKits"], "drawNineSlice">;

const largestZoom = 3;

export interface TitleRow {
  row: PanelRow;
  title: string;
  width: number;
  /** Absent until the font is there to measure with. */
  needs?: number;
  /** How far the title runs past its room. Negative while it fits. */
  over?: number;
}

/** Margins that clash are not drawn, so the last ones that fitted stay. */
function useHeldSettings({
  store,
  piece,
  settings,
  margins,
  pictures: [picture],
}: NineSliceEnv) {
  const fitting = useSelector(store, (state) => state.fitting[piece]);
  const base = baseSettings(margins);
  return useMemo(
    () =>
      heldSettings(settings, fitting ?? { across: base, down: base }, picture),
    [settings, fitting, base, picture]
  );
}

/** The two titles, measured in the game's font, and the panels they sit on. */
export function useTitleRows(env: NineSliceEnv) {
  const {
    store,
    pictures: [picture],
  } = env;
  const settings = useHeldSettings(env);
  const { titles, widths, font, fontSize } = useSelector(store);
  const loaded = useQuery({
    queryKey: ["nine-slice-font", font.family],
    queryFn: async () => await loadTitleFont(font),
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const rows = (["narrow", "wide"] as const).map((row): TitleRow => {
    const title = titles[row];
    const needs = loaded.isSuccess
      ? titleWidth(title, font, fontSize)
      : undefined;
    const width = Math.max(
      narrowest(settings),
      widths[row] ?? defaultPanelWidth(row, picture, settings, needs)
    );
    return {
      row,
      title,
      width,
      needs,
      over:
        needs === undefined
          ? undefined
          : needs - (width - settings.left - settings.right),
    };
  });
  return { rows, measuring: loaded.isPending, failed: loaded.isError };
}

function Corners({
  width,
  height,
  zoom,
}: {
  width: number;
  height: number;
  zoom: number;
}) {
  const { settings } = useNineSlice();
  const { left, top, right, bottom } = settings;
  return [
    { key: "top-left", x: 0, y: 0, w: left, h: top },
    { key: "top-right", x: width - right, y: 0, w: right, h: top },
    { key: "bottom-left", x: 0, y: height - bottom, w: left, h: bottom },
    {
      key: "bottom-right",
      x: width - right,
      y: height - bottom,
      w: right,
      h: bottom,
    },
  ].map(({ key, x, y, w, h }) => (
    <span
      key={key}
      className="nine-slice-corner"
      style={{
        left: x * zoom,
        top: y * zoom,
        width: w * zoom,
        height: h * zoom,
      }}
    />
  ));
}

function ResizeHandle({
  row,
  label,
  width,
  height,
  zoom,
}: {
  row: PanelRow | "button";
  label: string;
  width: number;
  height: number;
  zoom: number;
}) {
  const { settings } = useNineSlice();
  const setWidth = useSetWidth(row);
  const follow = useSliceDrag();
  const start = (event: PointerEvent<HTMLDivElement>) => {
    const from = event.clientX;
    follow(event, zoom, {
      onMove: ({ x }) => {
        setWidth(width + Math.round((x - from) / zoom));
      },
    });
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setWidth(width + (event.key === "ArrowRight" ? 1 : -1));
    }
  };
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A range input cannot sit on the picture's edge.
      role="slider"
      tabIndex={0}
      className="nine-slice-handle"
      title="Drag to resize"
      aria-label={label}
      aria-valuemin={narrowest(settings)}
      aria-valuemax={NINE_SLICE_MAX_SIZE}
      aria-valuenow={width}
      aria-valuetext={`${width} px`}
      style={{ left: width * zoom - 7, top: (height * zoom - 36) / 2 }}
      onPointerDown={start}
      onKeyDown={press}
    />
  );
}

/** One drawing from the core. The last one stays while the next is drawn. */
function Drawing({
  uiKits,
  input,
  zoom,
  label,
  size,
  children,
}: {
  uiKits: DrawQuery;
  input: DrawNineSliceInput | undefined;
  zoom: number;
  label: string;
  size: { width: number; height: number };
  children: ReactNode;
}) {
  const { settings, pictures } = useNineSlice();
  const held = clashes(settings, pictures[0]).length > 0;
  const drawing = useQuery({
    ...uiKits.drawNineSlice.queryOptions({
      input: input ?? skipToken,
      networkMode: "always",
      retry: false,
    }),
    // Never aborted, so a new width waits for the running drawing.
    queryFn:
      input === undefined
        ? skipToken
        : async () => await uiKits.drawNineSlice.call(input),
    placeholderData: keepPreviousData,
  });
  const { data } = drawing;
  return (
    <div className="nine-slice-drawing-room" data-held={held}>
      {drawing.isError ? (
        <div className="nine-slice-draw-error" role="alert">
          <strong>The preview could not be drawn.</strong>
          <p>{drawing.error.message}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void drawing.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div
          className="nine-slice-drawing"
          style={{ width: size.width * zoom, height: size.height * zoom }}
        >
          {data && (
            <img
              src={data.image}
              alt={`${label}, ${data.width} × ${data.height} px`}
              width={data.width * zoom}
              height={data.height * zoom}
              // The picture and its corners change in the same frame.
              decoding="sync"
              draggable={false}
            />
          )}
          {children}
          {!held && <Corners {...size} zoom={zoom} />}
        </div>
      )}
    </div>
  );
}

const rowNames = { narrow: "Narrow panel", wide: "Wide panel" };

function Fit({ row, held }: { row: TitleRow; held: boolean }) {
  const { settings } = useNineSlice();
  const setWidth = useSetWidth(row.row);
  if (held) {
    return <output data-tone="warning">On hold</output>;
  }
  if (row.over === undefined || row.needs === undefined) {
    return null;
  }
  if (row.over <= 0) {
    return <output data-tone="success">Fits, {-row.over} px free</output>;
  }
  const enough = settings.left + settings.right + row.needs;
  return (
    <>
      <output data-tone="danger">{row.over} px too long</output>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          setWidth(enough);
        }}
      >
        Widen to {enough} px
      </Button>
    </>
  );
}

function PanelPreview({
  uiKits,
  input,
  row,
  height,
  zoom,
}: {
  uiKits: DrawQuery;
  input: DrawNineSliceInput | undefined;
  row: TitleRow;
  height: number;
  zoom: number;
}) {
  const env = useNineSlice();
  const { store, pictures } = env;
  const settings = useHeldSettings(env);
  const { family, weight } = useSliceState((state) => state.font);
  const fontSize = useSliceState((state) => state.fontSize);
  const setWidth = useSetWidth(row.row);
  const { width, title, over = 0 } = row;
  const name = rowNames[row.row];
  const held = clashes(env.settings, pictures[0]).length > 0;
  const line = { top: Math.max(0, settings.top - 1) * zoom };
  const lineHeight = fontSize * zoom * 1.4;
  return (
    <section className="nine-slice-row" aria-label={name}>
      <Drawing
        uiKits={uiKits}
        input={input}
        zoom={zoom}
        label={name}
        size={{ width, height }}
      >
        {over > 0 && !held && (
          <span
            className="nine-slice-too-long"
            style={{
              ...line,
              left: (width - settings.right) * zoom,
              width: over * zoom,
              height: lineHeight,
            }}
          />
        )}
        <span
          className="nine-slice-title"
          style={{
            ...line,
            left: settings.left * zoom,
            fontFamily: `"${family}"`,
            fontWeight: weight,
            fontSize: fontSize * zoom,
            lineHeight: `${lineHeight}px`,
          }}
        >
          {title}
        </span>
        {!held && (
          <ResizeHandle
            row={row.row}
            label={`Resize the ${name.toLowerCase()}`}
            width={width}
            height={height}
            zoom={zoom}
          />
        )}
      </Drawing>
      <div className="nine-slice-row-fields">
        <label className="nine-slice-label">
          Title
          <span className="nine-slice-field">
            <input
              value={title}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                const { value } = event.target;
                store.setState((state) => ({
                  ...state,
                  titles: { ...state.titles, [row.row]: value },
                }));
              }}
            />
          </span>
        </label>
        <div className="nine-slice-label">
          <span aria-hidden="true">Panel width</span>
          <PixelField
            field={row.row}
            label="Panel width"
            value={width}
            invalid={over > 0 && !held}
            onChange={setWidth}
          />
        </div>
        <Fit row={row} held={held} />
      </div>
    </section>
  );
}

function buttonCaption(count: number) {
  if (count === 1) {
    return "The approved state";
  }
  return count === 2 ? "Both approved states" : "All three states";
}

/** The same PNG at the sizes the game uses. */
export function SlicePreview({
  uiKits,
  projectId,
  titles,
}: {
  uiKits: DrawQuery;
  projectId: string;
  titles: ReturnType<typeof useTitleRows>;
}) {
  const env = useNineSlice();
  const { piece, pictures } = env;
  const held = useHeldSettings(env);
  const frozen = useSliceState((state) => state.drag?.zoom);
  const typedWidth = useSliceState((state) => state.widths.button);
  const [picture] = pictures;
  const panel = piece === "panel";
  const [narrow, wide] = titles.rows.map(({ width }) => width);
  const buttonWidth = Math.max(
    narrowest(held),
    typedWidth ?? aThirdLarger(picture.width)
  );
  const clashing = clashes(env.settings, picture).length > 0;
  const panelHeight = aThirdLarger(picture.height);
  const blocked = panel && titles.measuring;
  const requests = useMemo((): DrawNineSliceInput[] | undefined => {
    if (blocked) {
      return undefined;
    }
    const sizes = panel
      ? [narrow, wide].map((width) => ({
          revisionId: picture.revisionId,
          width,
          height: panelHeight,
        }))
      : pictures.map(({ revisionId, height }) => ({
          revisionId,
          width: buttonWidth,
          height,
        }));
    return sizes.map(({ width, ...rest }) => ({
      ...rest,
      projectId,
      settings: held,
      width: Math.min(NINE_SLICE_MAX_SIZE, width),
    }));
  }, [
    blocked,
    panel,
    narrow,
    wide,
    picture.revisionId,
    panelHeight,
    pictures,
    buttonWidth,
    projectId,
    held,
  ]);
  const settled = useSettledPreviewInput(
    requests,
    uiKits.drawNineSlice.key({ type: "query" })
  );
  const zoom =
    frozen ??
    (panel
      ? fittingZoom(
          { width: Math.max(narrow ?? 1, wide ?? 1), height: panelHeight },
          { width: 336, height: 192 },
          largestZoom
        )
      : fittingZoom(
          {
            width: buttonWidth,
            height: Math.max(...pictures.map(({ height }) => height)),
          },
          { width: 336, height: 120 },
          largestZoom
        ));
  return (
    <section className="nine-slice-game" aria-labelledby="nine-slice-game">
      <header>
        <div>
          <h2 id="nine-slice-game">In your game</h2>
          <code>
            {panel
              ? "Same PNG at two widths"
              : `${buttonCaption(pictures.length)} at ${buttonWidth} px`}
            , shown {zoomWords(zoom)}×
          </code>
        </div>
        {panel && <FontMenu />}
      </header>
      {panel && titles.failed && (
        <p className="nine-slice-font-error" role="alert">
          The title font could not be loaded, so the titles are not measured.
          Choose another font.
        </p>
      )}
      <div className="nine-slice-rows" data-piece={piece}>
        {panel
          ? titles.rows.map((row, index) => (
              <PanelPreview
                key={row.row}
                uiKits={uiKits}
                input={settled?.[index]}
                row={row}
                height={panelHeight}
                zoom={zoom}
              />
            ))
          : pictures.map(({ revisionId, name, height }, index) => (
              <section
                key={revisionId}
                className="nine-slice-row"
                aria-label={name}
              >
                <Drawing
                  uiKits={uiKits}
                  input={settled?.[index]}
                  zoom={zoom}
                  label={name}
                  size={{ width: buttonWidth, height }}
                >
                  {index === 0 && !clashing && (
                    <ResizeHandle
                      row="button"
                      label="Resize the button"
                      width={buttonWidth}
                      height={height}
                      zoom={zoom}
                    />
                  )}
                </Drawing>
                <strong>{name}</strong>
              </section>
            ))}
      </div>
    </section>
  );
}
