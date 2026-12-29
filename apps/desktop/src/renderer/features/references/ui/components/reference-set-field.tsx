import type { ReferenceSetList } from "@gameartcraft/contracts";
import { referenceErrors } from "@gameartcraft/contracts";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";

import { damagedSets } from "./reference-shelf";

/** Starts a generation from a saved set instead of one approved Revision. */
export function ReferenceSetField({
  list,
  failed,
  disabled,
  onSet,
}: {
  list?: ReferenceSetList;
  failed: boolean;
  disabled: boolean;
  onSet: (setId: string) => void;
}) {
  const damaged = list?.damaged.length ?? 0;
  return (
    <section className="composer-reference" aria-label="Reference Set">
      <div className="composer-section-heading">
        <h3>Reference Set</h3>
        <span>character, pose and style</span>
      </div>
      {failed && <p role="alert">{referenceErrors.READ_FAILED.message}</p>}
      {list !== undefined && list.sets.length > 0 && (
        <NativeSelect
          aria-label="Start from a Reference Set"
          value=""
          disabled={disabled}
          onChange={(event) => {
            onSet(event.target.value);
          }}
        >
          <NativeSelectOption value="">
            Choose a Reference Set
          </NativeSelectOption>
          {list.sets.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {list?.sets.length === 0 && damaged === 0 && (
        <p className="composer-reference-empty">
          No Reference Sets yet. Save pictures as a set in the Library.
        </p>
      )}
      {damaged > 0 && (
        <p role="alert">
          {damagedSets(damaged)}. The files stay unchanged in the project.
        </p>
      )}
    </section>
  );
}
