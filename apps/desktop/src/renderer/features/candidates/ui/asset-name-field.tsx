import { ASSET_NAME_MAX_LENGTH } from "@gameartcraft/contracts";
import { Input } from "@gameartcraft/ui/components/input";
import { useId } from "react";
import type { Ref } from "react";

export interface AssetNameFieldProps {
  value: string;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  disabled: boolean;
  /** Shown after an approval attempt without a name. */
  missing: boolean;
  /** Short ID of an Asset that already uses this name, if any. */
  duplicateOf?: string;
}

/** Paper 07.4 · Field · Asset name: required, duplicates are allowed. */
export function AssetNameField({
  value,
  inputRef,
  onChange,
  disabled,
  missing,
  duplicateOf,
}: AssetNameFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  let note = "Required. Shown in Library and search.";
  let tone: "error" | "warning" | undefined;
  if (missing) {
    note = "Enter an Asset name.";
    tone = "error";
  } else if (duplicateOf !== undefined) {
    note = `${duplicateOf} already uses this name. You can keep it; both Assets stay separate.`;
    tone = "warning";
  } else if (value.length >= ASSET_NAME_MAX_LENGTH - 10) {
    note = `${value.length} / ${ASSET_NAME_MAX_LENGTH} characters. Longer names are cut off.`;
  }
  return (
    <div className="approval-field">
      <label htmlFor={id}>Asset name</label>
      <Input
        id={id}
        ref={inputRef}
        value={value}
        maxLength={ASSET_NAME_MAX_LENGTH}
        placeholder="e.g. Lantern keeper"
        autoComplete="off"
        disabled={disabled}
        aria-invalid={missing || undefined}
        aria-describedby={noteId}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <p id={noteId} data-tone={tone} role={missing ? "alert" : undefined}>
        {note}
      </p>
    </div>
  );
}
