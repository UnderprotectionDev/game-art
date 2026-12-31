import type { NineSliceSettings } from "@gameartcraft/contracts";
import { useQueries } from "@tanstack/react-query";

import {
  aThirdLarger,
  defaultPanelWidth,
  fittingZoom,
  zoomWords,
} from "../../../ui-kits/store/nine-slice-store";
import type { PictureSize } from "../../../ui-kits/store/nine-slice-store";
import type { KitPicture } from "./delivery-kind";
import { EvidenceTile, FileText } from "./delivery-parts";
import { useUiKit } from "./ui-kit-env";
import { ApprovedPicture, fitIn, rowBox } from "./ui-kit-views";
import {
  buttonStates,
  inOrder,
  marginText,
  pieceName,
  pieceNames,
  slotOf,
} from "./ui-kit-words";

type Pictures = readonly KitPicture[];
const panelBox = { width: 192, height: 192 };

const panelOf = (pictures: Pictures) =>
  pictures.find(({ piece }) => piece === "panel");

/** The button states, or what there is in a kit without panel and button. */
function mappedRows(pictures: Pictures) {
  const states = inOrder(pictures).filter(({ piece }) =>
    buttonStates.has(piece)
  );
  return states.length > 0 || panelOf(pictures) !== undefined
    ? states
    : inOrder(pictures);
}

/** The picture that the zoom is for; the others keep their size. */
const zoomedPicture = (pictures: Pictures) =>
  panelOf(pictures) ?? mappedRows(pictures).at(0);

export const mappingFit = (pictures: Pictures) => (ratio: number) => {
  const picture = zoomedPicture(pictures);
  const box = picture?.piece === "panel" ? panelBox : rowBox;
  return picture === undefined
    ? 1
    : fitIn(picture, { width: box.width * ratio, height: box.height * ratio });
};

function middleText({ across, down, centre }: NineSliceSettings) {
  const fills = [across, down].map((fill) => fill === "stretch");
  let does = "stretches or repeats";
  if (fills.every(Boolean)) {
    does = "stretches";
  } else if (!fills.some(Boolean)) {
    does = "repeats";
  }
  return `Only the middle ${does}.${centre === "empty" ? " Its centre stays empty." : ""}`;
}

/** "Edges stay 8 px." with the true margins when they differ. */
function edgesText(settings: NineSliceSettings) {
  const { left, top, right, bottom } = settings;
  if (left !== right || top !== bottom) {
    return `Edges stay ${left} px left, ${right} right, ${top} top, ${bottom} bottom.`;
  }
  return left === top
    ? `Edges stay ${left} px.`
    : `Edges stay ${left} px across, ${top} px down.`;
}

function PanelSlices({
  panel,
  scale,
  ground,
}: {
  panel: KitPicture;
  scale: number;
  ground: string;
}) {
  const { margins, width, height } = panel;
  return (
    <figure className="godot-kit-slices">
      <figcaption>Panel{margins && " · 9-slice"}</figcaption>
      <div>
        <ApprovedPicture picture={panel} name="Panel" {...{ scale, ground }} />
        {margins && (
          <>
            <i data-line="down" style={{ left: margins.left * scale }} />
            <i
              data-line="down"
              style={{ left: (width - margins.right) * scale }}
            />
            <i data-line="across" style={{ top: margins.top * scale }} />
            <i
              data-line="across"
              style={{ top: (height - margins.bottom) * scale }}
            />
          </>
        )}
      </div>
      <p>
        {margins
          ? `${edgesText(margins)} ${middleText(margins)}`
          : "It has no margins yet, so it stays out of the Theme."}
      </p>
    </figure>
  );
}

/** What happens to the pieces that Godot has no place for. */
function separateText(pictures: Pictures, listed: Pictures) {
  const waiting = listed.some(({ piece }) => piece === "waiting");
  const rest = inOrder(pictures).filter(
    (picture) =>
      slotOf(picture.piece) === undefined && picture.piece !== "waiting"
  );
  const own = (many: Pictures) =>
    many.length === 1
      ? "is delivered as its own PNG and your game shows it."
      : "are delivered as their own PNGs and your game shows them.";
  if (waiting) {
    return `A Godot button has no “waiting”. Its picture is delivered as its own PNG and your game shows it.${rest.length === 0 ? "" : ` ${pieceNames(rest)} ${rest.length === 1 ? "is" : "are"} separate too.`}`;
  }
  return rest.length === 0 ? undefined : `${pieceNames(rest)} ${own(rest)}`;
}

