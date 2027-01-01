import { clipMaterialNameLength } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Input } from "@gameartcraft/ui/components/input";
import { ArrowRightIcon, CheckIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useId } from "react";

import { ariaShortcut, saveShortcut } from "../../../../shortcuts";
import { alikeWords, frameWords, materialName, sentence } from "./match-words";
import { matchErrorMessage } from "./use-clip-match";
import type { ClipMatchWork } from "./use-clip-match";

type Group = ClipMatchWork["groups"][number];

const rgb = (color: readonly number[] | undefined) =>
  color && `rgb(${color.join(" ")})`;

function GroupCard({
  group: { family, to, mappings, pictures, selected, shared, name },
  work: { form, groups, match },
}: {
  group: Group;
  work: ClipMatchWork;
}) {
  const nameId = useId();
  const frames = match?.track.frames ?? [];
  const shown = frames.filter(({ picture }) => pictures.includes(picture));
  // The colour the group is mostly made of stands for all its shades.
  const [main] = mappings;
  return (
    <li className="clip-match-group" data-selected={selected}>
      <div>
        <Input
          id={nameId}
          aria-label={`Name of the ${family} colors`}
          title="Rename"
          placeholder={sentence(family)}
          maxLength={clipMaterialNameLength}
          spellCheck={false}
          value={name ?? ""}
          onChange={({ target }) => {
            form.setFieldValue("names", (names) => ({
              ...names,
              [family]: target.value,
            }));
          }}
        />
        <Checkbox
          aria-label={`Match the ${materialName(family, name).toLowerCase()} colors`}
          checked={selected}
          onCheckedChange={(checked) => {
            form.setFieldValue(
              "families",
              groups
                .filter((group) =>
                  group.family === family ? checked : group.selected
                )
                .map((group) => group.family)
            );
          }}
        />
      </div>
      <div>
        <span
          className="clip-match-swatch"
          style={{ background: rgb(main?.source) }}
        />
        <ArrowRightIcon aria-hidden="true" />
        <span
          className="clip-match-swatch"
          style={{ background: rgb(main?.target) }}
        />
        <span className="sr-only">
          {sentence(family)} becomes {to}
        </span>
        <small>{frameWords(shown.length, frames.length)}</small>
      </div>
      {shared && (
        <p>
          The approved directions have a little {family} too. Parts that are
          right would change as well.
        </p>
      )}
    </li>
  );
}

function CheckRow({
  label,
  holds,
  word,
}: {
  label: string;
  holds: boolean;
  word: string;
}) {
  const Icon = holds ? CheckIcon : XIcon;
  return (
    <div>
      <dt>{label}</dt>
      <dd data-holds={holds}>
        <Icon aria-hidden="true" />
        {holds ? word : "Changed"}
      </dd>
    </div>
  );
}

function SeedRow({
  work: { seedText, seedValid, onSeed, match },
}: {
  work: ClipMatchWork;
}) {
  const id = useId();
  const noteId = useId();
  const fixed = match !== undefined && !match.seedMatters;
  let note = "Same number, same result.";
  if (!seedValid) {
    note = "Type a whole number.";
  } else if (fixed) {
    note = "Every number gives this result.";
  }
  return (
    <div className="clip-match-seed">
      <div>
        <label htmlFor={id}>Local Seed</label>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
          aria-invalid={!seedValid}
          aria-describedby={noteId}
          value={seedText}
          onChange={({ target }) => {
            onSeed(target.value);
          }}
        />
        <Button
          variant="ghost"
          size={null}
          aria-label="Try another number"
          onClick={() => {
            onSeed(String((BigInt(seedValid ? seedText : 0) + 1n) % 1000n));
          }}
        >
          <RotateCcwIcon aria-hidden="true" />
        </Button>
      </div>
      <p id={noteId} data-invalid={!seedValid}>
        {note}
      </p>
    </div>
  );
}

export function MatchSide({ work }: { work: ClipMatchWork }) {
  const { match, groups, save, canSave, onSave } = work;
  const compared = match !== undefined && match.references.length > 0;
  return (
    <aside className="character-aside clip-match-side" aria-label="Color match">
      <div>
        <h2>What gets matched</h2>
        {compared && (
          <>
            {groups.length > 0 && (
              <ul>
                {groups.map((group) => (
                  <GroupCard key={group.family} group={group} work={work} />
                ))}
              </ul>
            )}
            {match.matching.length > 0 && (
              <div className="clip-match-alike">
                <span title={sentence(match.matching.join(", "))}>
                  {alikeWords(match.matching)}
                </span>
                <span>Already match</span>
              </div>
            )}
          </>
        )}
        {compared && groups.length > 0 && (
          <>
            <dl>
              <CheckRow
                label="Outline and shape"
                holds={match.checks.shape}
                word="Same"
              />
              <CheckRow
                label="Transparent parts"
                holds={match.checks.transparency}
                word="Same"
              />
              <CheckRow label="Other directions" holds word="Untouched" />
            </dl>
            <SeedRow work={work} />
          </>
        )}
        {match !== undefined && !compared && (
          <p>
            Nothing yet. Colors are taken from the approved directions of this
            action.
          </p>
        )}
      </div>
      <footer>
        {save.isError && (
          <p role="alert">
            {matchErrorMessage(
              save.error,
              "The clip wasn’t saved. Nothing changed. Try again."
            )}
          </p>
        )}
        <Button
          className="clip-match-save"
          aria-keyshortcuts={ariaShortcut(saveShortcut)}
          disabled={!canSave || save.isPending}
          focusableWhenDisabled
          onClick={onSave}
        >
          {save.isPending ? "Saving…" : "Save as new candidate"}
        </Button>
        <p>You still approve it in Review.</p>
      </footer>
    </aside>
  );
}
