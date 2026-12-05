import type { Meta, StoryObj } from "@storybook/react-vite";

import { Bubble, BubbleContent } from "./bubble";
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
const messages = [
  { id: 1, align: "start", text: "Export the Fox Tinkerer idle loop?" },
  { id: 2, align: "end", text: "Yes, 64 × 64 at 2×." },
  { id: 3, align: "start", text: "Palette check passed: 14 colours." },
  { id: 4, align: "end", text: "Add the walk cycle too." },
  { id: 5, align: "start", text: "Walk cycle queued after idle." },
  { id: 6, align: "end", text: "Thanks." },
] as const;

/* No Paper card: a message list on the panel surface with Bubble items. */
export const Default: StoryObj = {
  render: () => (
    <div className="rounded-card bg-workbench-background shadow-panel h-64 w-80 overflow-hidden">
      <MessageScrollerProvider>
        <MessageScroller>
          <MessageScrollerViewport>
            <MessageScrollerContent>
              {messages.map((message) => (
                <MessageScrollerItem key={message.id} className="flex flex-col">
                  <Bubble
                    align={message.align}
                    variant={message.align === "end" ? "default" : "secondary"}
                  >
                    <BubbleContent>{message.text}</BubbleContent>
                  </Bubble>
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
