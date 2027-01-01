import { placesOf } from "../tile-layout";
import type {
  ActionStatus,
  GroundSelection,
  JoinBreak,
  LocalStep,
  PlatformCandidate,
  Replacement,
  SetCheck,
  TileAtlas,
  TileFact,
  TileLayout,
} from "../tileset-models";
import {
  breaksText,
  counted,
  listed,
  sizeText,
  tilesText,
  undoLabels,
} from "../tileset-text";
import { TilesetsButton } from "./controls";
import {
  CheckList,
  Inspector,
  InspectorFooter,
  InspectorSection,
  remakeButton,
  stepButton,
} from "./inspector-parts";
import type { Check, FooterAction } from "./inspector-parts";
import { TileView } from "./tile-art";

/** Everything the review of a platform set can start. */
export type SetAction =
  | "approve"
  | "edit"
  | "addExtra"
  | "fill"
  | "undo"
  | "remake";

type MissingCheck = Extract<SetCheck, { state: "missing" }>;
type FilledCheck = Extract<SetCheck, { state: "filled" }>;
type BreakCheck = Extract<SetCheck, { state: "breaks" }>;

/** The tiles in the saved picture, extra pictures of a tile included. */
export const setTotal = (check: SetCheck, tiles: number) =>
  check.state === "extended" ? tiles + check.top + check.solid : tiles;

/** A card has room for no more than this. */
const thinText = ({ thin = [] }: FilledCheck) =>
  counted(thin.length, "thin piece");

/** "Tile 14 filled", "24 thin pieces added". */
export function filledText(check: FilledCheck) {
  const { tiles } = check;
  const [first] = tiles;
  if (first === undefined) {
    return `${thinText(check)} added`;
  }
  return tiles.length === 1
    ? `Tile ${first.tile} filled`
    : `${counted(tiles.length, "tile")} filled`;
}

export function setCheckStatus(check: SetCheck) {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is a set that passes.
  switch (check.state) {
    case "missing": {
      return {
        text: `${counted(check.missing.length, "tile")} missing`,
        tone: "danger",
      } as const;
    }
    case "breaks": {
      const { length } = check.breaks;
      if (length === 0) {
        return {
          text: `${counted(check.blockedSides?.length ?? 0, "side")} blocked`,
          tone: "warning",
        } as const;
      }
      return {
        text: breaksText(length, "join"),
        tone: "warning",
      } as const;
    }
    case "filled": {
      return {
        text: check.tiles.length === 0 ? thinText(check) : filledText(check),
        tone: "success",
      } as const;
    }
    case "extended": {
      return {
        text: counted(check.top + check.solid, "extra tile"),
        tone: "success",
      } as const;
    }
    default: {
      return { text: "All checks pass", tone: "success" } as const;
    }
  }
}

function countCheck(check: SetCheck, tiles: number): Check {
  const label = "Tiles in the set";
  if (check.state === "missing") {
    return {
      label,
      state: "fail",
      detail: `${tiles - check.missing.length} of ${tiles}`,
      note: `Approve needs all ${tiles}`,
    };
  }
  return {
    label,
    state: "pass",
    detail:
      check.state === "extended"
        ? `${tiles} + ${check.top + check.solid} extra`
        : `${tiles} of ${tiles}`,
  };
}

function joinCheck(check: SetCheck, tiles: number): Check {
  const label = "Joins that match";
  if (check.state === "missing") {
    return {
      label,
      state: "wait",
      detail: "Not checked",
      note: `Needs all ${tiles} tiles`,
    };
  }
  if (check.state === "breaks" && check.breaks.length > 0) {
    return {
      label,
      state: "fail",
      detail: `${check.joins - (check.brokenJoins ?? check.breaks.length)} of ${check.joins}`,
      note: "A line shows where these tiles meet",
    };
  }
  return {
    label,
    state: "pass",
    detail: `${check.joins} of ${check.joins}`,
    note:
      check.state === "extended"
        ? "Extra tiles keep the same edges"
        : undefined,
  };
}

const blockedSidesOf = (check: SetCheck) =>
  check.state === "missing" || check.state === "breaks"
    ? (check.blockedSides ?? [])
    : [];

