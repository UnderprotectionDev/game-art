import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";

const meta = {
  title: "Components/Accordion",
  component: Accordion,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Accordion defaultValue={["first"]}>
      <AccordionItem value="first">
        <AccordionTrigger>First section</AccordionTrigger>
        <AccordionContent>Content for the first section.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="second">
        <AccordionTrigger>Second section</AccordionTrigger>
        <AccordionContent>More content.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
};
