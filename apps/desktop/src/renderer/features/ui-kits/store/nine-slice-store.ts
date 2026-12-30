import { NINE_SLICE_MAX_SIZE } from "@gameartcraft/contracts";
import type { NineSliceSettings } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

export type SlicePiece = "panel" | "button";
export type PanelRow = "narrow" | "wide";
export type MarginSide = "left" | "right" | "top" | "bottom";
type SliceAxis = "across" | "down";

export interface PictureSize {
  width: number;
  height: number;
}

export interface TitleFont {
  /** As in the font menu, or the name of a chosen file. */
  label: string;
  family: string;
  weight: number;
}

/** The first is Godot's own default. */
export const titleFonts: readonly TitleFont[] = [
  { label: "Open Sans", family: "Open Sans", weight: 600 },
  { label: "Mitr", family: "Mitr", weight: 600 },
  {
    label: "Atkinson Hyperlegible Mono",
    family: "Atkinson Hyperlegible Mono",
    weight: 600,
  },
];

export const titleSizeLimits = { min: 4, max: 128 };

export interface NineSliceState {
  piece: SlicePiece;
  /** Settings the user changed. Without them a piece shows what is saved, or
   * the proposal. */
  edits: Partial<Record<SlicePiece, NineSliceSettings>>;
  /** Set once the user moves the switch. */
  linked: Partial<Record<SlicePiece, boolean>>;
  /** The settings before the current clash, for each axis. */
  fitting: Partial<Record<SlicePiece, Record<SliceAxis, NineSliceSettings>>>;
  titles: Record<PanelRow, string>;
  /** Widths the user typed or dragged. */
  widths: Partial<Record<PanelRow | "button", number>>;
  font: TitleFont;
  fontSize: number;
  /** A file from this session. Its font leaves with the screen. */
  ownFont?: { font: TitleFont; face: FontFace };
  /** The text of the number field in use, which can be empty or too large. */
  typing?: { field: string; text: string };
  /** The zoom stays while a line or an edge follows the pointer. */
  drag?: { zoom: number; stop: () => void };
  /** Leaves the screen once the user discards the edits. */
  leave?: () => void;
}

export type NineSliceStore = Store<NineSliceState>;

export function initialNineSlice(piece: SlicePiece): NineSliceState {
  const [font = { label: "", family: "sans-serif", weight: 400 }] = titleFonts;
  return {
    piece,
    edits: {},
    linked: {},
    fitting: {},
    titles: { narrow: "Eşyalar", wide: "Görev eşyaları" },
    widths: {},
    font,
    fontSize: 16,
  };
}

const settingKeys = [
  "left",
  "top",
  "right",
  "bottom",
  "across",
  "down",
  "centre",
] as const;

export function sameSettings(a: NineSliceSettings, b: NineSliceSettings) {
  return settingKeys.every((key) => a[key] === b[key]);
}

export function allEqual({ left, top, right, bottom }: NineSliceSettings) {
  return left === top && left === right && left === bottom;
}

const axes = {
  across: { sides: ["left", "right"], size: "width" },
  down: { sides: ["top", "bottom"], size: "height" },
} as const;

export interface Clash {
  axis: SliceAxis;
  first: number;
  second: number;
  size: number;
}

/** The axes on which nothing is left between the two margins. */
export function clashes(
  settings: NineSliceSettings,
  picture: PictureSize
): Clash[] {
  return (["across", "down"] as const).flatMap((axis) => {
    const [first, second] = axes[axis].sides;
    const size = picture[axes[axis].size];
    return settings[first] + settings[second] < size
      ? []
      : [{ axis, first: settings[first], second: settings[second], size }];
  });
}

/** The largest margin on `side`. A linked one has to stay inside both. */
export function marginLimit(
  side: MarginSide,
  picture: PictureSize,
  linked: boolean
) {
  if (linked) {
    return Math.min(picture.width, picture.height);
  }
  return side === "left" || side === "right" ? picture.width : picture.height;
}

export function withMargin(
  settings: NineSliceSettings,
  side: MarginSide,
  value: number,
  linked: boolean
): NineSliceSettings {
  return linked
    ? { ...settings, left: value, top: value, right: value, bottom: value }
    : { ...settings, [side]: value };
}

/** Remembers `settings` on every axis where they fit. */
export function rememberFitting(
  known: Record<SliceAxis, NineSliceSettings> | undefined,
  settings: NineSliceSettings,
  picture: PictureSize
): Record<SliceAxis, NineSliceSettings> {
  const clashing = new Set(clashes(settings, picture).map(({ axis }) => axis));
  const keep = (axis: SliceAxis) =>
    clashing.has(axis) ? (known?.[axis] ?? settings) : settings;
  return { across: keep("across"), down: keep("down") };
}

/** Takes one axis, or all four linked margins, back to `earlier`. */
export function goBack(
  settings: NineSliceSettings,
  earlier: NineSliceSettings,
  axis: SliceAxis,
  linked: boolean
): NineSliceSettings {
  const { left, right, top, bottom } = earlier;
  if (linked) {
    return { ...settings, left, right, top, bottom };
  }
  return axis === "across"
    ? { ...settings, left, right }
    : { ...settings, top, bottom };
}

/** The room all the pictures have. States share their margins, so a smaller one
 * limits them all. */
export function smallestSize(pictures: readonly PictureSize[]): PictureSize {
  return {
    width: Math.min(...pictures.map(({ width }) => width)),
    height: Math.min(...pictures.map(({ height }) => height)),
  };
}

/** The panel width before the user picks one. It grows for a longer title. */
export function defaultPanelWidth(
  row: PanelRow,
  picture: PictureSize,
  settings: NineSliceSettings,
  titleWidth = 0
) {
  return Math.min(
    NINE_SLICE_MAX_SIZE,
    Math.max(
      Math.round((picture.width * (row === "narrow" ? 4 : 7)) / 3),
      settings.left + settings.right + titleWidth
    )
  );
}

/** One and a third times the PNG: a panel's height, a button's width. */
export function aThirdLarger(size: number) {
  return Math.min(NINE_SLICE_MAX_SIZE, Math.round((size * 4) / 3));
}

/** The margins the preview holds on to: an axis that clashes keeps the last
 * pair that fitted. */
export function heldSettings(
  settings: NineSliceSettings,
  known: Record<SliceAxis, NineSliceSettings>,
  picture: PictureSize
) {
  let held = settings;
  for (const { axis } of clashes(settings, picture)) {
    held = goBack(held, known[axis], axis, false);
  }
  return held;
}

/** The largest whole zoom, up to `most`, that keeps a size inside the room.
 * A size larger than the room is made smaller instead. */
export function fittingZoom(
  { width, height }: PictureSize,
  room: PictureSize,
  most = Number.POSITIVE_INFINITY
) {
  const fit = Math.min(room.width / width, room.height / height);
  return fit < 1 ? fit : Math.min(most, Math.floor(fit));
}

/** How a zoom reads: "8", or "0.67" for a size made smaller. */
export function zoomWords(zoom: number) {
  return String(Math.round(zoom * 100) / 100);
}

/** "8 on every side", "10 across, 8 down", or the four numbers. */
export function marginWords(settings: NineSliceSettings) {
  const { left, top, right, bottom } = settings;
  if (allEqual(settings)) {
    return `${left} on every side`;
  }
  return left === right && top === bottom
    ? `${left} across, ${top} down`
    : `${left} left, ${right} right, ${top} top, ${bottom} bottom`;
}
