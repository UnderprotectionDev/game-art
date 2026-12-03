import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { ButtonGroup } from "./button-group";

const meta = {
  title: "Components/Button Group",
  component: ButtonGroup,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <ButtonGroup>
      <Button variant="outline">Left</Button>
      <Button variant="outline">Right</Button>
    </ButtonGroup>
  ),
};
