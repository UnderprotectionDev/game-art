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
}) {
  const empty = !records.some(
    (record) => record.approvedRevision?.revisionId !== undefined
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
  let sourceLabel = "Approved Revision";
  if (edit) {
    sourceLabel = "Source · read-only";
  } else if (profileRevisionId !== undefined && value === undefined) {
    sourceLabel = "From the Style Profile";
  }
  return (
    <section
      className="composer-reference"
      aria-label={edit ? "Source Revision" : "Reference for this job"}
    >
      {!edit && (
        <div className="composer-section-heading">
          <h3>Reference</h3>
          <span>one approved Revision</span>
        </div>
      )}
      <div
        className="composer-reference-card"
        data-selected={reference !== undefined}
      >
        {reference && (
          <>
            <span className="composer-reference-image">
              {reference.data !== undefined && (
                <img src={reference.data} alt="Selected approved Revision" />
              )}
            </span>
            <div className="composer-reference-info">
              <strong>{reference.name}</strong>
              <span>
                {sourceLabel}
                {reference.detail === undefined ? "" : ` · ${reference.detail}`}
              </span>
              {edit && (
                <span className="break-all">{reference.revisionId}</span>
              )}
            </div>
          </>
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
            {records.flatMap((record) => {
              const id = record.approvedRevision?.revisionId;
              const status =
                record.activeRevision === true ? "Active" : "Previous";
              return id === undefined
                ? []
                : [
                    <NativeSelectOption key={id} value={id}>
                      {referenceOption(record, names)}
                      {edit ? ` · ${status}` : ""}
                    </NativeSelectOption>,
                  ];
            })}
          </NativeSelect>
        )}
      </div>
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
