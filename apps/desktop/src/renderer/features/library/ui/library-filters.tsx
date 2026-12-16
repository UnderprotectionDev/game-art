import { MAX_LIBRARY_SEARCH_LENGTH } from "@gameartcraft/contracts";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@gameartcraft/ui/components/input-group";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import {
  useFormatForAria,
  useFormatForDisplay,
  useHotkey,
} from "@tanstack/react-hotkeys";
import { SearchIcon } from "lucide-react";
import { useRef } from "react";

export function LibraryFilters({
  assetScope,
  enabled,
  search,
  onSearch,
}: {
  assetScope: boolean;
  enabled: boolean;
  search: string;
  onSearch: (search: string) => void;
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
  return (
    <InputGroup className="library-filter" size="compact">
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Filter library"
        aria-keyshortcuts={formatAriaShortcut("Mod+K")}
        ref={input}
        disabled={!enabled}
        placeholder={assetScope ? "Search name or tag" : "Search name or ID"}
        maxLength={MAX_LIBRARY_SEARCH_LENGTH}
        value={search}
        onChange={(event) => {
          onSearch(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && search !== "") {
            event.preventDefault();
            onSearch("");
          }
        }}
      />
      <InputGroupAddon align="inline-end">
        <Kbd aria-hidden="true">{formatShortcut("Mod+K")}</Kbd>
      </InputGroupAddon>
    </InputGroup>
  );
}
