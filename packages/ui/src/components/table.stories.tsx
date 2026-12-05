import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  ArrowUpDownIcon,
  BanIcon,
  CheckIcon,
  CircleHelpIcon,
  CirclePlusIcon,
  EllipsisIcon,
  SearchIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { expect, userEvent, within } from "storybook/test";

import { cn } from "../lib/utils";
import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "./input-group";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

/*
 * Paper: Components · Data + media › Card · Table and Card · Data Table.
 * The status tag below is story-local markup copied from the cards (flat
 * 24px tag, 14% status tint); the shared Badge owns the real component.
 */
const meta = { title: "Components/Table", component: Table } satisfies Meta;
export default meta;
type Story = StoryObj;

const statusTone = {
  ready: "bg-status-export-ready/14 text-status-export-ready",
  notAssessed: "bg-status-not-assessed/14 text-status-not-assessed",
  draft: "bg-status-working-draft/14 text-status-working-draft",
  warning: "bg-workbench-warning/14 text-workbench-warning",
  blocked: "bg-workbench-danger/14 text-workbench-danger-soft",
} as const;

function StatusTag({
  tone,
  icon,
  children,
}: {
  tone: keyof typeof statusTone;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "rounded-tag inline-flex h-6 items-center pl-2 [&_svg]:size-[14px] [&_svg]:shrink-0 [&_svg]:stroke-[2.25]",
        statusTone[tone]
      )}
    >
      {icon}
      <span className="text-label px-2 leading-4 font-semibold">
        {children}
      </span>
    </span>
  );
}

const notAssessed = (
  <StatusTag tone="notAssessed" icon={<CircleHelpIcon />}>
    Not Assessed
  </StatusTag>
);

const workingDraft = (
  <StatusTag
    tone="draft"
    icon={
      <svg viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="12"
          r="7.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeDasharray="3.4 2.5"
        />
      </svg>
    }
  >
    Working Draft
  </StatusTag>
);

const assets = [
  {
    name: "Fox Tinkerer",
    type: "Character",
    size: "64 × 64",
    status: (
      <StatusTag tone="ready" icon={<CheckIcon />}>
        Export Ready
      </StatusTag>
    ),
    updated: "2h ago",
  },
  {
    name: "Ember Lantern",
    type: "Prop",
    size: "32 × 64",
    status: notAssessed,
    updated: "Yesterday",
  },
  {
    name: "Forge Tiles",
    type: "Tileset",
    size: "256 × 128",
    status: workingDraft,
    updated: "Nov 12",
  },
  {
    name: "Fox Tinkerer · Walk",
    type: "Sheet",
    size: "512 × 64",
    status: (
      <StatusTag tone="warning" icon={<TriangleAlertIcon />}>
        2 missing
      </StatusTag>
    ),
    updated: "Nov 9",
  },
];

