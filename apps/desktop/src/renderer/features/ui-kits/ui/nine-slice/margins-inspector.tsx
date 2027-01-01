import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";

import { ariaShortcut, saveShortcut } from "../../../../shortcuts";
import { Segmented } from "../../../editor/ui/workspace/inspector-kit";
import { clashes, goBack } from "../../store/nine-slice-store";
import type { Clash, MarginSide } from "../../store/nine-slice-store";
import {
  shortRevision,
  useMargins,
  useNineSlice,
  useProposal,
} from "./nine-slice-env";
import { PixelField } from "./pixel-field";

const stateList = new Intl.ListFormat("en-GB", { type: "conjunction" });

const fields: readonly (readonly [MarginSide, string])[] = [
  ["left", "Left"],
  ["right", "Right"],
  ["top", "Top"],
  ["bottom", "Bottom"],
];
const fills = [
  ["stretch", "Stretch"],
  ["tile", "Tile"],
  ["tileFit", "Tile fit"],
] as const;
const centres = [
  ["draw", "Draw"],
  ["empty", "Leave empty"],
] as const;

function MarginFields({ clashing }: { clashing: readonly Clash[] }) {
  const { store, piece } = useNineSlice();
  const { settings, linked, setSide } = useMargins();
  const bad = new Set(clashing.map(({ axis }) => axis));
  return (
    <>
      <div className="nine-slice-margin-fields">
        {fields.map(([side, name]) => (
          <PixelField
            key={side}
            field={side}
            label={name}
            value={settings[side]}
            invalid={bad.has(
              side === "left" || side === "right" ? "across" : "down"
            )}
            onChange={(value) => {
              setSide(side, value);
            }}
          >
            <span aria-hidden="true">{name}</span>
          </PixelField>
        ))}
      </div>
      <div className="nine-slice-linked">
        <Switch
          className="nine-slice-switch"
          aria-label="Move all four together"
          checked={linked}
          onCheckedChange={(next) => {
            store.setState((state) => ({
              ...state,
              linked: { ...state.linked, [piece]: next },
            }));
          }}
        />
        <span aria-hidden="true">
          {linked ? "Move all four together" : "Each side on its own"}
        </span>
      </div>
    </>
  );
}

function ClashNotice({ clash, first }: { clash: Clash; first: boolean }) {
  const { settings, base, linked, set } = useMargins();
  const earlier = goBack(settings, base, clash.axis, linked);
  const [a, b] =
    clash.axis === "across"
      ? [earlier.left, earlier.right]
      : [earlier.top, earlier.bottom];
  // Linked margins go back together, with the first button.
  const offered = first || !linked;
  const sum = `${clash.first} + ${clash.second}`;
  return (
    <div className="nine-slice-clash">
      <strong>
        {clash.first + clash.second === clash.size
          ? `${sum} is all of ${clash.size}`
          : `${sum} is more than ${clash.size}`}
      </strong>
      <p>
        The PNG is {clash.size} px {clash.axis === "across" ? "wide" : "high"},
        so nothing is left to stretch.
      </p>
      {offered && (
        <Button
          size="compact"
          variant="secondary"
          onClick={() => {
            set(earlier);
          }}
        >
          Go back to {a} and {b}
        </Button>
      )}
    </div>
  );
}

function ProposalNote() {
  const { pictures } = useNineSlice();
  const { proposed, from } = useProposal();
  if (!proposed) {
    return null;
  }
  const [{ revision }, ...others] = pictures;
  let note = "A guess. Check the four corners before you save.";
  if (from !== undefined) {
    note =
      others.length > 0
        ? "At least one state is a new PNG. If a corner looks pulled, move its line."
        : `${revision} is a new PNG. If a corner looks pulled, move its line.`;
  }
  return (
    <div className="nine-slice-proposal">
      <span className="kit-tag">
        Proposal ·{" "}
        {from === undefined
          ? "Suggested from the corners"
          : `Brought over from ${shortRevision(from)}`}
      </span>
      <p>{note}</p>
    </div>
  );
}

