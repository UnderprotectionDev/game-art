import type { Meta, StoryObj } from "@storybook/react-vite";
import { UserRoundIcon } from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "./avatar";

/* Paper: Components · Display + feedback › Card · Avatar (Parked · out of MVP). */
const meta = { title: "Components/Avatar", component: Avatar } satisfies Meta<
  typeof Avatar
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Avatar>
      <AvatarFallback>MR</AvatarFallback>
    </Avatar>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex gap-10">
      <StorySection title="Sizes">
        <div className="flex items-center gap-3">
          <Avatar size="sm">
            <AvatarFallback>MR</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>MR</AvatarFallback>
          </Avatar>
          <Avatar size="lg">
            <AvatarFallback>MR</AvatarFallback>
          </Avatar>
          <Avatar size="lg">
            <AvatarFallback>AK</AvatarFallback>
          </Avatar>
        </div>
      </StorySection>
      <StorySection title="Fallback">
        <Avatar size="lg">
          <AvatarFallback>
            <UserRoundIcon />
          </AvatarFallback>
        </Avatar>
      </StorySection>
    </div>
  ),
};

/* Paper draws group avatars at 36px, between the 32 and 40 sizes. */
export const Group: Story = {
  render: () => (
    <StorySection title="Group">
      <div className="flex items-center gap-3">
        <AvatarGroup>
          {["MR", "AK", "JS", "LT"].map((initials) => (
            <Avatar key={initials} className="size-9">
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          ))}
          <AvatarGroupCount>+3</AvatarGroupCount>
        </AvatarGroup>
        <div className="text-data text-workbench-muted-text leading-5">
          7 members
        </div>
      </div>
    </StorySection>
  ),
};
