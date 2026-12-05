import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderIcon, HouseIcon, LibraryIcon } from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";

/*
 * Paper: Components · Navigation + menus › Card · Breadcrumb (sections
 * DEFAULT and COLLAPSED · ELLIPSIS OPEN).
 */
const meta = {
  title: "Components/Breadcrumb",
  component: Breadcrumb,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function ProjectsLink() {
  return (
    <BreadcrumbItem>
      <BreadcrumbLink href="#projects">
        <HouseIcon />
        Projects
      </BreadcrumbLink>
    </BreadcrumbItem>
  );
}

export const Default: Story = {
  render: () => (
    <StorySection title="Default">
      <Breadcrumb>
        <BreadcrumbList>
          <ProjectsLink />
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Ormancı Platformer</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </StorySection>
  ),
};

export const CollapsedEllipsisOpen: Story = {
  name: "Collapsed · Ellipsis open",
  render: () => (
    <StorySection title="Collapsed · ellipsis open">
      <div className="min-h-[140px]">
        <Breadcrumb>
          <BreadcrumbList>
            <ProjectsLink />
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <DropdownMenu defaultOpen modal={false}>
                <DropdownMenuTrigger
                  aria-label="Show hidden pages"
                  className="rounded-tag focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  <BreadcrumbEllipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[216px]">
                  <DropdownMenuItem data-highlighted="">
                    <FolderIcon />
                    Ormancı Platformer
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <LibraryIcon />
                    Library
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#fox-tinkerer">Fox Tinkerer</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Walk</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </StorySection>
  ),
};
