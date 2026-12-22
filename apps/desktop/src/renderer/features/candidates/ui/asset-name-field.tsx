import {
  ASSET_NAME_MAX_LENGTH,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import { Input } from "@gameartcraft/ui/components/input";
import { useId } from "react";
import type { KeyboardEvent, Ref } from "react";

export interface AssetNameFieldProps {
  value: string;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  disabled: boolean;
  error?: string;
  /** Short ID of an Asset that already uses this name, if any. */
  duplicateOf?: string;
}

/** Paper 07.4 · Field · Asset name: required, duplicates are allowed. */
export function AssetNameField({
  value,
  inputRef,
  onChange,
  onKeyDown,
  disabled,
  error,
  duplicateOf,
}: AssetNameFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const nameLength = trimUnicodeWhitespace(value).match(/./gsu)?.length ?? 0;
  let note = "Required. Shown in Library and search.";
  let tone: "error" | "warning" | undefined;
  if (error !== undefined) {
    note = error;
    tone = "error";
  } else if (duplicateOf !== undefined) {
    note = `${duplicateOf} already uses this name. You can keep it; both Assets stay separate.`;
    tone = "warning";
  } else if (nameLength >= ASSET_NAME_MAX_LENGTH - 10) {
    note = `${nameLength} / ${ASSET_NAME_MAX_LENGTH} characters.`;
  }
  return (
    <div className="approval-field">
      <label htmlFor={id}>Asset name</label>
      <Input
        id={id}
        ref={inputRef}
        value={value}
        placeholder="e.g. Lantern keeper"
        autoComplete="off"
        disabled={disabled}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={noteId}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      <p
        id={noteId}
        data-tone={tone}
        role={error === undefined ? undefined : "alert"}
      >
        {note}
      </p>
    </div>
  );
}
