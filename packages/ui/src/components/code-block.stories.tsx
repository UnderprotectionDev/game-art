import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "./code-block";

/*
 * Paper: Components · Extra primitives › Card · Code block diff
 * (manifest.json export diff).
 */
const meta = {
  title: "Components/Code Block",
  component: CodeBlock,
} satisfies Meta;
export default meta;
type Story = StoryObj;

const manifest = `{
  "package": "forge-pack",
  "version": "1.3.0",
  "frames": 8,
  "target": "unity-sprite-sheet"
}`;

export const Default: Story = {
  render: () => (
    <CodeBlock className="w-[596px]">
      <CodeBlockHeader>
        <CodeBlockTitle>manifest.json</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={manifest} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers>{manifest}</CodeBlockContent>
    </CodeBlock>
  ),
};

/* Card · Code block diff. Line numbers follow Paper (3 repeats for − / +). */
export const Diff: Story = {
  render: () => (
    <CodeBlock className="w-[1264px]">
      <CodeBlockHeader>
        <CodeBlockTitle>manifest.json</CodeBlockTitle>
        <CodeBlockActions>
          <span className="text-label text-workbench-success-soft font-mono leading-4">
            +2 added
          </span>
          <span className="text-label text-workbench-danger-soft font-mono leading-4">
            −1 removed
          </span>
          <CodeBlockCopyButton value={manifest} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers>
        <CodeBlockLine>{"{"}</CodeBlockLine>
        <CodeBlockLine>{'  "package": "forge-pack",'}</CodeBlockLine>
        <CodeBlockLine variant="removed">
          {'  "version": "1.2.0",'}
        </CodeBlockLine>
        <CodeBlockLine variant="added" style={{ counterSet: "line 3" }}>
          {'  "version": "1.3.0",'}
        </CodeBlockLine>
        <CodeBlockLine variant="added">{'  "frames": 8,'}</CodeBlockLine>
        <CodeBlockLine>{'  "target": "unity-sprite-sheet"'}</CodeBlockLine>
        <CodeBlockLine>{"}"}</CodeBlockLine>
      </CodeBlockContent>
    </CodeBlock>
  ),
};

export const LineVariants: Story = {
  render: () => (
    <CodeBlock className="w-[596px]">
      <CodeBlockContent lineNumbers>
        <CodeBlockLine>{'  "package": "forge-pack",'}</CodeBlockLine>
        <CodeBlockLine variant="removed">
          {'  "version": "1.2.0",'}
        </CodeBlockLine>
        <CodeBlockLine variant="added">{'  "version": "1.3.0",'}</CodeBlockLine>
      </CodeBlockContent>
    </CodeBlock>
  ),
};
