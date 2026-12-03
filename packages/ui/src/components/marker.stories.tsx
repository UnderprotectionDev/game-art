import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckIcon } from "lucide-react";

import { Marker, MarkerContent, MarkerIcon } from "./marker";

const meta = { title: "Components/Marker", component: Marker } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Marker>
      <MarkerIcon>
        <CheckIcon />
      </MarkerIcon>
      <MarkerContent>Complete</MarkerContent>
    </Marker>
  ),
};
