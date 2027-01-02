import type { Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { isRevisionEntry } from "../../../candidates/ui/import-session";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";

const SHOWN = 12;

/** Characters that can be animated: active, and not a tileset or a kit piece.
 * A direction view is left to its character's card, which animates all of them. */
export function characterPictures(records: Project["generationRecords"]) {
  return records
    .filter(isRevisionEntry)
    .filter(
      (entry) =>
        entry.activeRevision === true &&
        entry.tileset !== true &&
        entry.uiKit === undefined &&
        entry.view === undefined
    );
}

/** Whether another character than `picked` can be animated. */
export function hasOtherCharacters(
  records: Project["generationRecords"],
  picked: string | undefined
) {
  return characterPictures(records).some(
    ({ approvedRevision }) => approvedRevision.revisionId !== picked
  );
}

function CharacterPick({
  jobs,
  projectId,
  entry,
  disabled,
  onPick,
}: {
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">;
  projectId: string;
  entry: RevisionEntry;
  disabled: boolean;
  onPick: (revisionId: string) => void;
}) {
  const { revisionId } = entry.approvedRevision;
  const image = useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <Button
      type="button"
      variant="ghost"
      size={null}
      className="composer-character-pick"
      disabled={disabled}
      onClick={() => {
        onPick(revisionId);
      }}
    >
      <span>{image.data !== undefined && <img src={image.data} alt="" />}</span>
      <strong>{entry.assetName ?? referenceDisplayName(entry)}</strong>
    </Button>
  );
}

/** Asks for the character first, since a motion needs one to start from. The
 * choice stays here in one line, so another character is a press away. */
export function CharacterPicks({
  active,
  picked,
  records,
  onChange,
  ...pick
}: Omit<Parameters<typeof CharacterPick>[0], "entry"> & {
  /** The form makes an animation. */
  active: boolean;
  picked?: string;
  onChange: () => void;
  records: Project["generationRecords"];
}) {
  const pictures = characterPictures(records);
  if (!active || !hasOtherCharacters(records, picked)) {
    return null;
  }
  if (picked !== undefined) {
    const entry = records
      .filter(isRevisionEntry)
      .find(({ approvedRevision }) => approvedRevision.revisionId === picked);
    return (
      <section className="composer-section" aria-label="Character">
        <div className="composer-section-heading">
          <h2>Character</h2>
          <span className="composer-motion-preset-note">
            {entry && (entry.assetName ?? referenceDisplayName(entry))}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="compact"
            className="composer-motion-custom"
            disabled={pick.disabled}
            onClick={onChange}
          >
            Change
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section className="composer-section" aria-label="Pick a character">
      <div className="composer-section-heading">
        <h2>Pick a character</h2>
        {pictures.length > SHOWN && (
          <span>The Reference list on the right has all of them.</span>
        )}
      </div>
      <div className="composer-character-picks">
        {pictures.slice(0, SHOWN).map((entry) => (
          <CharacterPick
            key={entry.approvedRevision.revisionId}
            entry={entry}
            {...pick}
          />
        ))}
      </div>
    </section>
  );
}