function footerWords({
  clash,
  saved,
  panelLabel,
  from,
  revision,
}: {
  clash: boolean;
  saved: boolean;
  /** Set for a panel, which has one Revision to name. */
  panelLabel?: string;
  /** The older Revision behind an untouched proposal for one picture. */
  from?: string;
  revision: string;
}) {
  if (clash) {
    return "Fix the margins to save them.";
  }
  if (saved) {
    return panelLabel === undefined
      ? "Godot export will use these margins. Not tried in Godot yet."
      : `Saved for ${panelLabel}. Godot export will use them. Not tried in Godot yet.`;
  }
  return from === undefined
    ? "The approved PNG does not change. Godot export uses the margins you save."
    : `${shortRevision(from)} keeps its own margins. Godot export needs margins saved for ${revision}.`;
}

export function MarginsInspector({
  saving,
  error,
  onSave,
  onKit,
}: {
  saving: boolean;
  error: Error | null;
  onSave: () => void;
  onKit: () => void;
}) {
  const { piece, pictures, smallest, margins, kitName, next } = useNineSlice();
  const { settings, set } = useMargins();
  const { edited, proposed, from } = useProposal();
  const clashing = clashes(settings, smallest);
  const saved = margins.saved !== null && !edited;
  const [{ label, revision }] = pictures;
  const pick = (change: Partial<typeof settings>) => {
    set({ ...settings, ...change });
  };
  return (
    <aside className="nine-slice-inspector" aria-label="Nine-slice settings">
      <section>
        <header>
          <h2>Margins</h2>
          <code>px in the PNG</code>
        </header>
        <MarginFields clashing={clashing} />
        {piece === "button" && (
          <p>
            One set for {stateList.format(pictures.map(({ name }) => name))}, so
            the button never jumps.
          </p>
        )}
        <ProposalNote />
        {clashing.length > 0 && (
          <div className="nine-slice-clashes" role="alert">
            {clashing.map((clash, index) => (
              <ClashNotice key={clash.axis} clash={clash} first={index === 0} />
            ))}
          </div>
        )}
      </section>
      <section>
        <header>
          <h2>Between the corners</h2>
        </header>
        {(
          [
            ["across", "Across"],
            ["down", "Down"],
          ] as const
        ).map(([axis, name]) => (
          <div key={axis} className="nine-slice-pick">
            <span aria-hidden="true">{name}</span>
            <Segmented
              label={name}
              value={settings[axis]}
              options={fills}
              onChange={(fill) => {
                pick({ [axis]: fill });
              }}
            />
          </div>
        ))}
        <div className="nine-slice-pick">
          <span aria-hidden="true">Center</span>
          <Segmented
            label="Center"
            value={settings.centre}
            options={centres}
            onChange={(centre) => {
              pick({ centre });
            }}
          />
        </div>
      </section>
      <footer data-next-step="">
        {error !== null && (
          <div className="editor-notice" data-tone="danger" role="alert">
            <strong>The margins were not saved</strong>
            <p>{error.message}</p>
          </div>
        )}
        <p>
          {footerWords({
            clash: clashing.length > 0,
            saved,
            panelLabel: piece === "panel" ? label : undefined,
            from: proposed && pictures.length === 1 ? from : undefined,
            revision,
          })}
        </p>
        {saved ? (
          <>
            {next && (
              <Button onClick={next.handleOpen}>
                Next: {next.name} margins
              </Button>
            )}
            <Button variant={next ? "secondary" : "default"} onClick={onKit}>
              <span className="truncate">Back to {kitName}</span>
            </Button>
          </>
        ) : (
          <Button
            aria-keyshortcuts={ariaShortcut(saveShortcut)}
            disabled={clashing.length > 0 || saving}
            focusableWhenDisabled
            onClick={onSave}
          >
            {saving ? "Saving…" : "Save margins"}
          </Button>
        )}
      </footer>
    </aside>
  );
}