/** Which place of the Theme each picture fills. */
export function StateMapping({
  pictures,
  scale,
  zoomed,
  ground,
}: {
  pictures: Pictures;
  scale: number;
  /** The user picked the scale, so it isn't the one that fits. */
  zoomed: boolean;
  ground: string;
}) {
  const panel = panelOf(pictures);
  const rows = mappedRows(pictures);
  const main = zoomedPicture(pictures);
  const separate = separateText(pictures, rows);
  return (
    <div className="godot-kit-mapping">
      {panel && <PanelSlices {...{ panel, scale, ground }} />}
      <section aria-label="Your pictures in Godot">
        {rows.length > 0 && (
          <>
            <h3>
              {buttonStates.has(rows[0].piece)
                ? "Button · your state → Godot"
                : "Your picture → Godot"}
            </h3>
            <ul>
              {rows.map((picture) => {
                const slot =
                  picture.margins === null ? undefined : slotOf(picture.piece);
                return (
                  <li key={picture.piece}>
                    <div className="godot-kit-box">
                      <ApprovedPicture
                        {...{ picture, ground }}
                        name={pieceName(picture)}
                        scale={
                          zoomed && picture === main
                            ? scale
                            : fitIn(picture, rowBox)
                        }
                      />
                    </div>
                    <b>{pieceName(picture)}</b>
                    <svg
                      viewBox="0 0 26 12"
                      aria-hidden="true"
                      data-none={slot === undefined || undefined}
                    >
                      <path d="M1 6h22M18 1.5 23 6l-5 4.5" />
                    </svg>
                    <span data-none={slot === undefined || undefined}>
                      {slot ?? "none"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {separate !== undefined && <p>{separate}</p>}
      </section>
    </div>
  );
}

/** The piece that shows how the margins hold: the panel, or a button. */
function sampleOf(pictures: Pictures) {
  const sliced = inOrder(pictures).flatMap(({ margins, ...picture }) =>
    margins === null ? [] : [{ ...picture, margins }]
  );
  return sliced.find(({ piece }) => piece === "panel") ?? sliced.at(0);
}
type Sample = NonNullable<ReturnType<typeof sampleOf>>;

export const sizesTab = (pictures: Pictures) => {
  const sample = sampleOf(pictures);
  return sample && `${sample.piece === "panel" ? "Panel" : "Button"} sizes`;
};

/** The two sizes. `flat` panels are low enough to stand in a tile. */
function sampleSizes({ piece, margins, ...picture }: Sample, flat = false) {
  const { width, height } = picture;
  if (piece !== "panel") {
    return [
      { row: "narrow", width, height },
      { row: "wide", width: aThirdLarger(width), height },
    ] as const;
  }
  const tall = flat
    ? Math.max(margins.top + margins.bottom + 1, Math.round((height * 5) / 6))
    : aThirdLarger(height);
  return (["narrow", "wide"] as const).map((row) => ({
    row,
    width: defaultPanelWidth(row, picture, margins),
    height: tall,
  }));
}

const together = (sizes: readonly PictureSize[]) => ({
  width: sizes.reduce((sum, { width }) => sum + width, 0),
  height: Math.max(...sizes.map(({ height }) => height)),
});

export const sizesFit = (pictures: Pictures) => (ratio: number) => {
  const sample = sampleOf(pictures);
  return sample === undefined
    ? 1
    : fittingZoom(together(sampleSizes(sample)), {
        width: 550 * ratio,
        height: 304 * ratio,
      });
};

/** The core draws the sample the way Godot does. */
function useDrawings(
  sample: Sample | undefined,
  sizes: readonly PictureSize[]
) {
  const { orpc, projectId } = useUiKit();
  return useQueries({
    queries:
      sample === undefined
        ? []
        : sizes.map(({ width, height }) =>
            orpc.uiKits.drawNineSlice.queryOptions({
              input: {
                projectId,
                revisionId: sample.revision.revisionId,
                settings: sample.margins,
                width,
                height,
              },
              networkMode: "always",
              retry: false,
              staleTime: Number.POSITIVE_INFINITY,
            })
          ),
  });
}

function Drawing({
  size: { width, height },
  src,
  name,
  scale,
  ground,
}: {
  size: PictureSize;
  src?: string;
  name: string;
  scale: number;
  ground?: string;
}) {
  return (
    <div
      className="godot-kit-picture"
      data-ground={ground}
      data-smooth={scale < 1 || undefined}
      style={{ width: width * scale, height: height * scale }}
    >
      {src !== undefined && (
        <img
          src={src}
          alt={`${name}, ${width} × ${height} px`}
          draggable={false}
        />
      )}
    </div>
  );
}

const notDrawn =
  "The sizes couldn’t be drawn here. The delivery is not affected.";

/** The same picture at two sizes, large enough to look at its corners. */
export function SampleSizes({
  pictures,
  scale,
  ground,
}: {
  pictures: Pictures;
  scale: number;
  ground: string;
}) {
  const sample = sampleOf(pictures);
  const sizes = sample ? sampleSizes(sample) : [];
  const drawings = useDrawings(sample, sizes);
  if (sample === undefined) {
    return null;
  }
  if (drawings.some(({ isError }) => isError)) {
    return (
      <p role="alert" className="godot-manifest-none">
        {notDrawn}
      </p>
    );
  }
  return (
    <div className="godot-kit-sizes">
      {sizes.map((size, index) => (
        <figure key={size.row}>
          <figcaption>
            {size.width} × {size.height} px
          </figcaption>
          <Drawing
            {...{ size, scale, ground }}
            name={pieceName(sample)}
            src={drawings[index]?.data?.image}
          />
        </figure>
      ))}
    </div>
  );
}

/** What two sizes get beside each other in the evidence. */
const tileRoom = { width: 358, height: 96 };

/** The panel at two sizes, the wide one with the button in it. */
export function TwoSizesTile({ pictures }: { pictures: Pictures }) {
  const sample = sampleOf(pictures);
  const sizes = sample ? sampleSizes(sample, true) : [];
  const drawings = useDrawings(sample, sizes);
  if (sample === undefined) {
    return null;
  }
  const zoom = fittingZoom(together(sampleSizes(sample, true)), tileRoom);
  const { margins, piece } = sample;
  const wide = sizes.at(-1);
  const ready = pictures.find((picture) => picture.piece === "ready");
  const holds =
    piece === "panel" &&
    ready !== undefined &&
    wide !== undefined &&
    ready.width <= wide.width - margins.left - margins.right &&
    ready.height <= wide.height - margins.top - margins.bottom;
  return (
    <EvidenceTile
      title={`${piece === "panel" ? "Panel" : "Button"} at two sizes`}
      note={`drawn here · ${zoomWords(zoom)}×`}
    >
      {drawings.some(({ isError }) => isError) ? (
        <p role="alert">{notDrawn}</p>
      ) : (
        <div className="godot-kit-two-sizes">
          {sizes.map((size, index) => (
            <div key={size.row}>
              <Drawing
                size={size}
                scale={zoom}
                name={pieceName(sample)}
                src={drawings[index]?.data?.image}
              />
              {holds && size === wide && (
                <ApprovedPicture
                  picture={ready}
                  name="Ready in the panel"
                  scale={zoom}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </EvidenceTile>
  );
}

/** "Panel 8 px · Button 10, 8 px" */
export function marginFacts(pictures: Pictures) {
  const sliced = inOrder(pictures).flatMap((picture) =>
    picture.margins === null
      ? []
      : [{ piece: picture.piece, text: marginText(picture.margins) }]
  );
  const panel = sliced.filter(({ piece }) => piece === "panel");
  const button = sliced.filter(({ piece }) => piece !== "panel");
  const alike = button.every(({ text }) => text === button[0]?.text);
  return [
    ...panel.map(({ text }) => `Panel ${text}`),
    ...(alike
      ? button.slice(0, 1).map(({ text }) => `Button ${text}`)
      : button.map((each) => `${pieceName(each)} ${each.text}`)),
  ].join(" · ");
}

/** What the user does with the files in Godot. */
export function InYourSceneTile({ pictures }: { pictures: Pictures }) {
  const { theme, target, pieces } = useUiKit().view;
  const inTheme = pictures.filter(({ margins }) => margins !== null);
  const waiting = pictures.some(({ piece }) => piece === "waiting")
    ? pieces.find(({ piece }) => piece === "waiting")
    : undefined;
  const told = [
    inTheme.length === 0
      ? "Nothing here has margins, so there is no Theme. Show the pictures from your game."
      : `Set ${theme.name} as the Theme of your root Control.`,
    ...(inTheme.length > 0 && waiting !== undefined
      ? [`Show ${waiting.name} yourself while the game waits.`]
      : []),
    ...(inTheme.some(({ piece }) => piece === "ready")
      ? ["Hover and pressed show Ready too."]
      : []),
  ].join(" ");
  return (
    <EvidenceTile title="In your scene" note="you do this in Godot">
      <p>
        <FileText text={told} />
      </p>
      {!target.nearestFilter && (
        <p>
          If the kit is pixel art, set the root Control’s Texture Filter to
          Nearest, so its pixels stay sharp.
        </p>
      )}
    </EvidenceTile>
  );
}
