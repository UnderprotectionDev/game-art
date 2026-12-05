import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";

import { NativeSelect, NativeSelectOption } from "./native-select";

/* Registry primitive, intentionally allowed to use the platform picker.
 * Paper's Simple Select uses the shared Base UI Select instead. */
const meta = {
  title: "Registry/Native Select",
  component: NativeSelect,
  parameters: {
    docs: {
      description: {
        component:
          "Use only when a real HTML select is required. The open picker may be platform-native; use Components/Simple Select for consistent design.",
      },
    },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj;

export const PlatformPicker: Story = {
  render: () => (
    <NativeSelect
      aria-label="Export format"
      defaultValue="png"
      className="w-[372px]"
    >
      <NativeSelectOption value="png">PNG frames</NativeSelectOption>
      <NativeSelectOption value="sheet">Sprite sheet</NativeSelectOption>
    </NativeSelect>
  ),
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByRole("combobox", {
      name: "Export format",
    });
    await userEvent.selectOptions(select, "sheet");
    await expect(select).toHaveValue("sheet");
    await userEvent.selectOptions(select, "png");
    await expect(select).toHaveValue("png");
  },
};
