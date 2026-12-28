import { placesOf } from "../tile-layout";
import type {
  ActionStatus,
  GroundSelection,
  PlatformCandidate,
  SetCheck,
  TileAtlas,
  TileFact,
  TileLayout,
} from "../tileset-models";
import { counted, listed, sizeText } from "../tileset-text";
import { TilesetsButton } from "./controls";
import {
  CheckList,
  Inspector,
  InspectorFooter,
  InspectorSection,
} from "./inspector-parts";
import type { Check, FooterAction } from "./inspector-parts";
import { TileView } from "./tile-art";

/** Everything the review of a platform set can start. */
export type SetAction =
  | "approve"
  | "edit"
  | "addExtra"
  | "removeExtra"
  | "fill"
  | "undoFill"
  | "remake";

const tilesWithExtra = (
  tiles: number,
  { top, solid }: { top: number; solid: number }
) => tiles + top + solid;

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
      return {
        text: `${counted(length, "join")} ${length === 1 ? "breaks" : "break"}`,
        tone: "warning",
      } as const;
    }
    case "filled": {
      return { text: `Tile ${check.tile} filled`, tone: "success" } as const;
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
  if (check.state === "breaks") {
    return {
      label,
      state: "fail",
      detail: `${check.joins - check.breaks.length} of ${check.joins}`,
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
          { label: "Outer sides clear", state: "pass", detail: "Yes" },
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
  } else if (check.state === "filled") {
    first = {
      label: "The filled tile",
      state: "look",
      note: "Does it look like the walls around it?",
    };
  } else if (check.state === "complete") {
    first = {
      ...first,
      action: (
        <TilesetsButton
          size="small"
          pending={addExtra.pending}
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
}: {
  candidate: PlatformCandidate;
  tiles: readonly TileFact[];
  layout: TileLayout;
  selection: GroundSelection;
}) {
  const { atlas, check } = candidate;
  const { tile } = selection;
  const missing =
    check.state === "missing"
      ? check.missing.find((entry) => entry.tile === tile)
      : undefined;
  const filled = check.state === "filled" && check.tile === tile;
  let title = `Tile ${tile}`;
  let text = tiles.find(({ number }) => number === tile)?.description;
  if (missing) {
    title = `Tile ${tile} is missing`;
    text = missing.reason;
  } else if (filled) {
    title = `Tile ${tile}, filled`;
    text = check.origin;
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
        <p>
          {places === 0
            ? "Not on this ground"
            : `Place ${selection.place + 1} of ${places}`}
        </p>
      </div>
    </section>
  );
}

function BreakList({
  atlas,
  check,
  onTile,
}: {
  atlas: TileAtlas;
  check: Extract<SetCheck, { state: "breaks" }>;
  onTile: (tile: number) => void;
}) {
  return (
    <InspectorSection title="Joins that break" className="tilesets-breaks">
      <ul>
        {check.breaks.map(({ tile, neighbour, side }) => (
          <li key={`${tile}-${neighbour}-${side}`}>
            <button
              type="button"
              onClick={() => {
                onTile(tile);
              }}
            >
              <span data-side={side} aria-hidden="true">
                <TileView atlas={atlas} tile={tile} size={32} />
                <TileView atlas={atlas} tile={neighbour} size={32} />
              </span>
              Tile {tile} {side === "right" ? "beside" : "above"} tile{" "}
              {neighbour}
            </button>
          </li>
        ))}
      </ul>
    </InspectorSection>
  );
}

function footerOf(
  { label, check }: PlatformCandidate,
  tiles: number,
  selected: number,
  status: ActionStatus<SetAction>,
  onAction: (action: SetAction) => void
): { primary: FooterAction; secondary: FooterAction; note: string } {
  const action = (kind: SetAction, text: string): FooterAction => ({
    label: text,
    pending: status.pending === kind,
    disabledReason:
      status.pending !== undefined && status.pending !== kind
        ? "Wait for the current step to finish."
        : undefined,
    handleClick: () => {
      onAction(kind);
    },
  });
  const approve = action("approve", `Approve ${label}`);
  const edit = action("edit", "Open in Editor");
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is a set that passes.
  switch (check.state) {
    case "missing": {
      const remake = action("remake", "Make this candidate again");
      const chosen =
        check.missing.find(({ tile }) => tile === selected) ?? check.missing[0];
      const gaps = check.missing.map(({ tile }) => String(tile));
      const fill = action(
        "fill",
        `Fill ${gaps.length === 1 ? "tile" : "tiles"} ${listed(gaps)}`
      );
      const fillable = check.missing.every((gap) => gap.fillable);
      return {
        primary: {
          ...fill,
          disabledReason:
            fill.disabledReason ??
            (fillable
              ? undefined
              : `This Mac can't put ${chosen === undefined ? "it" : `tile ${chosen.tile}`} together from the other tiles.`),
        },
        secondary: {
          ...remake,
          disabledReason: remake.disabledReason ?? status.aiUnavailable,
        },
        note:
          status.aiUnavailable ??
          "Filling sends nothing. Making it again sends 1 request.",
      };
    }
    case "breaks": {
      return {
        primary: edit,
        secondary: { ...approve, label: `Approve ${label} as it is` },
        note: `Saves all ${tiles} tiles as one set, with the ${counted(check.breaks.length, "join")} that ${check.breaks.length === 1 ? "breaks" : "break"}.`,
      };
    }
    case "filled": {
      return {
        primary: approve,
        secondary: action("undoFill", "Undo fill"),
        note: `Made on this Mac from ${check.from}, no request sent. ${check.from} stays as it was.`,
      };
    }
    case "extended": {
      return {
        primary: approve,
        secondary: action("removeExtra", "Remove extra tiles"),
        note: `Saves ${tilesWithExtra(tiles, check)} tiles as one set. Made on this Mac from ${check.from}, no request sent.`,
      };
    }
    default: {
      return {
        primary: approve,
        secondary: edit,
        note: `Saves all ${tiles} tiles as one set. The source PNG stays untouched.`,
      };
    }
  }
}

export function SetInspector({
  candidate,
  tiles,
  layout,
  selection,
  status,
  onTile,
  onAction,
}: {
  candidate: PlatformCandidate;
  tiles: readonly TileFact[];
  layout: TileLayout;
  selection: GroundSelection;
  status: ActionStatus<SetAction>;
  onTile: (tile: number) => void;
  onAction: (action: SetAction) => void;
}) {
  const { check, atlas } = candidate;
  return (
    <Inspector
      title={`${candidate.slot} · ${candidate.label} · Set check`}
      note="Platform"
    >
      <div className="tilesets-inspector-body">
        <SetChecks check={check} atlas={atlas} tiles={tiles.length} />
        <JudgeSection
          check={check}
          addExtra={{
            label: "Add 6 extra tiles",
            pending: status.pending === "addExtra",
            handleClick: () => {
              onAction("addExtra");
            },
          }}
        />
        {check.state === "breaks" && (
          <BreakList atlas={atlas} check={check} onTile={onTile} />
        )}
        {check.state === "extended" ? (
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
            tiles={tiles}
            layout={layout}
            selection={selection}
          />
        )}
      </div>
      <InspectorFooter
        {...footerOf(candidate, tiles.length, selection.tile, status, onAction)}
        error={status.error}
      />
    </Inspector>
  );
}
