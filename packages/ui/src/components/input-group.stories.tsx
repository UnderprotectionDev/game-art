import type { Meta, StoryObj } from "@storybook/react-vite";
import { SearchIcon } from "lucide-react";

import { InputGroup, InputGroupAddon, InputGroupInput } from "./input-group";

const meta = {
  title: "Components/Input Group",
  component: InputGroup,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <InputGroup className="w-72">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search" placeholder="Search..." />
    </InputGroup>
  ),
};
