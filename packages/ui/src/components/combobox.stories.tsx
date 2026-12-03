import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "./combobox";

const meta = {
  title: "Components/Combobox",
  component: Combobox,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Combobox items={["Apple", "Banana", "Cherry"]}>
      <ComboboxInput placeholder="Choose fruit" aria-label="Fruit" />
      <ComboboxContent>
        <ComboboxEmpty>No results.</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
};
