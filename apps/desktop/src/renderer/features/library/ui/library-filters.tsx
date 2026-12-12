import { MAX_LIBRARY_SEARCH_LENGTH } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@gameartcraft/ui/components/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import {
  useFormatForAria,
  useFormatForDisplay,
  useHotkey,
} from "@tanstack/react-hotkeys";
import { useRef } from "react";

export function LibraryFilters({
  assetScope,
  enabled,
  search,
  tag,
  options,
  onSearch,
  onTag,
  onClear,
}: {
  assetScope: boolean;
  enabled: boolean;
  search: string;
  tag?: string;
  options: string[];
  onSearch: (search: string) => void;
  onTag: (tag?: string) => void;
  onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const formatShortcut = useFormatForDisplay();
  const formatAriaShortcut = useFormatForAria();
  useHotkey(
    "Mod+K",
    () => {
      input.current?.focus();
    },
    { enabled, ignoreInputs: true }
  );
  const tags =
    tag !== undefined && !options.includes(tag) ? [tag, ...options] : options;
  return (
    <>
      <InputGroup className="library-filter" size="compact">
        <InputGroupInput
          aria-label={assetScope ? "Search assets" : "Filter library"}
          aria-keyshortcuts={formatAriaShortcut("Mod+K")}
          ref={input}
          disabled={!enabled}
          placeholder="Search"
          maxLength={MAX_LIBRARY_SEARCH_LENGTH}
          value={search}
          onChange={(event) => {
            onSearch(event.target.value);
          }}
        />
        <InputGroupAddon align="inline-end">
          <kbd aria-hidden="true" className="text-workbench-muted-text">
            {formatShortcut("Mod+K")}
          </kbd>
        </InputGroupAddon>
      </InputGroup>
      {assetScope && (
        <NativeSelect
          aria-label="Filter by tag"
          className="library-tag-filter max-w-[10rem]"
          disabled={!enabled}
          value={tag ?? ""}
          onChange={(event) => {
            onTag(event.target.value || undefined);
          }}
        >
          <NativeSelectOption value="">All tags</NativeSelectOption>
          {tags.length === 0 && (
            <NativeSelectOption disabled>No saved tags yet</NativeSelectOption>
          )}
          {tags.map((name) => (
            <NativeSelectOption key={name} value={name}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {(search.trim().length > 0 || (assetScope && tag !== undefined)) && (
        <Button variant="ghost" size="sm" disabled={!enabled} onClick={onClear}>
          Clear filters
        </Button>
      )}
    </>
  );
}
