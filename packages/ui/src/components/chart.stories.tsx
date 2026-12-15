import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { expect, waitFor, within } from "storybook/test";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./chart";
import type { ChartConfig } from "./chart";

/*
 * Paper: Components · Data + media › Card · Chart (Parked · out of MVP).
 * Series colours follow the label palette order through --chart-1..4.
 */
const meta = {
  title: "Components/Chart",
  component: ChartContainer,
} satisfies Meta;
export default meta;
type Story = StoryObj;

const exports = [
  { week: "Sep 28", exports: 12 },
  { week: "Oct 5", exports: 18 },
  { week: "Oct 12", exports: 15 },
  { week: "Oct 19", exports: 24 },
  { week: "Oct 26", exports: 21 },
  { week: "Nov 2", exports: 30 },
  { week: "Nov 9", exports: 27 },
  { week: "Nov 16", exports: 34 },
];

const approval = [
  { week: "W40", rate: 72 },
  { week: "W41", rate: 78 },
  { week: "W42", rate: 75 },
  { week: "W43", rate: 84 },
  { week: "W44", rate: 88 },
  { week: "W45", rate: 86 },
  { week: "W46", rate: 92 },
  { week: "W47", rate: 95 },
];

const barConfig = {
  exports: { label: "Exports", color: "var(--chart-1)" },
} satisfies ChartConfig;

const lineConfig = {
  rate: { label: "Approval rate", color: "var(--chart-2)" },
} satisfies ChartConfig;

function ChartHeader({
  title,
  metric,
  detail,
  aside,
}: {
  title: string;
  metric: string;
  detail: ReactNode;
  aside: string;
}) {
  return (
    <div className="flex items-end justify-between pb-4">
      <div className="flex flex-col gap-1">
        <div className="text-label text-workbench-faint-text leading-[18px] font-semibold">
          {title}
        </div>
        <div className="flex items-baseline gap-2">
          <div className="text-heading-compact text-workbench-text leading-7 font-semibold">
            {metric}
          </div>
          {detail}
        </div>
      </div>
      <div className="text-label text-workbench-faint-text leading-[18px]">
        {aside}
      </div>
    </div>
  );
}

function formatWeekLabel(value: ReactNode) {
  return <>Week of {value}</>;
}

function ExportsChart({ tooltipOpen = false }: { tooltipOpen?: boolean }) {
  return (
    <div className="flex w-[760px] flex-col gap-3">
      <ChartHeader
        title="Exports per week"
        metric="181"
        detail={
          <div className="text-data text-workbench-muted-text leading-5">
            exports · Ormancı Platformer
          </div>
        }
        aside="Sep 28 – Nov 22, 2026"
      />
      <ChartContainer config={barConfig} className="aspect-auto h-[260px]">
        <BarChart data={exports} margin={{ top: 9, right: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <YAxis
            width={36}
            domain={[0, 40]}
            ticks={[0, 10, 20, 30, 40]}
            tickLine={false}
            axisLine={false}
          />
          <XAxis dataKey="week" tickLine={false} axisLine={false} />
          <Bar
            dataKey="exports"
            fill="var(--color-exports)"
            barSize={40}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <ChartTooltip
            {...(tooltipOpen ? { active: true, defaultIndex: 5 } : {})}
            content={
              <ChartTooltipContent
                className="w-[168px]"
                labelFormatter={formatWeekLabel}
              />
            }
          />
          <ChartLegend position="bottom" content={<ChartLegendContent />} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

// Paper: only the latest point carries a 4px dot on the #191919 rail.
function renderLastDot({
  cx,
  cy,
  index,
}: {
  cx?: number;
  cy?: number;
  index?: number;
}) {
  return index === approval.length - 1 ? (
    <circle
      key={index}
      cx={cx}
      cy={cy}
      r={4}
      fill="var(--color-workbench-sidebar)"
      stroke="var(--color-rate)"
      strokeWidth={2}
    />
  ) : (
    <g key={index} />
  );
}

function ApprovalChart() {
  return (
    <div className="flex w-[456px] flex-col gap-3">
      <ChartHeader
        title="Approval rate"
        metric="95%"
        detail={
          <div className="text-data text-workbench-success leading-5 font-semibold">
            +23 pts
          </div>
        }
        aside="Candidates approved"
      />
      <ChartContainer config={lineConfig} className="aspect-auto h-[260px]">
        <LineChart data={approval} margin={{ top: 9, right: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <YAxis
            width={36}
            domain={[60, 100]}
            ticks={[60, 70, 80, 90, 100]}
            tickLine={false}
            axisLine={false}
          />
          <XAxis
            dataKey="week"
            tickLine={false}
            axisLine={false}
            padding={{ left: 26, right: 26 }}
          />
          <Line
            dataKey="rate"
            stroke="var(--color-rate)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={renderLastDot}
          />
          <ChartLegend position="bottom" content={<ChartLegendContent />} />
        </LineChart>
      </ChartContainer>
    </div>
  );
}

export const Default: Story = {
  render: () => <ExportsChart />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const legend = await canvas.findByText("Exports", { exact: true });
    const tick = await canvas.findByText("Sep 28", { exact: true });

    await expect(legend).toBeVisible();
    await waitFor(async () => {
      await expect(legend.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        tick.getBoundingClientRect().bottom
      );
    });
  },
};

/* Card preview: bar chart with the tooltip pinned open, and line chart. */
export const Preview: Story = {
  render: () => (
    <div className="flex gap-12">
      <ExportsChart tooltipOpen />
      <ApprovalChart />
    </div>
  ),
};

export const TooltipOpen: Story = {
  render: () => <ExportsChart tooltipOpen />,
};

export const LineSeries: Story = {
  render: () => <ApprovalChart />,
};
