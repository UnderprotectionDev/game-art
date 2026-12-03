import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bar, BarChart, XAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./chart";

const meta = {
  title: "Components/Chart",
  component: ChartContainer,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <ChartContainer
      className="h-48 w-80"
      config={{ count: { label: "Count", color: "var(--chart-1)" } }}
    >
      <BarChart
        data={[
          { label: "A", count: 5 },
          { label: "B", count: 9 },
          { label: "C", count: 3 },
        ]}
      >
        <XAxis dataKey="label" />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
        <ChartTooltip content={<ChartTooltipContent />} />
      </BarChart>
    </ChartContainer>
  ),
};
