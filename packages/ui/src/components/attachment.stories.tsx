import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowDownToLineIcon,
  BanIcon,
  CheckIcon,
  CircleDashedIcon,
  EllipsisIcon,
} from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMessage,
  AttachmentState,
  AttachmentTitle,
} from "./attachment";

/* Paper: Components · Editor + import › Card · Attachment rows. */
const meta = {
  title: "Components/Attachment",
  component: Attachment,
} satisfies Meta;
export default meta;

/* Paper column header (story-only markup on Paper tokens). */
function Header() {
  const cell =
    "font-sans text-label leading-4 font-semibold tracking-label text-workbench-faint-text uppercase";
  return (
    <div className="bg-workbench-surface-quiet flex h-[52px] shrink-0 items-center gap-4 px-4">
      <span className={`w-[220px] shrink-0 ${cell}`}>File</span>
      <span className={`w-[130px] shrink-0 ${cell}`}>Type · Size</span>
      <span className={`w-[140px] shrink-0 ${cell}`}>State</span>
      <span className={`flex-1 ${cell}`}>Message</span>
      <span className="w-[80px] shrink-0" />
    </div>
  );
}

const icon = { strokeWidth: 2.25 };

const rows = {
  idle: (
    <Attachment state="idle">
      <AttachmentContent>
        <AttachmentTitle>ember-idle.png</AttachmentTitle>
        <AttachmentDescription>PNG · 4 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentState>
        <CircleDashedIcon {...icon} />
        Idle
      </AttachmentState>
      <AttachmentMessage>Waiting to start</AttachmentMessage>
      <AttachmentActions />
    </Attachment>
  ),
  uploading: (
    <Attachment state="uploading">
      <AttachmentContent>
        <AttachmentTitle>ember-smith-walk.png</AttachmentTitle>
        <AttachmentDescription>PNG · 18 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentState>
        <ArrowDownToLineIcon {...icon} />
        Importing
      </AttachmentState>
      <AttachmentMessage>
        <span
          aria-hidden="true"
          className="rounded-tag border-pixel-edge bg-workbench-preview flex h-2 flex-1 overflow-clip border"
        >
          <span className="bg-workbench-data h-full w-[64%]" />
        </span>
        <span className="text-label text-workbench-text w-9 shrink-0 text-right font-mono leading-4">
          64%
        </span>
      </AttachmentMessage>
      <AttachmentActions />
    </Attachment>
  ),
  processing: (
    <Attachment state="processing">
      <AttachmentContent>
        <AttachmentTitle>forge-tiles.ase</AttachmentTitle>
        <AttachmentDescription>ASE · 62 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentState>
        <EllipsisIcon {...icon} />
        Processing
      </AttachmentState>
      <AttachmentMessage>
        Reading frames and palette · the row stays until the result is known
      </AttachmentMessage>
      <AttachmentActions />
    </Attachment>
  ),
  error: (
    <Attachment state="error">
      <AttachmentContent>
        <AttachmentTitle>notes.docx</AttachmentTitle>
        <AttachmentDescription>DOCX · 9 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentState>
        <BanIcon {...icon} />
        Failed
      </AttachmentState>
      <AttachmentMessage>
        Unsupported type · notes.docx is not a supported image format
      </AttachmentMessage>
      <AttachmentActions>
        <AttachmentAction>Retry</AttachmentAction>
      </AttachmentActions>
    </Attachment>
  ),
  done: (
    <Attachment state="done">
      <AttachmentContent>
        <AttachmentTitle>fox-tinkerer-v2.png</AttachmentTitle>
        <AttachmentDescription>PNG · 6 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentState>
        <CheckIcon {...icon} />
        Added
      </AttachmentState>
      <AttachmentMessage>
        Added to Fox Tinkerer as a new Source
      </AttachmentMessage>
      <AttachmentActions />
    </Attachment>
  ),
};

/* Paper sample, 1:1. */
export const Default: StoryObj = {
  render: () => (
    <div className="w-[1262px] max-w-full">
      <AttachmentGroup>
        <Header />
        {rows.idle}
        {rows.uploading}
        {rows.processing}
        {rows.error}
        {rows.done}
      </AttachmentGroup>
    </div>
  ),
};

/* Each Paper row state on its own. */
export const States: StoryObj = {
  render: () => (
    <div className="flex w-[1262px] max-w-full flex-col gap-6">
      {(
        [
          ["Idle · waiting to start", rows.idle],
          ["Importing", rows.uploading],
          ["Processing", rows.processing],
          ["Failed · Retry is the only action", rows.error],
          ["Added", rows.done],
        ] as const
      ).map(([title, row]) => (
        <StorySection key={title} title={title}>
          <AttachmentGroup>{row}</AttachmentGroup>
        </StorySection>
      ))}
    </div>
  ),
};
