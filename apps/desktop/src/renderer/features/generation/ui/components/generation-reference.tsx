import type { Project, StyleProfile } from "@gameartcraft/contracts";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";

import { referenceDisplayName } from "../../../styles/ui/profile-reference";

export interface ComposerReference {
  name: string;
  revisionId: string;
  size?: { width: number; height: number };
  detail?: string;
  data?: string;
  unavailable: boolean;
}

export function ReferenceField({
  records,
  names,
  profileReference,
  disabled,
  value,
  onSelect,
  onBlur,
  reference,
  edit,
}: {
  records: Project["generationRecords"];
  names?: StyleProfile["referenceNames"];
  profileReference: boolean;
  disabled: boolean;
  value?: string;
  onSelect: (id: string | undefined) => void;
  onBlur: () => void;
  reference?: ComposerReference;
  edit: boolean;
}) {
  let sourceLabel = "Approved Revision";
  if (edit) {
    sourceLabel = "Source · read-only";
  } else if (profileReference && value === undefined) {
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
            </div>
          </>
        )}
        <NativeSelect
          aria-label={
            edit
              ? "Choose Source Revision"
              : "Approved Revision Reference (optional)"
          }
          value={value ?? ""}
          onChange={(event) => {
            onSelect(event.target.value || undefined);
          }}
          onBlur={onBlur}
          disabled={disabled}
        >
          <NativeSelectOption value="">
            {profileReference
              ? "Use profile reference"
              : "Choose an approved Revision"}
          </NativeSelectOption>
          {records.flatMap((record) => {
            const id = record.approvedRevision?.revisionId;
            return id === undefined
              ? []
              : [
                  <NativeSelectOption key={id} value={id}>
                    {referenceDisplayName(record, names)}
                  </NativeSelectOption>,
                ];
          })}
        </NativeSelect>
      </div>
      {reference?.unavailable === true && (
        <p role="alert">
          The approved Revision is unavailable. Select another Revision.
        </p>
      )}
      {reference && reference.data === undefined && !reference.unavailable && (
        <output>Loading Reference…</output>
      )}
    </section>
  );
}