function sideCheck(check: SetCheck): Check {
  const label = "Outer sides clear";
  const blocked = blockedSidesOf(check);
  return blocked.length === 0
    ? { label, state: "pass", detail: "Yes" }
    : {
        label,
        state: "fail",
        detail: `${blocked.length} blocked`,
        note: `Art touches an open side of ${tilesText(blocked)}`,
      };
}

/** The checks this Mac makes on its own. */
export function SetChecks({
  check,
  atlas,
  tiles,
}: {
  check: SetCheck;
  atlas: TileAtlas;
  tiles: number;
}) {
  return (
    <InspectorSection title="Checked for you">
      <CheckList
        checks={[
          countCheck(check, tiles),
          { label: "Tile size", state: "pass", detail: sizeText(atlas.tile) },
          sideCheck(check),
          joinCheck(check, tiles),
        ]}
      />
    </InspectorSection>
  );
}

function JudgeSection({
  check,
  addExtra,
}: {
  check: SetCheck;
  addExtra: FooterAction;
}) {
  const light: Check = {
    label: "Light",
    state: "look",
    note: "Is every tile lit from the same side?",
  };
  let first: Check = {
    label: "Repetition",
    state: "look",
    note: "Does the top row look like a stamp?",
  };
  if (check.state === "extended") {
    first = { ...first, note: "Is the top row less of a stamp now?" };
  } else if (check.state === "filled" && check.tiles.length === 0) {
    first = {
      label: "The thin pieces",
      state: "look",
      note: "Do they look like the tiles around them?",
    };
  } else if (check.state === "filled") {
    first = {
      label: `The filled ${check.tiles.length === 1 ? "tile" : "tiles"}`,
      state: "look",
      note:
        check.tiles.length === 1
          ? "Does it look like the walls around it?"
          : "Do they look like the tiles around them?",
    };
  } else if (check.state === "complete") {
    first = {
      ...first,
      action: (
        <TilesetsButton
          size="small"
          pending={addExtra.pending}
          disabledReason={addExtra.disabledReason}
          onClick={addExtra.handleClick}
        >
          {addExtra.label}
        </TilesetsButton>
      ),
    };
  }
  return (
    <InspectorSection title="Yours to judge">
      <CheckList checks={[first, light]} />
    </InspectorSection>
  );
}

/** The chosen tile: a large picture, what it is for and where it stands. */
function TileSubject({
  candidate,
  tiles,
  layout,
  selection,
  showGroundPlace,
}: {
  candidate: PlatformCandidate;
  tiles: readonly TileFact[];
  layout: TileLayout;
  selection: GroundSelection;
  showGroundPlace: boolean;
}) {
  const { atlas, check } = candidate;
  const { tile } = selection;
  const missing =
    check.state === "missing"
      ? check.missing.find((entry) => entry.tile === tile)
      : undefined;
  const [filled, thin] = (
    check.state === "filled" ? [check.tiles, check.thin ?? []] : [[], []]
  ).map((made) => made.find((entry) => entry.tile === tile));
  let title = `Tile ${tile}`;
  let text = tiles.find(({ number }) => number === tile)?.description;
  if (missing) {
    title = `Tile ${tile} is missing`;
    text = missing.reason;
  } else if (filled) {
    title = `Tile ${tile}, filled`;
    text = filled.origin;
  } else if (thin) {
    title = `Tile ${tile}, thin piece`;
    text = thin.origin;
  }
  const places = placesOf(layout).filter((place) => place.tile === tile).length;
  return (
    <section className="tilesets-subject" aria-label="Selected tile">
      {missing === undefined && (
        <TileView atlas={atlas} tile={tile} size={128} />
      )}
      <div aria-live="polite">
        <h3>{title}</h3>
        <p>{text}</p>
        {showGroundPlace && (
          <p>
            {places === 0
              ? "Not on this ground"
              : `Place ${selection.place + 1} of ${places}`}
          </p>
        )}
      </div>
    </section>
  );
}

/** The way to each tile whose open side is not clear. */
function BlockedList({
  atlas,
  tiles,
  onTile,
}: {
  atlas: TileAtlas;
  tiles: readonly number[];
  onTile: (tile: number) => void;
}) {
  return (
    <InspectorSection
      title="Sides that are not clear"
      className="tilesets-breaks"
    >
      <ul>
        {tiles.map((tile) => (
          <li key={tile}>
            <button
              type="button"
              onClick={() => {
                onTile(tile);
              }}
            >
              <span aria-hidden="true">
                <TileView atlas={atlas} tile={tile} size={32} />
              </span>
              Tile {tile} has art on an open side
            </button>
          </li>
        ))}
      </ul>
    </InspectorSection>
  );
}

