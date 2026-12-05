import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";
import { RadioGroup, RadioGroupItem } from "./radio-group";

/*
 * Paper: Components · Overlays + disclosure › Card · Drawer ("Export
 * options"). Parked: use Sheet on desktop. `Default` renders open with the
 * swipe handle. The option cards are story composition copied from the card
 * (flat 44px rows with a 1px #404040 border; the chosen one lifts to
 * #393939 with a 1px #B4B4B4 border).
 */
const meta = {
  title: "Components/Drawer",
  component: Drawer,
  parameters: { docs: { story: { inline: false, iframeHeight: 520 } } },
} satisfies Meta<typeof Drawer>;
export default meta;
type Story = StoryObj<typeof meta>;

const options = [
  { value: "sheet", label: "Sprite sheet", meta: "512 × 64" },
  { value: "frames", label: "PNG frames", meta: "8 × PNG" },
];

function ExportOptionsDrawer({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <Drawer defaultOpen={defaultOpen} showSwipeHandle>
      <DrawerTrigger render={<Button variant="secondary" />}>
        Export options
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Export options</DrawerTitle>
          <DrawerDescription>Fox Tinkerer · Walk · 8 frames</DrawerDescription>
        </DrawerHeader>
        <RadioGroup defaultValue="sheet" className="flex flex-col px-5 py-2">
          {options.map((option) => (
            <label
              key={option.value}
              className="rounded-card border-workbench-border has-data-checked:border-workbench-option-selected-edge has-data-checked:bg-workbench-option-selected flex h-11 items-center gap-3 border px-3"
            >
              <RadioGroupItem value={option.value} />
              <span className="text-data text-workbench-text flex-1 leading-5 font-medium">
                {option.label}
              </span>
              <span className="text-label text-workbench-faint-text w-[96px] shrink-0 text-right font-mono leading-[18px]">
                {option.meta}
              </span>
            </label>
          ))}
        </RadioGroup>
        <DrawerFooter>
          <Button>Export sprite sheet</Button>
          <DrawerClose render={<Button variant="secondary" />}>
            Cancel
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export const Default: Story = {
  render: () => <ExportOptionsDrawer defaultOpen />,
};

export const Interactive: Story = {
  render: () => <ExportOptionsDrawer />,
};
