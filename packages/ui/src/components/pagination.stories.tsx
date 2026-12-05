import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

/*
 * Paper: Components · Navigation + menus › Card · Pagination (Parked · out of
 * MVP). Sections PAGE 2 OF 11 and FIRST PAGE · HOVER ON 2; hover is pinned
 * with `data-preview-state`.
 */
const meta = {
  title: "Components/Pagination",
  component: Pagination,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function Pages({ current, hovered }: { current: number; hovered?: number }) {
  return (
    <Pagination className="mx-0 justify-start">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            href="#previous"
            aria-disabled={current === 1 || undefined}
          />
        </PaginationItem>
        {[1, 2, 3].map((page) => (
          <PaginationItem
            key={page}
            data-preview-state={page === hovered ? "hover" : undefined}
          >
            <PaginationLink href={`#${page}`} isActive={page === current}>
              {page}
            </PaginationLink>
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationEllipsis />
        </PaginationItem>
        <PaginationItem>
          <PaginationNext href="#next" />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

export const Default: Story = {
  render: () => <Pages current={2} />,
};

export const Page2Of11: Story = {
  name: "Page 2 of 11",
  render: () => (
    <StorySection title="Page 2 of 11">
      <Pages current={2} />
    </StorySection>
  ),
};

export const FirstPageHoverOn2: Story = {
  name: "First page · Hover on 2",
  render: () => (
    <StorySection title="First page · hover on 2">
      <Pages current={1} hovered={2} />
      <p className="text-label text-workbench-faint-text font-sans leading-[18px]">
        Showing 1–12 of 132 assets
      </p>
    </StorySection>
  ),
};

/* Page link states; Paper defines default, hover and current (chip). */
export const States: Story = {
  render: () => (
    <StorySection title="Page link">
      <StateGrid states={["default", "hover", "focus"]}>
        {() => <PaginationLink href="#3">3</PaginationLink>}
      </StateGrid>
    </StorySection>
  ),
};
