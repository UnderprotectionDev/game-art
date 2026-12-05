import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BoxIcon,
  FolderIcon,
  ImagesIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from "./sidebar";

/*
 * No Paper card. Uses Token roles "rail · sidebar" (#191919), Materials
 * "Active nav row" and the Navigation + menus app-shell recipe (36px rows,
 * 16px icon lane, #333333 highlight with a 1px #7A7A7A ring).
 */
const meta = { title: "Components/Sidebar", component: Sidebar } satisfies Meta;
export default meta;

const items = [
  { label: "Projects", icon: FolderIcon, active: true, badge: "12" },
  { label: "Assets", icon: ImagesIcon },
  { label: "Packages", icon: BoxIcon },
  { label: "Settings", icon: SettingsIcon },
];

function Nav() {
  return (
    <SidebarMenu>
      {items.map(({ label, icon: Icon, active, badge }) => (
        <SidebarMenuItem key={label}>
          <SidebarMenuButton isActive={active} tooltip={label}>
            <Icon />
            <span>{label}</span>
          </SidebarMenuButton>
          {badge !== undefined && badge !== "" ? (
            <SidebarMenuBadge>{badge}</SidebarMenuBadge>
          ) : null}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export const Default: StoryObj = {
  render: () => (
    <SidebarProvider className="min-h-96">
      <Sidebar collapsible="none">
        <SidebarHeader>
          <SidebarInput placeholder="Search" />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Navigation</SidebarGroupLabel>
            <SidebarGroupAction aria-label="New project">
              <PlusIcon />
            </SidebarGroupAction>
            <Nav />
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="p-4">Main content</SidebarInset>
    </SidebarProvider>
  ),
};

/* Row states: default, hover (highlight), active nav row, focus, disabled. */
export const States: StoryObj = {
  render: () => (
    <SidebarProvider className="min-h-96">
      <Sidebar collapsible="none">
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <ImagesIcon />
                  <span>Default</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem data-preview-state="hover">
                <SidebarMenuButton>
                  <ImagesIcon />
                  <span>Hover</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton isActive>
                  <FolderIcon />
                  <span>Active</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem data-preview-state="focus">
                <SidebarMenuButton>
                  <BoxIcon />
                  <span>Focus</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton disabled>
                  <SettingsIcon />
                  <span>Disabled</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <FolderIcon />
                  <span>Sub items</span>
                </SidebarMenuButton>
                <SidebarMenuSub>
                  <SidebarMenuSubItem>
                    <SidebarMenuSubButton href="#" isActive>
                      <span>Fox Tinkerer</span>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                  <SidebarMenuSubItem>
                    <SidebarMenuSubButton href="#">
                      <span>Ember Smith</span>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                </SidebarMenuSub>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  ),
};

/* Collapsed to the icon rail (desktop width). */
export const Collapsed: StoryObj = {
  render: () => (
    <SidebarProvider defaultOpen={false} className="min-h-96">
      <Sidebar collapsible="icon">
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Navigation</SidebarGroupLabel>
            <Nav />
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="p-4">
        <SidebarTrigger />
      </SidebarInset>
    </SidebarProvider>
  ),
};
