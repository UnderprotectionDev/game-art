import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "./navigation-menu";

/*
 * Paper: Components · Navigation + menus › Card · Navigation Menu (Parked ·
 * out of MVP), section OPEN · LIBRARY. Library is open (sunk into the well),
 * Production is a closed raised trigger, Review and Export are plain links.
 * The Paper-highlighted panel link is pinned with `data-preview-state`.
 */
const meta = {
  title: "Components/Navigation Menu",
  component: NavigationMenu,
} satisfies Meta;
export default meta;
type Story = StoryObj;

const libraryLinks = [
  [
    { title: "Assets", text: "Characters, props and tiles in this project." },
    {
      title: "Animations",
      text: "Idle, Walk and Attack clips with frame counts.",
    },
  ],
  [
    {
      title: "Palettes",
      text: "Shared colour sets locked to the style guide.",
    },
    { title: "Exports", text: "Every sprite a release must ship." },
  ],
];

function LibraryNavigation({ open }: { open?: boolean }) {
  return (
    <NavigationMenu defaultValue={open === true ? "library" : undefined}>
      <NavigationMenuList>
        <NavigationMenuItem value="library">
          <NavigationMenuTrigger>Library</NavigationMenuTrigger>
          <NavigationMenuContent>
            {/* Paper: 720px panel, two columns with a 16px gap. */}
            <div className="flex w-[702px] gap-4">
              {libraryLinks.map((column) => (
                <div
                  key={column[0]?.title}
                  className="flex flex-1 flex-col gap-1"
                >
                  {column.map((link) => (
                    <NavigationMenuLink
                      key={link.title}
                      href={`#${link.title.toLowerCase()}`}
                      data-preview-state={
                        open === true && link.title === "Assets"
                          ? "hover"
                          : undefined
                      }
                    >
                      <span className="text-data text-workbench-text leading-5 font-semibold">
                        {link.title}
                      </span>
                      <span className="text-workbench-muted-text">
                        {link.text}
                      </span>
                    </NavigationMenuLink>
                  ))}
                </div>
              ))}
            </div>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem value="production">
          <NavigationMenuTrigger>Production</NavigationMenuTrigger>
          <NavigationMenuContent>
            <NavigationMenuLink href="#review">Review queue</NavigationMenuLink>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink href="#review">Review</NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink href="#export">Export</NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}

export const Default: Story = {
  render: () => <LibraryNavigation />,
};

export const OpenLibrary: Story = {
  name: "Open · Library",
  render: () => (
    <StorySection title="Open · Library">
      <div className="min-h-[240px] min-w-[760px]">
        <LibraryNavigation open />
      </div>
    </StorySection>
  ),
};
