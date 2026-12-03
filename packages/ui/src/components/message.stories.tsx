import type { Meta, StoryObj } from "@storybook/react-vite";

import { Bubble, BubbleContent } from "./bubble";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "./message";

const meta = { title: "Components/Message", component: Message } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <MessageGroup className="w-80">
      <Message>
        <MessageAvatar>AB</MessageAvatar>
        <MessageContent>
          <MessageHeader>Alex</MessageHeader>
          <Bubble>
            <BubbleContent>Hello!</BubbleContent>
          </Bubble>
          <MessageFooter>Now</MessageFooter>
        </MessageContent>
      </Message>
    </MessageGroup>
  ),
};
