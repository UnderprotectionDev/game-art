import type { Project, StyleProfile } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";

import {
  activeRevisionOf,
  isRevisionEntry,
} from "../../../candidates/ui/import-session";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";

export interface ComposerReference {
  name: string;
  revisionId: string;
  size?: { width: number; height: number };
  detail?: string;
  data?: string;
  inactive: boolean;
  unavailable: boolean;
}

function ReferenceStatus({
  reference,
  records,
  pinned,
  disabled,
  onSelect,
}: {
  reference: ComposerReference;
  records: Project["generationRecords"];
  pinned: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  if (reference.inactive) {
    const previous = records.find(
      (entry) => entry.approvedRevision?.revisionId === reference.revisionId
    );
    const active =
      previous && isRevisionEntry(previous)
        ? activeRevisionOf(records, previous)
        : undefined;
    return (
      <>
        <output>
          The Source Revision is no longer active.
          {active === undefined && " Open an active Revision from the Library."}
        </output>
        {active && (
          <Button
            type="button"
            size="compact"
            variant="secondary"
            className="justify-self-start"
            disabled={disabled}
            onClick={() => {
              onSelect(active.approvedRevision.revisionId);
            }}
          >
            Use active Revision
          </Button>
        )}
      </>
    );
  }
  if (reference.unavailable) {
    return (
      <p role="alert">
        {pinned
          ? "The approved Revision is unavailable. Open an available Revision from the Library."
          : "The approved Revision is unavailable. Select another Revision."}
      </p>
    );
  }
  return reference.data === undefined ? (
    <output>Loading Reference…</output>
  ) : null;
}

function referenceOption(
  entry: Project["generationRecords"][number],
  names: StyleProfile["referenceNames"] | undefined
) {
  const name = referenceDisplayName(entry, names);
  const size = entry.revisionResult;
  return size === undefined
    ? name
    : `${name} · ${size.width} × ${size.height} px`;
}

function referencePlaceholder(
  profileOption: string | undefined,
  empty: boolean
) {
  if (profileOption !== undefined) {
    return `Profile · ${profileOption}`;
  }
  return empty ? "No approved Revisions yet" : "Choose an approved Revision";
}

function pickerLabel(edit: boolean, required: boolean | undefined) {
  if (edit) {
    return "Choose Source Revision";
  }
  return required === true
    ? "Choose Reference"
    : "Approved Revision Reference (optional)";
}

function sourceLabel(edit: boolean, fromProfile: boolean) {
  if (edit) {
    return "Source · read-only";
  }
  return fromProfile ? "From the Style Profile" : "Approved Revision";
}

/** The Revisions to pick from, by name. A clip needs a character, so ground,
 * interface pieces and replaced Revisions stay out of its list. */
function offeredRevisions(
  records: Project["generationRecords"],
  names: StyleProfile["referenceNames"] | undefined,
  use: { edit: boolean; character: boolean; value?: string }
) {
  return records
    .flatMap((record) => {
      const id = record.approvedRevision?.revisionId;
      const ground = record.tileset === true;
      const offered = use.character
        ? id === use.value ||
          !(
            ground ||
            record.uiKit !== undefined ||
            record.activeRevision === false
          )
        : !(use.edit && ground);
      return id !== undefined && offered
        ? [{ id, record, option: referenceOption(record, names) }]
        : [];
    })
    .toSorted((one, other) => one.option.localeCompare(other.option));
}

export function ReferenceField({
  records,
  names,
  profileRevisionId,
  disabled,
  value,
  onSelect,
  onBlur,
  reference,
  edit,
  pinned,
  required,
  showPreview = true,
}: {
  records: Project["generationRecords"];
  names?: StyleProfile["referenceNames"];
  profileRevisionId?: string;
  disabled: boolean;
  value?: string;
  onSelect: (id: string | undefined) => void;
  onBlur: () => void;
  reference?: ComposerReference;
  edit: boolean;
  pinned: boolean;
  required?: boolean;
  showPreview?: boolean;
}) {
  const empty = !records.some(
    (record) =>
      record.approvedRevision?.revisionId !== undefined &&
      !(edit && record.tileset === true)
  );
  const profileEntry = records.find(
    (record) =>
      profileRevisionId !== undefined &&
      record.approvedRevision?.revisionId === profileRevisionId
  );
  const profileOption =
    profileEntry === undefined
      ? undefined
      : referenceOption(profileEntry, names);
  return (
    <section
      className="composer-reference"
      aria-label={edit ? "Source Revision" : "Reference for this job"}
    >
      {!edit && (
        <div className="composer-section-heading">
          <h2>Reference</h2>
          {required !== true && <span>one approved Revision</span>}
        </div>
      )}
      {reference && showPreview && (
        <div className="composer-reference-card" data-selected>
          <span className="composer-reference-image">
            {reference.data !== undefined && (
              <img src={reference.data} alt="Selected approved Revision" />
            )}
          </span>
          <div className="composer-reference-info">
            <strong title={reference.revisionId}>{reference.name}</strong>
            <span>
              {sourceLabel(
                edit,
                value === undefined && profileRevisionId !== undefined
              )}
              {reference.detail === undefined ? "" : ` · ${reference.detail}`}
            </span>
          </div>
        </div>
      )}
      {!pinned && (
        <NativeSelect
          aria-label={pickerLabel(edit, required)}
          required={required}
          value={value ?? ""}
          onChange={(event) => {
            onSelect(event.target.value || undefined);
          }}
          onBlur={onBlur}
          disabled={disabled || (empty && profileRevisionId === undefined)}
        >
          <NativeSelectOption value="">
            {referencePlaceholder(profileOption, empty)}
          </NativeSelectOption>
          {offeredRevisions(records, names, {
            edit,
            character: required === true,
            value,
          }).map(({ id, record, option }) => (
            <NativeSelectOption key={id} value={id}>
              {option}
              {edit &&
                ` · ${record.activeRevision === true ? "Active" : "Previous"}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {empty && !pinned && profileRevisionId === undefined && (
        <p className="composer-reference-empty">
          Approve a Candidate in Jobs or the Library first.
        </p>
      )}
      {reference && (
        <ReferenceStatus
          reference={reference}
          records={records}
          pinned={pinned}
          disabled={disabled}
          onSelect={onSelect}
        />
      )}
    </section>
  );
}
