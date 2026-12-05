import type { Meta, StoryObj } from "@storybook/react-vite";
import { Trash2Icon } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog";
import { Button } from "./button";

/*
 * Paper: Components · Overlays + disclosure › Card · Alert Dialog ("Delete
 * Fox Tinkerer?"). No close X; focus starts on Cancel. `Default` renders open.
 */
const meta = {
  title: "Components/Alert Dialog",
  component: AlertDialog,
  parameters: { docs: { story: { inline: false, iframeHeight: 480 } } },
} satisfies Meta<typeof AlertDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

function DeleteAssetDialog({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <AlertDialog defaultOpen={defaultOpen}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2Icon />
        Delete asset
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Fox Tinkerer?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the asset, its 3 animations (Idle, Walk, Attack) and
            Revisions R1–R4 from Ormancı Platformer. Files already in
            ~/Games/Ormanci/art/exports/ are not affected. This can&apos;t be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction>
            <Trash2Icon />
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const Default: Story = {
  render: () => <DeleteAssetDialog defaultOpen />,
};

export const Interactive: Story = {
  render: () => <DeleteAssetDialog />,
};
