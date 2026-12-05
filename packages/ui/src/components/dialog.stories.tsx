import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

/*
 * Paper: Components · Overlays + disclosure › Card · Dialog ("Rename asset").
 * `Default` renders open so the panel is visible without interaction.
 */
const meta = {
  title: "Components/Dialog",
  component: Dialog,
  parameters: { docs: { story: { inline: false, iframeHeight: 480 } } },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

function RenameAssetDialog({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <Dialog defaultOpen={defaultOpen}>
      <DialogTrigger render={<Button variant="secondary" />}>
        Rename asset
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename asset</DialogTitle>
          <DialogDescription>
            The new name shows in the library, exports and every Revision of
            this asset.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="rename-asset-name">Name</Label>
          <Input id="rename-asset-name" defaultValue="Fox Tinkerer" />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>
            Cancel
          </DialogClose>
          <Button>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const Default: Story = {
  render: () => <RenameAssetDialog defaultOpen />,
};

export const Interactive: Story = {
  render: () => <RenameAssetDialog />,
};
