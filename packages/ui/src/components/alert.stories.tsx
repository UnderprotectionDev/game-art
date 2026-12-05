import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BanIcon,
  BellIcon,
  CheckIcon,
  CircleHelpIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "./alert";

/* Paper: Components · Display + feedback › Card · Alert. */
const meta = { title: "Components/Alert", component: Alert } satisfies Meta<
  typeof Alert
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Alert className="w-[404px]">
      <BellIcon />
      <AlertTitle>Autosave is on</AlertTitle>
      <AlertDescription>
        Changes to Night market are saved every 30 seconds.
      </AlertDescription>
    </Alert>
  ),
};

export const Variants: Story = {
  render: () => (
    <div className="grid w-[820px] grid-cols-2 gap-3">
      <Alert>
        <BellIcon />
        <AlertTitle>Autosave is on</AlertTitle>
        <AlertDescription>
          Changes to Night market are saved every 30 seconds.
        </AlertDescription>
      </Alert>
      <Alert variant="success">
        <CheckIcon />
        <AlertTitle>Export ready</AlertTitle>
        <AlertDescription>
          Exported fox-tinkerer.png to ~/Games/Ormanci/art/exports/.
        </AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>2 Candidates awaiting approval</AlertTitle>
        <AlertDescription>
          Ember Lantern is missing 2 of 6 animations: Walk and Attack.
        </AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <BanIcon />
        <AlertTitle>Export failed</AlertTitle>
        <AlertDescription>
          Forge Tiles uses 34 colours; the palette limit is 32.
        </AlertDescription>
      </Alert>
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>Palette Lock is on</AlertTitle>
        <AlertDescription>
          Check palette and silhouette before approving a Candidate.
        </AlertDescription>
      </Alert>
      <Alert variant="review">
        <CircleHelpIcon />
        <AlertTitle>Waiting for review</AlertTitle>
        <AlertDescription>
          Fox Tinkerer v3 is in Review. You can keep drafting v4.
        </AlertDescription>
      </Alert>
    </div>
  ),
};
