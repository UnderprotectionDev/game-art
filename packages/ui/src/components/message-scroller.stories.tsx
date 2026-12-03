import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "./message-scroller";

const meta = {
  title: "Components/Message Scroller",
  component: MessageScroller,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="h-48 w-80 rounded border">
      <MessageScrollerProvider>
        <MessageScroller>
          <MessageScrollerViewport>
            <MessageScrollerContent>
              {["First", "Second", "Third", "Fourth", "Fifth"].map((item) => (
                <MessageScrollerItem key={item}>
                  <div className="bg-muted rounded p-4">{item}</div>
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
    </div>
  ),
};
