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

/** A platform set, shown as a corner of its ground. */
export interface SetPicture {
  atlas: TileAtlas;
  missing?: readonly number[];
}

// Rail

export type RailStatus =
  | { state: "draft" }
  | { state: "making"; ready: number; total: number }
  | { state: "review"; count: number }
  | { state: "breaks"; tiles: number }
  | { state: "failed" }
  | { state: "approved" }
  /** A texture inside the approved terrain changed since. */
  | { state: "outOfDate" };

export type RailItem = {
  id: string;
  name: string;
  /** No picture until the first candidate is drawn. */
  thumbnail: PictureCrop | SetPicture | null;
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
  kind: TilesetKind;
  /** Every kind keeps its own part while another one is open. */
  platform: { surface: string; inside: string; build: PlatformBuild };
  texture: { ground: string; repeats: "every" | "sideways" };
  /** Tileset IDs of two approved textures, empty until the user picks. */
  terrain: { upper: string; lower: string };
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
  /** Saved rules and palette that go out with every request. */
  rules?: string;
  palette?: string;
  /** The style's own reference picture; a request carries one picture. */
  reference?: string;
  /** Why it can't be sent. */
  problem?: string;
}

export type SubmitState =
  | { state: "ready" }
  | { state: "sending" }
  | { state: "blocked"; reason: string; openConnection?: () => void };

// Candidates

/** Drawing one candidate again. */
export interface SlotRetry {
  handleRetry: () => void;
  pending?: boolean;
  /** Why nothing can be sent now. */
  disabledReason?: string;
}

/** A request that has no candidate to show. */
export type OpenSlot = { slot: string } & (
  | { state: "drawing"; startedAt?: string }
  | { state: "waiting"; after?: string; paused?: boolean }
  | { state: "failed"; reason: string; retry?: SlotRetry }
  | { state: "stopped"; retry?: SlotRetry }
  | { state: "setAside" }
);

/** A candidate whose picture is not on screen: still being read, not cut into
 * tiles, or not readable. */
export type UnreadCandidate = { slot: string; id: string; label: string } & (
  | { state: "checking" }
  | { state: "unreadable" }
  | { state: "unavailable"; reason: string; onRetry: () => void }
);

export interface JoinBreak {
  tile: number;
  neighbour: number;
  /** Where the neighbour stands. */
  side: "right" | "below";
}

/** A drawn ground, or one to draw from a sheet. */
export type GroundPicture = Picture | { atlas: TileAtlas; layout: TileLayout };

interface VariantStrip {
  label: string;
  tiles: readonly number[];
}

/** A tile this Mac put together from others. */
interface FilledTile {
  tile: number;
  /** "Top half from tile 16, bottom half from tile 1". */
  origin: string;
}

export type SetCheck =
  | { state: "complete"; joins: number }
  | {
      /** Joins that show a line, or outer sides with art on their edge. */
      state: "breaks";
      joins: number;
      breaks: readonly JoinBreak[];
      brokenJoins?: number;
      blockedSides?: readonly number[];
    }
  | {
      state: "missing";
      blockedSides?: readonly number[];
      missing: readonly {
        tile: number;
        reason: string;
        fillable: boolean;
      }[];
    }
  | {
      state: "filled";
      joins: number;
      /** Tiles that were missing. */
      tiles: readonly FilledTile[];
      /** Thin pieces, which no answer draws. */
      thin?: readonly FilledTile[];
    }
  | {
      state: "extended";
      joins: number;
      top: number;
      solid: number;
      before: GroundPicture;
      after: GroundPicture;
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
  extraTiles?: readonly TileFact[];
  made?: LocalStep;
}

/** What was last done to a candidate here, and the candidate it started from. */
export interface LocalStep {
  step: "fill" | "extraTiles" | "thinPieces" | "edit";
  from: string;
}

/** The approved Revision a candidate would take the place of. */
export interface Replacement {
  current: string;
  next: string;
}

export interface PlatformSet {
  name: string;
  tiles: readonly TileFact[];
  sample: TileLayout;
  shuffled: TileLayout;
}

export interface PlatformReviewModel extends PlatformSet {
  slots: readonly (PlatformCandidate | UnreadCandidate | OpenSlot)[];
  selectedId: string;
  replacement?: Replacement;
}

export interface GroundSelection {
  tile: number;
  /** Which of the tile's places on the ground, from 0. */
  place: number;
}

export type GroundTab = "sample" | "shuffled";
/** `join` is a small ground around one broken join. */
export type ShownGround = GroundTab | "join";

export interface PlatformReviewView {
  mode: "single" | "compare";
  ground: GroundTab;
  /** Shows the ground around this join, while the candidate still breaks it. */
  join?: JoinBreak;
  extra: "before" | "after" | "split" | "tiles";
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
  /** Pixels that jump between copies. Sideways textures never stack. */
  seams: { leftToRight: SeamCount; topToBottom?: SeamCount };
  made?: LocalStep;
}

export interface TextureReviewModel {
  name: string;
  size: TileSize;
  repeats: TilesetDraft["texture"]["repeats"];
  slots: readonly (TextureCandidate | UnreadCandidate | OpenSlot)[];
  selectedId: string;
  replacement?: Replacement;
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
  | UnreadCandidate
  | OpenSlot;

export interface ProgressModel {
  name: string;
  kind: Exclude<TilesetKind, "terrain">;
  slots: readonly ProgressSlot[];
  selectedId?: string;
  facts: readonly { label: string; value: string }[];
}

// Approved

export interface ApprovedFacts {
  revision: string;
  from: string;
  /** Where the PNG is, from the project folder. */
  file: string;
  /** Why it can't go to Godot yet. */
  sendUnavailable?: string;
}

export interface ApprovedModel extends PlatformSet, ApprovedFacts {
  atlas: TileAtlas;
  check: SetCheck;
  additions: readonly ("thin" | "extra")[];
}

export interface ApprovedTextureModel extends ApprovedFacts {
  name: string;
  size: TileSize;
  repeats: TilesetDraft["texture"]["repeats"];
  picture: Picture;
  seams: TextureCandidate["seams"];
}
