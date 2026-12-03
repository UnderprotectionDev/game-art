import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileIcon } from "lucide-react";

import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "./attachment";

const meta = {
  title: "Components/Attachment",
  component: Attachment,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Attachment>
      <AttachmentMedia>
        <FileIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>example.png</AttachmentTitle>
        <AttachmentDescription>32 × 32 PNG</AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  ),
};
