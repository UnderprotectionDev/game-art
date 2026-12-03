import type { Meta, StoryObj } from "@storybook/react-vite";

import { Trace, TraceLine, TraceTitle } from "./trace";

const meta = { title: "Components/Trace", component: Trace } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Trace>
      <TraceLine>
        <TraceTitle>Completed step</TraceTitle>
      </TraceLine>
      <TraceLine status="running">
        <TraceTitle>Running step</TraceTitle>
      </TraceLine>
      <TraceLine status="error">
        <TraceTitle>Failed step</TraceTitle>
      </TraceLine>
    </Trace>
  ),
};
