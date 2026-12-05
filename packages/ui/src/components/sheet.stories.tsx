import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

/*
 * Paper: Components · Overlays + disclosure › Card · Sheet ("Asset details").
 * `Default` renders open. The body wrapper and the flat 8% tint chips are
 * story composition copied from the card (Sheet has no body part).
 */
const meta = {
  title: "Components/Sheet",
  component: Sheet,
  parameters: { docs: { story: { inline: false, iframeHeight: 560 } } },
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

function AssetDetailsSheet({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <Sheet defaultOpen={defaultOpen}>
      <SheetTrigger render={<Button variant="secondary" />}>
        Asset details
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Asset details</SheetTitle>
          <SheetDescription>Fox Tinkerer · Ormancı Platformer</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 px-5 pt-1 pb-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="sheet-name">Name</Label>
            <Input id="sheet-name" defaultValue="Fox Tinkerer" />
          </div>
          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="sheet-canvas">Canvas</Label>
              <Input
                id="sheet-canvas"
                defaultValue="64 × 64"
                className="font-mono"
              />
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="sheet-revision">Revision</Label>
              <Input
                id="sheet-revision"
                defaultValue="v4"
                className="font-mono"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-data text-workbench-text leading-5 font-medium">
              Animations
            </p>
            <div className="flex gap-[6px]">
              {["Idle", "Walk", "Attack"].map((name) => (
                <span
                  key={name}
                  className="rounded-tag bg-workbench-text/8 text-label text-workbench-muted-text flex h-6 items-center px-[6px] leading-4 font-semibold"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
        <SheetFooter>
          <SheetClose render={<Button variant="secondary" />}>
            Cancel
          </SheetClose>
          <Button>Save changes</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export const Default: Story = {
  render: () => <AssetDetailsSheet defaultOpen />,
};

export const Interactive: Story = {
  render: () => <AssetDetailsSheet />,
};
