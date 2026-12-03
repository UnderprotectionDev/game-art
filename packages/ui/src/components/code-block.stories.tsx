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

const meta = {
  title: "Components/Code Block",
  component: CodeBlock,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <CodeBlock className="w-80">
      <CodeBlockHeader>
        <CodeBlockTitle>Example</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value="hello" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers>
        <CodeBlockLine>hello</CodeBlockLine>
        <CodeBlockLine>world</CodeBlockLine>
      </CodeBlockContent>
    </CodeBlock>
  ),
};
