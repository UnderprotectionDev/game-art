import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible";

const meta = {
  title: "Components/Collapsible",
  component: Collapsible,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Collapsible defaultOpen>
      <CollapsibleTrigger>Toggle details</CollapsibleTrigger>
      <CollapsibleContent className="mt-2 rounded border p-3">
        Expandable content
      </CollapsibleContent>
    </Collapsible>
  ),
};
