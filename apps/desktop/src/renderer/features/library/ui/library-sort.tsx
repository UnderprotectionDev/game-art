import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@gameartcraft/ui/components/select";

import type { LibraryItem, LibrarySort } from "./library-state";

const sortLabels: Record<LibrarySort, string> = {
  newest: "Newest",
  name: "Name",
  size: "Size",
};
const sorts: LibrarySort[] = ["newest", "name", "size"];

const byName = new Intl.Collator(undefined, { numeric: true });

function area({ candidate }: LibraryItem) {
  return candidate.width * candidate.height;
}

/** The catalog already lists the newest result first. */
export function sortedItems(items: LibraryItem[], sort: LibrarySort) {
  if (sort === "newest") {
    return items;
  }
  return items.toSorted(
    (first, second) =>
      (sort === "size" ? area(first) - area(second) : 0) ||
      byName.compare(first.name, second.name)
  );
}

export function LibrarySortSelect({
  sort,
  disabled,
  onChange,
}: {
  sort: LibrarySort;
  disabled: boolean;
  onChange: (sort: LibrarySort) => void;
}) {
  return (
    <Select
      items={sortLabels}
      value={sort}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
    >
      <SelectTrigger className="library-sort" aria-label="Sort Library">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {sorts.map((option) => (
          <SelectItem key={option} value={option}>
            {sortLabels[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
