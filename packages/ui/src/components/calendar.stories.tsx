import type { Meta, StoryObj } from "@storybook/react-vite";

import { Calendar } from "./calendar";

const meta = {
  title: "Components/Calendar",
  component: Calendar,
} satisfies Meta;
export default meta;
export const Default: StoryObj = { render: () => <Calendar mode="single" /> };
