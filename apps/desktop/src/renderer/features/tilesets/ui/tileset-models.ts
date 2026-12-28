// What the Tilesets screens draw. Pictures arrive as URLs; nothing here knows
// about jobs, files or the core.

export type TilesetKind = "platform" | "texture" | "terrain";

export interface TileSize {
  width: number;
  height: number;
}

/** A sheet of equal tiles, numbered from 1, row by row. */
export interface TileAtlas {
  src: string;
  width: number;
  height: number;
  tile: TileSize;
  /** Distance between the left edges of two neighbours, gutter included. */
  pitch: number;
  columns: number;
}

export interface Picture {
  src: string;
  width: number;
  height: number;
}

/** Part of a picture: enlarged by `scale`, then moved by `x` and `y`. */
export interface PictureCrop extends Picture {
  scale?: number;
  x?: number;
  y?: number;
}

/** Tile numbers on a ground, row by row. `null` is open air. */
export type TileLayout = readonly (readonly (number | null)[])[];

export interface TileFact {
  number: number;
  /** "Open on the left, ground on the other three sides". */
  description: string;
}

// Rail

export type RailStatus =
  | { state: "draft" }
  | { state: "making"; ready: number; total: number }
  | { state: "review"; count: number }
  | { state: "breaks"; tiles: number }
  | { state: "failed" }
  | { state: "approved" };

export type RailItem = {
  id: string;
  name: string;
  /** No picture until the first candidate is drawn. */
  thumbnail: PictureCrop | null;
  status: RailStatus;
} & (
  | { kind: "platform" | "terrain"; tiles: number }
  | { kind: "texture"; size: TileSize }
);

export type RailModel =
  | { state: "loading" }
  | { state: "failed"; onRetry: () => void }
  | { state: "ready"; items: readonly RailItem[]; selectedId?: string };

// New tileset

/** `hills` needs ground two tiles thick, `thin` also draws one-tile pieces. */
export type PlatformBuild = "hills" | "thin";
export const buildTiles = { hills: 23, thin: 47 } as const;
export type TileSizeChoice = "16" | "32" | "64" | "128" | "custom";

export interface TilesetDraft {
  kind: Exclude<TilesetKind, "terrain">;
  /** Both kinds keep their own text while the other one is open. */
  platform: { surface: string; inside: string; build: PlatformBuild };
  texture: { ground: string; repeats: "every" | "sideways" };
  output: {
    tileSize: TileSizeChoice;
    /** As typed, so an unfinished number stays in the field. */
    customSize: string;
    artType: "pixelArt" | "hd";
    styleId: string;
    candidates: 1 | 2 | 3 | 4;
  };
}

export interface StyleOption {
  id: string;
  label: string;
}

export type SubmitState =
  | { state: "ready" }
  | { state: "sending" }
  | { state: "blocked"; reason: string; openConnection?: () => void };

// Candidates

/** A request that has not produced a candidate. */
export type OpenSlot = { slot: string } & (
  | { state: "drawing"; startedAt: string }
  | { state: "waiting"; after?: string }
  | { state: "failed"; reason: string; onRetry?: () => void }
  | { state: "stopped" }
);

export interface JoinBreak {
  tile: number;
  neighbour: number;
  /** Where the neighbour stands. */
  side: "right" | "below";
}

interface VariantStrip {
  label: string;
  tiles: readonly number[];
}

export type SetCheck =
  | { state: "complete"; joins: number }
  | { state: "breaks"; joins: number; breaks: readonly JoinBreak[] }
  | {
      state: "missing";
      missing: readonly {
        tile: number;
        reason: string;
        fillable: boolean;
      }[];
    }
  | {
      state: "filled";
      joins: number;
      tile: number;
      /** "Top half from tile 16, bottom half from tile 1". */
      origin: string;
      from: string;
    }
  | {
      state: "extended";
      joins: number;
      from: string;
      top: number;
      solid: number;
      before: Picture;
      after: Picture;
      atlas: TileAtlas;
      strips: readonly VariantStrip[];
    };

export interface PlatformCandidate {
  state: "ready";
  slot: string;
  id: string;
  /** "C-401". */
  label: string;
  atlas: TileAtlas;
  /** The tile that stands for the set on its card. */
  cover: number;
  check: SetCheck;
}

export interface PlatformSet {
  name: string;
  tiles: readonly TileFact[];
  sample: TileLayout;
  shuffled: TileLayout;
}

export interface PlatformReviewModel extends PlatformSet {
  slots: readonly (PlatformCandidate | OpenSlot)[];
  selectedId: string;
}

export interface GroundSelection {
  tile: number;
  /** Which of the tile's places on the ground, from 0. */
  place: number;
}

export type GroundTab = "sample" | "shuffled";

export interface PlatformReviewView {
  mode: "single" | "compare";
  ground: GroundTab;
  extra: "before" | "after" | "split";
  selection: GroundSelection;
}

export interface SeamCount {
  source: number;
  prepared: number;
}

export interface TextureCandidate {
  state: "ready";
  slot: string;
  id: string;
  label: string;
  source: Picture;
  prepared: Picture;
  /** The prepared picture still matches its source and settings. */
  current: boolean;
  /** Pixels that jump between copies. Sideways textures never stack. */
  seams: { leftToRight: SeamCount; topToBottom?: SeamCount };
  /** What the eye catches in every copy, e.g. "the flowers". */
  landmark?: string;
}

export interface TextureReviewModel {
  name: string;
  size: TileSize;
  repeats: TilesetDraft["texture"]["repeats"];
  slots: readonly (TextureCandidate | OpenSlot)[];
  selectedId: string;
}

export interface TextureReviewView {
  mode: "single" | "compare";
  layout: "one" | "three" | "fill";
  outline: boolean;
}

/** What a review button is doing, and why it can't be used. */
export interface ActionStatus<A extends string> {
  pending?: A;
  error?: string;
  /** Set while nothing can be sent to the AI. */
  aiUnavailable?: string;
}
/** Nothing is running and nothing failed. */
export const idleStatus = {} as const;

// In progress

export type ProgressPicture =
  | { kind: "ground"; atlas: TileAtlas; layout: TileLayout }
  | { kind: "texture"; picture: Picture };

export type ProgressSlot =
  | {
      slot: string;
      state: "ready";
      id: string;
      label: string;
      picture: ProgressPicture;
    }
  | OpenSlot;

export interface ProgressModel {
  name: string;
  kind: Exclude<TilesetKind, "terrain">;
  slots: readonly ProgressSlot[];
  selectedId?: string;
  facts: readonly { label: string; value: string }[];
}

// Approved

export interface ApprovedModel extends PlatformSet {
  revision: string;
  from: string;
  file: string;
  atlas: TileAtlas;
  joins: number;
  /** The Godot project that already holds this set. */
  godotProject?: string;
  additions: readonly ("thin" | "extra")[];
}