function BreakList({
  atlas,
  check,
  onBreak,
}: {
  atlas: TileAtlas;
  check: BreakCheck;
  onBreak: (join: JoinBreak) => void;
}) {
  return (
    <InspectorSection title="Joins that break" className="tilesets-breaks">
      <ul>
        {check.breaks.map((join) => (
          <li key={`${join.tile}-${join.neighbour}-${join.side}`}>
            <button
              type="button"
              onClick={() => {
                onBreak(join);
              }}
            >
              <span data-side={join.side} aria-hidden="true">
                <TileView atlas={atlas} tile={join.tile} size={32} />
                <TileView atlas={atlas} tile={join.neighbour} size={32} />
              </span>
              Tile {join.tile} {join.side === "right" ? "beside" : "above"} tile{" "}
              {join.neighbour}
            </button>
          </li>
        ))}
      </ul>
    </InspectorSection>
  );
}

type Step = (kind: SetAction, text: string) => FooterAction;
interface Repair {
  made?: LocalStep;
  /** It would take the place of an approved Revision. */
  replacement: boolean;
}

interface Footer {
  primary?: FooterAction;
  secondary?: FooterAction;
  note: string;
}

function missingFooter(
  { check, made, replacement }: Repair & { check: MissingCheck },
  action: Step,
  remake: FooterAction,
  aiUnavailable: string | undefined
): Footer {
  const gaps = check.missing.map(({ tile }) => tile);
  const undrawn = check.missing.filter(({ fillable }) => !fillable);
  if (undrawn.length > 0) {
    const reason = `No other tile holds the parts of ${tilesText(undrawn.map(({ tile }) => tile))}, so this device can't fill ${undrawn.length === 1 ? "it" : "them"}.`;
    return made
      ? {
          primary: action("undo", undoLabels[made.step]),
          secondary: replacement ? undefined : remake,
          note: reason,
        }
      : {
          primary: replacement ? undefined : remake,
          note: `${reason} ${aiUnavailable ?? "Making it again sends 1 request."}`,
        };
  }
  const fill = action(
    "fill",
    gaps.length === 1 ? `Fill tile ${gaps[0]}` : `Fill ${gaps.length} tiles`
  );
  return replacement
    ? { primary: fill, note: "Filling sends nothing." }
    : {
        primary: fill,
        secondary: remake,
        note:
          aiUnavailable ??
          "Filling sends nothing. Making it again sends 1 request.",
      };
}

function faultText({ breaks, blockedSides = [] }: BreakCheck) {
  return listed([
    ...(breaks.length === 0
      ? []
      : [
          `the ${counted(breaks.length, "join")} that ${breaks.length === 1 ? "breaks" : "break"}`,
        ]),
    ...(blockedSides.length === 0
      ? []
      : [
          `the ${counted(blockedSides.length, "tile")} with art on an open side`,
        ]),
  ]);
}

/** The undo is a footer button when it is the way out of a fault, or when
 * nothing is wrong and the step made the set what it is. */
function footerUndo(check: SetCheck, made: LocalStep | undefined) {
  if (check.state === "missing") {
    return check.missing.some(({ fillable }) => !fillable) ? made : undefined;
  }
  if (check.state === "breaks") {
    return check.breaks.length > 0 ? made : undefined;
  }
  return made?.step === "edit" ? undefined : made;
}

