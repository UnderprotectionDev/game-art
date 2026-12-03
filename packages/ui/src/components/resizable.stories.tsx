import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "./resizable";

const meta = {
  title: "Components/Resizable",
  component: ResizablePanelGroup,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <ResizablePanelGroup
      orientation="horizontal"
      className="h-40 w-80 rounded border"
    >
      <ResizablePanel>
        <div className="grid size-full place-items-center">One</div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel>
        <div className="grid size-full place-items-center">Two</div>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
};
