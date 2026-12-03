import type { Meta, StoryObj } from "@storybook/react-vite";

import { NativeSelect, NativeSelectOption } from "./native-select";

const meta = {
  title: "Components/Native Select",
  component: NativeSelect,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <NativeSelect aria-label="Fruit">
      <NativeSelectOption value="apple">Apple</NativeSelectOption>
      <NativeSelectOption value="banana">Banana</NativeSelectOption>
    </NativeSelect>
  ),
};