function footerOf(
  { label, check, made, extraTiles }: PlatformCandidate,
  replacement: Replacement | undefined,
  tiles: number,
  action: Step,
  remake: FooterAction,
  aiUnavailable: string | undefined
): Footer {
  if (check.state === "missing") {
    return missingFooter(
      { check, made, replacement: replacement !== undefined },
      action,
      remake,
      aiUnavailable
    );
  }
  const approve = action("approve", `Approve ${label}`);
  const edit = action("edit", "Open in Editor");
  const replaces =
    replacement === undefined
      ? ""
      : `Replaces ${replacement.current} as ${replacement.next}. `;
  const step = footerUndo(check, made);
  if (check.state === "breaks") {
    const asItIs = { ...approve, label: `Approve ${label} as it is` };
    const total = tiles + (extraTiles?.length ?? 0);
    const note = `${replaces}Saves all ${total} tiles as one set, with ${faultText(check)}.`;
    if (check.breaks.length === 0) {
      return { primary: edit, secondary: asItIs, note };
    }
    // The Editor only erases, and a hole breaks a join too.
    if (step !== undefined) {
      return {
        primary: action("undo", undoLabels[step.step]),
        secondary: asItIs,
        note,
      };
    }
    return replacement === undefined
      ? {
          primary: remake,
          secondary: asItIs,
          note: `${aiUnavailable ?? "Making it again sends 1 request."} Approving saves all ${total} tiles as one set, with ${faultText(check)}.`,
        }
      : { primary: asItIs, note };
  }
  if (step === undefined) {
    return {
      primary: approve,
      secondary: edit,
      note: `${replaces}Saves all ${tiles} tiles as one set. The source PNG stays untouched.`,
    };
  }
  return {
    primary: approve,
    secondary: action("undo", undoLabels[step.step]),
    note:
      replacement === undefined && step.step === "fill"
        ? `Made on this device from ${step.from}, no request sent. ${step.from} stays as it was.`
        : `${replaces}Saves ${setTotal(check, tiles)} tiles as one set. Made on this device from ${step.from}, no request sent.`,
  };
}

function MadeHere({ made, undo }: { made: LocalStep; undo: FooterAction }) {
  return (
    <InspectorSection title="Changed on this device" className="tilesets-made">
      <p>Started from {made.from}, which stays as it was.</p>
      <TilesetsButton
        size="small"
        pending={undo.pending}
        disabledReason={undo.disabledReason}
        onClick={undo.handleClick}
      >
        {undo.label}
      </TilesetsButton>
    </InspectorSection>
  );
}

export function SetInspector({
  candidate,
  replacement,
  tiles,
  layout,
  selection,
  inspectExtras,
  status,
  onTile,
  onBreak,
  onAction,
}: {
  candidate: PlatformCandidate;
  replacement?: Replacement;
  tiles: readonly TileFact[];
  layout: TileLayout;
  selection: GroundSelection;
  inspectExtras: boolean;
  status: ActionStatus<SetAction>;
  onTile: (tile: number) => void;
  /** Goes to where these two tiles meet. */
  onBreak: (join: JoinBreak) => void;
  onAction: (action: SetAction) => void;
}) {
  const { check, atlas, made } = candidate;
  const blocked = blockedSidesOf(check);
  const step: Step = (action, label) =>
    stepButton(status, onAction, action, label);
  return (
    <Inspector
      title={`${candidate.slot} · ${candidate.label} · Set check`}
      note="Platform"
    >
      <div className="tilesets-inspector-body">
        <SetChecks check={check} atlas={atlas} tiles={tiles.length} />
        <JudgeSection
          check={check}
          addExtra={step("addExtra", "Add 6 extra tiles")}
        />
        {check.state === "breaks" && check.breaks.length > 0 && (
          <BreakList atlas={atlas} check={check} onBreak={onBreak} />
        )}
        {blocked.length > 0 && (
          <BlockedList atlas={atlas} tiles={blocked} onTile={onTile} />
        )}
        {check.state === "extended" && !inspectExtras ? (
          <InspectorSection
            title={counted(check.top + check.solid, "extra tile")}
            className="tilesets-extra-note"
          >
            <p>
              {check.top} for the flat top and {check.solid} for solid ground,
              the tiles you see most. Godot picks one of them at random while
              you paint.
            </p>
          </InspectorSection>
        ) : (
          <TileSubject
            candidate={candidate}
            tiles={[...tiles, ...(candidate.extraTiles ?? [])]}
            layout={layout}
            selection={selection}
            showGroundPlace={check.state !== "extended"}
          />
        )}
        {made && footerUndo(check, made) === undefined && (
          <MadeHere made={made} undo={step("undo", undoLabels[made.step])} />
        )}
      </div>
      <InspectorFooter
        {...footerOf(
          candidate,
          replacement,
          tiles.length,
          step,
          remakeButton(status, onAction),
          status.aiUnavailable
        )}
        error={status.error}
      />
    </Inspector>
  );
}
