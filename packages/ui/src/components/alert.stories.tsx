import type { Meta, StoryObj } from "@storybook/react-vite";

import { Alert, AlertDescription, AlertTitle } from "./alert";

const meta = { title: "Components/Alert", component: Alert } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid gap-3">
      <Alert>
        <AlertTitle>Information</AlertTitle>
        <AlertDescription>A helpful message.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>Try again later.</AlertDescription>
      </Alert>
    </div>
  ),
};