function AssetTable() {
  return (
    <Table className="table-fixed">
      <TableCaption>Assets in Ormancı Platformer · updated today</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[156px]">Name</TableHead>
          <TableHead className="w-[88px]">Type</TableHead>
          <TableHead className="w-[96px]">Size</TableHead>
          <TableHead className="w-[148px]">Status</TableHead>
          <TableHead className="text-right">Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {assets.map((asset) => (
          <TableRow key={asset.name}>
            <TableCell className="text-workbench-text font-semibold">
              {asset.name}
            </TableCell>
            <TableCell>{asset.type}</TableCell>
            <TableCell className="font-mono">{asset.size}</TableCell>
            <TableCell>{asset.status}</TableCell>
            <TableCell className="text-right">{asset.updated}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className="text-workbench-text font-bold">
            4 assets
          </TableCell>
          <TableCell />
          <TableCell />
          <TableCell>1 export ready</TableCell>
          <TableCell className="text-workbench-text text-right font-mono">
            148 KB
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

export const Default: Story = {
  render: () => (
    <div className="w-[596px]">
      <AssetTable />
    </div>
  ),
};

const statuses = [
  "Export Ready",
  "Blocked",
  "Not Assessed",
  "Working Draft",
] as const;
type Status = (typeof statuses)[number];

const statusTags: Record<Status, ReactNode> = {
  "Export Ready": (
    <StatusTag tone="ready" icon={<CheckIcon />}>
      Export Ready
    </StatusTag>
  ),
  Blocked: (
    <StatusTag tone="blocked" icon={<BanIcon />}>
      Blocked
    </StatusTag>
  ),
  "Not Assessed": notAssessed,
  "Working Draft": workingDraft,
};

const firstPage = [
  { name: "Fox Tinkerer · Idle", size: "64 × 64", status: statuses[0] },
  { name: "Fox Tinkerer · Walk", size: "512 × 64", status: statuses[1] },
  { name: "Ember Lantern · Glow", size: "32 × 64", status: statuses[2] },
  { name: "Forge Tiles", size: "256 × 128", status: statuses[3] },
];

// Paper shows page 1 of 6. The remaining pages are local demonstration
// fixtures, not product data; the first four rows match the card exactly.
const rows = [
  ...firstPage,
  ...Array.from({ length: 5 }, (_, index) =>
    firstPage.map((row) => ({ ...row, name: `${row.name} · R${index + 2}` }))
  ).flat(),
];

const features = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { text: sortFn_text },
});

const toolbarClass =
  "text-label px-3 leading-[18px] [&_svg:not([class*='size-'])]:size-4";
const columns = [
  {
    accessorKey: "name",
    filterFn: "includesString" as const,
    sortFn: "text" as const,
  },
  { accessorKey: "size" },
  {
    accessorKey: "status",
    filterFn: (
      row: { original: { status: Status } },
      _columnId: string,
      value: unknown
    ) => !Array.isArray(value) || value.includes(row.original.status),
  },
];

/* TanStack Table owns filter, row selection, sorting, visibility and paging. */
function AssetDataTable() {
  const table = useTable({
    features,
    columns,
    data: rows,
    getRowId: (row) => row.name,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 4 },
      rowSelection: {
        "Fox Tinkerer · Idle": true,
        "Fox Tinkerer · Walk": true,
      },
    },
  });
  const nameColumn = table.getColumn("name");
  const statusColumn = table.getColumn("status");
  const sizeColumn = table.getColumn("size");
  if (!nameColumn || !statusColumn || !sizeColumn) {
    throw new Error("Data Table story columns are missing");
  }
  const nameFilter = nameColumn.getFilterValue();
  const statusFilter = statusColumn.getFilterValue();
  const selectedStatuses = statuses.filter(
    (status) => Array.isArray(statusFilter) && statusFilter.includes(status)
  );
  const page = table.state.pagination.pageIndex + 1;
  const pageCount = table.getPageCount();
  const sort = nameColumn.getIsSorted();
  let ariaSort: "ascending" | "descending" | "none" = "none";
  if (sort === "asc") {
    ariaSort = "ascending";
  }
  if (sort === "desc") {
    ariaSort = "descending";
  }
  const statusVisible = statusColumn.getIsVisible();
  const sizeVisible = sizeColumn.getIsVisible();
  return (
    <div className="flex w-[596px] flex-col gap-4">
      <div className="flex items-center gap-2">
        <InputGroup size="compact" className="w-[200px]">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Filter assets"
            placeholder="Filter assets…"
            value={typeof nameFilter === "string" ? nameFilter : ""}
            onChange={(event) => {
              nameColumn.setFilterValue(event.target.value);
            }}
          />
        </InputGroup>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="secondary"
                size="compact"
                className={toolbarClass}
              />
            }
          >
            <CirclePlusIcon />
            Status
            <span className="rounded-tag bg-workbench-text/8 text-label flex h-6 items-center px-[6px] leading-4 font-bold">
              {selectedStatuses.length}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {statuses.map((status) => (
              <DropdownMenuCheckboxItem
                key={status}
                checked={selectedStatuses.includes(status)}
                onCheckedChange={(checked) => {
                  const next = checked
                    ? [...selectedStatuses, status]
                    : selectedStatuses.filter((value) => value !== status);
                  statusColumn.setFilterValue(
                    next.length > 0 ? next : undefined
                  );
                }}
              >
                {status}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="grow" />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="secondary"
                size="compact"
                className={toolbarClass}
              />
            }
          >
            View
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuCheckboxItem
              checked={statusVisible}
              onCheckedChange={(checked) => {
                statusColumn.toggleVisibility(checked);
              }}
            >
              Status
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={sizeVisible}
              onCheckedChange={(checked) => {
                sizeColumn.toggleVisibility(checked);
              }}
            >
              Size
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-11">
              <Checkbox
                checked={table.getIsAllPageRowsSelected()}
                indeterminate={
                  table.getIsSomePageRowsSelected() &&
                  !table.getIsAllPageRowsSelected()
                }
                onCheckedChange={(checked) => {
                  table.toggleAllPageRowsSelected(checked);
                }}
                aria-label="Select all"
              />
            </TableHead>
            <TableHead aria-sort={ariaSort}>
              <button
                className="inline-flex h-9 items-center gap-[6px]"
                onClick={() => {
                  nameColumn.toggleSorting();
                }}
                type="button"
              >
                Name
                <ArrowUpDownIcon className="text-workbench-faint-text size-[14px]" />
              </button>
            </TableHead>
            {statusVisible && (
              <TableHead className="w-[160px]">Status</TableHead>
            )}
            {sizeVisible && <TableHead className="w-[96px]">Size</TableHead>}
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              data-state={row.getIsSelected() ? "selected" : undefined}
            >
              <TableCell className="text-center">
                <Checkbox
                  checked={row.getIsSelected()}
                  onCheckedChange={(checked) => {
                    row.toggleSelected(checked);
                  }}
                  aria-label={`Select ${row.original.name}`}
                />
              </TableCell>
              <TableCell className="text-workbench-text font-semibold">
                {row.original.name}
              </TableCell>
              {statusVisible && (
                <TableCell>{statusTags[row.original.status]}</TableCell>
              )}
              {sizeVisible && (
                <TableCell className="font-mono">{row.original.size}</TableCell>
              )}
              <TableCell className="text-center">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Actions for ${row.original.name}`}
                        className="pb-0 [&_svg:not([class*='size-'])]:size-4"
                      />
                    }
                  >
                    <EllipsisIcon className="text-workbench-muted-text" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem
                      onClick={() => {
                        row.toggleSelected();
                      }}
                    >
                      {row.getIsSelected() ? "Deselect row" : "Select row"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
          {table.getRowModel().rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={3 + Number(statusVisible) + Number(sizeVisible)}
              >
                No assets match.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex items-center gap-2">
        <div className="text-data text-workbench-muted-text grow leading-5">
          {table.getSelectedRowIds().length} of {rows.length} rows selected.
        </div>
        <div className="text-label text-workbench-faint-text pr-2 leading-[18px]">
          Page {pageCount === 0 ? 0 : page} of {pageCount}
        </div>
        <Button
          variant="secondary"
          size="compact"
          className={toolbarClass}
          disabled={!table.getCanPreviousPage()}
          onClick={() => {
            table.previousPage();
          }}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="compact"
          className={toolbarClass}
          disabled={!table.getCanNextPage()}
          onClick={() => {
            table.nextPage();
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export const DataTable: Story = {
  render: () => <AssetDataTable />,
};

export const DataTableInteraction: Story = {
  render: () => <AssetDataTable />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole("row", { name: /Fox Tinkerer · Idle/u });
    await expect(row).toHaveAttribute("data-state", "selected");
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Select Fox Tinkerer · Idle" })
    );
    await expect(row).not.toHaveAttribute("data-state", "selected");
    await expect(canvas.getByText("1 of 24 rows selected.")).toBeVisible();
    const all = canvas.getByRole("checkbox", { name: "Select all" });
    await userEvent.click(all);
    await expect(all).toBeChecked();
    await expect(canvas.getByText("4 of 24 rows selected.")).toBeVisible();
    await userEvent.click(all);
    await expect(all).not.toBeChecked();
    await expect(canvas.getByText("0 of 24 rows selected.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(canvas.getByText("Page 2 of 6")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Previous" }));
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Filter assets" }),
      "Ember"
    );
    await expect(
      canvas.queryByRole("row", { name: /Fox Tinkerer/u })
    ).not.toBeInTheDocument();
    await expect(
      canvas.getAllByRole("row", { name: /Ember Lantern · Glow/u })[0]
    ).toBeVisible();
    await userEvent.clear(
      canvas.getByRole("textbox", { name: "Filter assets" })
    );
    await userEvent.click(canvas.getByRole("button", { name: "Name" }));
    await expect(
      canvas.getByRole("columnheader", { name: "Name" })
    ).toHaveAttribute("aria-sort", "ascending");
    canvas.getByRole("button", { name: "Status 0" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    const popup = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await popup.findByRole("menuitemcheckbox", { name: "Blocked" })
    );
    await userEvent.keyboard("{Escape}");
    await expect(
      canvas.getByRole("button", { name: "Status 1" })
    ).toBeVisible();
    await expect(
      canvas.queryByRole("row", { name: /Ember Lantern/u })
    ).not.toBeInTheDocument();
  },
};

export const Rows: Story = {
  render: () => (
    <div className="flex w-[596px] flex-col gap-6">
      <StorySection title="Row · default">
        <Table>
          <TableBody>
            <TableRow>
              <TableCell className="text-workbench-text font-semibold">
                Ember Lantern · Glow
              </TableCell>
              <TableCell className="font-mono">32 × 64</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </StorySection>
      <StorySection title="Row · selected">
        <Table>
          <TableBody>
            <TableRow data-state="selected">
              <TableCell className="text-workbench-text font-semibold">
                Fox Tinkerer · Idle
              </TableCell>
              <TableCell className="font-mono">64 × 64</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </StorySection>
    </div>
  ),
};
